import fs from "fs";
import path from "path";
import pg from "pg";

const { Pool } = pg;

function findRepoRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, "migrations"))) return dir;
    dir = path.dirname(dir);
  }
  throw new Error("Folder repo tidak ditemukan");
}

const repoRoot = findRepoRoot();

function readDatabaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  for (const envPath of [
    path.join(repoRoot, ".env"),
    path.join(repoRoot, "artifacts", "api-server", ".env"),
  ]) {
    if (!fs.existsSync(envPath)) continue;
    const line = fs.readFileSync(envPath, "utf8")
      .split("\n")
      .find((l) => l.trim().startsWith("DATABASE_URL="));
    if (line) return line.trim().slice("DATABASE_URL=".length).replace(/^["']|["']$/g, "");
  }
  throw new Error("DATABASE_URL not found (set env var or provide .env)");
}

// Format nama unit: "iPhone 13 Basic 128Gb Starlight"
// Storage ditulis "Gb"/"Tb" supaya seragam dengan contoh di form Tambah Unit.
function storageLabel(storage: string): string {
  return storage.replace(/GB$/, "Gb").replace(/TB$/, "Tb");
}

type VariantDef = {
  variant: string;
  storages: string[];
  colors: string[];
};

// Master data unit: seri -> varian (storage + warna resmi per model)
// Warna & kapasitas mengikuti rilis resmi Apple per model.
const MASTER: Record<string, VariantDef[]> = {
  "iPhone 8": [
    { variant: "Basic", storages: ["64GB", "128GB", "256GB"], colors: ["Space Gray", "Silver", "Gold", "Red"] },
    { variant: "Plus", storages: ["64GB", "128GB", "256GB"], colors: ["Space Gray", "Silver", "Gold", "Red"] },
  ],
  "iPhone X": [
    { variant: "Basic", storages: ["64GB", "128GB", "256GB"], colors: ["Space Gray", "Silver", "Black"] },
  ],
  "iPhone XS": [
    { variant: "Basic", storages: ["64GB", "256GB", "512GB"], colors: ["Space Gray", "Silver", "Gold"] },
    { variant: "Max", storages: ["64GB", "256GB", "512GB"], colors: ["Space Gray", "Silver", "Gold"] },
  ],
  "iPhone XR": [
    { variant: "Basic", storages: ["64GB", "128GB", "256GB"], colors: ["Black", "White", "Blue", "Red", "Coral"] },
  ],
  "iPhone SE": [
    { variant: "2nd Gen", storages: ["64GB", "128GB", "256GB"], colors: ["Black", "White", "Red"] },
    { variant: "3rd Gen", storages: ["64GB", "128GB", "256GB"], colors: ["Black", "White", "Red"] },
  ],
  "iPhone 11": [
    { variant: "Basic", storages: ["64GB", "128GB", "256GB"], colors: ["Black", "White", "Green", "Yellow", "Red"] },
    { variant: "Pro", storages: ["64GB", "256GB", "512GB"], colors: ["Midnight", "Midnight Green", "Silver", "Gold", "Space Gray"] },
    { variant: "Pro Max", storages: ["64GB", "256GB", "512GB"], colors: ["Midnight", "Midnight Green", "Silver", "Gold", "Space Gray"] },
  ],
  "iPhone 12": [
    { variant: "Basic", storages: ["64GB", "128GB", "256GB"], colors: ["Black", "Blue", "Green", "Red", "White", "Purple"] },
    { variant: "Mini", storages: ["64GB", "128GB", "256GB"], colors: ["Black", "Blue", "Green", "Red", "White"] },
    { variant: "Pro", storages: ["128GB", "256GB", "512GB"], colors: ["Graphite", "Silver", "Gold", "Pacific Blue"] },
    { variant: "Pro Max", storages: ["128GB", "256GB", "512GB"], colors: ["Graphite", "Silver", "Gold", "Pacific Blue"] },
  ],
  "iPhone 13": [
    { variant: "Basic", storages: ["64GB", "128GB", "256GB", "512GB"], colors: ["Blue", "Green", "Midnight", "Pink", "Red", "Starlight"] },
    { variant: "Mini", storages: ["64GB", "128GB", "256GB"], colors: ["Blue", "Green", "Midnight", "Pink", "Red", "Starlight"] },
    { variant: "Pro", storages: ["128GB", "256GB", "512GB", "1TB"], colors: ["Alpine Green", "Graphite", "Gold", "Silver", "Sierra Blue"] },
    { variant: "Pro Max", storages: ["128GB", "256GB", "512GB", "1TB"], colors: ["Alpine Green", "Graphite", "Gold", "Silver", "Sierra Blue"] },
  ],
  "iPhone 14": [
    { variant: "Basic", storages: ["128GB", "256GB", "512GB"], colors: ["Blue", "Midnight", "Pink", "Purple", "Red", "Starlight", "Yellow"] },
    { variant: "Plus", storages: ["128GB", "256GB", "512GB"], colors: ["Blue", "Midnight", "Pink", "Purple", "Red", "Starlight", "Yellow"] },
    { variant: "Pro", storages: ["128GB", "256GB", "512GB", "1TB"], colors: ["Deep Purple", "Gold", "Silver", "Space Black"] },
    { variant: "Pro Max", storages: ["128GB", "256GB", "512GB", "1TB"], colors: ["Deep Purple", "Gold", "Silver", "Space Black"] },
  ],
  "iPhone 15": [
    { variant: "Basic", storages: ["128GB", "256GB", "512GB"], colors: ["Black", "Blue", "Green", "Pink", "Red", "Starlight", "Yellow"] },
    { variant: "Plus", storages: ["128GB", "256GB", "512GB"], colors: ["Black", "Blue", "Green", "Pink", "Red", "Starlight", "Yellow"] },
    { variant: "Pro", storages: ["128GB", "256GB", "512GB", "1TB"], colors: ["Black Titanium", "Blue Titanium", "Natural Titanium", "White Titanium", "White"] },
    { variant: "Pro Max", storages: ["128GB", "256GB", "512GB", "1TB"], colors: ["Black Titanium", "Blue Titanium", "Natural Titanium", "White Titanium", "White"] },
  ],
  "iPhone 16": [
    { variant: "Basic", storages: ["128GB", "256GB", "512GB"], colors: ["Black", "White", "Pink", "Teal", "Ultramarine"] },
    { variant: "Plus", storages: ["128GB", "256GB", "512GB"], colors: ["Black", "White", "Pink", "Teal", "Ultramarine"] },
    { variant: "Pro", storages: ["128GB", "256GB", "512GB", "1TB"], colors: ["Black Titanium", "White Titanium", "Natural Titanium", "Desert Titanium"] },
    { variant: "Pro Max", storages: ["256GB", "512GB", "1TB"], colors: ["Black Titanium", "White Titanium", "Natural Titanium", "Desert Titanium"] },
  ],
  "iPhone 16e": [
    { variant: "Basic", storages: ["128GB", "256GB", "512GB"], colors: ["Black", "White"] },
  ],
  "iPhone 17": [
    { variant: "Basic", storages: ["256GB", "512GB"], colors: ["Black", "White", "Mist Blue", "Sage", "Lavender"] },
    { variant: "Air", storages: ["256GB", "512GB", "1TB"], colors: ["Space Black", "Cloud White", "Light Gold", "Sky Blue"] },
    { variant: "Pro", storages: ["256GB", "512GB", "1TB"], colors: ["Silver", "Cosmic Orange", "Deep Blue"] },
    { variant: "Pro Max", storages: ["256GB", "512GB", "1TB", "2TB"], colors: ["Silver", "Cosmic Orange", "Deep Blue"] },
  ],
  "iPhone 17e": [
    { variant: "Basic", storages: ["256GB", "512GB"], colors: ["Black", "White", "Pink"] },
  ],
  "iPhone 18": [
    { variant: "Pro", storages: ["256GB", "512GB", "1TB", "2TB"], colors: ["Black", "Silver", "Glacier", "Burgundy"] },
    { variant: "Pro Max", storages: ["256GB", "512GB", "1TB", "2TB"], colors: ["Black", "Silver", "Glacier", "Burgundy"] },
  ],
  "iPhone Duo": [
    { variant: "Basic", storages: ["256GB", "512GB", "1TB", "2TB"], colors: ["Star White", "Night Sky"] },
  ],
};

// Normalisasi nama unit lama ("iPhone 13 Basic 128GB Starlight" / "128gb") agar
// pencocokan dengan master data tetap jalan.
function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\bgb\b/g, "gb")
    .replace(/\btb\b/g, "tb")
    .trim();
}

async function seedUnits() {
  const pool = new Pool({ connectionString: readDatabaseUrl() });
  const client = await pool.connect();

  let modelsAdded = 0;
  let modelsUpdated = 0;
  let variantsAdded = 0;
  let variantsUpdated = 0;
  let backfilled = 0;

  try {
    await client.query("BEGIN");

    await client.query(`
      CREATE TABLE IF NOT EXISTS iphone_models (
        id SERIAL PRIMARY KEY NOT NULL,
        series TEXT NOT NULL,
        variant TEXT NOT NULL,
        storage TEXT NOT NULL,
        colors TEXT[],
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT now() NOT NULL
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS iphone_colors (
        id SERIAL PRIMARY KEY NOT NULL,
        name TEXT NOT NULL UNIQUE
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS iphone_color_variants (
        id SERIAL PRIMARY KEY NOT NULL,
        model_id INTEGER REFERENCES iphone_models(id) ON DELETE CASCADE,
        color_id INTEGER REFERENCES iphone_colors(id) ON DELETE CASCADE,
        full_name TEXT NOT NULL,
        UNIQUE(model_id, color_id)
      )
    `);

    await client.query(
      "CREATE UNIQUE INDEX IF NOT EXISTS iphone_models_series_variant_storage_unique ON iphone_models (series, variant, storage)",
    );
    await client.query(
      "CREATE UNIQUE INDEX IF NOT EXISTS iphone_color_variants_model_color_unique ON iphone_color_variants (model_id, color_id)",
    );

    const colorIds = new Map<string, number>();
    for (const defs of Object.values(MASTER)) {
      for (const def of defs) {
        for (const color of def.colors) {
          if (colorIds.has(color)) continue;
          const res = await client.query(
            "INSERT INTO iphone_colors (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id",
            [color],
          );
          colorIds.set(color, res.rows[0].id);
        }
      }
    }

    const modelIds = new Map<string, number>();
    for (const [series, defs] of Object.entries(MASTER)) {
      for (const def of defs) {
        for (const storage of def.storages) {
          const key = `${series}|${def.variant}|${storage}`;
          const existing = await client.query(
            "SELECT id, colors FROM iphone_models WHERE series = $1 AND variant = $2 AND storage = $3",
            [series, def.variant, storage],
          );
          if (existing.rows.length === 0) {
            const res = await client.query(
              "INSERT INTO iphone_models (series, variant, storage, colors, is_active) VALUES ($1, $2, $3, $4, TRUE) RETURNING id",
              [series, def.variant, storage, def.colors],
            );
            modelIds.set(key, res.rows[0].id);
            modelsAdded++;
          } else {
            const id = existing.rows[0].id;
            modelIds.set(key, id);
            const same = JSON.stringify(existing.rows[0].colors) === JSON.stringify(def.colors);
            if (!same) {
              await client.query("UPDATE iphone_models SET colors = $1, is_active = TRUE WHERE id = $2", [def.colors, id]);
              modelsUpdated++;
            }
          }
        }
      }
    }

    for (const [series, defs] of Object.entries(MASTER)) {
      for (const def of defs) {
        for (const storage of def.storages) {
          const modelId = modelIds.get(`${series}|${def.variant}|${storage}`);
          for (const color of def.colors) {
            const fullName = `${series} ${def.variant} ${storageLabel(storage)} ${color}`;
            const res = await client.query(
              `INSERT INTO iphone_color_variants (model_id, color_id, full_name)
               VALUES ($1, $2, $3)
               ON CONFLICT (model_id, color_id) DO UPDATE SET full_name = EXCLUDED.full_name
               RETURNING (xmax = 0) AS inserted`,
              [modelId, colorIds.get(color), fullName],
            );
            if (res.rows[0].inserted) variantsAdded++;
            else variantsUpdated++;
          }
        }
      }
    }

    // Backfill cost_items.iphone_id untuk unit yang belum terhubung
    const { rows: unitCosts } = await client.query(
      "SELECT id, item_name FROM cost_items WHERE category = 'unit' AND (iphone_id IS NULL OR iphone_id = 0)",
    );
    const { rows: allVariants } = await client.query(
      "SELECT id, lower(full_name) AS lname FROM iphone_color_variants",
    );
    const variantByName = new Map<string, number>();
    for (const v of allVariants) variantByName.set(normalizeName(v.lname), v.id);

    for (const cost of unitCosts) {
      if (!cost.item_name) continue;
      const variantId = variantByName.get(normalizeName(cost.item_name));
      if (!variantId) continue;
      await client.query("UPDATE cost_items SET iphone_id = $1 WHERE id = $2", [variantId, cost.id]);
      backfilled++;
    }

    await client.query("COMMIT");

    const counts = await client.query(`
      SELECT
        (SELECT count(*) FROM iphone_models) AS models,
        (SELECT count(*) FROM iphone_colors) AS colors,
        (SELECT count(*) FROM iphone_color_variants) AS variants
    `);
    console.log("Master data unit:");
    console.log(`  model   : ${counts.rows[0].models} (baru ${modelsAdded}, warna diperbarui ${modelsUpdated})`);
    console.log(`  warna   : ${counts.rows[0].colors}`);
    console.log(`  varian  : ${counts.rows[0].variants} (baru ${variantsAdded}, diperbarui ${variantsUpdated})`);
    console.log(`  backfill cost_items.iphone_id: ${backfilled}`);

    const sample = await client.query(
      "SELECT full_name FROM iphone_color_variants WHERE full_name ILIKE 'iPhone 13 Basic%' ORDER BY full_name LIMIT 8",
    );
    console.log("\nContoh nama unit:");
    sample.rows.forEach((r) => console.log(`  ${r.full_name}`));

    const unmatched = unitCosts.filter((c: any) => c.item_name && !variantByName.has(normalizeName(c.item_name)));
    if (unmatched.length) {
      console.log("\n[!] Nama unit lama yang tidak ada di master data:");
      unmatched.forEach((c: any) => console.log(`  ${c.item_name}`));
    }
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seedUnits().catch((err) => {
  console.error("Seeder master data unit gagal:", err);
  process.exit(1);
});
