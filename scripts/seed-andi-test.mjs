// Seed test data: Andi individu with 2 iPhone 13 128GB White units
// Usage: node scripts/seed-andi-test.mjs

const { Pool } = await import("pg");
const { readFileSync } = await import("fs");

// Read DATABASE_URL from .env
const envContent = readFileSync(new URL("../.env", import.meta.url), "utf-8");
const DATABASE_URL = envContent.split("\n").find((l) => l.startsWith("DATABASE_URL="))?.split("=")[1]?.trim();
if (!DATABASE_URL) {
  console.error("DATABASE_URL not found in .env");
  process.exit(1);
}

const pool = new Pool({ connectionString: DATABASE_URL });
const client = await pool.connect();

async function seed() {
  console.log("Starting seed...\n");

  try {
    // Find a test jastiper profile
    let profileResult = await client.query(
      "SELECT id FROM jastiper_profiles ORDER BY id LIMIT 1"
    );
    if (profileResult.rows.length === 0) {
      console.log("No jastiper profile found. Creating one...");
      profileResult = await client.query(
        `INSERT INTO jastiper_profiles (name, username, whatsapp, city)
         VALUES ('Test Jastiper', 'test', '081234567890', 'Jakarta')
         RETURNING id`
      );
    }
    const profileId = profileResult.rows[0].id;
    console.log(`Using profile ID: ${profileId}`);

    // Create a test batch
    const batchResult = await client.query(
      `INSERT INTO jastiper_batches
       (profile_id, batch_name, departure_date, return_date, total_unit, status)
       VALUES ($1, 'Batch Test Andi', '2024-09-01', '2024-10-01', 2, 'deal')
       RETURNING id`,
      [profileId]
    );
    const batchId = batchResult.rows[0].id;
    console.log(`Created batch ID: ${batchId}`);

    // Create individu "Andi"
    const individuResult = await client.query(
      `INSERT INTO individues (batch_id, name)
       VALUES ($1, 'Andi')
       RETURNING id`,
      [batchId]
    );
    const individuId = individuResult.rows[0].id;
    console.log(`Created individu "Andi" ID: ${individuId}`);

    // Create 2 units: iPhone 13 128GB White
    const unit1Result = await client.query(
      `INSERT INTO units (batch_id, model, color, purchase_price)
       VALUES ($1, 'iPhone 13 128GB', 'White', 12000000)
       RETURNING id`,
      [batchId]
    );
    const unit1Id = unit1Result.rows[0].id;
    console.log(`Created Unit 1 ID: ${unit1Id} - iPhone 13 128GB White`);

    const unit2Result = await client.query(
      `INSERT INTO units (batch_id, model, color, purchase_price)
       VALUES ($1, 'iPhone 13 128GB', 'White', 12000000)
       RETURNING id`,
      [batchId]
    );
    const unit2Id = unit2Result.rows[0].id;
    console.log(`Created Unit 2 ID: ${unit2Id} - iPhone 13 128GB White`);

    // Create costs for Unit 1
    await client.query(
      `INSERT INTO cost_items
       (batch_id, unit_id, individu_id, category, item_name, amount, quantity, is_paid, paid_amount)
       VALUES ($1, $2, $3, 'Modal Unit (Stok)', 'iPhone 13 128GB White - Unit 1', 12000000, 1, true, 12000000)`,
      [batchId, unit1Id, individuId]
    );
    await client.query(
      `INSERT INTO cost_items
       (batch_id, unit_id, individu_id, category, item_name, amount, quantity, is_paid, paid_amount)
       VALUES ($1, $2, $3, 'Pajak & Bea Cukai', 'Pajak IMEI - Unit 1', 500000, 1, true, 500000)`,
      [batchId, unit1Id, individuId]
    );
    await client.query(
      `INSERT INTO cost_items
       (batch_id, unit_id, individu_id, category, item_name, amount, quantity, is_paid, paid_amount)
       VALUES ($1, $2, $3, 'Packaging (Box/Lainnya)', 'Dus - Unit 1', 0, 1, true, 0)`,
      [batchId, unit1Id, individuId]
    );
    console.log("Created costs for Unit 1: Modal Unit (Rp 12.000.000), Pajak (Rp 500.000), Dus (Rp 0 - sudah dengan dus)");

    // Create costs for Unit 2
    await client.query(
      `INSERT INTO cost_items
       (batch_id, unit_id, individu_id, category, item_name, amount, quantity, is_paid, paid_amount)
       VALUES ($1, $2, $3, 'Modal Unit (Stok)', 'iPhone 13 128GB White - Unit 2', 12000000, 1, true, 12000000)`,
      [batchId, unit2Id, individuId]
    );
    await client.query(
      `INSERT INTO cost_items
       (batch_id, unit_id, individu_id, category, item_name, amount, quantity, is_paid, paid_amount)
       VALUES ($1, $2, $3, 'Pajak & Bea Cukai', 'Pajak IMEI - Unit 2', 500000, 1, true, 500000)`,
      [batchId, unit2Id, individuId]
    );
    await client.query(
      `INSERT INTO cost_items
       (batch_id, unit_id, individu_id, category, item_name, amount, quantity, is_paid, paid_amount)
       VALUES ($1, $2, $3, 'Packaging (Box/Lainnya)', 'Dus - Unit 2', 0, 1, true, 0)`,
      [batchId, unit2Id, individuId]
    );
    console.log("Created costs for Unit 2: Modal Unit (Rp 12.000.000), Pajak (Rp 500.000), Dus (Rp 0 - sudah dengan dus)");

    // Create shared costs (Biaya Lain)
    await client.query(
      `INSERT INTO cost_items
       (batch_id, category, item_name, amount, quantity, is_paid, paid_amount)
       VALUES ($1, 'Ongkir Cina', 'Ongkir dari Cina', 2000000, 1, true, 2000000)`,
      [batchId]
    );
    await client.query(
      `INSERT INTO cost_items
       (batch_id, category, item_name, amount, quantity, is_paid, paid_amount)
       VALUES ($1, 'Fee Jastip', 'Fee Jastip 10%', 2400000, 1, false, 0)`,
      [batchId]
    );
    console.log("Created Biaya Lain: Ongkir Cina (Rp 2.000.000), Fee Jastip (Rp 2.400.000)");

    console.log(`\nSeed complete!`);
    console.log(`Batch ID: ${batchId}`);
    console.log(`Individu: Andi (ID: ${individuId})`);
    console.log(`Units: iPhone 13 128GB White x2 (IDs: ${unit1Id}, ${unit2Id})`);
    console.log(`\nOpen http://localhost:8082 and navigate to the batch detail to see the data.`);

  } catch (err) {
    console.error("Seed failed:", err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
