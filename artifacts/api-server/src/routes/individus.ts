import { Router, type IRouter } from "express";
import { db, individuesTable, costItemsTable, unitsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { z } from "zod";

const router: IRouter = Router();

const CreateIndividuSchema = z.object({
  batchId: z.number(),
  name: z.string().min(1),
});

const UpdateIndividuSchema = z.object({
  name: z.string().min(1),
});

router.use(requireAuth);

// GET /api/individus?batchId=X
router.get("/", async (req, res): Promise<void> => {
  try {
    const { batchId } = req.query;
    if (!batchId) { res.status(400).json({ error: "batchId required" }); return; }

    const individus = await db
      .select()
      .from(individuesTable)
      .where(eq(individuesTable.batchId, parseInt(batchId as string)));

    // Also get units and costs for each individu
    const individuesWithData = await Promise.all(individus.map(async (ind) => {
      const units = await db.select().from(unitsTable).where(eq(unitsTable.batchId, ind.batchId));
      const costs = await db.select().from(costItemsTable).where(eq(costItemsTable.individuId, ind.id));
      return { ...ind, units, costs };
    }));

    res.json({ individues: individuesWithData });
  } catch (err) { res.status(500).json({ error: "Failed to list individus" }); }
});

// POST /api/individus
router.post("/", async (req, res): Promise<void> => {
  try {
    const parsed = CreateIndividuSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

    const [individu] = await db.insert(individuesTable).values(parsed.data).returning();
    res.status(201).json({ individu });
  } catch (err) { res.status(500).json({ error: "Failed to create individu" }); }
});

// PATCH /api/individus/:id
router.patch("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const parsed = UpdateIndividuSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

    const [individu] = await db.update(individuesTable)
      .set(parsed.data)
      .where(eq(individuesTable.id, id))
      .returning();

    if (!individu) { res.status(404).json({ error: "Individu not found" }); return; }
    res.json({ individu });
  } catch (err) { res.status(500).json({ error: "Failed to update individu" }); }
});

// DELETE /api/individus/:id
router.delete("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);

    // Move individu costs to shared (individuId = null)
    await db.update(costItemsTable)
      .set({ individuId: null })
      .where(eq(costItemsTable.individuId, id));

    const [deleted] = await db.delete(individuesTable)
      .where(eq(individuesTable.id, id))
      .returning();

    if (!deleted) { res.status(404).json({ error: "Individu not found" }); return; }
    res.json({ message: "Individu deleted" });
  } catch (err) { res.status(500).json({ error: "Failed to delete individu" }); }
});

export default router;
