import { Router, type IRouter } from "express";
import { getDataVersion } from "../lib/data-version";
import { requireAuth } from "../middleware/auth";

const router: IRouter = Router();

/**
 * Versi data saat ini. Dipakai client untuk tahu apakah data di layar masih
 * sama dengan data di server (tanpa perlu menarik seluruh daftar).
 */
router.get("/data-version", requireAuth, (_req, res) => {
  res.json({ version: getDataVersion() });
});

export default router;
