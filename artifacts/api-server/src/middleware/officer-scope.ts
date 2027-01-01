import { Request, Response, NextFunction } from "express";
import { fetchUserRole, verifyToken } from "./auth";

/**
 * Role "officer" (petugas pendataan unit) hanya boleh memakai endpoint yang
 * menopang dua halaman yang diizinkan: /jastipers dan /penjualan.
 *
 * Daftar di bawah adalah pagar server-side — UI menyembunyikan tombol, tapi
 * akses lewat API langsung juga harus tertahan di sini.
 */
const OFFICER_ROUTES: Array<{ method: string; path: RegExp }> = [
  { method: "GET", path: /^\/auth\/me$/ },

  // Penanda versi data untuk sinkronisasi tampilan
  { method: "GET", path: /^\/data-version$/ },

  // Ulasan AI untuk batch/unit — hanya mengubah teks jadi data, tidak menulis ke DB
  { method: "POST", path: /^\/ai\/order\/parse$/ },

  // /jastipers
  { method: "GET", path: /^\/jastiper-profiles$/ },
  { method: "GET", path: /^\/jastiper-profiles\/summary$/ },
  { method: "POST", path: /^\/jastiper-profiles$/ },
  { method: "PATCH", path: /^\/jastiper-profiles\/\d+$/ },
  { method: "DELETE", path: /^\/jastiper-profiles\/\d+$/ },

  // Detail batch (pendataan unit)
  { method: "GET", path: /^\/batches$/ },
  { method: "GET", path: /^\/batches\/by-sequence\/[^/]+$/ },
  { method: "GET", path: /^\/batches\/\d+$/ },
  { method: "PATCH", path: /^\/batches\/\d+$/ },
  { method: "DELETE", path: /^\/batches\/\d+$/ },
  { method: "GET", path: /^\/batches\/\d+\/documents$/ },
  { method: "POST", path: /^\/batches\/\d+\/documents$/ },
  { method: "DELETE", path: /^\/batches\/\d+\/documents\/\d+$/ },

  // Biaya unit saja; "biaya lainnya" tidak boleh disentuh officer
  { method: "GET", path: /^\/costs$/ },
  { method: "POST", path: /^\/costs$/ },
  { method: "PATCH", path: /^\/costs\/\d+$/ },
  { method: "DELETE", path: /^\/costs\/\d+$/ },

  { method: "GET", path: /^\/companions$/ },
  { method: "POST", path: /^\/companions$/ },
  { method: "PATCH", path: /^\/companions\/\d+$/ },
  { method: "DELETE", path: /^\/companions\/\d+$/ },

  { method: "GET", path: /^\/sellers$/ },
  { method: "POST", path: /^\/sellers$/ },
  { method: "DELETE", path: /^\/sellers\/\d+$/ },

  { method: "GET", path: /^\/sales$/ },
  { method: "POST", path: /^\/sales$/ },
  { method: "PATCH", path: /^\/sales\/\d+$/ },
  { method: "DELETE", path: /^\/sales\/\d+$/ },

  // /penjualan
  { method: "GET", path: /^\/invoices$/ },
  { method: "GET", path: /^\/invoices\/\d+$/ },
  { method: "POST", path: /^\/invoices$/ },
  { method: "PATCH", path: /^\/invoices\/\d+$/ },
  { method: "DELETE", path: /^\/invoices\/\d+$/ },
  { method: "POST", path: /^\/invoices\/upload$/ },

  // Master data (hanya baca)
  { method: "GET", path: /^\/master-data\/iphone-models$/ },
  { method: "GET", path: /^\/master-data\/iphone-color-variants$/ },
  { method: "GET", path: /^\/master-data\/services$/ },
  { method: "GET", path: /^\/master-data\/cities$/ },
  { method: "GET", path: /^\/master-data\/stores$/ },
  { method: "GET", path: /^\/master-data\/suppliers$/ },
  { method: "GET", path: /^\/master-data\/offline-stores$/ },
];

/** Kolom monetary yang tidak boleh terlihat oleh officer. */
const MONEY_KEYS = [
  "totalModal",
  "totalModalLunas",
  "totalPaid",
  "totalKekurangan",
  "totalOmzet",
  "projectedRevenue",
  "realizedProfit",
  "projectedProfit",
  "profit",
  "profitIsProjected",
  "totalProfit",
  "totalOngkirCina",
  "totalOngkirIndo",
  "totalFeeJastip",
  "totalPajak",
  "totalServis",
  "totalDus",
  "projectedPrice",
];

/** Role pemanggil, dipasang oleh officerScope. */
export function currentRole(res: Response): string | undefined {
  return res.locals?.role;
}

export function isOfficer(res: Response): boolean {
  return currentRole(res) === "officer";
}

/** Buang field uang dari sebuah objek (dipakai untuk response ke officer). */
export function stripMoney<T extends object>(source: T): T {
  const out = { ...source } as unknown as Record<string, unknown>;
  for (const key of MONEY_KEYS) delete out[key];
  return out as unknown as T;
}

/**
 * Dipasang sebelum router API. Menentukan role pemanggil dari DB (bukan dari
 * token) lalu menahan endpoint di luar daftar izinkan officer.
 */
export async function officerScope(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    // Endpoint publik (login, check-email, healthz) — route yang butuh auth
    // tetap menolak sendiri lewat requireAuth.
    next();
    return;
  }

  let userId: number;
  try {
    userId = verifyToken(authHeader.slice(7)).userId;
  } catch {
    next();
    return;
  }

  let role: string | null;
  try {
    role = await fetchUserRole(userId);
  } catch {
    res.status(500).json({ error: "Gagal memverifikasi role" });
    return;
  }

  res.locals.role = role;

  if (role === "admin") {
    next();
    return;
  }

  if (role !== "officer") {
    res.status(403).json({ error: "Akses ditolak" });
    return;
  }

  const allowed = OFFICER_ROUTES.some((route) => route.method === req.method && route.path.test(req.path));
  if (!allowed) {
    res.status(403).json({ error: "Endpoint ini tidak diizinkan untuk role officer" });
    return;
  }

  next();
}
