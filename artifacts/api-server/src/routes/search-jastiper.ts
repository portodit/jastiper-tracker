import { Router, type IRouter } from "express";
import { db, jastiperSearchSettingsTable, jastiperSearchPostsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { resolvePostAuthor } from "../lib/post-author";
import {
  chatCompletion,
  DEFAULT_SEARCH_MODEL,
  SEARCH_MODEL_OPTIONS,
} from "../lib/openrouter";
import {
  COMMENT_PROMPT,
  POST_EXAMPLES,
  POST_PROMPT,
  fillTemplate,
  templatesFor,
  type SearchTone,
} from "../lib/search-jastiper-templates";

const router: IRouter = Router();

function userId(req: Parameters<typeof requireAuth>[0]): number {
  return (req as typeof req & { user: { userId: number } }).user.userId;
}

// ─── Settings (nomor WA, jeda komentar, target jumlah komentar) ─────────────

const SettingsBody = z.object({
  waNumber: z.string().max(40).default(""),
  delayMinSec: z.number().int().min(5).max(3600).default(30),
  delayMaxSec: z.number().int().min(5).max(3600).default(60),
  targetComments: z.number().int().min(1).max(500).default(20),
});

router.get("/search-jastiper/settings", requireAuth, async (req, res): Promise<void> => {
  const uid = userId(req);
  let [row] = await db
    .select()
    .from(jastiperSearchSettingsTable)
    .where(eq(jastiperSearchSettingsTable.userId, uid));

  if (!row) {
    [row] = await db
      .insert(jastiperSearchSettingsTable)
      .values({ userId: uid })
      .returning();
  }
  res.json(row);
});

router.put("/search-jastiper/settings", requireAuth, async (req, res): Promise<void> => {
  const parsed = SettingsBody.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Pengaturan tidak valid" });
    return;
  }
  const uid = userId(req);
  const [existing] = await db
    .select()
    .from(jastiperSearchSettingsTable)
    .where(eq(jastiperSearchSettingsTable.userId, uid));

  // Partial update: field yang tidak dikirim harus tetap nilainya, bukan di-reset.
  const values = {
    waNumber: parsed.data.waNumber ?? existing?.waNumber ?? "",
    delayMinSec: parsed.data.delayMinSec ?? existing?.delayMinSec ?? 30,
    delayMaxSec: parsed.data.delayMaxSec ?? existing?.delayMaxSec ?? 60,
    targetComments: parsed.data.targetComments ?? existing?.targetComments ?? 20,
    updatedAt: new Date(),
  };

  if (existing) {
    const [updated] = await db
      .update(jastiperSearchSettingsTable)
      .set(values)
      .where(eq(jastiperSearchSettingsTable.id, existing.id))
      .returning();
    res.json(updated);
    return;
  }

  const [created] = await db
    .insert(jastiperSearchSettingsTable)
    .values({ userId: uid, ...values })
    .returning();
  res.status(201).json(created);
});

// ─── Daftar posting target ──────────────────────────────────────────────────

const CreatePostBody = z.object({
  platform: z.enum(["threads", "x"]).default("threads"),
  url: z.string().max(500).default(""),
  author: z.string().max(120).default(""),
  note: z.string().max(500).default(""),
  commentTone: z.enum(["soft", "hard"]).optional(),
});

router.get("/search-jastiper/posts", requireAuth, async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(jastiperSearchPostsTable)
    .where(eq(jastiperSearchPostsTable.userId, userId(req)))
    .orderBy(jastiperSearchPostsTable.id);
  res.json(rows);
});

router.post("/search-jastiper/posts", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreatePostBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data posting tidak valid" });
    return;
  }
  const [created] = await db
    .insert(jastiperSearchPostsTable)
    .values({ userId: userId(req), ...parsed.data })
    .returning();
  res.status(201).json(created);
});

const UpdatePostBody = z.object({
  saved: z.boolean().optional(),
  commentText: z.string().max(2000).optional(),
  commentTone: z.enum(["soft", "hard"]).optional(),
  commented: z.boolean().optional(),
});

router.patch("/search-jastiper/posts/:id", requireAuth, async (req, res): Promise<void> => {
  const parsed = UpdatePostBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid" });
    return;
  }
  const id = Number(req.params.id);
  const patch: Partial<typeof jastiperSearchPostsTable.$inferInsert> = {};
  if (parsed.data.saved !== undefined) patch.saved = parsed.data.saved;
  if (parsed.data.commentText !== undefined) patch.commentText = parsed.data.commentText;
  if (parsed.data.commentTone !== undefined) patch.commentTone = parsed.data.commentTone;
  if (parsed.data.commented !== undefined) {
    patch.commentedAt = parsed.data.commented ? new Date() : null;
  }

  const [updated] = await db
    .update(jastiperSearchPostsTable)
    .set(patch)
    .where(
      and(
        eq(jastiperSearchPostsTable.id, id),
        eq(jastiperSearchPostsTable.userId, userId(req)),
      ),
    )
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Posting tidak ditemukan" });
    return;
  }
  res.json(updated);
});

router.delete("/search-jastiper/posts/:id", requireAuth, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const [deleted] = await db
    .delete(jastiperSearchPostsTable)
    .where(
      and(
        eq(jastiperSearchPostsTable.id, id),
        eq(jastiperSearchPostsTable.userId, userId(req)),
      ),
    )
    .returning({ id: jastiperSearchPostsTable.id });
  if (!deleted) {
    res.status(404).json({ error: "Posting tidak ditemukan" });
    return;
  }
  res.json({ ok: true });
});

// ─── Ambil author posting otomatis dari URL ────────────────────────────────

const ResolveAuthorBody = z.object({
  url: z.string().min(4).max(500),
});

router.post("/search-jastiper/resolve-author", requireAuth, async (req, res): Promise<void> => {
  const parsed = ResolveAuthorBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "URL tidak valid" });
    return;
  }
  const result = await resolvePostAuthor(parsed.data.url);
  res.json(result);
});

// ─── Generate caption & komentar (OpenRouter) ──────────────────────────────

const GeneratePostBody = z.object({
  tone: z.enum(["soft", "hard"]),
  notes: z.string().max(1000).default(""),
  waNumber: z.string().max(40).default(""),
  model: z.string().optional(),
});

router.post("/search-jastiper/generate-post", requireAuth, async (req, res): Promise<void> => {
  const parsed = GeneratePostBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid" });
    return;
  }
  const { tone, notes, waNumber, model } = parsed.data;
  const text = await chatCompletion(POST_PROMPT(tone, notes, waNumber), { model });
  if (!text) {
    // Fallback: pakai contoh caption bawaan supaya halaman tidak kosong
    res.json({
      text: fillTemplate(POST_EXAMPLES[tone], waNumber),
      model: model || DEFAULT_SEARCH_MODEL,
      source: "template",
    });
    return;
  }
  res.json({ text, model: model || DEFAULT_SEARCH_MODEL, source: "ai" });
});

const GenerateCommentBody = z.object({
  tone: z.enum(["soft", "hard"]),
  waNumber: z.string().max(40).default(""),
  postText: z.string().max(2000).default(""),
  variant: z.number().int().min(1).max(99).default(1),
  model: z.string().optional(),
});

router.post("/search-jastiper/generate-comment", requireAuth, async (req, res): Promise<void> => {
  const parsed = GenerateCommentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid" });
    return;
  }
  const { tone, waNumber, postText, variant, model } = parsed.data;
  const templates = templatesFor(tone);
  const template = templates[(variant - 1) % templates.length];

  const ai = await chatCompletion(
    COMMENT_PROMPT(tone, postText, waNumber, variant),
    { model, temperature: 1 },
  );

  res.json({
    text: ai || fillTemplate(template.text, waNumber),
    tone,
    templateId: template.id,
    templateLabel: template.label,
    source: ai ? "ai" : "template",
    model: model || DEFAULT_SEARCH_MODEL,
  });
});

// ─── Referensi: template komentar & pilihan model ───────────────────────────

router.get("/search-jastiper/templates", requireAuth, (_req, res): void => {
  res.json({
    soft: templatesFor("soft"),
    hard: templatesFor("hard"),
    models: SEARCH_MODEL_OPTIONS,
    defaultModel: DEFAULT_SEARCH_MODEL,
  });
});

export default router;
