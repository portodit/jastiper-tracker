import pg from "pg";

const pool = new pg.Pool({ connectionString: "postgresql://postgres:password@127.0.0.1:5432/jastiper_db" });

async function fix() {
  try {
    // Fix units table: add storage to model name
    await pool.query("UPDATE units SET model = 'iPhone 13 Basic 128gb' WHERE id = 1");
    await pool.query("UPDATE units SET model = 'iPhone 13 Basic 256gb' WHERE id = 2");
    await pool.query("UPDATE units SET model = 'iPhone 13 Basic 256gb' WHERE id = 3");
    await pool.query("UPDATE units SET model = 'iPhone 13 Basic 128gb' WHERE id = 4");

    // Fix cost items: proper item names
    await pool.query("UPDATE cost_items SET item_name = 'iPhone 13 Basic 128gb Starlight' WHERE id = 23");
    await pool.query("UPDATE cost_items SET item_name = 'iPhone 13 Basic 256gb Pink' WHERE id = 24");
    await pool.query("UPDATE cost_items SET item_name = 'iPhone 13 Basic 256gb Starlight' WHERE id = 25");
    await pool.query("UPDATE cost_items SET item_name = 'iPhone 13 Basic 128gb Starlight' WHERE id = 26");

    // Set store source for units bought at AIHUISHOU
    await pool.query("UPDATE cost_items SET store_source = 'AIHUISHOU' WHERE id IN (23, 26)");

    // Fix series for unit costs (should be "iPhone 13" for grouping)
    await pool.query("UPDATE cost_items SET series = 'iPhone 13' WHERE category = 'unit'");

    // Verify
    const units = await pool.query("SELECT id, model, color FROM units ORDER BY id");
    console.log("=== UNITS ===");
    units.rows.forEach(u => console.log("  id:", u.id, "| model:", u.model, "| color:", u.color));

    const costs = await pool.query("SELECT id, item_name, store_source, series, amount FROM cost_items WHERE category = 'unit' ORDER BY id");
    console.log("\n=== UNIT COSTS ===");
    costs.rows.forEach(c => console.log("  id:", c.id, "| item:", c.item_name, "| store:", c.store_source, "| series:", c.series, "| amount:", c.amount));

    console.log("\nDone!");
  } catch (err) {
    console.error(err);
  } finally {
    pool.end();
  }
}

fix();
