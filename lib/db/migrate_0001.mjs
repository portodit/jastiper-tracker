import pg from "pg";

const { Pool } = pg;

async function migrate() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL || "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db",
  });

  const client = await pool.connect();
  try {
    console.log("Running migration: 0001_cost_items_extended");

    // Check if columns already exist
    const check = await client.query(`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'cost_items' AND column_name IN ('currency', 'exchange_rate', 'original_amount', 'series')
    `);

    if (check.rows.length > 0) {
      console.log("Columns already exist:", check.rows.map(r => r.column_name).join(", "));
      console.log("Migration already applied, skipping.");
      return;
    }

    // Add columns
    await client.query(`ALTER TABLE "cost_items" ADD COLUMN "currency" text DEFAULT 'IDR' NOT NULL`);
    console.log("Added: currency");
    await client.query(`ALTER TABLE "cost_items" ADD COLUMN "exchange_rate" numeric DEFAULT 1 NOT NULL`);
    console.log("Added: exchange_rate");
    await client.query(`ALTER TABLE "cost_items" ADD COLUMN "original_amount" integer`);
    console.log("Added: original_amount");
    await client.query(`ALTER TABLE "cost_items" ADD COLUMN "series" text`);
    console.log("Added: series");

    // Auto-migrate existing data
    const migrateResult = await client.query(`UPDATE "cost_items" SET "category" = 'unit' WHERE "category" = 'Modal Unit (Stok)' RETURNING id`);
    console.log(`Migrated ${migrateResult.rowCount} rows: 'Modal Unit (Stok)' -> 'unit'`);

    console.log("Migration completed successfully!");
  } catch (err) {
    console.error("Migration failed:", err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
