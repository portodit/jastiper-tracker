import { Router, type IRouter } from "express";
import { db, iphoneModelsTable, iphoneColorsTable, iphoneColorVariantsTable, suppliersTable, offlineStoresTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { isOfficer, stripMoney } from "../middleware/officer-scope";
import { z } from "zod";

const router: IRouter = Router();

const CreateIphoneModelSchema = z.object({
  series: z.string().min(1),
  variant: z.string().min(1),
  storage: z.string().min(1),
});

const UpdateIphoneModelSchema = z.object({
  series: z.string().min(1).optional(),
  variant: z.string().min(1).optional(),
  storage: z.string().min(1).optional(),
  projectedPrice: z.number().int().min(0).nullable().optional(),
});

const CreateSupplierSchema = z.object({
  name: z.string().min(1),
  location: z.string().min(1),
  country: z.string().min(1),
  notes: z.string().optional(),
});

const CreateOfflineStoreSchema = z.object({
  name: z.string().min(1),
  location: z.string().min(1),
  country: z.string().min(1),
  notes: z.string().optional(),
});

router.use(requireAuth);

// === iPhone Models ===
router.get("/iphone-models", async (req, res): Promise<void> => {
  try {
    const models = await db
      .select()
      .from(iphoneModelsTable)
      .orderBy(iphoneModelsTable.series, iphoneModelsTable.variant, iphoneModelsTable.storage);
    // Harga jual proyeksi dipakai menghitung proyeksi profit — disembunyikan dari officer.
    res.json({ models: isOfficer(res) ? models.map((m) => stripMoney(m)) : models });
  } catch (err) {
    req.log.error({ err }, "Failed to list iphone models");
    res.status(500).json({ error: "Failed to list models" });
  }
});

router.post("/iphone-models", async (req, res): Promise<void> => {
  try {
    const parsed = CreateIphoneModelSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const [model] = await db.insert(iphoneModelsTable).values(parsed.data).returning();
    res.status(201).json({ model });
  } catch (err) {
    req.log.error({ err }, "Failed to create iphone model");
    res.status(500).json({ error: "Failed to create model" });
  }
});

router.patch("/iphone-models/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const parsed = UpdateIphoneModelSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const [model] = await db
      .update(iphoneModelsTable)
      .set(parsed.data)
      .where(eq(iphoneModelsTable.id, id))
      .returning();
    if (!model) {
      res.status(404).json({ error: "Model not found" });
      return;
    }
    res.json({ model });
  } catch (err) {
    req.log.error({ err }, "Failed to update iphone model");
    res.status(500).json({ error: "Failed to update model" });
  }
});

router.delete("/iphone-models/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const [model] = await db.delete(iphoneModelsTable).where(eq(iphoneModelsTable.id, id)).returning();
    if (!model) {
      res.status(404).json({ error: "Model not found" });
      return;
    }
    res.json({ message: "Model deleted" });
  } catch (err) {
    req.log.error({ err }, "Failed to delete iphone model");
    res.status(500).json({ error: "Failed to delete model" });
  }
});

// === iPhone Color Variants (per-warna) ===
router.get("/iphone-color-variants", async (req, res): Promise<void> => {
  try {
    const variants = await db
      .select({
        id: iphoneColorVariantsTable.id,
        modelId: iphoneColorVariantsTable.modelId,
        colorId: iphoneColorVariantsTable.colorId,
        color: iphoneColorsTable.name,
        fullName: iphoneColorVariantsTable.fullName,
        series: iphoneModelsTable.series,
        variant: iphoneModelsTable.variant,
        storage: iphoneModelsTable.storage,
      })
      .from(iphoneColorVariantsTable)
      .leftJoin(iphoneModelsTable, eq(iphoneColorVariantsTable.modelId, iphoneModelsTable.id))
      .leftJoin(iphoneColorsTable, eq(iphoneColorVariantsTable.colorId, iphoneColorsTable.id))
      .orderBy(iphoneModelsTable.series, iphoneModelsTable.variant, iphoneModelsTable.storage);
    res.json({ variants });
  } catch (err) {
    req.log.error({ err }, "Failed to list iphone color variants");
    res.status(500).json({ error: "Failed to list variants" });
  }
});

// === Suppliers ===
router.get("/suppliers", async (req, res): Promise<void> => {
  try {
    const suppliers = await db
      .select()
      .from(suppliersTable)
      .orderBy(desc(suppliersTable.createdAt));
    res.json({ suppliers });
  } catch (err) {
    req.log.error({ err }, "Failed to list suppliers");
    res.status(500).json({ error: "Failed to list suppliers" });
  }
});

router.post("/suppliers", async (req, res): Promise<void> => {
  try {
    const parsed = CreateSupplierSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const [supplier] = await db.insert(suppliersTable).values(parsed.data).returning();
    res.status(201).json({ supplier });
  } catch (err) {
    req.log.error({ err }, "Failed to create supplier");
    res.status(500).json({ error: "Failed to create supplier" });
  }
});

router.patch("/suppliers/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const { name, location, country, notes } = req.body;
    const [supplier] = await db.update(suppliersTable)
      .set({ name, location, country, notes })
      .where(eq(suppliersTable.id, id))
      .returning();
    if (!supplier) {
      res.status(404).json({ error: "Supplier not found" });
      return;
    }
    res.json({ supplier });
  } catch (err) {
    req.log.error({ err }, "Failed to update supplier");
    res.status(500).json({ error: "Failed to update supplier" });
  }
});

router.delete("/suppliers/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const [supplier] = await db.delete(suppliersTable).where(eq(suppliersTable.id, id)).returning();
    if (!supplier) {
      res.status(404).json({ error: "Supplier not found" });
      return;
    }
    res.json({ message: "Supplier deleted" });
  } catch (err) {
    req.log.error({ err }, "Failed to delete supplier");
    res.status(500).json({ error: "Failed to delete supplier" });
  }
});

// === Offline Stores ===
router.get("/offline-stores", async (req, res): Promise<void> => {
  try {
    const stores = await db
      .select()
      .from(offlineStoresTable)
      .orderBy(desc(offlineStoresTable.createdAt));
    res.json({ stores });
  } catch (err) {
    req.log.error({ err }, "Failed to list offline stores");
    res.status(500).json({ error: "Failed to list stores" });
  }
});

router.post("/offline-stores", async (req, res): Promise<void> => {
  try {
    const parsed = CreateOfflineStoreSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const [store] = await db.insert(offlineStoresTable).values(parsed.data).returning();
    res.status(201).json({ store });
  } catch (err) {
    req.log.error({ err }, "Failed to create offline store");
    res.status(500).json({ error: "Failed to create store" });
  }
});

router.patch("/offline-stores/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const { name, location, country, notes } = req.body;
    const [store] = await db.update(offlineStoresTable)
      .set({ name, location, country, notes })
      .where(eq(offlineStoresTable.id, id))
      .returning();
    if (!store) {
      res.status(404).json({ error: "Store not found" });
      return;
    }
    res.json({ store });
  } catch (err) {
    req.log.error({ err }, "Failed to update offline store");
    res.status(500).json({ error: "Failed to update store" });
  }
});

router.delete("/offline-stores/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const [store] = await db.delete(offlineStoresTable).where(eq(offlineStoresTable.id, id)).returning();
    if (!store) {
      res.status(404).json({ error: "Store not found" });
      return;
    }
    res.json({ message: "Store deleted" });
  } catch (err) {
    req.log.error({ err }, "Failed to delete offline store");
    res.status(500).json({ error: "Failed to delete store" });
  }
});

export default router;
