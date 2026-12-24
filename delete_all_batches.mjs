import pg from "pg";

const pool = new pg.Pool({ connectionString: "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db" });

async function deleteAllBatches() {
  try {
    // We need to delete in the correct order to respect foreign key constraints
    console.log("Starting deletion of all batch-related data...");
    
    await pool.query('DELETE FROM sales');
    await pool.query('DELETE FROM cost_items');
    await pool.query('DELETE FROM units');
    await pool.query('DELETE FROM jastiper_batches');
    
    console.log("All batch data deleted successfully.");
  } catch (err) {
    console.error("Deletion failed:", err.message);
  } finally {
    pool.end();
  }
}

deleteAllBatches();