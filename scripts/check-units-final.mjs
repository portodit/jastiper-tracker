import pg from 'pg';
import 'dotenv/config';

async function check() {
  const { Pool } = pg;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const res = await pool.query('SELECT * FROM units');
  console.log('Units in DB:', JSON.stringify(res.rows, null, 2));
  await pool.end();
}

check().catch(console.error);
