
import bcrypt from 'bcryptjs';
import pg from 'pg';

const { Client } = pg;
const client = new Client({
  connectionString: 'postgresql://postgres:password@127.0.0.1:5432/jastiper_db'
});

async function run() {
  await client.connect();
  const email = 'bliaditdev@gmail.com';
  const pass = 'admin123';
  const hash = await bcrypt.hash(pass, 10);
  
  await client.query('DELETE FROM users WHERE email = $1', [email]);
  await client.query('INSERT INTO users (email, password_hash) VALUES ($1, $2)', [email, hash]);
  
  console.log('User bliaditdev@gmail.com re-inserted with hash:', hash);
  await client.end();
}

run().catch(console.error);

