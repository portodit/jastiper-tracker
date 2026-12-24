import pg from "pg";

const pool = new pg.Pool({ connectionString: "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db" });

async function checkUsers() {
  try {
    const res = await pool.query("SELECT * FROM users");
    console.log("Users Count:", res.rowCount);
    console.log(res.rows);
  } catch (err) {
    console.error("Error querying users table:", err.message);
  } finally {
    pool.end();
  }
}

checkUsers();