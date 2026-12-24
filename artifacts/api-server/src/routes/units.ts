import { Router, type IRouter } from "express";
import { db, unitsTable, servisTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { z } from "zod";

const router: IRouter = Router();

const CreateUnitSchema = z.object({
  batchId: z.number(),
  model: z.string().min(1),
  region: z.string().optional(),
  imei: z.string().min(1),
  color: z.string().min(1),
  purchasePrice: z.number().default(0),
});

const UpdateUnitSchema = CreateUnitSchema.partial().omit({ batchId: true });

const CreateServisSchema = z.object({
  unitId: z.number(),
  type: z.enum(["housing", "suntik_tagon", "lcd"]),
  price: z.number().default(0),
});

router.use(requireAuth);

// GET /api/units - List units by batch
router.get("/", async (req, res): Promise<void> => {
  try {
    const { batchId } = req.query;

    if (!batchId) {
      res.status(400).json({ error: "batchId is required" });
      return;
    }

    const units = await db
      .select()
      .from(unitsTable)
      .where(eq(unitsTable.batchId, parseInt(batchId as string)));

    res.json({ units });
  } catch (err) {
    req.log.error({ err }, "Failed to list units");
    res.status(500).json({ error: "Failed to list units" });
  }
});

// POST /api/units - Create unit
router.post("/", async (req, res): Promise<void> => {
  try {
    const parsed = CreateUnitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const [unit] = await db
      .insert(unitsTable)
      .values(parsed.data)
      .returning();

    res.status(201).json({ unit });
  } catch (err) {
    req.log.error({ err }, "Failed to create unit");
    res.status(500).json({ error: "Failed to create unit" });
  }
});

// PATCH /api/units/:id - Update unit
router.patch("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const parsed = UpdateUnitSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const [unit] = await db
      .update(unitsTable)
      .set(parsed.data)
      .where(eq(unitsTable.id, id))
      .returning();

    if (!unit) {
      res.status(404).json({ error: "Unit not found" });
      return;
    }

    res.json({ unit });
  } catch (err) {
    req.log.error({ err }, "Failed to update unit");
    res.status(500).json({ error: "Failed to update unit" });
  }
});

// DELETE /api/units/:id - Delete unit
router.delete("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);

    const [unit] = await db
      .delete(unitsTable)
      .where(eq(unitsTable.id, id))
      .returning();

    if (!unit) {
      res.status(404).json({ error: "Unit not found" });
      return;
    }

    res.json({ message: "Unit deleted" });
  } catch (err) {
    req.log.error({ err }, "Failed to delete unit");
    res.status(500).json({ error: "Failed to delete unit" });
  }
});

// === SERVIS ENDPOINTS ===

// GET /api/units/servis - List servis by unit
router.get("/servis", async (req, res): Promise<void> => {
  try {
    const { unitId } = req.query;

    if (!unitId) {
      res.status(400).json({ error: "unitId is required" });
      return;
    }

    const servis = await db
      .select()
      .from(servisTable)
      .where(eq(servisTable.unitId, parseInt(unitId as string)));

    res.json({ servis });
  } catch (err) {
    req.log.error({ err }, "Failed to list servis");
    res.status(500).json({ error: "Failed to list servis" });
  }
});

// POST /api/units/servis - Create servis
router.post("/servis", async (req, res): Promise<void> => {
  try {
    const parsed = CreateServisSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const [servis] = await db
      .insert(servisTable)
      .values(parsed.data)
      .returning();

    res.status(201).json({ servis });
  } catch (err) {
    req.log.error({ err }, "Failed to create servis");
    res.status(500).json({ error: "Failed to create servis" });
  }
});

// PATCH /api/units/servis/:id - Update servis
router.patch("/servis/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const { type, price } = req.body;

    const [servis] = await db
      .update(servisTable)
      .set({ type, price })
      .where(eq(servisTable.id, id))
      .returning();

    if (!servis) {
      res.status(404).json({ error: "Servis not found" });
      return;
    }

    res.json({ servis });
  } catch (err) {
    req.log.error({ err }, "Failed to update servis");
    res.status(500).json({ error: "Failed to update servis" });
  }
});

// DELETE /api/units/servis/:id - Delete servis
router.delete("/servis/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);

    const [servis] = await db
      .delete(servisTable)
      .where(eq(servisTable.id, id))
      .returning();

    if (!servis) {
      res.status(404).json({ error: "Servis not found" });
      return;
    }

    res.json({ message: "Servis deleted" });
  } catch (err) {
    req.log.error({ err }, "Failed to delete servis");
    res.status(500).json({ error: "Failed to delete servis" });
  }
});

export default router;
