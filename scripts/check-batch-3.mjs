import pg from 'pg';

async function check() {
  const { Pool } = pg;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const res = await pool.query("SELECT * FROM cost_items WHERE batch_id = 3 AND category = 'unit'");
  console.log('Cost Items Batch 3:', JSON.stringify(res.rows, null, 2));
  await pool.end();
}

check().catch(console.error);
