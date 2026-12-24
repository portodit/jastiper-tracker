import { Router, type IRouter } from "express";
import { db, serviceMasterTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { z } from "zod";

const router: IRouter = Router();

const CreateServiceMasterSchema = z.object({
  serviceName: z.string().min(1),
  seriesGroup: z.string().min(1),
  price: z.number().int().min(0),
});

router.use(requireAuth);

// GET /api/master-data/services - List all service prices
router.get("/services", async (req, res): Promise<void> => {
  try {
    const services = await db
      .select()
      .from(serviceMasterTable)
      .orderBy(desc(serviceMasterTable.createdAt));

    res.json({ services });
  } catch (err) {
    req.log.error({ err }, "Failed to list master services");
    res.status(500).json({ error: "Failed to list master services" });
  }
});

// POST /api/master-data/services - Create new service price
router.post("/services", async (req, res): Promise<void> => {
  try {
    const parsed = CreateServiceMasterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const [service] = await db
      .insert(serviceMasterTable)
      .values(parsed.data)
      .returning();

    res.status(201).json({ service });
  } catch (err) {
    req.log.error({ err }, "Failed to create master service");
    res.status(500).json({ error: "Failed to create master service" });
  }
});

// DELETE /api/master-data/services/:id - Delete master service
router.delete("/services/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const [service] = await db
      .delete(serviceMasterTable)
      .where(eq(serviceMasterTable.id, id))
      .returning();

    if (!service) {
      res.status(404).json({ error: "Service not found" });
      return;
    }

    res.json({ message: "Service deleted" });
  } catch (err) {
    req.log.error({ err }, "Failed to delete master service");
    res.status(500).json({ error: "Failed to delete master service" });
  }
});

export default router;
