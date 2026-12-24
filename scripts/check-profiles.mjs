import pg from 'pg';
async function check() {
  const { Pool } = pg;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const res = await pool.query("SELECT * FROM jastiper_profiles");
  console.log('Profiles:', JSON.stringify(res.rows, null, 2));
  await pool.end();
}
check().catch(console.error);
