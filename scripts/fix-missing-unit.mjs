import pg from 'pg';

async function fix() {
  const { Pool } = pg;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  
  console.log('Migrating iPhone 11 from cost_items to units...');
  const res = await pool.query(
    "INSERT INTO units (batch_id, model, purchase_price) VALUES (3, 'iPhone 11 Basic 256GB', 10000000) RETURNING *"
  );
  
  console.log('Inserted Unit:', JSON.stringify(res.rows[0], null, 2));
  await pool.end();
}

fix().catch(console.error);
