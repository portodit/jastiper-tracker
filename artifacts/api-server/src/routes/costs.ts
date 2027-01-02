import { Router, type IRouter } from "express";
import { db, costItemsTable, unitsTable, jastiperBatchesTable, jastiperCompanionsTable } from "@workspace/db";
import { eq, and, ne, desc } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { isOfficer } from "../middleware/officer-scope";
import { z } from "zod";

const router: IRouter = Router();

const CURRENCIES = ["IDR", "RMB", "JPY", "YEN", "RM", "SGD", "USD", "EUR", "THB", "VND", "KRW", "HKD", "TWD", "MYR"] as const;
type Currency = typeof CURRENCIES[number];

const COST_CATEGORIES = ["unit", "ongkir_cina", "ongkir_indo", "fee_jastip", "pajak", "servis", "dus"] as const;

const CreateCostSchema = z.object({
  batchId: z.number(),
  unitId: z.number().optional().nullable(),
  unitIds: z.array(z.number()).optional().nullable(),
  individuId: z.number().optional().nullable(),
  category: z.enum(COST_CATEGORIES),
  itemName: z.string().min(1),
  amount: z.number().default(0),
  quantity: z.number().default(1),
  paidAmount: z.number().default(0),
  isPaid: z.boolean().default(false),
  paidDate: z.string().optional().nullable(),
  imei: z.string().optional().nullable(),
  color: z.string().optional().nullable(),
  iphoneId: z.number().optional().nullable(),
  currency: z.enum(CURRENCIES).default("IDR"),
  exchangeRate: z.number().default(1),
  originalAmount: z.number().nullable().optional(),
  series: z.string().optional().nullable(),
  unitAmounts: z.record(z.string(), z.number()).optional().nullable(),
  storeSource: z.string().optional().nullable(),
  country: z.string().optional().nullable(),
  note: z.string().optional().nullable(),
  companionId: z.number().optional().nullable(),
});

const UpdateCostSchema = CreateCostSchema.partial().omit({ batchId: true }).extend({
  imei: z.string().optional().nullable(),
  color: z.string().optional().nullable(),
  iphoneId: z.number().optional().nullable(),
});

// Kolom uang di cost_items bertipe integer (rupiah penuh), tapi hasil konversi kurs
// bisa pecahan (mis. 980 RM x 4533.497537). Bulatkan di boundary API supaya form web
// dan Telegram bot sama-sama bisa menyimpan.
function roundMoney<T extends { amount?: number | null; paidAmount?: number | null; originalAmount?: number | null }>(data: T): T {
  const out: Record<string, unknown> = { ...data };
  if (typeof out.amount === "number") out.amount = Math.round(out.amount);
  if (typeof out.paidAmount === "number") out.paidAmount = Math.round(out.paidAmount);
  if (typeof out.originalAmount === "number") out.originalAmount = Math.round(out.originalAmount);
  return out as T;
}

router.use(requireAuth);

// Pemilik unit harus kawan milik jastiper pada batch yang sama
async function validateCompanion(batchId: number, companionId: number | null | undefined): Promise<string | null> {
  if (companionId == null) return null;
  const [companion] = await db.select().from(jastiperCompanionsTable).where(eq(jastiperCompanionsTable.id, companionId));
  if (!companion) return "Kawan tidak ditemukan";
  const [batch] = await db.select().from(jastiperBatchesTable).where(eq(jastiperBatchesTable.id, batchId));
  if (!batch) return "Batch tidak ditemukan";
  if (companion.profileId !== batch.profileId) return "Kawan bukan milik jastiper pada batch ini";
  return null;
}

// GET /api/costs - List costs by batch with unit join
router.get("/", async (req, res): Promise<void> => {
  try {
    const { batchId } = req.query;

    if (!batchId) {
      res.status(400).json({ error: "batchId is required" });
      return;
    }

    const costs = await db
      .select()
      .from(costItemsTable)
      .where(eq(costItemsTable.batchId, parseInt(batchId as string)));

    // Officer hanya boleh melihat item biaya unit, bukan "biaya lainnya".
    res.json({ costs: isOfficer(res) ? costs.filter((c) => c.category === "unit") : costs });
  } catch (err) {
    req.log.error({ err }, "Failed to list costs");
    res.status(500).json({ error: "Failed to list costs" });
  }
});

// GET /api/costs/sellable - unit yang bisa dijual invoice: semua item biaya
// kategori "unit" dari semua batch, lengkap dengan IMEI, warna, dan harga batch.
router.get("/sellable", async (req, res): Promise<void> => {
  try {
    const rows = await db
      .select({
        id: costItemsTable.id,
        batchId: costItemsTable.batchId,
        itemName: costItemsTable.itemName,
        amount: costItemsTable.amount,
        quantity: costItemsTable.quantity,
        imei: costItemsTable.imei,
        color: costItemsTable.color,
        batchName: jastiperBatchesTable.batchName,
        batchCode: jastiperBatchesTable.batchCode,
        departureDate: jastiperBatchesTable.departureDate,
      })
      .from(costItemsTable)
      .innerJoin(jastiperBatchesTable, eq(costItemsTable.batchId, jastiperBatchesTable.id))
      .where(eq(costItemsTable.category, "unit"))
      .orderBy(desc(jastiperBatchesTable.departureDate), desc(costItemsTable.id));

    res.json({ units: rows });
  } catch (err) {
    req.log.error({ err }, "Failed to list sellable units");
    res.status(500).json({ error: "Failed to list sellable units" });
  }
});

// POST /api/costs - Create cost item
router.post("/", async (req, res): Promise<void> => {
  try {
    const parsed = CreateCostSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const data = roundMoney(parsed.data);

    // Officer hanya boleh menambah item biaya unit ("pendataan unit").
    if (isOfficer(res) && data.category !== "unit") {
      res.status(403).json({ error: "Officer hanya dapat menambah biaya unit" });
      return;
    }

    const companionError = await validateCompanion(data.batchId, data.companionId);
    if (companionError) { res.status(400).json({ error: companionError }); return; }

    // Validate pajak unitIds overlap
    if (data.category === "pajak" && data.unitIds && data.unitIds.length > 0) {
      const existingPajak = await db
        .select({ unitIds: costItemsTable.unitIds })
        .from(costItemsTable)
        .where(and(
          eq(costItemsTable.batchId, data.batchId),
          eq(costItemsTable.category, "pajak")
        ));

      const allOccupied = new Set<number>();
      for (const p of existingPajak) {
        if (p.unitIds) {
          for (const uid of p.unitIds) {
            allOccupied.add(uid);
          }
        }
      }

      const conflicts = data.unitIds.filter(uid => allOccupied.has(uid));
      if (conflicts.length > 0) {
        res.status(409).json({
          error: "Unit sudah terkait item pajak lain",
          details: { conflictingUnitIds: conflicts },
        });
        return;
      }
    }

    const [cost] = await db
      .insert(costItemsTable)
      .values(data)
      .returning();

    res.status(201).json({ cost });
  } catch (err) {
    req.log.error({ err }, "Failed to create cost");
    res.status(500).json({ error: "Failed to create cost" });
  }
});

// PATCH /api/costs/:id - Update cost
router.patch("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const parsed = UpdateCostSchema.safeParse(req.body);

    if (!parsed.success) {
      req.log.warn({ err: parsed.error, body: req.body }, "Zod validation failed on PATCH");
      res.status(400).json({ error: parsed.error.message, details: parsed.error.errors });
      return;
    }

    // Get existing cost to know its batchId and category
    const [existing] = await db
      .select()
      .from(costItemsTable)
      .where(eq(costItemsTable.id, id));

    if (!existing) {
      res.status(404).json({ error: "Cost not found" });
      return;
    }

    // Officer hanya boleh mengubah item biaya unit.
    const nextCategory = parsed.data.category ?? existing.category;
    if (isOfficer(res) && (existing.category !== "unit" || nextCategory !== "unit")) {
      res.status(403).json({ error: "Officer hanya dapat mengubah biaya unit" });
      return;
    }

    // Validate pajak unitIds overlap (exclude self)
    if (parsed.data.category === "pajak" && parsed.data.unitIds && parsed.data.unitIds.length > 0) {
      const otherPajak = await db
        .select({ unitIds: costItemsTable.unitIds })
        .from(costItemsTable)
        .where(and(
          eq(costItemsTable.batchId, existing.batchId),
          eq(costItemsTable.category, "pajak"),
          ne(costItemsTable.id, id)
        ));

      const allOccupied = new Set<number>();
      for (const p of otherPajak) {
        if (p.unitIds) {
          for (const uid of p.unitIds) {
            allOccupied.add(uid);
          }
        }
      }

      const conflicts = parsed.data.unitIds.filter(uid => allOccupied.has(uid));
      if (conflicts.length > 0) {
        res.status(409).json({
          error: "Unit sudah terkait item pajak lain",
          details: { conflictingUnitIds: conflicts },
        });
        return;
      }
    }

    const updateData: Record<string, any> = roundMoney(parsed.data);

    const companionError = await validateCompanion(existing.batchId, parsed.data.companionId);
    if (companionError) { res.status(400).json({ error: companionError }); return; }

    if (parsed.data.isPaid && !parsed.data.paidDate) {
      updateData.paidDate = new Date().toISOString().split("T")[0];
    }

    const [cost] = await db
      .update(costItemsTable)
      .set(updateData)
      .where(eq(costItemsTable.id, id))
      .returning();

    res.json({ cost });
  } catch (err) {
    req.log.error({ err }, "Failed to update cost");
    res.status(500).json({ error: "Failed to update cost" });
  }
});

// DELETE /api/costs/:id - Delete cost
router.delete("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);

    const [cost] = await db
      .select()
      .from(costItemsTable)
      .where(eq(costItemsTable.id, id));

    if (!cost) {
      res.status(404).json({ error: "Cost not found" });
      return;
    }

    // Officer hanya boleh menghapus item biaya unit.
    if (isOfficer(res) && cost.category !== "unit") {
      res.status(403).json({ error: "Officer hanya dapat menghapus biaya unit" });
      return;
    }

    await db
      .delete(costItemsTable)
      .where(eq(costItemsTable.id, id));

    res.json({ message: "Cost deleted" });
  } catch (err) {
    req.log.error({ err }, "Failed to delete cost");
    res.status(500).json({ error: "Failed to delete cost" });
  }
});

export default router;
