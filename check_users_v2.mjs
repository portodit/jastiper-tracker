import pg from "pg";

const pool = new pg.Pool({ connectionString: "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db" });

async function checkUsers() {
  try {
    const res = await pool.query('select "id", "email", "password_hash", "created_at" from "users" where "users"."email" = $1', ["bliaditdev@gmail.com"]);
    console.log("Result:", res.rows);
  } catch (err) {
    console.error("Query failed:", err.message);
  } finally {
    pool.end();
  }
}

checkUsers();