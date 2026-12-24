const { Client } = require("pg");

async function main() {
  const client = new Client({
    host: "127.0.0.1",
    port: 5432,
    database: "jastiper_db",
    user: "postgres",
    password: "password",
  });
  await client.connect();

  const result = await client.query(`
    SELECT b.id, b.batch_name, p.name as profile_name, b.country, b.city
    FROM jastiper_batches b
    JOIN jastiper_profiles p ON p.id = b.profile_id
    ORDER BY b.id
  `);

  console.log("\n=== SEMUA BATCH ===");
  console.log(`Total: ${result.rows.length}\n`);
  result.rows.forEach(row => {
    console.log(`[${row.id}] batch_name="${row.batch_name}" | ${row.profile_name} | ${row.country || "-"} | ${row.city || "-"}`);
  });

  await client.end();
}

main().catch(err => { console.error(err); process.exit(1); });
