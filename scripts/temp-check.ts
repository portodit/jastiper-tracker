import pg from "pg";
import "dotenv/config";

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL || "postgresql://postgres:password@127.0.0.1:5432/jastiper_db",
});

await client.connect();

const result = await client.query(`
  SELECT b.id, b.batch_name, b.country, b.city, b.departure_date, b.return_date, p.name as profile_name
  FROM batches b
  JOIN profiles p ON p.id = b.profile_id
  ORDER BY b.id
`);

console.log("\n=== SEMUA BATCH ===");
result.rows.forEach(row => {
  console.log(`[${row.id}] ${row.batch_name} | ${row.profile_name} | ${row.country} | ${row.city} | ${row.departure_date} → ${row.return_date}`);
});

await client.end();
