import pg from "pg";

const { Client } = pg;

const client = new Client({
  connectionString: process.env.DATABASE_URL || "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db",
});

async function migrate() {
  await client.connect();

  const sql = `
ALTER TABLE jastiper_batches ADD COLUMN IF NOT EXISTS country TEXT;
ALTER TABLE jastiper_batches ADD COLUMN IF NOT EXISTS city TEXT;
`;

  try {
    await client.query(sql);
    console.log("✅ Migration v3 completed!");
  } catch (err) {
    console.error("❌ Migration failed:", err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

migrate();
