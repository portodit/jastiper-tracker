import pg from "pg";

const { Client } = pg;

const client = new Client({
  connectionString: process.env.DATABASE_URL || "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db",
});

async function migrate() {
  await client.connect();

  const sql = `
-- iPhone Models (Master Data)
CREATE TABLE IF NOT EXISTS iphone_models (
  id SERIAL PRIMARY KEY,
  series TEXT NOT NULL,
  variant TEXT NOT NULL,
  storage TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Suppliers
CREATE TABLE IF NOT EXISTS suppliers (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  country TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Offline Stores
CREATE TABLE IF NOT EXISTS offline_stores (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  country TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
`;

  try {
    await client.query(sql);

    // Seed iPhone Models
    const seedSql = `
INSERT INTO iphone_models (series, variant, storage) VALUES
  ('iPhone 11', 'Basic', '64GB'),
  ('iPhone 11', 'Basic', '128GB'),
  ('iPhone 11', 'Basic', '256GB'),
  ('iPhone 11', 'Pro', '64GB'),
  ('iPhone 11', 'Pro', '256GB'),
  ('iPhone 11', 'Pro Max', '64GB'),
  ('iPhone 11', 'Pro Max', '256GB'),
  ('iPhone 12', 'Basic', '64GB'),
  ('iPhone 12', 'Basic', '128GB'),
  ('iPhone 12', 'Basic', '256GB'),
  ('iPhone 12', 'Mini', '64GB'),
  ('iPhone 12', 'Mini', '128GB'),
  ('iPhone 12', 'Pro', '128GB'),
  ('iPhone 12', 'Pro', '256GB'),
  ('iPhone 12', 'Pro Max', '128GB'),
  ('iPhone 12', 'Pro Max', '256GB'),
  ('iPhone 13', 'Basic', '128GB'),
  ('iPhone 13', 'Basic', '256GB'),
  ('iPhone 13', 'Basic', '512GB'),
  ('iPhone 13', 'Mini', '128GB'),
  ('iPhone 13', 'Mini', '256GB'),
  ('iPhone 13', 'Pro', '128GB'),
  ('iPhone 13', 'Pro', '256GB'),
  ('iPhone 13', 'Pro', '512GB'),
  ('iPhone 13', 'Pro Max', '128GB'),
  ('iPhone 13', 'Pro Max', '256GB'),
  ('iPhone 13', 'Pro Max', '512GB'),
  ('iPhone 14', 'Basic', '128GB'),
  ('iPhone 14', 'Basic', '256GB'),
  ('iPhone 14', 'Basic', '512GB'),
  ('iPhone 14', 'Plus', '128GB'),
  ('iPhone 14', 'Plus', '256GB'),
  ('iPhone 14', 'Plus', '512GB'),
  ('iPhone 14', 'Pro', '128GB'),
  ('iPhone 14', 'Pro', '256GB'),
  ('iPhone 14', 'Pro', '512GB'),
  ('iPhone 14', 'Pro Max', '128GB'),
  ('iPhone 14', 'Pro Max', '256GB'),
  ('iPhone 14', 'Pro Max', '512GB'),
  ('iPhone 15', 'Basic', '128GB'),
  ('iPhone 15', 'Basic', '256GB'),
  ('iPhone 15', 'Basic', '512GB'),
  ('iPhone 15', 'Plus', '128GB'),
  ('iPhone 15', 'Plus', '256GB'),
  ('iPhone 15', 'Plus', '512GB'),
  ('iPhone 15', 'Pro', '128GB'),
  ('iPhone 15', 'Pro', '256GB'),
  ('iPhone 15', 'Pro', '512GB'),
  ('iPhone 15', 'Pro', '1TB'),
  ('iPhone 15', 'Pro Max', '256GB'),
  ('iPhone 15', 'Pro Max', '512GB'),
  ('iPhone 15', 'Pro Max', '1TB')
ON CONFLICT DO NOTHING;
`;

    await client.query(seedSql);
    console.log("✅ Migration v2 completed!");
  } catch (err) {
    console.error("❌ Migration failed:", err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

migrate();
