import { Router, type IRouter } from "express";
import { db, costItemsTable, jastiperBatchesTable, jastiperProfilesTable, salesTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";

const router: IRouter = Router();

router.use(requireAuth);

// GET /api/sales-activity - Leaderboard by Jastiper Profile
router.get("/", async (req, res): Promise<void> => {
  try {
    const { year, month, channel } = req.query as Record<string, string>;

    // Determine date filter
    let periodStart: Date | null = null;
    let periodEnd: Date | null = null;

    if (month) {
      const [y, m] = month.split("-").map(Number);
      periodStart = new Date(y, m - 1, 1);
      periodEnd = new Date(y, m, 0);
    } else if (year) {
      const y = parseInt(year);
      periodStart = new Date(y, 0, 1);
      periodEnd = new Date(y, 11, 31);
    }

    // Get all profiles
    const profiles = await db.select().from(jastiperProfilesTable);

    const leaderboard = await Promise.all(
      profiles.map(async (profile) => {
        // Get all batches for this profile
        const profileBatches = await db
          .select()
          .from(jastiperBatchesTable)
          .where(eq(jastiperBatchesTable.profileId, profile.id));

        const batchIds = profileBatches.map((b) => b.id);

        if (batchIds.length === 0) {
          return {
            id: profile.id,
            name: profile.name,
            code: profile.jastiperCode,
            totalBatches: 0,
            lop: 0,
            totalSold: 0,
            totalUnits: 0,
            pipeline: 0,
            cr: 0,
          };
        }

        // Get all unit cost_items for these batches
        const costItems = await db
          .select()
          .from(costItemsTable)
          .where(inArray(costItemsTable.batchId, batchIds));

        const unitCostItems = costItems.filter((ci) => ci.category === "unit");
        const totalUnits = unitCostItems.length;

        // Get sold unit IDs
        const unitIds = unitCostItems.map((ci) => ci.id);
        const soldSales = unitIds.length > 0
          ? await db
              .select({ unitId: salesTable.unitId })
              .from(salesTable)
              .where(inArray(salesTable.unitId, unitIds))
          : [];

        const soldUnitIds = new Set(soldSales.map((s) => s.unitId));
        const totalSold = soldUnitIds.size;

        // Pipeline = unsold units total cost
        const unsoldItems = unitCostItems.filter((ci) => !soldUnitIds.has(ci.id));
        const pipeline = unsoldItems.reduce((sum, ci) => sum + Number(ci.amount), 0);

        // CR = sold / total units
        const cr = totalUnits > 0 ? (totalSold / totalUnits) * 100 : 0;

        // LOP = batches closed without selling all units
        const closedBatches = profileBatches.filter((b) =>
          ["selesai", "tutup"].includes(b.status ?? "")
        );
        const lop = closedBatches.length;

        return {
          id: profile.id,
          name: profile.name,
          code: profile.jastiperCode,
          totalBatches: profileBatches.length,
          lop,
          totalSold,
          totalUnits,
          pipeline,
          cr: Math.round(cr * 10) / 10,
        };
      })
    );

    // Sort by CR descending
    leaderboard.sort((a, b) => b.cr - a.cr);

    res.json({
      leaderboard,
      snapshot: month ? month : year ? year : new Date().getFullYear().toString(),
      filter: channel || "all",
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get sales activity");
    res.status(500).json({ error: "Failed to get sales activity" });
  }
});

export default router;
