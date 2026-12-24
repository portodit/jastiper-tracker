import { Router, type IRouter } from "express";
import { db, sellersTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { z } from "zod";

const router: IRouter = Router();

const CreateSellerSchema = z.object({
  name: z.string().min(1),
});

router.use(requireAuth);

// GET /api/sellers - List sellers
router.get("/", async (req, res): Promise<void> => {
  try {
    const sellers = await db
      .select()
      .from(sellersTable)
      .orderBy(desc(sellersTable.createdAt));

    res.json(sellers);
  } catch (err) {
    req.log.error({ err }, "Failed to list sellers");
    res.status(500).json({ error: "Failed to list sellers" });
  }
});

// POST /api/sellers - Create seller
router.post("/", async (req, res): Promise<void> => {
  try {
    const parsed = CreateSellerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const [seller] = await db
      .insert(sellersTable)
      .values(parsed.data)
      .returning();

    res.status(201).json(seller);
  } catch (err) {
    req.log.error({ err }, "Failed to create seller");
    res.status(500).json({ error: "Failed to create seller" });
  }
});

// DELETE /api/sellers/:id - Delete seller
router.delete("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);

    const [seller] = await db
      .delete(sellersTable)
      .where(eq(sellersTable.id, id))
      .returning();

    if (!seller) {
      res.status(404).json({ error: "Seller not found" });
      return;
    }

    res.json({ message: "Seller deleted" });
  } catch (err) {
    req.log.error({ err }, "Failed to delete seller");
    res.status(500).json({ error: "Failed to delete seller" });
  }
});

export default router;
