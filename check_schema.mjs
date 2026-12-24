import pg from 'pg';
const { Pool } = pg;
const pool = new Pool({ connectionString: 'postgresql://postgres:password@127.0.0.1:5432/jastiper_db' });

const tables = ['sales', 'sellers', 'cost_items', 'units', 'jastiper_profiles', 'jastiper_batches'];
for (const t of tables) {
  try {
    const r = await pool.query(`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = '${t}' ORDER BY ordinal_position`);
    console.log(`\n=== ${t} ===`);
    r.rows.forEach(row => console.log(`${row.column_name}: ${row.data_type}`));
  } catch(e) {
    console.log(`${t}: ${e.message}`);
  }
}

await pool.end();
