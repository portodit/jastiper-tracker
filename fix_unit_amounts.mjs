import pg from "pg";

const pool = new pg.Pool({ connectionString: "postgresql://postgres:password@127.0.0.1:5432/jastiper_db" });

async function fix() {
  try {
    // Fix unitAmounts: convert array [150000, 200000] to record {23: 150000, 24: 200000}
    await pool.query("UPDATE cost_items SET unit_amounts = '{\"23\":150000,\"24\":200000}'::jsonb WHERE id = 28");
    await pool.query("UPDATE cost_items SET unit_amounts = '{\"25\":200000,\"26\":150000}'::jsonb WHERE id = 29");

    // Verify
    const pajak = await pool.query("SELECT id, item_name, unit_ids, amount, unit_amounts FROM cost_items WHERE category = 'pajak' ORDER BY id");
    console.log("=== PAJAK AFTER FIX ===");
    pajak.rows.forEach(r => {
      console.log("  id:", r.id, "| unitIds:", JSON.stringify(r.unit_ids), "| unitAmounts:", JSON.stringify(r.unit_amounts));
    });
    console.log("Done!");
  } catch (err) {
    console.error(err);
  } finally {
    pool.end();
  }
}

fix();
