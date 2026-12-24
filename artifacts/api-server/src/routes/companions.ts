import { Router, type IRouter } from "express";
import { db, jastiperCompanionsTable, jastiperProfilesTable } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { z } from "zod";

const router: IRouter = Router();

const CreateCompanionSchema = z.object({
  profileId: z.number(),
  name: z.string().min(1).max(80),
});

const UpdateCompanionSchema = z.object({
  name: z.string().min(1).max(80),
});

// Nama dinormalisasi supaya " Budi " dan "budi" dianggap sama
function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

router.use(requireAuth);

// GET /api/companions?profileId=1&q=bu — daftar kawan milik satu jastiper
router.get("/", async (req, res): Promise<void> => {
  try {
    const profileId = parseInt(req.query.profileId as string);
    if (isNaN(profileId)) { res.status(400).json({ error: "profileId is required" }); return; }

    const conditions = [eq(jastiperCompanionsTable.profileId, profileId)];
    const q = ((req.query.q as string) || "").trim();
    if (q) {
      conditions.push(sql`lower(btrim(${jastiperCompanionsTable.name})) LIKE ${`%${q.toLowerCase()}%`}`);
    }

    const companions = await db
      .select()
      .from(jastiperCompanionsTable)
      .where(and(...conditions))
      .orderBy(jastiperCompanionsTable.name);

    res.json({ companions });
  } catch (err) {
    req.log.error({ err }, "Failed to list companions");
    res.status(500).json({ error: "Failed to list companions" });
  }
});

// POST /api/companions — menambah kawan baru milik jastiper tertentu
router.post("/", async (req, res): Promise<void> => {
  try {
    const parsed = CreateCompanionSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

    const [profile] = await db.select().from(jastiperProfilesTable).where(eq(jastiperProfilesTable.id, parsed.data.profileId));
    if (!profile) { res.status(400).json({ error: "Jastiper not found" }); return; }

    const name = normalizeName(parsed.data.name);
    if (!name) { res.status(400).json({ error: "Nama kawan tidak boleh kosong" }); return; }

    const [existing] = await db
      .select()
      .from(jastiperCompanionsTable)
      .where(and(
        eq(jastiperCompanionsTable.profileId, parsed.data.profileId),
        sql`lower(btrim(${jastiperCompanionsTable.name})) = ${name.toLowerCase()}`,
      ));

    if (existing) {
      res.json({ companion: existing, created: false });
      return;
    }

    const [companion] = await db
      .insert(jastiperCompanionsTable)
      .values({ profileId: parsed.data.profileId, name })
      .returning();

    res.status(201).json({ companion, created: true });
  } catch (err) {
    req.log.error({ err }, "Failed to create companion");
    res.status(500).json({ error: "Failed to create companion" });
  }
});

// PATCH /api/companions/:id — ganti nama kawan
router.patch("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid companion ID" }); return; }

    const parsed = UpdateCompanionSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

    const name = normalizeName(parsed.data.name);
    if (!name) { res.status(400).json({ error: "Nama kawan tidak boleh kosong" }); return; }

    const [companion] = await db
      .update(jastiperCompanionsTable)
      .set({ name })
      .where(eq(jastiperCompanionsTable.id, id))
      .returning();

    if (!companion) { res.status(404).json({ error: "Companion not found" }); return; }
    res.json({ companion });
  } catch (err) {
    req.log.error({ err }, "Failed to update companion");
    res.status(500).json({ error: "Failed to update companion" });
  }
});

// DELETE /api/companions/:id — batch_companions & cost_items ikut dibersihkan oleh FK
router.delete("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid companion ID" }); return; }

    const deleted = await db.delete(jastiperCompanionsTable).where(eq(jastiperCompanionsTable.id, id)).returning();
    if (deleted.length === 0) { res.status(404).json({ error: "Companion not found" }); return; }
    res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Failed to delete companion");
    res.status(500).json({ error: "Failed to delete companion" });
  }
});

export default router;
