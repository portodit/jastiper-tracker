const pg = require('pg');
const c = new pg.Client({ connectionString: 'postgresql://postgres:password@127.0.0.1:5432/jastiper_db' });

async function migrate() {
  await c.connect();

  // 1. Create iphone_colors table
  await c.query(`
    CREATE TABLE IF NOT EXISTS iphone_colors (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE
    )
  `);
  console.log('Created iphone_colors table');

  // 2. Insert all unique colors
  const colorsResult = await c.query('SELECT DISTINCT unnest(colors) as color FROM iphone_models WHERE is_active = true');
  for (const row of colorsResult.rows) {
    await c.query('INSERT INTO iphone_colors (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [row.color]);
  }
  console.log('Inserted colors');

  // 3. Create iphone_color_variants table
  await c.query(`
    CREATE TABLE IF NOT EXISTS iphone_color_variants (
      id SERIAL PRIMARY KEY,
      model_id INTEGER REFERENCES iphone_models(id) ON DELETE CASCADE,
      color_id INTEGER REFERENCES iphone_colors(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      UNIQUE(model_id, color_id)
    )
  `);
  console.log('Created iphone_color_variants table');

  // 4. Explode model + colors into individual variants
  const modelsResult = await c.query(`
    SELECT id, series, variant, storage, colors, is_active FROM iphone_models WHERE is_active = true
  `);

  let inserted = 0;
  for (const model of modelsResult.rows) {
    const baseName = `${model.series} ${model.variant} ${model.storage}`.replace(/\s+/g, ' ').trim();
    for (const color of model.colors) {
      const fullName = `${baseName} ${color}`;
      await c.query(`
        INSERT INTO iphone_color_variants (model_id, color_id, full_name)
        SELECT $1, c.id, $3
        FROM iphone_colors c WHERE c.name = $2
        ON CONFLICT (model_id, color_id) DO NOTHING
      `, [model.id, color, fullName]);
      inserted++;
    }
  }
  console.log(`Inserted ${inserted} color variants`);

  // 5. Backfill cost_items.iphone_id with closest match if missing
  // For cost_items that have itemName like "iPhone 13 Basic 128gb Starlight"
  // Try to match by full_name
  const costsResult = await c.query(`
    SELECT id, item_name, iphone_id FROM cost_items
    WHERE category = 'unit' AND (iphone_id IS NULL OR iphone_id = 0)
  `);

  let matched = 0;
  for (const cost of costsResult.rows) {
    if (!cost.item_name) continue;
    // Try exact match on full_name
    const variant = await c.query(`
      SELECT id FROM iphone_color_variants WHERE LOWER(full_name) = LOWER($1)
    `, [cost.item_name.trim()]);

    if (variant.rows.length > 0) {
      await c.query('UPDATE cost_items SET iphone_id = $1 WHERE id = $2', [variant.rows[0].id, cost.id]);
      matched++;
    }
  }
  console.log(`Matched ${matched} existing cost_items to iphone_color_variants`);

  // 6. Check counts
  const counts = await c.query(`
    SELECT
      (SELECT COUNT(*) FROM iphone_color_variants) as variants,
      (SELECT COUNT(*) FROM iphone_colors) as colors,
      (SELECT COUNT(*) FROM iphone_models) as models
  `);
  console.log('Counts:', counts.rows[0]);

  await c.end();
  console.log('Done!');
}

migrate().catch(e => { console.error('err', e.message); c.end(); });
