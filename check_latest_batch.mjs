import pg from "pg";

const pool = new pg.Pool({ connectionString: "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db" });

async function getLatestBatch() {
  try {
    const res = await pool.query('SELECT * FROM jastiper_batches ORDER BY id DESC LIMIT 1');
    console.log("Latest Batch:", res.rows[0]);
    if (res.rows[0]) {
      console.log(`To delete this batch, run: DELETE FROM jastiper_batches WHERE id = ${res.rows[0].id}`);
    }
  } catch (err) {
    console.error("Query failed:", err.message);
  } finally {
    pool.end();
  }
}

getLatestBatch();