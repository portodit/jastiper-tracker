import pg from 'pg';

async function check() {
  const { Pool } = pg;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const res = await pool.query("SELECT * FROM jastiper_batches WHERE id = 3");
  console.log('Batch 3 Data:', JSON.stringify(res.rows, null, 2));
  await pool.end();
}

check().catch(console.error);
