import { Router, type IRouter } from "express";
import { eq, and, gte, lte } from "drizzle-orm";
import { db, jastipersTable, targetsTable } from "@workspace/db";
import {
  ListJastipersQueryParams,
  CreateJastiperBody,
  UpdateJastiperBody,
  GetMonthlyStatsQueryParams,
  GetWeeklyBreakdownQueryParams,
} from "@workspace/api-zod";
import { requireAuth } from "../middleware/auth";
import { format, parseISO } from "date-fns";

function toDateStr(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  if (typeof d === "string") return d;
  return format(d, "yyyy-MM-dd");
}

async function getTarget(month: string): Promise<{ monthlyTarget: number; weeklyTarget: number }> {
  const [t] = await db.select().from(targetsTable).where(eq(targetsTable.month, month));
  return t ?? { monthlyTarget: 30, weeklyTarget: 8 };
}

const router: IRouter = Router();

router.get("/jastipers", requireAuth, async (req, res): Promise<void> => {
  const query = ListJastipersQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: query.error.message }); return; }

  let conditions = [];
  if (query.data.month) {
    const [year, month] = query.data.month.split("-").map(Number);
    const start = format(new Date(year, month - 1, 1), "yyyy-MM-dd");
    const end = format(new Date(year, month, 0), "yyyy-MM-dd");
    conditions.push(gte(jastipersTable.departureDate, start));
    conditions.push(lte(jastipersTable.departureDate, end));
  } else if (query.data.year) {
    const start = format(new Date(query.data.year, 0, 1), "yyyy-MM-dd");
    const end = format(new Date(query.data.year, 11, 31), "yyyy-MM-dd");
    conditions.push(gte(jastipersTable.departureDate, start));
    conditions.push(lte(jastipersTable.departureDate, end));
  }

  const jastipers = await db
    .select()
    .from(jastipersTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(jastipersTable.departureDate);

  res.json(jastipers);
});

router.post("/jastipers", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateJastiperBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const [jastiper] = await db.insert(jastipersTable).values({
    name: parsed.data.name,
    destination: parsed.data.destination,
    departureDate: toDateStr(parsed.data.departureDate) ?? parsed.data.departureDate as unknown as string,
    purchaseDate: toDateStr(parsed.data.purchaseDate),
    shippingDate: toDateStr(parsed.data.shippingDate),
    returnDate: toDateStr(parsed.data.returnDate),
    trackingNumber: parsed.data.trackingNumber ?? null,
    notes: parsed.data.notes ?? null,
    status: parsed.data.status ?? "deal",
    iPhoneModel: parsed.data.iPhoneModel ?? null,
    iPhoneQuantity: parsed.data.iPhoneQuantity ?? 1,
  }).returning();

  res.status(201).json(jastiper);
});

// Stats routes MUST come before /:id
router.get("/jastipers/stats/monthly", requireAuth, async (req, res): Promise<void> => {
  const query = GetMonthlyStatsQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: query.error.message }); return; }

  const [year, month] = query.data.month.split("-").map(Number);
  const start = format(new Date(year, month - 1, 1), "yyyy-MM-dd");
  const end = format(new Date(year, month, 0), "yyyy-MM-dd");

  const [jastipers, targetData] = await Promise.all([
    db.select().from(jastipersTable).where(and(
      gte(jastipersTable.departureDate, start),
      lte(jastipersTable.departureDate, end)
    )),
    getTarget(query.data.month),
  ]);

  const { monthlyTarget, weeklyTarget } = targetData;
  const totalDeal = jastipers.length;
  const progressPercent = Math.min((totalDeal / monthlyTarget) * 100, 100);

  const weeklyCount: number[] = [0, 0, 0, 0, 0];
  jastipers.forEach((j) => {
    const d = parseISO(j.departureDate);
    const weekIndex = Math.min(Math.floor((d.getDate() - 1) / 7), 4);
    weeklyCount[weekIndex]++;
  });

  const statusBreakdown: Record<string, number> = {};
  jastipers.forEach((j) => {
    statusBreakdown[j.status] = (statusBreakdown[j.status] ?? 0) + 1;
  });

  res.json({
    month: query.data.month,
    totalDeal,
    target: monthlyTarget,
    weeklyTarget,
    progressPercent,
    weeklyCount,
    statusBreakdown,
  });
});

router.get("/jastipers/stats/weekly", requireAuth, async (req, res): Promise<void> => {
  const query = GetWeeklyBreakdownQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: query.error.message }); return; }

  const [year, month] = query.data.month.split("-").map(Number);
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0);

  const jastipers = await db
    .select()
    .from(jastipersTable)
    .where(and(
      gte(jastipersTable.departureDate, format(monthStart, "yyyy-MM-dd")),
      lte(jastipersTable.departureDate, format(monthEnd, "yyyy-MM-dd"))
    ))
    .orderBy(jastipersTable.departureDate);

  const slots = [];
  let weekNum = 1;
  let cursor = monthStart;

  while (cursor <= monthEnd) {
    const weekStart = cursor;
    const weekEnd = new Date(Math.min(
      new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 6).getTime(),
      monthEnd.getTime()
    ));
    const weekStartStr = format(weekStart, "yyyy-MM-dd");
    const weekEndStr = format(weekEnd, "yyyy-MM-dd");
    const weekJastipers = jastipers.filter(j => j.departureDate >= weekStartStr && j.departureDate <= weekEndStr);

    slots.push({
      weekNumber: weekNum,
      weekLabel: `Minggu ${weekNum}`,
      startDate: weekStartStr,
      endDate: weekEndStr,
      jastipers: weekJastipers,
      count: weekJastipers.length,
    });

    cursor = new Date(weekEnd.getFullYear(), weekEnd.getMonth(), weekEnd.getDate() + 1);
    weekNum++;
  }

  res.json(slots);
});

router.get("/jastipers/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const [jastiper] = await db.select().from(jastipersTable).where(eq(jastipersTable.id, id));
  if (!jastiper) { res.status(404).json({ error: "Jastiper not found" }); return; }
  res.json(jastiper);
});

router.patch("/jastipers/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const parsed = UpdateJastiperBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const updateData: Record<string, unknown> = {};
  const d = parsed.data;
  if (d.name != null) updateData.name = d.name;
  if (d.destination != null) updateData.destination = d.destination;
  if (d.departureDate != null) updateData.departureDate = d.departureDate;
  if ("purchaseDate" in d) updateData.purchaseDate = d.purchaseDate ?? null;
  if ("shippingDate" in d) updateData.shippingDate = d.shippingDate ?? null;
  if ("returnDate" in d) updateData.returnDate = d.returnDate ?? null;
  if ("trackingNumber" in d) updateData.trackingNumber = d.trackingNumber ?? null;
  if ("notes" in d) updateData.notes = d.notes ?? null;
  if (d.status != null) updateData.status = d.status;
  if ("iPhoneModel" in d) updateData.iPhoneModel = d.iPhoneModel ?? null;
  if ("iPhoneQuantity" in d && d.iPhoneQuantity != null) updateData.iPhoneQuantity = d.iPhoneQuantity;

  const [jastiper] = await db.update(jastipersTable).set(updateData).where(eq(jastipersTable.id, id)).returning();
  if (!jastiper) { res.status(404).json({ error: "Jastiper not found" }); return; }
  res.json(jastiper);
});

router.delete("/jastipers/:id", requireAuth, async (req, res): Promise<void> => {
  const id = parseInt(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id, 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const [jastiper] = await db.delete(jastipersTable).where(eq(jastipersTable.id, id)).returning();
  if (!jastiper) { res.status(404).json({ error: "Jastiper not found" }); return; }
  res.sendStatus(204);
});

export default router;
