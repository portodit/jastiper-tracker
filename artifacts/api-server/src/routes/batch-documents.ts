import { Router, type IRouter } from "express";
import { requireAuth } from "../middleware/auth";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { pool } from "@workspace/db";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Must match the static mount in app.ts (/uploads -> <projectRoot>/uploads), otherwise
// the file lands outside the served folder and the URL falls through to the SPA fallback.
const UPLOAD_DIR = path.resolve(__dirname, "..", "..", "..", "uploads", "documents");

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      "image/jpeg", "image/png", "image/gif", "image/webp", "image/heic", "image/heif",
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Hanya file gambar dan PDF yang diizinkan."));
    }
  },
});

const router: IRouter = Router();

router.use(requireAuth);

// GET /api/batches/:batchId/documents
router.get("/batches/:batchId/documents", async (req, res): Promise<void> => {
  try {
    const batchId = parseInt(req.params.batchId);
    if (isNaN(batchId)) { res.status(400).json({ error: "Invalid batch ID" }); return; }
    const result = await pool.query(
      `SELECT id, batch_id as "batchId", category, file_name as "fileName", file_type as "fileType", file_url as "fileUrl", file_size as "fileSize", created_at as "createdAt" FROM batch_documents WHERE batch_id = $1 ORDER BY created_at DESC`,
      [batchId]
    );
    res.json({ documents: result.rows });
  } catch (err: any) {
    req.log.error({ err }, "Failed to list documents");
    res.status(500).json({ error: "Failed to list documents" });
  }
});

// POST /api/batches/:batchId/documents
router.post("/batches/:batchId/documents", upload.array("files", 10), async (req, res): Promise<void> => {
  try {
    const batchId = parseInt(req.params.batchId);
    if (isNaN(batchId)) { res.status(400).json({ error: "Invalid batch ID" }); return; }
    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) { res.status(400).json({ error: "No files uploaded" }); return; }

    const category = req.body.category || "surat_pajak";
    req.log.info({ batchId, fileCount: files.length, category, body: req.body }, "Upload documents");

    const inserted = [];
    for (const file of files) {
      const fileUrl = `/uploads/documents/${file.filename}`;
      const result = await pool.query(
        `INSERT INTO batch_documents (batch_id, category, file_name, file_type, file_url, file_size)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, batch_id as "batchId", category, file_name as "fileName", file_type as "fileType", file_url as "fileUrl", file_size as "fileSize", created_at as "createdAt"`,
        [batchId, category, file.originalname, file.mimetype, fileUrl, file.size]
      );
      inserted.push(result.rows[0]);
    }
    res.status(201).json({ documents: inserted });
  } catch (err: any) {
    req.log.error({ err }, "Failed to upload documents");
    res.status(500).json({ error: "Failed to upload documents" });
  }
});

// DELETE /api/batches/:batchId/documents/:docId
router.delete("/batches/:batchId/documents/:docId", async (req, res): Promise<void> => {
  try {
    const docId = parseInt(req.params.docId);
    if (isNaN(docId)) { res.status(400).json({ error: "Invalid doc ID" }); return; }

    const doc = await pool.query(
      `SELECT file_url FROM batch_documents WHERE id = $1`,
      [docId]
    );
    if (doc.rows.length === 0) { res.status(404).json({ error: "Document not found" }); return; }

    await pool.query(`DELETE FROM batch_documents WHERE id = $1`, [docId]);

    try {
      const filePath = path.join(UPLOAD_DIR, path.basename(doc.rows[0].file_url));
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch { /* ignore */ }

    res.json({ success: true });
  } catch (err: any) {
    req.log.error({ err }, "Failed to delete document");
    res.status(500).json({ error: "Failed to delete document" });
  }
});

export default router;
