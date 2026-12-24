import { Router, type IRouter } from "express";
import { and, eq, gte, lte, asc } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  dailyTasksTable,
  dailyTaskSettingsTable,
  dailyTaskTemplatesTable,
  dailyTaskPostingsTable,
} from "@workspace/db";
import { requireAuth } from "../middleware/auth";

const router: IRouter = Router();

function userId(req: Parameters<typeof requireAuth>[0]): number {
  return (req as typeof req & { user: { userId: number } }).user.userId;
}

// Definisi 6 tahap alur bisnis (dipakai untuk overview, LMS & rekap)
export const DAILY_TASK_STAGES = [
  {
    stage: 1,
    title: "Pencarian Jastiper",
    subtitle: "Publikasikan informasi, hubungi calon, catat negara tujuan",
    doneWhen: "Calon tercatat dalam daftar jastiper",
  },
  {
    stage: 2,
    title: "Verifikasi dan Kesepakatan",
    subtitle: "Cek identitas, tiket, kontak keluarga, dan kesepakatan",
    doneWhen: "Kesepakatan tertulis",
  },
  {
    stage: 3,
    title: "Pemesanan dan Pemantauan",
    subtitle: "Tentukan unit, transfer dana, simpan bukti, pantau posisi",
    doneWhen: "Jastiper telah tiba di Indonesia",
  },
  {
    stage: 4,
    title: "Penerimaan dan Pemeriksaan",
    subtitle: "Cek fisik, IMEI, baterai, registrasi, lalu lunasi imbalan",
    doneWhen: "Unit tercatat sebagai stok",
  },
  {
    stage: 5,
    title: "Penjualan",
    subtitle: "Tawarkan ke pelanggan, terbitkan faktur, kirim unit",
    doneWhen: "Pembayaran lunas",
  },
  {
    stage: 6,
    title: "Penutupan Transaksi",
    subtitle: "Hitung modal, biaya, dan margin setiap unit",
    doneWhen: "Laba tercatat",
  },
] as const;

const DateBody = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD")
    .optional(),
});

function today(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

// ─── Pengaturan (URL video panduan) ────────────────────────────────────────

router.get("/daily-task/settings", requireAuth, async (req, res): Promise<void> => {
  const uid = userId(req);
  let [row] = await db
    .select()
    .from(dailyTaskSettingsTable)
    .where(eq(dailyTaskSettingsTable.userId, uid));

  if (!row) {
    [row] = await db
      .insert(dailyTaskSettingsTable)
      .values({ userId: uid })
      .returning();
  }
  res.json(row);
});

router.put("/daily-task/settings", requireAuth, async (req, res): Promise<void> => {
  const parsed = z
    .object({
      youtubeUrl: z.string().max(500).optional(),
      blockers: z.string().max(4000).optional(),
      nextPlan: z.string().max(4000).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Pengaturan tidak valid" });
    return;
  }
  const uid = userId(req);
  const patch = {
    ...(parsed.data.youtubeUrl !== undefined ? { youtubeUrl: parsed.data.youtubeUrl } : {}),
    ...(parsed.data.blockers !== undefined ? { blockers: parsed.data.blockers } : {}),
    ...(parsed.data.nextPlan !== undefined ? { nextPlan: parsed.data.nextPlan } : {}),
  };
  const [existing] = await db
    .select({ id: dailyTaskSettingsTable.id })
    .from(dailyTaskSettingsTable)
    .where(eq(dailyTaskSettingsTable.userId, uid));

  if (existing) {
    const [updated] = await db
      .update(dailyTaskSettingsTable)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(dailyTaskSettingsTable.id, existing.id))
      .returning();
    res.json(updated);
    return;
  }

  const [created] = await db
    .insert(dailyTaskSettingsTable)
    .values({ userId: uid, ...patch })
    .returning();
  res.json(created);
});

// ─── Hasil posting jastip (soft & hard) ─────────────────────────────────────

const PostingBody = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD"),
  tone: z.enum(["soft", "hard"]),
  url: z.string().max(500).default(""),
  caption: z.string().max(4000).default(""),
  posted: z.boolean().default(false),
});

router.get("/daily-task/postings", requireAuth, async (req, res): Promise<void> => {
  const uid = userId(req);
  const date = String(req.query.date || today());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: "Format tanggal harus YYYY-MM-DD" });
    return;
  }
  const rows = await db
    .select()
    .from(dailyTaskPostingsTable)
    .where(
      and(
        eq(dailyTaskPostingsTable.userId, uid),
        eq(dailyTaskPostingsTable.taskDate, date)
      )
    );
  res.json(rows);
});

router.put("/daily-task/postings", requireAuth, async (req, res): Promise<void> => {
  const parsed = PostingBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data posting tidak valid" });
    return;
  }
  const uid = userId(req);
  const { date, tone, url, caption, posted } = parsed.data;
  const [row] = await db
    .insert(dailyTaskPostingsTable)
    .values({ userId: uid, taskDate: date, tone, url, caption, posted })
    .onConflictDoUpdate({
      target: [
        dailyTaskPostingsTable.userId,
        dailyTaskPostingsTable.taskDate,
        dailyTaskPostingsTable.tone,
      ],
      set: { url, caption, posted, updatedAt: new Date() },
    })
    .returning();
  res.json(row);
});

// ─── Tahap & template ──────────────────────────────────────────────────────

router.get("/daily-task/stages", requireAuth, (_req, res): void => {
  res.json(DAILY_TASK_STAGES);
});

router.get("/daily-task/templates", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(dailyTaskTemplatesTable)
    .where(eq(dailyTaskTemplatesTable.active, true))
    .orderBy(asc(dailyTaskTemplatesTable.stage), asc(dailyTaskTemplatesTable.sortOrder));
  res.json(rows);
});

// ─── Task harian ───────────────────────────────────────────────────────────

router.get("/daily-task/tasks", requireAuth, async (req, res): Promise<void> => {
  const uid = userId(req);
  const date = String(req.query.date || today());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: "Format tanggal harus YYYY-MM-DD" });
    return;
  }

  const rows = await db
    .select()
    .from(dailyTasksTable)
    .where(and(eq(dailyTasksTable.userId, uid), eq(dailyTasksTable.taskDate, date)))
    .orderBy(asc(dailyTasksTable.stage), asc(dailyTasksTable.id));

  res.json(rows);
});

const TaskBody = z.object({
  stage: z.number().int().min(1).max(6).default(1),
  stageTitle: z.string().max(120).default(""),
  title: z.string().min(1).max(300),
  detail: z.string().max(2000).default(""),
  steps: z.array(z.string().max(500)).max(30).default([]),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

router.post("/daily-task/tasks", requireAuth, async (req, res): Promise<void> => {
  const parsed = TaskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data task tidak valid" });
    return;
  }
  const uid = userId(req);
  const { date, ...rest } = parsed.data;
  const [created] = await db
    .insert(dailyTasksTable)
    .values({ ...rest, userId: uid, taskDate: date || today() })
    .returning();
  res.status(201).json(created);
});

// Generate task harian dari template 5 tahap (tidak dobel dengan template yang sudah ada)
router.post("/daily-task/tasks/generate", requireAuth, async (req, res): Promise<void> => {
  const parsed = DateBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Format tanggal harus YYYY-MM-DD" });
    return;
  }
  const uid = userId(req);
  const date = parsed.data.date || today();

  const templates = await db
    .select()
    .from(dailyTaskTemplatesTable)
    .where(eq(dailyTaskTemplatesTable.active, true))
    .orderBy(asc(dailyTaskTemplatesTable.stage), asc(dailyTaskTemplatesTable.sortOrder));

  const existing = await db
    .select({ templateId: dailyTasksTable.templateId })
    .from(dailyTasksTable)
    .where(and(eq(dailyTasksTable.userId, uid), eq(dailyTasksTable.taskDate, date)));

  const used = new Set(existing.map((r) => r.templateId).filter((v): v is number => v != null));
  const pending = templates.filter((t) => !used.has(t.id));

  if (pending.length > 0) {
    await db.insert(dailyTasksTable).values(
      pending.map((t) => ({
        userId: uid,
        taskDate: date,
        templateId: t.id,
        stage: t.stage,
        stageTitle: t.stageTitle,
        title: t.title,
        detail: t.detail,
        steps: t.steps,
      })),
    );
  }

  const rows = await db
    .select()
    .from(dailyTasksTable)
    .where(and(eq(dailyTasksTable.userId, uid), eq(dailyTasksTable.taskDate, date)))
    .orderBy(asc(dailyTasksTable.stage), asc(dailyTasksTable.id));

  res.json({ created: pending.length, tasks: rows });
});

const PatchBody = z.object({
  status: z.enum(["todo", "done", "skipped"]).optional(),
  resultNote: z.string().max(4000).optional(),
  title: z.string().min(1).max(300).optional(),
  detail: z.string().max(2000).optional(),
  steps: z.array(z.string().max(500)).max(30).optional(),
});

router.patch("/daily-task/tasks/:id", requireAuth, async (req, res): Promise<void> => {
  const parsed = PatchBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data task tidak valid" });
    return;
  }
  const id = Number(req.params.id);
  const uid = userId(req);
  const [updated] = await db
    .update(dailyTasksTable)
    .set({
      ...parsed.data,
      completedAt: parsed.data.status === "done" ? new Date() : null,
    })
    .where(and(eq(dailyTasksTable.id, id), eq(dailyTasksTable.userId, uid)))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Task tidak ditemukan" });
    return;
  }
  res.json(updated);
});

router.delete("/daily-task/tasks/:id", requireAuth, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const uid = userId(req);
  const rows = await db
    .delete(dailyTasksTable)
    .where(and(eq(dailyTasksTable.id, id), eq(dailyTasksTable.userId, uid)))
    .returning({ id: dailyTasksTable.id });
  if (rows.length === 0) {
    res.status(404).json({ error: "Task tidak ditemukan" });
    return;
  }
  res.json({ deleted: rows[0].id });
});

// ─── Rekap harian ──────────────────────────────────────────────────────────

router.get("/daily-task/recap", requireAuth, async (req, res): Promise<void> => {
  const uid = userId(req);
  const date = String(req.query.date || today());
  const rows = await db
    .select()
    .from(dailyTasksTable)
    .where(and(eq(dailyTasksTable.userId, uid), eq(dailyTasksTable.taskDate, date)))
    .orderBy(asc(dailyTasksTable.stage), asc(dailyTasksTable.id));

  // Unit hitung = TUGAS UTAMA (tahap), bukan sub-task. Sub-task tetap dihitung
  // per tahap supaya officer tahu progress tiap task besar.
  const stages = DAILY_TASK_STAGES.map((s) => {
    const items = rows.filter((r) => r.stage === s.stage);
    const done = items.filter((r) => r.status === "done").length;
    const skipped = items.filter((r) => r.status === "skipped").length;
    const completed = items.length > 0 && done === items.length;
    const allSkipped = items.length > 0 && skipped === items.length;
    return {
      ...s,
      total: items.length,
      done,
      skipped,
      completed,
      percent: items.length === 0 ? 0 : Math.round((done / items.length) * 100),
    };
  }).filter((s) => s.total > 0);

  const done = stages.filter((s) => s.completed).length;
  const skipped = stages.filter((s) => s.total > 0 && s.skipped === s.total).length;
  const total = stages.length;

  res.json({
    date,
    total,
    done,
    skipped,
    pending: Math.max(0, total - done - skipped),
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
    stages,
    results: rows
      .filter((r) => r.status !== "todo")
      .map((r) => ({
        id: r.id,
        stage: r.stage,
        stageTitle: r.stageTitle,
        title: r.title,
        status: r.status,
        resultNote: r.resultNote,
        completedAt: r.completedAt,
      })),
  });
});

// Jumlah task per tanggal (untuk penanda di kalender) — dihitung per TUGAS UTAMA
router.get("/daily-task/days", requireAuth, async (req, res): Promise<void> => {
  const uid = userId(req);
  const from = String(req.query.from || today());
  const to = String(req.query.to || today());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    res.status(400).json({ error: "Format tanggal harus YYYY-MM-DD" });
    return;
  }
  const rows = await db
    .select({
      date: dailyTasksTable.taskDate,
      stage: dailyTasksTable.stage,
      status: dailyTasksTable.status,
    })
    .from(dailyTasksTable)
    .where(
      and(
        eq(dailyTasksTable.userId, uid),
        gte(dailyTasksTable.taskDate, from),
        lte(dailyTasksTable.taskDate, to),
      ),
    );

  const byDate = new Map<string, Map<number, { done: number; skipped: number; total: number }>>();
  for (const r of rows) {
    let stages = byDate.get(r.date);
    if (!stages) {
      stages = new Map();
      byDate.set(r.date, stages);
    }
    let bucket = stages.get(r.stage);
    if (!bucket) {
      bucket = { done: 0, skipped: 0, total: 0 };
      stages.set(r.stage, bucket);
    }
    bucket.total += 1;
    if (r.status === "done") bucket.done += 1;
    if (r.status === "skipped") bucket.skipped += 1;
  }

  res.json(
    [...byDate.entries()].map(([date, stages]) => {
      let done = 0;
      let partial = 0;
      let skipped = 0;
      for (const bucket of stages.values()) {
        if (bucket.done === bucket.total) done += 1;
        else if (bucket.done > 0) partial += 1;
        if (bucket.skipped === bucket.total) skipped += 1;
      }
      return { date, total: stages.size, done, partial, skipped };
    }),
  );
});

export default router;
