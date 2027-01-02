import { Router, type IRouter } from "express";
import {
  db,
  jastiperBatchesTable,
  jastiperProfilesTable,
  costItemsTable,
} from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { z } from "zod";

const router: IRouter = Router();

const MONTHS: Record<string, number> = {
  januari: 0, jan: 0, january: 0,
  februari: 1, feb: 1, february: 1, febuari: 1,
  maret: 2, mar: 2, march: 2,
  april: 3, apr: 3,
  mei: 4, may: 4,
  juni: 5, jun: 5, june: 5,
  juli: 6, jul: 6, july: 6,
  agustus: 7, agu: 7, ags: 7, august: 7,
  september: 8, sep: 8, sept: 8,
  oktober: 9, okt: 9, oct: 9, october: 9,
  november: 10, nov: 10, nopember: 10,
  desember: 11, des: 11, dec: 11, december: 11,
};

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const QUERY_RE = /(total|rekap|ringkasan|summary|jumlah|berapa|statistik|laporan|lengkap|selesai)/i;
const SUBJECT_RE = /(hp|unit|batch|mitra|jastiper|pax|beli|terbeli|sudah|unitnya)/i;

function detectPeriod(text: string, fallback?: { year: number, month: number }) {
  const lower = text.toLowerCase();
  if (/\b(semua|all|total semua)\b/.test(lower)) return { all: true as const, year: 0, month: -1, label: "Semua Periode" };

  let month = -1;
  let year = 0;

  for (const [name, idx] of Object.entries(MONTHS)) {
    const re = new RegExp(`(^|[^a-z])${name}([^a-z]|$)`, "i");
    if (re.test(lower)) { month = idx; break; }
  }
  const yearMatch = lower.match(/\b(20\d{2})\b/);
  if (yearMatch) year = Number(yearMatch[1]);
  if (month === -1 && year > 0) return { all: false, year, month: -1, label: `Tahun ${year}` };

  if (month === -1 && fallback) { month = fallback.month; year = fallback.year; }
  if (month === -1) {
    const now = new Date();
    month = now.getMonth();
    year = now.getFullYear();
  }
  if (!year) year = new Date().getFullYear();

  return { all: false as const, year, month, label: `${MONTH_NAMES[month]} ${year}` };
}

function periodBounds(year: number, month: number) {
  const start = new Date(Date.UTC(year, month, 1));
  const end = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59));
  return { start, end };
}

const rp = (n: number) => `Rp ${Math.round(n).toLocaleString("id-ID")}`;

router.post("/ai/insight", requireAuth, async (req, res): Promise<void> => {
  const parsed = z.object({
    text: z.string().min(1),
    defaultPeriod: z.object({ year: z.number(), month: z.number() }).nullish(),
  }).safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const text = parsed.data.text;
  // Kalimat yang jelas-jelas buat order / tambah unit bukan pertanyaan ringkasan.
  const isOrderCommand = /form\s*order|pembawa\s*\d\s*:|buat\s+batch|tambah\s+unit|input\s+order|daftar\s+unit|\b(dibawa|bawa)\b/i.test(text);
  // Pertanyaan susulan seperti "yang belum lengkap saja?" tidak menyebut HP/batch,
  // tapi sudah jelas(Status unit / kelengkapan).
  const talksAboutStatus = /lengkap|selesai|sudah\s+beli|belum\s+beli/i.test(text);
  if (isOrderCommand || !QUERY_RE.test(text) || (!SUBJECT_RE.test(text) && !talksAboutStatus)) {
    res.json({ intent: "none" });
    return;
  }

  try {
    const period = detectPeriod(text, parsed.data.defaultPeriod ?? undefined);

    const allBatches = await db.select().from(jastiperBatchesTable);
    const ids = allBatches.map((b) => b.id);
    const unitRows = ids.length
      ? await db
          .select({
            batchId: costItemsTable.batchId,
            qty: costItemsTable.quantity,
            amount: costItemsTable.amount,
          })
          .from(costItemsTable)
          .where(and(inArray(costItemsTable.batchId, ids), eq(costItemsTable.category, "unit")))
      : [];

    const unitByBatch = new Map<number, { qty: number, amount: number }>();
    for (const row of unitRows) {
      const cur = unitByBatch.get(row.batchId) ?? { qty: 0, amount: 0 };
      cur.qty += Number(row.qty || 0);
      cur.amount += Number(row.amount || 0) * Number(row.qty || 1);
      unitByBatch.set(row.batchId, cur);
    }

    const profiles = await db.select().from(jastiperProfilesTable);
    const profileName = new Map(profiles.map((p) => [p.id, p.name]));

    const inPeriod = (b: (typeof allBatches)[number]) => {
      if (period.all) return true;
      const d = new Date(b.returnDate);
      if (period.month === -1) return d.getUTCFullYear() === period.year;
      const { start, end } = periodBounds(period.year, period.month);
      return d >= start && d <= end;
    };

    const rows = allBatches.filter(inPeriod).map((b) => {
      const u = unitByBatch.get(b.id) ?? { qty: 0, amount: 0 };
      const quota = Number(b.totalUnit || 0);
      const selesai = b.status === "selesai" || b.status === "tutup";
      return {
        id: b.id,
        code: b.batchCode,
        nama: b.batchName,
        jastiper: profileName.get(b.profileId) ?? "-",
        status: b.status,
        selesai,
        quota,
        unit: u.qty,
        biayaHp: u.amount,
        lengkap: quota > 0 && u.qty >= quota,
        belumBeliHp: u.qty === 0,
        pulang: b.returnDate,
      };
    });

    const denganHp = rows.filter((r) => !r.belumBeliHp);
    const belumLengkap = denganHp.filter((r) => !r.lengkap);
    const lengkapBelumSelesai = rows.filter((r) => r.lengkap && !r.selesai);
    const belumBeliHp = rows.filter((r) => r.belumBeliHp);
    const belumSelesai = rows.filter((r) => !r.selesai);

    const totalUnitTercatat = denganHp.reduce((s, r) => s + r.unit, 0);
    const totalKuotaDenganHp = denganHp.reduce((s, r) => s + r.quota, 0);
    const totalUnitKurang = belumLengkap.reduce((s, r) => s + Math.max(0, r.quota - r.unit), 0);

    const lines: string[] = [];
    lines.push(`Ringkasan HP ${period.label} (periode = tanggal pulang batch, ${rows.length} batch):`);
    lines.push("");
    lines.push(`• Batch sudah beli HP: ${denganHp.length} batch — ${totalUnitTercatat} unit dari kuota ${totalKuotaDenganHp} unit (${rp(denganHp.reduce((s, r) => s + r.biayaHp, 0))})`);
    lines.push(`• Unit BELUM LENGKAP: ${belumLengkap.length} batch — masih kurang ${totalUnitKurang} unit` +
      (belumLengkap.length ? `: ${belumLengkap.map((r) => `${r.code} ${r.unit}/${r.quota}`).join(", ")}` : ""));
    lines.push(`• Sudah LENGKAP tapi belum ditandai selesai: ${lengkapBelumSelesai.length} batch` +
      (lengkapBelumSelesai.length ? `: ${lengkapBelumSelesai.map((r) => `${r.code} (${r.jastiper})`).join(", ")}` : ""));
    lines.push(`• Batch belum beli HP: ${belumBeliHp.length} batch (kuota ${belumBeliHp.reduce((s, r) => s + r.quota, 0)} unit)`);
    lines.push(`• Status batch di periode ini: ${belumSelesai.length} belum selesai, ${rows.length - belumSelesai.length} selesai`);

    res.json({
      intent: "insight",
      period: period.label,
      periodRef: period.all ? null : { year: period.year, month: period.month },
      text: lines.join("\n"),
      stats: {
        totalBatch: rows.length,
        batchSudahBeliHp: denganHp.length,
        totalUnitTercatat,
        totalKuotaDenganHp,
        totalBiayaHp: denganHp.reduce((s, r) => s + r.biayaHp, 0),
        batchBelumLengkap: belumLengkap.length,
        totalUnitKurang,
        batchLengkapBelumSelesai: lengkapBelumSelesai.length,
        batchBelumBeliHp: belumBeliHp.length,
        belumSelesai: belumSelesai.length,
        selesai: rows.length - belumSelesai.length,
      },
      belumLengkap: belumLengkap.map((r) => ({ code: r.code, nama: r.nama, jastiper: r.jastiper, unit: r.unit, quota: r.quota, pulang: r.pulang })),
      lengkapBelumSelesai: lengkapBelumSelesai.map((r) => ({ code: r.code, nama: r.nama, jastiper: r.jastiper, unit: r.unit, pulang: r.pulang })),
      belumBeliHp: belumBeliHp.map((r) => ({ code: r.code, nama: r.nama, jastiper: r.jastiper, quota: r.quota, pulang: r.pulang })),
    });
  } catch (err) {
    console.error("[API ERROR] AI insight failed:", err);
    res.status(500).json({ error: "Gagal menghitung ringkasan" });
  }
});

export default router;
