import { Router, type IRouter } from "express";
import { db, salesTable, unitsTable, servisTable, costItemsTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { isOfficer, stripMoney } from "../middleware/officer-scope";
import { z } from "zod";

const router: IRouter = Router();

const CreateSaleSchema = z.object({
  costItemId: z.number().describe("ID dari cost item (unit)"),
  sellerId: z.number(),
  sellingPrice: z.number(),
  paidAmount: z.number().optional().default(0),
  paymentStatus: z.string().optional().default("lunas"),
  saleDate: z.string().optional(),
  itemName: z.string().optional().describe("Nama item untuk backup display"),
  imei: z.string().optional().describe("IMEI untuk backup display"),
});

router.use(requireAuth);

// GET /api/sales - List sales by batch or unit
router.get("/", async (req, res): Promise<void> => {
  try {
    const { batchId } = req.query;

    if (batchId) {
      // Get units for this batch
      const units = await db
        .select()
        .from(costItemsTable)
        .where(eq(costItemsTable.batchId, parseInt(batchId as string)));

      const unitIds = units.map((u) => u.id);

      if (unitIds.length === 0) {
        res.json({ sales: [] });
        return;
      }

      const sales = await db
        .select()
        .from(salesTable)
        .where(inArray(salesTable.unitId, unitIds));

      res.json({ sales: isOfficer(res) ? sales.map((s) => stripMoney(s)) : sales });
    } else {
      const sales = await db.select().from(salesTable);
      res.json({ sales: isOfficer(res) ? sales.map((s) => stripMoney(s)) : sales });
    }
  } catch (err) {
    req.log.error({ err }, "Failed to list sales");
    res.status(500).json({ error: "Failed to list sales" });
  }
});

// POST /api/sales - Create sale (auto-calculate profit)
router.post("/", async (req, res): Promise<void> => {
  try {
    const parsed = CreateSaleSchema.safeParse(req.body);
    if (!parsed.success) {
      req.log.error({ errors: parsed.error.errors, body: req.body }, "Validation failed for sale creation");
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    req.log.info({ costItemId: parsed.data.costItemId }, "Attempting to find cost item for sale");

    // Get cost item (unit) info
    const [costItem] = await db
      .select()
      .from(costItemsTable)
      .where(eq(costItemsTable.id, parsed.data.costItemId));

    if (!costItem) {
      req.log.warn({ costItemId: parsed.data.costItemId }, "Cost item not found for sale creation");
      res.status(404).json({ error: "Unit/Cost item not found" });
      return;
    }

    // Calculate profit = selling price - unit cost
    const profit = parsed.data.sellingPrice - costItem.amount;

    const [sale] = await db
      .insert(salesTable)
      .values({
        unitId: parsed.data.costItemId, // Store costItemId as unitId for compatibility
        buyerId: parsed.data.sellerId,
        sellingPrice: parsed.data.sellingPrice,
        paidAmount: parsed.data.paidAmount ?? (parsed.data.paymentStatus === "lunas" ? parsed.data.sellingPrice : 0),
        paymentStatus: parsed.data.paymentStatus ?? "lunas",
        profit,
        saleDate: parsed.data.saleDate,
      })
      .returning();

    res.status(201).json({
      sale: isOfficer(res) ? stripMoney(sale) : sale,
      itemName: costItem.itemName,
      imei: costItem.imei,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to create sale");
    res.status(500).json({ error: "Failed to create sale" });
  }
});

// PATCH /api/sales/:id - Update sale
router.patch("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const body = req.body;

    const [existingSale] = await db
      .select()
      .from(salesTable)
      .where(eq(salesTable.id, id));

    if (!existingSale) {
      res.status(404).json({ error: "Sale not found" });
      return;
    }

    // If selling price or unitId changed, recalculate profit
    let profit = existingSale.profit;
    const sellingPrice = body.sellingPrice ?? existingSale.sellingPrice;
    const unitId = body.unitId ?? existingSale.unitId;

    if (body.sellingPrice !== undefined || body.unitId !== undefined) {
      const [costItem] = await db
        .select()
        .from(costItemsTable)
        .where(eq(costItemsTable.id, unitId));
      
      if (costItem) {
        profit = sellingPrice - costItem.amount;
      }
    }

    const [updatedSale] = await db
      .update(salesTable)
      .set({
        buyerId: body.sellerId,
        sellingPrice: body.sellingPrice,
        paidAmount: body.paidAmount,
        paymentStatus: body.paymentStatus,
        profit,
        saleDate: body.saleDate,
      })
      .where(eq(salesTable.id, id))
      .returning();

    res.json({ sale: isOfficer(res) ? stripMoney(updatedSale) : updatedSale });
  } catch (err) {
    req.log.error({ err }, "Failed to update sale");
    res.status(500).json({ error: "Failed to update sale" });
  }
});

// DELETE /api/sales/:id - Delete sale
router.delete("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);

    const [sale] = await db
      .delete(salesTable)
      .where(eq(salesTable.id, id))
      .returning();

    if (!sale) {
      res.status(404).json({ error: "Sale not found" });
      return;
    }

    res.json({ message: "Sale deleted" });
  } catch (err) {
    req.log.error({ err }, "Failed to delete sale");
    res.status(500).json({ error: "Failed to delete sale" });
  }
});

export default router;
