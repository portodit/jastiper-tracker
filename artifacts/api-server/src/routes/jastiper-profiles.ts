import { Router, type IRouter } from "express";
import { db, jastiperProfilesTable, jastiperBatchesTable, costItemsTable, salesTable, batchCompanionsTable } from "@workspace/db";
import { eq, desc, and, inArray } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { isOfficer, stripMoney } from "../middleware/officer-scope";
import { buildProjectedPriceResolver } from "../lib/projected-price";
import { z } from "zod";

const router: IRouter = Router();

const CreateProfileSchema = z.object({
  name: z.string().min(1),
  whatsapp: z.string().nullish(),
  instagram: z.string().nullish(),
  threadsUsername: z.string().nullish(),
});

const UpdateProfileSchema = z.object({
  name: z.string().min(1).optional(),
  whatsapp: z.string().nullish(),
  instagram: z.string().nullish(),
  threadsUsername: z.string().nullish(),
});

// Generate next JST code
async function generateJstCode(): Promise<string> {
  const result = await db
    .select({ code: jastiperProfilesTable.jastiperCode })
    .from(jastiperProfilesTable);

  const numbers = result
    .map((r) => parseInt(r.code.split("-")[1]))
    .filter((n) => !isNaN(n));

  const maxNum = numbers.length > 0 ? Math.max(...numbers) : 0;
  const nextNum = maxNum + 1;
  return `JST-${String(nextNum).padStart(3, "0")}`;
}

// GET /api/jastiper-profiles/summary - List all profiles with batch and unit summary
router.get("/summary", requireAuth, async (req, res): Promise<void> => {
  try {
    // 1. Get all profiles
    const profiles = await db
      .select()
      .from(jastiperProfilesTable)
      .orderBy(desc(jastiperProfilesTable.createdAt));

    if (profiles.length === 0) {
      res.json({ summaries: [] });
      return;
    }

    const profileIds = profiles.map(p => p.id);

    // 2. Get all batches for these profiles
    const allBatches = await db
      .select()
      .from(jastiperBatchesTable)
      .where(inArray(jastiperBatchesTable.profileId, profileIds))
      .orderBy(desc(jastiperBatchesTable.createdAt));

    const batchIds = allBatches.map(b => b.id);

    // 3. Get all costs (unit inventory + shared costs) and all sales
    let allCosts: any[] = [];
    let allSales: any[] = [];

    // Companion yang ikut batch (pembawa unit, datanya bisa belum lengkap)
    const batchCompanions =
      batchIds.length > 0
        ? await db
            .select({
              batchId: batchCompanionsTable.batchId,
              companionId: batchCompanionsTable.companionId,
            })
            .from(batchCompanionsTable)
            .where(inArray(batchCompanionsTable.batchId, batchIds))
        : [];

    if (batchIds.length > 0) {
      allCosts = await db
        .select()
        .from(costItemsTable)
        .where(inArray(costItemsTable.batchId, batchIds));

      const unitIds = allCosts.filter(c => c.category === "unit").map(u => u.id);
      if (unitIds.length > 0) {
        allSales = await db
          .select()
          .from(salesTable)
          .where(inArray(salesTable.unitId, unitIds));
      }
    }

    const projectedResolver = await buildProjectedPriceResolver();
    const salesByUnit = new Map<number, any>();
    for (const sale of allSales) salesByUnit.set(sale.unitId, sale);

    // Helper: nominal total sebuah item biaya.
    // Hanya "unit" & "ongkir_cina" yang `amount` = per-unit (perkalian quantity);
    // kategori lain sudah menyimpan nominal total (lihat PANDUAN/BUG-FIX-biaya-lainnya-double.md).
    const effectiveTotal = (c: any) =>
      (c.category === "unit" || c.category === "ongkir_cina")
        ? Number(c.amount || 0) * Number(c.quantity || 1)
        : Number(c.amount || 0);

    // 4. Aggregate per batch lalu per profile
    const summaries = profiles.map(profile => {
      const jastiperBatches = allBatches.filter(b => b.profileId === profile.id);
      const jastiperBatchIds = new Set(jastiperBatches.map(b => b.id));

      const jastiperUnits = allCosts.filter(c => c.batchId != null && jastiperBatchIds.has(c.batchId) && c.category === "unit");
      const jastiperCosts = allCosts.filter(c => c.batchId != null && jastiperBatchIds.has(c.batchId));

      const batchesWithUnits = jastiperBatches.map(b => {
        const batchCosts = jastiperCosts.filter(c => c.batchId === b.id);
        const batchUnitItems = batchCosts.filter(c => c.category === "unit");

        const totalUnits = batchUnitItems.reduce((s, c) => s + Number(c.quantity || 1), 0);
        // Pax = jumlah orang yang membawa unit di batch ini.
        // Sumber: pemilik unit (jastiper bila companion_id kosong, selain itu
        // owning companion) + companion yang ikut batch.
        const paxOwners = new Set<number>();
        for (const unitItem of batchUnitItems) {
          paxOwners.add(Number(unitItem.companionId ?? 0));
        }
        for (const bc of batchCompanions) {
          if (bc.batchId === b.id) paxOwners.add(Number(bc.companionId));
        }
        // Kapasitas bawa: biasanya 1 pax membawa 2 unit. Kvota batch ikut
        // dipakai supaya batch yang unitnya belum ada (mis. masih DP fee)
        // tetap punya angka pax yang wajar — termasuk unit yang belum ada datanya.
        const unitCapacity = Math.max(Number(b.totalUnit || 0), totalUnits);
        const paxByCapacity = unitCapacity > 0 ? Math.ceil(unitCapacity / 2) : 0;
        const pax = Math.max(1, paxOwners.size, paxByCapacity);
        const totalModal = batchCosts.reduce((s, c) => s + effectiveTotal(c), 0);
        const totalPaid = batchCosts.reduce((s, c) => s + Number(c.paidAmount || 0), 0);
        const totalKekurangan = Math.max(0, totalModal - totalPaid);
        const totalModalLunas = batchCosts.filter(c => c.isPaid).reduce((s, c) => s + effectiveTotal(c), 0);

        // Omzet riil dari penjualan
        let totalOmzet = 0;
        let soldUnits = 0;
        for (const unitItem of batchUnitItems) {
          const sale = salesByUnit.get(unitItem.id);
          if (!sale) continue;
          soldUnits += Number(unitItem.quantity || 1);
          totalOmzet += Number(sale.sellingPrice || 0);
        }

        // Omzet proyeksi: harga jual proyeksi per unit yang belum/di jual
        let projectedRevenue = 0;
        let projectedUnits = 0;
        let unitsWithoutProjection = 0;
        for (const unitItem of batchUnitItems) {
          const qty = Number(unitItem.quantity || 1);
          const sale = salesByUnit.get(unitItem.id);
          if (sale) continue; // sudah dihitung di omzet riil
          const price = projectedResolver.priceOfItem(unitItem.itemName, unitItem.iphoneId ?? null);
          if (price == null) {
            unitsWithoutProjection += qty;
            continue;
          }
          projectedRevenue += price * qty;
          projectedUnits += qty;
        }

        const realizedProfit = totalOmzet - totalModal;
        // Batch tanpa unit item (cuma DP fee, unit belum ada) belum punya pendapatan
        // yang bisa dihitung, jadi profitnya 0 — bukan minus modal.
        const projectedProfit = totalUnits === 0 ? 0 : projectedRevenue - totalModal;

        return {
          ...b,
          pax,
          units: batchUnitItems,
          // Semua item biaya batch (ongkir, pajak, fee, dus, servis) supaya
          // client bisa menghitung modal per unit tanpa fetch detail batch.
          costs: batchCosts,
          finance: {
            totalUnits,
            soldUnits,
            unsoldUnits: totalUnits - soldUnits,
            totalModal,
            totalModalLunas,
            totalPaid,
            totalKekurangan,
            totalOmzet,
            projectedRevenue,
            projectedUnits,
            unitsWithoutProjection,
            realizedProfit,
            projectedProfit,
            // Profit dipakai di UI: riil kalau ada penjualan, else proyeksi.
            profit: soldUnits > 0 ? realizedProfit : projectedProfit,
            profitIsProjected: soldUnits === 0,
          },
        };
      });

      const soldUnitsCount = jastiperUnits.filter(u => salesByUnit.has(u.id)).length;

      const ongoingBatches = jastiperBatches.filter(b => b.status !== "selesai" && b.status !== "tutup");
      const totalExpectedUnits = ongoingBatches.reduce((acc, b) => acc + (b.totalUnit || 0), 0);
      const ongoingUnitsCount = Math.max(0, totalExpectedUnits - soldUnitsCount);

      // Units without purchase cost data — batches that declared totalUnit but have no "unit" cost items
      const unitsWithoutCost = jastiperBatches.reduce((acc, b) => {
        const batchUnits = jastiperUnits.filter(u => u.batchId === b.id);
        const missing = (b.totalUnit || 0) - batchUnits.length;
        return acc + Math.max(0, missing);
      }, 0);

      const profileSalesUnitIds = jastiperUnits.filter(u => salesByUnit.has(u.id)).map(u => u.id);
      const financeTotals = batchesWithUnits.reduce((acc, b) => ({
        totalUnits: acc.totalUnits + b.finance.totalUnits,
        totalModal: acc.totalModal + b.finance.totalModal,
        totalModalLunas: acc.totalModalLunas + b.finance.totalModalLunas,
        totalKekurangan: acc.totalKekurangan + b.finance.totalKekurangan,
        totalOmzet: acc.totalOmzet + b.finance.totalOmzet,
        projectedRevenue: acc.projectedRevenue + b.finance.projectedRevenue,
        profit: acc.profit + b.finance.profit,
        pax: acc.pax + b.pax,
      }), { totalUnits: 0, totalModal: 0, totalModalLunas: 0, totalKekurangan: 0, totalOmzet: 0, projectedRevenue: 0, profit: 0, pax: 0 });

      return {
        profile,
        batches: batchesWithUnits,
        salesUnitIds: profileSalesUnitIds,
        stats: {
          totalBatches: jastiperBatches.length,
          ongoingUnits: ongoingUnitsCount,
          soldUnits: soldUnitsCount,
          totalUnits: financeTotals.totalUnits,
          unitsWithoutCost,
          totalModal: financeTotals.totalModal,
          totalModalLunas: financeTotals.totalModalLunas,
          totalKekurangan: financeTotals.totalKekurangan,
          totalOmzet: financeTotals.totalOmzet,
          projectedRevenue: financeTotals.projectedRevenue,
          totalProfit: financeTotals.profit,
          totalPax: financeTotals.pax,
        }
      };
    });

    if (isOfficer(res)) {
      // Officer hanya butuh data unit: semua angka uang (modal, profit, kurang)
      // dibuang dari response supaya tidak bisa dilihat lewat API.
      res.json({
        summaries: summaries.map((s) => ({
          ...s,
          batches: (s.batches || []).map((b) => ({
            ...b,
            // Officer tidak boleh melihat rincian biaya batch.
            costs: [],
            finance: stripMoney(b.finance),
          })),
          stats: stripMoney(s.stats),
        })),
      });
      return;
    }

    res.json({ summaries });
  } catch (err) {
    console.error("[API ERROR] Jastiper summary failed:", err);
    req.log.error({ err }, "Failed to get jastiper summary");
    res.status(500).json({ error: "Failed to get jastiper summary", details: (err as Error).message });
  }
});

// GET /api/jastiper-profiles - List all profiles
router.get("/", requireAuth, async (req, res): Promise<void> => {
  try {
    const profiles = await db
      .select()
      .from(jastiperProfilesTable)
      .orderBy(desc(jastiperProfilesTable.createdAt));

    res.json({ profiles });
  } catch (err) {
    req.log.error({ err }, "Failed to list profiles");
    res.status(500).json({ error: "Failed to list profiles" });
  }
});

// POST /api/jastiper-profiles - Create profile
router.post("/", requireAuth, async (req, res): Promise<void> => {
  try {
    const parsed = CreateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const jastiperCode = await generateJstCode();

    const [profile] = await db
      .insert(jastiperProfilesTable)
      .values({
        jastiperCode,
        name: parsed.data.name,
        whatsapp: parsed.data.whatsapp ?? null,
        instagram: parsed.data.instagram ?? null,
        threadsUsername: parsed.data.threadsUsername ?? null,
      })
      .returning();

    res.status(201).json({ profile });
  } catch (err) {
    req.log.error({ err }, "Failed to create profile");
    res.status(500).json({ error: "Failed to create profile" });
  }
});

// GET /api/jastiper-profiles/:id - Get profile with all batches
router.get("/:id", requireAuth, async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);

    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const [profile] = await db
      .select()
      .from(jastiperProfilesTable)
      .where(eq(jastiperProfilesTable.id, id));

    if (!profile) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }

    const batches = await db
      .select()
      .from(jastiperBatchesTable)
      .where(eq(jastiperBatchesTable.profileId, id))
      .orderBy(desc(jastiperBatchesTable.createdAt));

    res.json({ profile, batches });
  } catch (err) {
    req.log.error({ err }, "Failed to get profile");
    res.status(500).json({ error: "Failed to get profile" });
  }
});

// PATCH /api/jastiper-profiles/:id - Update profile
router.patch("/:id", requireAuth, async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);

    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const parsed = UpdateProfileSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    const [profile] = await db
      .update(jastiperProfilesTable)
      .set(parsed.data)
      .where(eq(jastiperProfilesTable.id, id))
      .returning();

    if (!profile) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }

    res.json({ profile });
  } catch (err) {
    req.log.error({ err }, "Failed to update profile");
    res.status(500).json({ error: "Failed to update profile" });
  }
});

// DELETE /api/jastiper-profiles/:id - Delete profile with all associated data
router.delete("/:id", requireAuth, async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);

    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    // 1. Get all batches for this profile to find units/costs
    const batches = await db
      .select({ id: jastiperBatchesTable.id })
      .from(jastiperBatchesTable)
      .where(eq(jastiperBatchesTable.profileId, id));
    
    const batchIds = batches.map(b => b.id);

    if (batchIds.length > 0) {
      // 2. Find units (cost items) for these batches to delete sales
      const units = await db
        .select({ id: costItemsTable.id })
        .from(costItemsTable)
        .where(and(
          inArray(costItemsTable.batchId, batchIds),
          eq(costItemsTable.category, "unit")
        ));
      
      const unitIds = units.map(u => u.id);

      // 3. Delete Sales
      if (unitIds.length > 0) {
        await db.delete(salesTable).where(inArray(salesTable.unitId, unitIds));
      }

      // 4. Delete Cost Items
      await db.delete(costItemsTable).where(inArray(costItemsTable.batchId, batchIds));

      // 5. Delete Batches
      await db.delete(jastiperBatchesTable).where(eq(jastiperBatchesTable.profileId, id));
    }

    // 6. Delete Profile
    const [profile] = await db
      .delete(jastiperProfilesTable)
      .where(eq(jastiperProfilesTable.id, id))
      .returning();

    if (!profile) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }

    res.json({ message: "Profile and all associated data deleted" });
  } catch (err) {
    console.error("[API ERROR] Delete profile failed:", err);
    req.log.error({ err }, "Failed to delete profile");
    res.status(500).json({ error: "Failed to delete profile", details: (err as Error).message });
  }
});

export default router;
