import { Router, type IRouter } from "express";
import { db, invoicesTable, invoiceItemsTable, sellersTable, costItemsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { z } from "zod";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const router: Router = Router();

// Configure multer for file uploads
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.resolve(__dirname, "..", "..", "..", "uploads", "invoices");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `${uniqueSuffix}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only images are allowed"));
    }
  },
});

const CreateInvoiceSchema = z.object({
  profileId: z.number().optional(),
  batchId: z.number().optional(),
  sellerId: z.number().optional(),
  customerName: z.string().min(1),
  customerPhone: z.string().optional(),
  customerEmail: z.string().optional(),
  customerAddress: z.string().optional(),
  subtotal: z.number(),
  discountAmount: z.number().default(0),
  discountCode: z.string().optional(),
  shippingCost: z.number().default(0),
  total: z.number(),
  amountPaid: z.number(),
  balanceDue: z.number(),
  paymentMethod: z.string().optional(),
  paymentReference: z.string().optional(),
  paymentStatus: z.string().default("lunas"),
  channel: z.string().default("pos"),
  notes: z.string().optional(),
  invoiceDate: z.string().optional(),
  dueDate: z.string().optional(),
  items: z.array(z.object({
    unitId: z.number().optional(),
    saleId: z.number().optional(),
    itemName: z.string(),
    imei: z.string().optional(),
    color: z.string().optional(),
    storage: z.string().optional(),
    quantity: z.number().default(1),
    unitPrice: z.number(),
    isAccessory: z.boolean().default(false),
  })),
});

router.use(requireAuth);

// Generate invoice number
function generateInvoiceNumber() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const random = String(Math.floor(Math.random() * 10000)).padStart(4, "0");
  return `BKI-${year}${month}${day}-${random}`;
}

// GET /api/invoices - List all invoices
router.get("/", async (req, res): Promise<void> => {
  try {
    const { profileId, batchId, status } = req.query;

    let query = db.select().from(invoicesTable).orderBy(desc(invoicesTable.createdAt));

    const allInvoices = await query;

    // Filter in memory for now (can optimize with where clauses later)
    let filtered = allInvoices;
    if (profileId) filtered = filtered.filter(i => i.profileId === parseInt(profileId as string));
    if (batchId) filtered = filtered.filter(i => i.batchId === parseInt(batchId as string));
    if (status) filtered = filtered.filter(i => i.paymentStatus === status);

    // Get items for each invoice
    const invoicesWithItems = await Promise.all(
      filtered.map(async (inv) => {
        const items = await db
          .select()
          .from(invoiceItemsTable)
          .where(eq(invoiceItemsTable.invoiceId, inv.id));
        return { ...inv, items };
      })
    );

    res.json({ invoices: invoicesWithItems });
  } catch (err) {
    req.log.error({ err }, "Failed to list invoices");
    res.status(500).json({ error: "Failed to list invoices" });
  }
});

// GET /api/invoices/customers - daftar nama pelanggan yang sudah tersimpan
// dari invoice sebelumnya, supaya form invoice bisaoffer nama lama.
router.get("/customers", async (req, res): Promise<void> => {
  try {
    const rows = await db
      .select({
        name: invoicesTable.customerName,
        phone: invoicesTable.customerPhone,
        address: invoicesTable.customerAddress,
        invoiceDate: invoicesTable.invoiceDate,
        createdAt: invoicesTable.createdAt,
      })
      .from(invoicesTable);

    const map = new Map<
      string,
      { name: string; phone: string | null; address: string | null; count: number; lastUsed: string }
    >();

    for (const row of rows) {
      const name = (row.name || "").trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const lastUsed = String(row.invoiceDate || row.createdAt || "");
      const prev = map.get(key);
      if (!prev) {
        map.set(key, { name, phone: row.phone, address: row.address, count: 1, lastUsed });
        continue;
      }
      prev.count += 1;
      // Kontak diambil dari pemakaian terakhir.
      if (lastUsed >= prev.lastUsed) {
        prev.lastUsed = lastUsed;
        if (row.phone) prev.phone = row.phone;
        if (row.address) prev.address = row.address;
      }
    }

    const customers = [...map.values()].sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name),
    );
    res.json({ customers });
  } catch (err) {
    req.log.error({ err }, "Failed to list invoice customers");
    res.status(500).json({ error: "Failed to list invoice customers" });
  }
});

// GET /api/invoices/:id - Get single invoice with items
router.get("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const [invoice] = await db.select().from(invoicesTable).where(eq(invoicesTable.id, id));
    if (!invoice) {
      res.status(404).json({ error: "Invoice not found" });
      return;
    }
    const items = await db.select().from(invoiceItemsTable).where(eq(invoiceItemsTable.invoiceId, id));
    res.json({ invoice: { ...invoice, items } });
  } catch (err) {
    req.log.error({ err }, "Failed to get invoice");
    res.status(500).json({ error: "Failed to get invoice" });
  }
});

// POST /api/invoices - Create invoice
router.post("/", async (req, res): Promise<void> => {
  try {
    const parsed = CreateInvoiceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message, details: parsed.error.errors });
      return;
    }

    const invoiceNumber = generateInvoiceNumber();
    const invoiceDate = parsed.data.invoiceDate || new Date().toISOString().split("T")[0];
    // Kolom paidAt bertipe timestamp, jadi harus lewat Date (bukan string ISO).
    const paidAt = parsed.data.paymentStatus === "lunas" ? new Date() : null;

    const [invoice] = await db
      .insert(invoicesTable)
      .values({
        invoiceNumber,
        profileId: parsed.data.profileId,
        batchId: parsed.data.batchId,
        sellerId: parsed.data.sellerId,
        customerName: parsed.data.customerName,
        customerPhone: parsed.data.customerPhone,
        customerEmail: parsed.data.customerEmail,
        customerAddress: parsed.data.customerAddress,
        subtotal: parsed.data.subtotal,
        discountAmount: parsed.data.discountAmount,
        discountCode: parsed.data.discountCode,
        shippingCost: parsed.data.shippingCost,
        total: parsed.data.total,
        amountPaid: parsed.data.amountPaid,
        balanceDue: parsed.data.balanceDue,
        paymentMethod: parsed.data.paymentMethod,
        paymentReference: parsed.data.paymentReference,
        paymentStatus: parsed.data.paymentStatus,
        channel: parsed.data.channel,
        notes: parsed.data.notes,
        invoiceDate,
        dueDate: parsed.data.dueDate,
        paidAt,
      })
      .returning();

    // Insert items
    const insertedItems = await Promise.all(
      parsed.data.items.map((item) =>
        db
          .insert(invoiceItemsTable)
          .values({
            invoiceId: invoice.id,
            unitId: item.unitId,
            saleId: item.saleId,
            itemName: item.itemName,
            imei: item.imei,
            color: item.color,
            storage: item.storage,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            isAccessory: item.isAccessory,
          })
          .returning()
      )
    );

    res.status(201).json({ invoice: { ...invoice, items: insertedItems } });
  } catch (err) {
    req.log.error({ err }, "Failed to create invoice");
    res.status(500).json({ error: "Failed to create invoice" });
  }
});

// PATCH /api/invoices/:id - Update invoice
router.patch("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const [existing] = await db.select().from(invoicesTable).where(eq(invoicesTable.id, id));
    if (!existing) {
      res.status(404).json({ error: "Invoice not found" });
      return;
    }

    const body = req.body;
    const [updated] = await db
      .update(invoicesTable)
      .set({
        customerName: body.customerName,
        customerPhone: body.customerPhone,
        customerEmail: body.customerEmail,
        customerAddress: body.customerAddress,
        subtotal: body.subtotal,
        discountAmount: body.discountAmount,
        shippingCost: body.shippingCost,
        total: body.total,
        amountPaid: body.amountPaid,
        balanceDue: body.balanceDue,
        paymentMethod: body.paymentMethod,
        paymentReference: body.paymentReference,
        paymentStatus: body.paymentStatus,
        notes: body.notes,
        paidAt: body.paymentStatus === "lunas" ? new Date() : null,
      })
      .where(eq(invoicesTable.id, id))
      .returning();

    res.json({ invoice: updated });
  } catch (err) {
    req.log.error({ err }, "Failed to update invoice");
    res.status(500).json({ error: "Failed to update invoice" });
  }
});

// DELETE /api/invoices/:id
router.delete("/:id", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id);
    const [deleted] = await db.delete(invoicesTable).where(eq(invoicesTable.id, id)).returning();
    if (!deleted) {
      res.status(404).json({ error: "Invoice not found" });
      return;
    }
    res.json({ message: "Invoice deleted" });
  } catch (err) {
    req.log.error({ err }, "Failed to delete invoice");
    res.status(500).json({ error: "Failed to delete invoice" });
  }
});

// POST /api/invoices/upload - Upload payment proof / documentation
router.post("/upload", upload.array("files", 5), async (req, res): Promise<void> => {
  try {
    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      res.status(400).json({ error: "No files uploaded" });
      return;
    }
    const urls = files.map((f) => `/uploads/invoices/${f.filename}`);
    res.json({ urls });
  } catch (err) {
    req.log.error({ err }, "Failed to upload files");
    res.status(500).json({ error: "Failed to upload files" });
  }
});

export default router;
