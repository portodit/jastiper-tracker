import { Router } from "express";
import { db } from "@workspace/db";
import { citiesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";

const router = Router();

// GET /api/master-data/cities - List all cities (optional ?country=China filter)
router.get("/cities", async (req, res) => {
  try {
    const { country } = req.query;
    let query = db.select().from(citiesTable).orderBy(citiesTable.country, citiesTable.name);
    const results = await query;
    const filtered = country ? results.filter(c => c.country === country) : results;
    res.json({ cities: filtered });
  } catch (err) {
    req.log.error({ err }, "Failed to list cities");
    res.status(500).json({ error: "Failed to list cities" });
  }
});

// POST /api/master-data/cities - Create a new city
router.post("/cities", async (req, res) => {
  try {
    const { name, country } = req.body;
    if (!name || !country) {
      res.status(400).json({ error: "Name and country are required" });
      return;
    }
    const [inserted] = await db
      .insert(citiesTable)
      .values({ name: name.trim(), country })
      .onConflictDoNothing()
      .returning();
    if (inserted) {
      res.status(201).json({ city: inserted });
      return;
    }
    const [existing] = await db
      .select()
      .from(citiesTable)
      .where(
        and(
          eq(citiesTable.country, country),
          sql`lower(btrim(${citiesTable.name})) = lower(btrim(${name.trim()}))`,
        ),
      );
    res.json({ city: existing });
  } catch (err) {
    req.log.error({ err }, "Failed to create city");
    res.status(500).json({ error: "Failed to create city" });
  }
});

// DELETE /api/master-data/cities/:id
router.delete("/cities/:id", async (req, res) => {
  try {
    await db.delete(citiesTable).where(eq(citiesTable.id, parseInt(req.params.id)));
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Failed to delete city");
    res.status(500).json({ error: "Failed to delete city" });
  }
});

export default router;
