import pg from "pg";

const pool = new pg.Pool({ connectionString: "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db" });

async function deleteBatch() {
  try {
    // Delete queries in order to handle foreign key constraints if no cascading
    await pool.query('DELETE FROM cost_items WHERE batch_id = 9');
    await pool.query('DELETE FROM sales WHERE unit_id IN (SELECT id FROM units WHERE batch_id = 9)');
    await pool.query('DELETE FROM units WHERE batch_id = 9');
    await pool.query('DELETE FROM jastiper_batches WHERE id = 9');
    console.log("Batch 9 and associated data deleted successfully.");
  } catch (err) {
    console.error("Deletion failed:", err.message);
  } finally {
    pool.end();
  }
}

deleteBatch();