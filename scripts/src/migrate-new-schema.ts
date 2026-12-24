import pg from "pg";

const { Client } = pg;

const client = new Client({
  connectionString: process.env.DATABASE_URL || "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db",
});

async function migrate() {
  await client.connect();

  const sql = `
-- Jastiper Profiles
CREATE TABLE IF NOT EXISTS jastiper_profiles (
  id SERIAL PRIMARY KEY,
  jastiper_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  whatsapp TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Jastiper Batches
CREATE TABLE IF NOT EXISTS jastiper_batches (
  id SERIAL PRIMARY KEY,
  profile_id INTEGER NOT NULL,
  batch_name TEXT NOT NULL,
  departure_date DATE NOT NULL,
  return_date DATE NOT NULL,
  total_days INTEGER,
  status TEXT NOT NULL DEFAULT 'deal',
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Units (HP)
CREATE TABLE IF NOT EXISTS units (
  id SERIAL PRIMARY KEY,
  batch_id INTEGER NOT NULL,
  model TEXT NOT NULL,
  region TEXT,
  imei TEXT,
  purchase_price INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Servis
CREATE TABLE IF NOT EXISTS servis (
  id SERIAL PRIMARY KEY,
  unit_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  price INTEGER NOT NULL DEFAULT 0
);

-- Cost Items
CREATE TABLE IF NOT EXISTS cost_items (
  id SERIAL PRIMARY KEY,
  batch_id INTEGER NOT NULL,
  category TEXT NOT NULL,
  item_name TEXT NOT NULL,
  amount INTEGER NOT NULL DEFAULT 0,
  is_paid BOOLEAN NOT NULL DEFAULT FALSE,
  paid_date DATE
);

-- Buyers
CREATE TABLE IF NOT EXISTS buyers (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Sales
CREATE TABLE IF NOT EXISTS sales (
  id SERIAL PRIMARY KEY,
  unit_id INTEGER NOT NULL,
  buyer_id INTEGER NOT NULL,
  selling_price INTEGER NOT NULL DEFAULT 0,
  profit INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_batches_profile ON jastiper_batches(profile_id);
CREATE INDEX IF NOT EXISTS idx_batches_departure ON jastiper_batches(departure_date);
CREATE INDEX IF NOT EXISTS idx_units_batch ON units(batch_id);
CREATE INDEX IF NOT EXISTS idx_servis_unit ON servis(unit_id);
CREATE INDEX IF NOT EXISTS idx_cost_items_batch ON cost_items(batch_id);
CREATE INDEX IF NOT EXISTS idx_sales_unit ON sales(unit_id);
CREATE INDEX IF NOT EXISTS idx_sales_buyer ON sales(buyer_id);
`;

  try {
    await client.query(sql);
    console.log("✅ Migration completed successfully!");
  } catch (err) {
    console.error("❌ Migration failed:", err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

migrate();
