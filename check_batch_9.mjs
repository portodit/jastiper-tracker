import pg from 'pg';

const { Client } = pg;
const connectionString = "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db";

async function main() {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    
    console.log("--- BATCH 9 ---");
    const batchRes = await client.query("SELECT * FROM jastiper_batches WHERE id = 9");
    console.log(JSON.stringify(batchRes.rows[0], null, 2));

    console.log("\n--- COSTS FOR BATCH 9 ---");
    const costsRes = await client.query("SELECT * FROM cost_items WHERE batch_id = 9");
    console.log(JSON.stringify(costsRes.rows, null, 2));

    console.log("\n--- SALES FOR BATCH 9 ---");
    const salesRes = await client.query("SELECT * FROM sales WHERE unit_id IN (SELECT id FROM cost_items WHERE batch_id = 9)");
    console.log(JSON.stringify(salesRes.rows, null, 2));

  } catch (err) {
    console.error(err);
  } finally {
    await client.end();
  }
}

main();
