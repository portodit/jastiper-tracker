const { Client } = require("pg");

async function main() {
  const client = new Client({
    connectionString: "postgresql://postgres:password@127.0.0.1:5432/jastiper_db",
  });
  await client.connect();

  const result = await client.query(`
    SELECT b.id, b.batch_name, b.country, b.city, p.name as profile_name
    FROM batches b
    JOIN profiles p ON p.id = b.profile_id
    ORDER BY b.id
  `);

  console.log("\n=== SEMUA BATCH ===");
  result.rows.forEach(row => {
    console.log(`[${row.id}] ${row.batch_name} | ${row.profile_name} | ${row.country} | ${row.city}`);
  });

  await client.end();
}

main().catch(console.error);
