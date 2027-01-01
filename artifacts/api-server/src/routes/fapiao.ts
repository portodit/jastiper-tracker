import { Router, type IRouter } from "express";
import { z } from "zod";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { requireAuth } from "../middleware/auth";
import {
  generateFapiao,
  toChineseCapital,
  templateExists,
  TEMPLATE_PATH,
} from "../lib/fapiao-china";

const router: IRouter = Router();

const Body = z.object({
  invoiceNo: z.string().min(1).max(60),
  date: z.string().min(1).max(20),
  buyerName: z.string().min(1).max(120),
  spec: z.string().min(1).max(200),
  unitPriceCny: z.coerce.number().min(0).max(100000000),
  imei: z.string().max(60).optional().nullable(),
  remark: z.string().max(300).optional().nullable(),
});

/** Unggah template .docx disimpan di folder uploads (tidak masuk repository). */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok =
      file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      file.originalname.toLowerCase().endsWith(".docx");
    cb(null, ok);
  },
});

/** Status template: sudah terpasang atau belum. */
router.get("/fapiao/china/template", requireAuth, (_req, res) => {
  const installed = templateExists();
  const stat = installed ? fs.statSync(TEMPLATE_PATH) : null;
  res.json({
    installed,
    updatedAt: stat ? stat.mtime.toISOString() : null,
    size: stat ? stat.size : null,
  });
});

/** Ganti template invoice china. */
router.post("/fapiao/china/template", requireAuth, upload.single("file"), (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: "File .docx belum dipilih" });
    return;
  }
  try {
    fs.mkdirSync(path.dirname(TEMPLATE_PATH), { recursive: true });
    fs.writeFileSync(TEMPLATE_PATH, file.buffer, { mode: 0o600 });
    res.json({ installed: true, updatedAt: new Date().toISOString(), size: file.size });
  } catch (err) {
    req.log.error({ err }, "Gagal menyimpan template invoice china");
    res.status(500).json({ error: "Gagal menyimpan template" });
  }
});

/** Pratinjau nominal + tulisan besarnya, untuk dicek sebelum diunduh. */
router.post("/fapiao/china/preview", requireAuth, (req, res) => {
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak lengkap" });
    return;
  }
  const harga = Math.round(parsed.data.unitPriceCny * 100) / 100;
  res.json({
    total: harga,
    totalChinese: toChineseCapital(harga),
  });
});

/** Unduh invoice china (.docx) dari template. */
router.post("/fapiao/china", requireAuth, (req, res) => {
  const parsed = Body.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak lengkap" });
    return;
  }

  try {
    const docx = generateFapiao(parsed.data);
    const namaFile = `fapiao-${parsed.data.invoiceNo.replace(/[^\w.-]+/g, "_")}.docx`;
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.setHeader("Content-Disposition", `attachment; filename="${namaFile}"`);
    res.send(docx);
  } catch (err) {
    req.log.error({ err }, "Gagal membuat invoice china");
    res.status(500).json({ error: (err as Error).message || "Gagal membuat invoice china" });
  }
});

export default router;
