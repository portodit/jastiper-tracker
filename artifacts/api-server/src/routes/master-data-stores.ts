import { Router } from "express";
import { db, masterStoresTable } from "@workspace/db";
import { and, eq, asc } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { ensureStore, STORE_TYPES, type StoreType } from "../lib/master-stores";

const router = Router();

router.use(requireAuth);

// GET /api/master-data/stores - List master store/seller (optional ?type=offline|online|sent_hp)
router.get("/stores", async (req, res) => {
  try {
    const { type } = req.query;
    const conditions = [];
    if (type) conditions.push(eq(masterStoresTable.type, String(type)));

    const stores = await db
      .select()
      .from(masterStoresTable)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(masterStoresTable.name));

    res.json({ stores });
  } catch (err) {
    req.log.error({ err }, "Failed to list stores");
    res.status(500).json({ error: "Failed to list stores" });
  }
});

// POST /api/master-data/stores - Create a store/seller name (idempotent per type)
router.post("/stores", async (req, res) => {
  try {
    const { name, type, country } = req.body ?? {};
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: "Name is required" });
      return;
    }
    if (!type || !STORE_TYPES.includes(type as StoreType)) {
      res.status(400).json({ error: "Type is required" });
      return;
    }

    const result = await ensureStore(String(name), type as StoreType, country ?? null);
    res.status(result?.created ? 201 : 200).json({ store: result?.store });
  } catch (err) {
    req.log.error({ err }, "Failed to create store");
    res.status(500).json({ error: "Failed to create store" });
  }
});

export default router;
