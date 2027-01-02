import { Router, type IRouter } from "express";
import { db, jastiperBatchesTable, unitsTable, costItemsTable, servisTable, salesTable, sellersTable, jastiperProfilesTable, individuesTable, jastiperCompanionsTable, batchCompanionsTable } from "@workspace/db";
import { eq, and, gte, lte, desc, sql, inArray } from "drizzle-orm";
import { requireAuth, type AuthPayload } from "../middleware/auth";
import { isOfficer, stripMoney } from "../middleware/officer-scope";
import { ensureStore, type StoreType } from "../lib/master-stores";
import { renumberBatchCodes } from "../lib/batch-codes";
import { buildProjectedPriceResolver } from "../lib/projected-price";
import { computeBatchPax } from "../lib/pax";
import { z } from "zod";

const router: IRouter = Router();

const CreateBatchSchema = z.object({
  profileId: z.number(),
  batchName: z.string().min(1),
  batchOrder: z.number().default(1),
  country: z.string().optional(),
  city: z.string().optional(),
  storeName: z.string().nullish(),
  departureDate: z.string(),
  returnDate: z.string(),
  totalUnit: z.number().default(0),
  procurementMethod: z.string().optional(),
  sentHpSeller: z.string().nullish(),
  status: z.enum(["active", "deal", "berangkat", "beli", "kirim", "sampai", "selesai", "tutup"]).default("deal"),
  notes: z.string().optional(),
  closeReason: z.string().optional().nullable(),
  companionIds: z.array(z.number()).optional(),
});

const UpdateBatchSchema = z.object({
  batchName: z.string().min(1).optional(),
  batchOrder: z.number().optional(),
  country: z.string().optional(),
  city: z.string().optional(),
  storeName: z.string().nullish(),
  departureDate: z.string().optional(),
  returnDate: z.string().optional(),
  totalUnit: z.number().optional(),
  procurementMethod: z.string().optional(),
  sentHpSeller: z.string().nullish(),
  status: z.enum(["active", "deal", "berangkat", "beli", "kirim", "sampai", "selesai", "tutup"]).optional(),
  notes: z.string().optional(),
  closeReason: z.string().optional().nullable(),
  optionalEvents: z.array(z.object({
    type: z.string(),
    date: z.string(),
    notes: z.string().optional(),
    isCompleted: z.boolean().optional(),
    companionId: z.number().nullable().optional(),
    travelerName: z.string().optional(),
    hpDeadline: z.string().optional(),
    isDeparted: z.boolean().optional(),
  })).optional(),
  companionIds: z.array(z.number()).optional(),
});

function calculateDays(departure: string, returnDate: string): number {
  const d1 = new Date(departure);
  const d2 = new Date(returnDate);
  const diff = Math.abs(d2.getTime() - d1.getTime());
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

// Simpan nama store/seller yang dipakai batch ke master data supaya bisa
// dipakai ulang sebagai pilihan di form dan tidak ada nilai duplikat.
async function syncMasterStores(
  storeName: string | undefined,
  sentHpSeller: string | undefined,
  country: string | undefined,
) {
  const entries: Array<{ name: string; type: StoreType }> = [];

  for (const part of (storeName || "").split("&")) {
    const match = part.match(/^(.*?)\s*\((Offline|Online)\)\s*$/);
    if (!match) continue;
    const name = match[1].trim();
    if (!name) continue;
    entries.push({ name, type: match[2].toLowerCase() === "offline" ? "offline" : "online" });
  }

  // Satu batch boleh punya beberapa pengirim, dipisahkan " & ".
  for (const part of (sentHpSeller || "").split("&")) {
    const name = part.trim();
    if (!name) continue;
    entries.push({ name, type: "sent_hp" });
  }

  for (const entry of entries) {
    try {
      await ensureStore(entry.name, entry.type, country ?? null);
    } catch (err) {
      console.error("[API] Failed to sync master store:", entry.name, err);
    }
  }
}

router.use(requireAuth);

// Email akun yang sedang login — dipakai sebagai tag "dibuat oleh" / "diupdate oleh".
function actorEmail(req: { user?: AuthPayload }): string | null {
  return req.user?.email ?? null;
}

// Kawan jastiper yang ikut di batch ini. Cuma boleh pakai companion milik
// jastiper yang sama — data kawan tidak boleh bocor ke batch jastiper lain.
async function syncBatchCompanions(batchId: number, profileId: number, companionIds: number[]): Promise<void> {
  const ids = [...new Set(companionIds)];
  if (ids.length > 0) {
    const valid = await db
      .select({ id: jastiperCompanionsTable.id })
      .from(jastiperCompanionsTable)
      .where(and(
        eq(jastiperCompanionsTable.profileId, profileId),
        inArray(jastiperCompanionsTable.id, ids),
      ));
    if (valid.length !== ids.length) {
      const found = new Set(valid.map(c => c.id));
      const invalid = ids.filter(id => !found.has(id));
      throw new Error(`Kawan tidak terdaftar pada jastiper ini: ${invalid.join(", ")}`);
    }
  }
  await db.delete(batchCompanionsTable).where(eq(batchCompanionsTable.batchId, batchId));
  if (ids.length > 0) {
    await db.insert(batchCompanionsTable).values(ids.map(companionId => ({ batchId, companionId })));
  }
}

router.get("/", async (req, res): Promise<void> => {
  try {
    const { profileId, month, year } = req.query;
    let conditions = [];
    if (profileId) conditions.push(eq(jastiperBatchesTable.profileId, parseInt(profileId as string)));
    if (month) {
      const [y, m] = (month as string).split("-");
      const startDate = `${y}-${m}-01`;
      const endDate = `${y}-${m}-31`;
      conditions.push(gte(jastiperBatchesTable.departureDate, startDate));
      conditions.push(lte(jastiperBatchesTable.departureDate, endDate));
    }
    if (year) {
      const startDate = `${year}-01-01`;
      const endDate = `${year}-12-31`;
      conditions.push(gte(jastiperBatchesTable.departureDate, startDate));
      conditions.push(lte(jastiperBatchesTable.departureDate, endDate));
    }
    const batches = await db.select().from(jastiperBatchesTable).where(conditions.length > 0 ? and(...conditions) : undefined).orderBy(desc(jastiperBatchesTable.departureDate));
    const batchIds = batches.map(b => b.id);
    const unitCounts = batchIds.length > 0 ? await db.select({ batchId: costItemsTable.batchId, count: sql<number>`sum(quantity)` }).from(costItemsTable).where(and(inArray(costItemsTable.batchId, batchIds), eq(costItemsTable.category, 'unit'))).groupBy(costItemsTable.batchId) : [];
    const unitCountMap = new Map(unitCounts.map(u => [u.batchId, Number(u.count)]));

    // Pax per batch (jumlah orang yang membawa unit) — dipakai dashboard
    // untuk menghitung total pax pada bulan/minggu yang sedang dilihat.
    const unitItems = batchIds.length > 0
      ? await db.select({ batchId: costItemsTable.batchId, companionId: costItemsTable.companionId, quantity: costItemsTable.quantity })
          .from(costItemsTable)
          .where(and(inArray(costItemsTable.batchId, batchIds), eq(costItemsTable.category, 'unit')))
      : [];
    const companions = batchIds.length > 0
      ? await db.select({ batchId: batchCompanionsTable.batchId, companionId: batchCompanionsTable.companionId })
          .from(batchCompanionsTable)
          .where(inArray(batchCompanionsTable.batchId, batchIds))
      : [];
    const paxMap = new Map<number, number>();
    for (const b of batches) {
      paxMap.set(b.id, computeBatchPax({
        totalUnit: b.totalUnit,
        unitItems: unitItems.filter(u => u.batchId === b.id),
        companionIds: companions.filter(c => c.batchId === b.id).map(c => c.companionId),
      }));
    }

    res.json({ batches: batches.map(b => ({ ...b, unitCount: unitCountMap.get(b.id) ?? 0, pax: paxMap.get(b.id) ?? 1 })) });
  } catch (err) { res.status(500).json({ error: "Failed to list batches" }); }
});

router.post("/", async (req, res): Promise<void> => {
  try {
    const parsed = CreateBatchSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

    const [profile] = await db.select().from(jastiperProfilesTable).where(eq(jastiperProfilesTable.id, parsed.data.profileId));
    if (!profile) { res.status(400).json({ error: "Profile not found" }); return; }

    // Check for duplicate: same jastiper + same departure + same return date
    const existingDuplicate = await db
      .select({ id: jastiperBatchesTable.id, batchCode: jastiperBatchesTable.batchCode })
      .from(jastiperBatchesTable)
      .where(and(
        eq(jastiperBatchesTable.profileId, parsed.data.profileId),
        eq(jastiperBatchesTable.departureDate, parsed.data.departureDate),
        eq(jastiperBatchesTable.returnDate, parsed.data.returnDate),
      ));
    if (existingDuplicate.length > 0) {
      res.status(409).json({
        error: "DUPLICATE_BATCH",
        message: `Batch dengan tanggal berangkat dan pulang yang sama sudah ada untuk jastiper ini.`,
        existingBatch: existingDuplicate[0].batchCode,
      });
      return;
    }

    // Kode batch & urutannya dihitung ulang setelah simpan supaya selalu ikut urutan waktu
    const { sentHpSeller, companionIds, ...batchData } = parsed.data;
    const [batch] = await db.insert(jastiperBatchesTable).values({
      ...batchData,
      createdBy: actorEmail(req),
      updatedBy: null,
      totalDays: calculateDays(parsed.data.departureDate, parsed.data.returnDate),
      batchOrder: 1,
      optionalEvents: [
        { type: "berangkat", date: parsed.data.departureDate, isCompleted: false },
        { type: "kepulangan", date: parsed.data.returnDate, isCompleted: false },
      ],
    }).returning();

    if (companionIds && companionIds.length > 0) {
      try {
        await syncBatchCompanions(batch.id, parsed.data.profileId, companionIds);
      } catch (err: any) {
        res.status(400).json({ error: err.message }); return;
      }
    }

    await renumberBatchCodes();

    const [saved] = await db.select().from(jastiperBatchesTable).where(eq(jastiperBatchesTable.id, batch.id));

    await syncMasterStores(parsed.data.storeName, sentHpSeller, parsed.data.country);

    res.status(201).json({ batch: saved ?? batch });
  } catch (err) { res.status(500).json({ error: "Failed to create batch" }); }
});

router.get("/:id", async (req, res): Promise<void> => {
  try {
    // Interpret :id as DB id (integer)
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid batch ID" }); return; }
    const [batchWithProfile] = await db.select({ batch: jastiperBatchesTable, profile: jastiperProfilesTable }).from(jastiperBatchesTable).leftJoin(jastiperProfilesTable, eq(jastiperBatchesTable.profileId, jastiperProfilesTable.id)).where(eq(jastiperBatchesTable.id, id));
    if (!batchWithProfile) { res.status(404).json({ error: "Batch not found" }); return; }
    const { batch, profile } = batchWithProfile;

    // Fetch units
    const units = await db.select().from(unitsTable).where(eq(unitsTable.batchId, id));
    const unitIds = units.map((u) => u.id);

    // Fetch costs with unit join for IMEI/model lookup
    const rawCosts = await db
      .select({
        cost: costItemsTable,
      })
      .from(costItemsTable)
      .where(eq(costItemsTable.batchId, id));

    // Map costs to include unit info + normalize snake_case to camelCase
    const costs = rawCosts.map(rc => {
      const cost = rc.cost as any;
      // Normalize snake_case DB columns to camelCase for frontend
      const normalized = {
        ...cost,
        storeSource: cost.storeSource ?? null,
      };
      // Find linked unit
      let unitImei: string | null = cost.imei || null;
      let unitModel: string | null = null;
      let unitSeries: string | null = null;

      if (cost.unitId) {
        const linkedUnit = units.find(u => u.id === cost.unitId);
        if (linkedUnit) {
          unitImei = linkedUnit.imei || null;
          unitModel = linkedUnit.model || null;
          // Extract series from model (e.g. "iPhone 13 Basic 128gb Pink" -> "iPhone 13")
          if (linkedUnit.model) {
            const match = linkedUnit.model.match(/iPhone\s+\d+/i);
            unitSeries = match ? match[0] : linkedUnit.model;
          }
        }
      }

      return {
        ...normalized,
        unitImei,
        unitModel,
        unitSeries,
      };
    });

    // Fetch servis for all units
    const allServis = unitIds.length > 0 ? await db.select().from(servisTable).where(inArray(servisTable.unitId, unitIds)) : [];
    const unitsWithServis = units.map((unit) => ({ ...unit, servis: allServis.filter((s) => s.unitId === unit.id) }));

    // Fetch sales
    const costItemIds = costs.map(c => c.id);
    const sales = costItemIds.length > 0 ? await db.select().from(salesTable).where(inArray(salesTable.unitId, costItemIds)) : [];
    const sellerIds = sales.map((s) => s.sellerId);
    const sellersList = sellerIds.length > 0 ? await db.select().from(sellersTable).where(inArray(sellersTable.id, sellerIds)) : [];
    const salesWithSeller = sales.map((sale) => ({ ...sale, seller: sellersList.find((s) => s.id === sale.sellerId), unit: costs.find((c) => c.id === sale.unitId) }));

    // Count unit items
    const unitItems = costs.filter(c => c.category === "unit");
    const unitCount = unitItems.reduce((sum, c) => sum + (Number(c.quantity) || 1), 0);

    // Count units with IMEI
    const unitsWithImei = units.filter(u => u.imei);

    // Calculate shared costs totals
    const ongkirCinaItems = costs.filter(c => c.category === "ongkir_cina");
    const ongkirIndoItems = costs.filter(c => c.category === "ongkir_indo");
    const feeJastipItems = costs.filter(c => c.category === "fee_jastip");
    const pajakItems = costs.filter(c => c.category === "pajak");
    const servisItems = costs.filter(c => c.category === "servis");
    const dusItems = costs.filter(c => c.category === "dus");

    const totalOngkirCina = ongkirCinaItems.reduce((s, c) => s + Number(c.amount) * Number(c.quantity), 0);
    // fee_jastip, ongkir_indo, dus, pajak: amount already = total (not per-unit), quantity = unit count
    const totalOngkirIndo = ongkirIndoItems.reduce((s, c) => s + Number(c.amount), 0);
    const totalFeeJastip = feeJastipItems.reduce((s, c) => s + Number(c.amount), 0);
    const totalPajak = pajakItems.reduce((s, c) => s + Number(c.amount), 0);
    const totalServis = servisItems.reduce((s, c) => s + Number(c.amount), 0);
    const totalDus = dusItems.reduce((s, c) => s + Number(c.amount), 0);

    // Unit cost (only unit category, already in IDR)
    const totalUnitCost = unitItems.reduce((s, c) => s + Number(c.amount) * Number(c.quantity), 0);

    // Total modal = all costs in IDR.
    // Hanya "unit" & "ongkir_cina" yang `amount` = per-unit (perkalian quantity);
    // kategori lain sudah menyimpan nominal total (PANDUAN/BUG-FIX-biaya-lainnya-double.md).
    const effectiveTotal = (c: typeof costs[number]) =>
      (c.category === "unit" || c.category === "ongkir_cina")
        ? Number(c.amount) * Number(c.quantity)
        : Number(c.amount);
    const totalModal = costs.reduce((s, c) => s + effectiveTotal(c), 0);
    // "Sudah dibayar" = jumlah yang benar-benar sudah dibayar (termasuk DP),
    // bukan nominal penuh item yang flag lunas. Item DP fee 8jt sudah dibayar
    // 8jt walau belum lunas.
    const effectivePaid = (c: typeof costs[number]) => {
      const paid = (c.category === "unit" || c.category === "ongkir_cina")
        ? Number(c.paidAmount || 0) * Number(c.quantity || 1)
        : Number(c.paidAmount || 0);
      return Math.min(paid, effectiveTotal(c));
    };
    const totalPaidAmount = costs.reduce((s, c) => s + effectivePaid(c), 0);
    const totalModalLunas = totalPaidAmount;

    const totalOmzet = sales.reduce((sum, s) => sum + Number(s.sellingPrice || 0), 0);

    // Omzet proyeksi dari harga jual proyeksi model (unit yang belum terjual)
    const projectedResolver = await buildProjectedPriceResolver();
    const soldUnitIds = new Set(sales.map(s => s.unitId));
    let projectedRevenue = 0;
    for (const unitItem of unitItems) {
      if (soldUnitIds.has(unitItem.id)) continue;
      const price = projectedResolver.priceOfItem(unitItem.itemName, unitItem.iphoneId ?? null);
      if (price == null) continue;
      projectedRevenue += price * (Number(unitItem.quantity) || 1);
    }

    const realizedProfit = totalOmzet - totalModal;
    // Batch tanpa unit item (cuma DP fee, unit belum ada) belum punya pendapatan
    // yang bisa dihitung, jadi profitnya 0 — bukan minus modal.
    const projectedProfit = unitCount === 0 ? 0 : projectedRevenue - totalModal;
    const totalProfit = sales.length > 0 ? realizedProfit : projectedProfit;

    const summary = {
      totalModal,
      totalModalLunas,
      totalKekurangan: totalModal - totalPaidAmount,
      totalOmzet,
      totalProfit,
      projectedRevenue,
      realizedProfit,
      projectedProfit,
      profitIsProjected: sales.length === 0,
      totalUnits: unitCount,
      totalSold: sales.length,
      // Breakdown for UI
      totalOngkirCina,
      totalOngkirIndo,
      totalFeeJastip,
      totalPajak,
      totalServis,
      totalDus,
      unitCount,
    };

    const individues = await db.select().from(individuesTable).where(eq(individuesTable.batchId, id));

    // Kawan yang ikut di batch ini + kawan yang masih dirujuk unit
    const companionRows = await db
      .select({ id: jastiperCompanionsTable.id, name: jastiperCompanionsTable.name })
      .from(batchCompanionsTable)
      .innerJoin(jastiperCompanionsTable, eq(batchCompanionsTable.companionId, jastiperCompanionsTable.id))
      .where(eq(batchCompanionsTable.batchId, id));

    const referencedIds = [...new Set(costs.map(c => (c as any).companionId).filter((v): v is number => typeof v === "number"))];
    const missingIds = referencedIds.filter(cid => !companionRows.some(c => c.id === cid));
    const extraCompanions = missingIds.length > 0
      ? await db
          .select({ id: jastiperCompanionsTable.id, name: jastiperCompanionsTable.name })
          .from(jastiperCompanionsTable)
          .where(inArray(jastiperCompanionsTable.id, missingIds))
      : [];

    res.json({
      batch,
      profile,
      units: unitsWithServis,
      // Officer hanya boleh melihat item biaya kategori "unit" (pendataan unit);
      // "biaya lainnya" disembunyikan supaya total modal tidak bisa disusun ulang.
      costs: isOfficer(res) ? costs.filter((c) => c.category === "unit") : costs,
      sales: isOfficer(res) ? salesWithSeller.map((s) => stripMoney(s)) : salesWithSeller,
      summary: isOfficer(res) ? stripMoney(summary) : summary,
      individues,
      companions: [...companionRows, ...extraCompanions],
    });
  } catch (err) {
    console.error("[API ERROR] Get batch failed:", err);
    res.status(500).json({ error: "Failed to get batch" });
  }
});

router.patch("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    console.log("[PATCH /batches/:id] body:", JSON.stringify(req.body));
    const parsed = UpdateBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      console.error("[PATCH /batches/:id] validation error:", parsed.error.message, "body:", JSON.stringify(req.body));
      res.status(400).json({ error: parsed.error.message }); return;
    }
    const updateData: Record<string, unknown> = { ...parsed.data };
    delete updateData.sentHpSeller;
    delete updateData.companionIds;
    updateData.updatedBy = actorEmail(req);
    if (parsed.data.departureDate || parsed.data.returnDate) {
      const [existing] = await db.select().from(jastiperBatchesTable).where(eq(jastiperBatchesTable.id, id));
      if (existing) {
        const currentEvents = existing.optionalEvents || [];
        let updatedEvents = currentEvents.map(e => {
          if (e.type === "berangkat" && parsed.data.departureDate) {
            return { ...e, date: parsed.data.departureDate };
          }
          if (e.type === "kepulangan" && parsed.data.returnDate) {
            return { ...e, date: parsed.data.returnDate };
          }
          return e;
        });
        updateData.optionalEvents = updatedEvents;
      }
    }

    if (parsed.data.departureDate && parsed.data.returnDate) { updateData.totalDays = calculateDays(parsed.data.departureDate, parsed.data.returnDate); }

    // Hanya companionship yang berubah -> tidak ada kolom yang perlu di-update
    let batch: typeof jastiperBatchesTable.$inferSelect | undefined;
    if (Object.keys(updateData).length > 0) {
      [batch] = await db.update(jastiperBatchesTable).set(updateData).where(eq(jastiperBatchesTable.id, id)).returning();
    } else {
      [batch] = await db.select().from(jastiperBatchesTable).where(eq(jastiperBatchesTable.id, id));
    }
    if (!batch) { res.status(404).json({ error: "Batch not found" }); return; }

    // Tanggal/negara berubah -> nomor urut ikut berubah
    await renumberBatchCodes();
    const [saved] = await db.select().from(jastiperBatchesTable).where(eq(jastiperBatchesTable.id, id));

    await syncMasterStores(
      parsed.data.storeName !== undefined ? parsed.data.storeName : (batch.storeName ?? undefined),
      parsed.data.sentHpSeller ?? undefined,
      parsed.data.country ?? batch.country ?? undefined,
    );

    if (parsed.data.companionIds) {
      try {
        await syncBatchCompanions(id, batch.profileId, parsed.data.companionIds);
      } catch (err: any) {
        res.status(400).json({ error: err.message }); return;
      }
    }

    res.json({ batch: saved ?? batch });
  } catch (err) {
    console.error("[API ERROR] Update batch failed:", err);
    res.status(500).json({ error: "Failed to update batch" });
  }
});

router.delete("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);

    // Item biaya & penjualan ikut terhapus: kalau tidak, baris yatim (batch_id
    // menunjuk batch yang sudah tidak ada) tetap terhitung di agregat.
    const costItems = await db
      .select({ id: costItemsTable.id, category: costItemsTable.category })
      .from(costItemsTable)
      .where(eq(costItemsTable.batchId, id));
    const unitCostIds = costItems.filter(c => c.category === "unit").map(c => c.id);

    if (unitCostIds.length > 0) {
      await db.delete(salesTable).where(inArray(salesTable.unitId, unitCostIds));
      await db.delete(servisTable).where(inArray(servisTable.unitId, unitCostIds));
    }
    await db.delete(costItemsTable).where(eq(costItemsTable.batchId, id));
    await db.delete(batchCompanionsTable).where(eq(batchCompanionsTable.batchId, id));
    await db.delete(unitsTable).where(eq(unitsTable.batchId, id));

    const [batch] = await db.delete(jastiperBatchesTable).where(eq(jastiperBatchesTable.id, id)).returning();
    if (!batch) { res.status(404).json({ error: "Batch not found" }); return; }
    await renumberBatchCodes();
    res.json({ message: "Batch deleted" });
  } catch (err) { req.log.error({ err }, "Failed to delete batch"); res.status(500).json({ error: "Failed to delete batch" }); }
});

// POST /batches/renumber-codes - hitung ulang kode batch mengikuti urutan pembuatan
router.post("/renumber-codes", async (req, res): Promise<void> => {
  try {
    const changed = await renumberBatchCodes();
    res.json({ changed });
  } catch (err) { res.status(500).json({ error: "Failed to renumber batch codes" }); }
});

// GET /batches/by-sequence/:seq - find batch by sequence number (e.g. "006" -> seq 6)
router.get("/by-sequence/:seq", async (req, res): Promise<void> => {
  try {
    const seq = parseInt(req.params.seq, 10);
    if (isNaN(seq)) { res.status(400).json({ error: "Invalid sequence number" }); return; }
    const allBatches = await db.select().from(jastiperBatchesTable);
    // Find batch where batchCode ends with -{seq} (padded or not)
    const found = allBatches.find(b => {
      if (!b.batchCode) return false;
      const parts = b.batchCode.split("-");
      const batchSeq = parseInt(parts[parts.length - 1], 10);
      return batchSeq === seq;
    });
    if (!found) { res.status(404).json({ error: "Batch not found" }); return; }
    res.json({ id: found.id, batchCode: found.batchCode });
  } catch (err) { res.status(500).json({ error: "Failed to find batch" }); }
});

export default router;
