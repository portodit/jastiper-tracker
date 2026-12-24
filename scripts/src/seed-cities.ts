import fs from "fs";
import path from "path";
import pg from "pg";

const { Pool } = pg;

function findRepoRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, "migrations", "010_seed_master_cities.sql"))) return dir;
    dir = path.dirname(dir);
  }
  throw new Error("Folder repo (migrations/010_seed_master_cities.sql) tidak ditemukan");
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

// Negara yang dipakai form Tambah Batch (Jastiper Lama & Jastiper Baru)
function countriesFromForm(): string[] {
  const formFile = path.join(repoRoot, "artifacts", "jastiper-calendar", "src", "components", "batch-form-dialog.tsx");
  try {
    const src = fs.readFileSync(formFile, "utf8");
    const m = src.match(/const COUNTRIES\s*=\s*\[([^\]]*)\]/);
    if (m) {
      const list = m[1]
        .split(",")
        .map((s) => s.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);
      if (list.length) return list;
    }
  } catch {
    // fallback ke daftar statis di bawah
  }
  return ["China", "Jepang", "Singapura", "Malaysia", "Thailand", "Vietnam", "Korea", "Hongkong", "Taiwan"];
}

async function seedCities() {
  const sqlPath = path.join(repoRoot, "migrations", "010_seed_master_cities.sql");
  const sql = fs.readFileSync(sqlPath, "utf8");

  const pool = new Pool({ connectionString: readDatabaseUrl() });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`
      CREATE TABLE IF NOT EXISTS master_cities (
        id SERIAL PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        country TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
      )
    `);
    await client.query(sql);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  const { rows } = await client.query(
    "SELECT country, count(*)::int AS total FROM master_cities GROUP BY country ORDER BY total DESC",
  );

  console.log("Kota/distrik per negara:");
  for (const r of rows) console.log(`  ${r.country.padEnd(12)} ${r.total}`);

  const countries = countriesFromForm();
  const covered = new Set(rows.map((r) => r.country));
  const missing = countries.filter((c) => !covered.has(c));
  if (missing.length) {
    console.warn(`\n[!] Negara di form tanpa kota/distrik: ${missing.join(", ")}`);
  } else {
    console.log(`\n✓ Semua ${countries.length} negara di form sudah punya kota/distrik.`);
  }

  const total = rows.reduce((sum, r) => sum + r.total, 0);
  console.log(`Total ${total} kota/distrik.`);
  await pool.end();
}

seedCities().catch((err) => {
  console.error("Seeder kota/distrik gagal:", err);
  process.exit(1);
});
