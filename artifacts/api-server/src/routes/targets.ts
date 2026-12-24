import { Router, type IRouter } from "express";
import { db, targetsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { z } from "zod";

const router: IRouter = Router();

const UpdateTargetBody = z.object({
  monthlyTarget: z.number().int().min(1).max(1000).optional(),
  weeklyTarget: z.number().int().min(1).max(300).optional(),
});

router.get("/targets/:month", requireAuth, async (req, res): Promise<void> => {
  const { month } = req.params;
  if (!/^\d{4}-\d{2}$/.test(month)) {
    res.status(400).json({ error: "Invalid month format (YYYY-MM)" });
    return;
  }

  const [target] = await db
    .select()
    .from(targetsTable)
    .where(eq(targetsTable.month, month));

  if (!target) {
    res.json({ month, monthlyTarget: 30, weeklyTarget: 8 });
    return;
  }

  res.json(target);
});

router.put("/targets/:month", requireAuth, async (req, res): Promise<void> => {
  const { month } = req.params;
  if (!/^\d{4}-\d{2}$/.test(month)) {
    res.status(400).json({ error: "Invalid month format (YYYY-MM)" });
    return;
  }

  const parsed = UpdateTargetBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [existing] = await db
    .select()
    .from(targetsTable)
    .where(eq(targetsTable.month, month));

  if (existing) {
    const [updated] = await db
      .update(targetsTable)
      .set({
        ...(parsed.data.monthlyTarget != null ? { monthlyTarget: parsed.data.monthlyTarget } : {}),
        ...(parsed.data.weeklyTarget != null ? { weeklyTarget: parsed.data.weeklyTarget } : {}),
        updatedAt: new Date(),
      })
      .where(eq(targetsTable.month, month))
      .returning();
    res.json(updated);
  } else {
    const [created] = await db
      .insert(targetsTable)
      .values({
        month,
        monthlyTarget: parsed.data.monthlyTarget ?? 30,
        weeklyTarget: parsed.data.weeklyTarget ?? 8,
      })
      .returning();
    res.json(created);
  }
});

export default router;
