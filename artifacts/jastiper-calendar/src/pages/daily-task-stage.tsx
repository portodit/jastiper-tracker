import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useRoute } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useToast } from "@/hooks/use-toast";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCopy,
  Loader2,
  MessageSquare,
  Plus,
  Play,
  RefreshCw,
  Sparkles,
  Timer,
  Trash2,
  UserSearch,
} from "lucide-react";
import { api, fmtDateLong, StageDef, STAGE_FALLBACK, TaskRow } from "@/lib/daily-task";
import { cn } from "@/lib/utils";

interface SearchPost {
  id: number;
  platform: "threads" | "x";
  url: string;
  author: string;
  note: string;
  saved: boolean;
  commentText: string;
  commentTone: string;
  commentedAt: string | null;
}

interface SearchSettings {
  waNumber: string;
  delayMinSec: number;
  delayMaxSec: number;
  targetComments: number;
}

/** Naskah dasar komentar (WAJIB dipakai, hanya boleh dirubah tipis). */
const FALLBACK_COMMENT: Record<"soft" | "hard", string> = {
  soft: "Kak ak mau bgt ikut jastipnya cmn bingung gmn kabarinnya krn gabisa dm. Boleh tlg wa ak ya kak di {wa} makasi banyakk, smg jodoh jastip di kaka ya",
  hard: "Halo kakak, aku izin kasih penawaran fee 2.2jt yah buat jastip iPhone beserta regis khusus yang kuotanya masih ada. Fee ini aku bayar langsung angsung ya gaperlu nunggu sampe indo yang penting real, langsung wa {wa}. Bisa untuk yang berangkat ke KL (Malaysia), China, maupun Jepang ya bisa langsung wa saya aja di {wa} buat pencairan feenya (khusus yang REAL)",
};

/** Jeda sebelum posting baru boleh disimpan (detik). */
const SAVE_COOLDOWN_SEC = 20;

/** Jumlah posting per halaman di daftar komentar. */
const PAGE_SIZE = 10;

/** Format naskah posting jastip (parameter: {negara}, {bulan}, {fee}, {wa}). */
const POST_FORMAT: Record<"soft" | "hard", string> = {
  hard: `DICARI KAKAK-KAKAK YANG SEDANG TRAVELLING/JASTIP UNTUK DITITIPKAN IPHONE BESERTA REGIS IMEI DENGAN FEE {fee} LANGSUNG DIBAYAR PENUH TANPA HARUS MENUNGGU SAMPAI INDO KHUSUS YANG BERANGKAT KE:
🇨🇳 CHINA
🇯🇵 JEPANG
🇲🇾 MALAYSIA

bisa segera langsung wa {wa} ya silahkan perkenalan dan beritahu tanggal berangkat dan pulangnya`,
  soft: `Hi kakak, adakah yang lagi open jastip di {negara} bulan {bulan} besok di kota manapun, aku mau ngejastip dong dengan fee sebesar {fee} dibayar diawal full payment dg syarat bisa co app china yg aku rujuk (kalau gabisa co nanti fee nya menyesuaikan lagi) yang lagi open boleh reply segera ya fastt butuh yang amanah jg`,
};

/** Default parameter naskah: negara China, fee 2.2jt, bulan berjalan. */
const DEFAULT_POST_PARAMS = { negara: "CHINA", fee: "2.2jt" };

/** Nama bulan berjalan dalam bahasa Indonesia (contoh: november). */
function currentMonth(): string {
  return new Date().toLocaleDateString("id-ID", { month: "long" }).toLowerCase();
}

/** Kontrol halaman untuk daftar komentar. */
function Pager({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="mt-3 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        className="rounded-lg bg-white px-3 py-1.5 text-label font-bold uppercase tracking-wider text-gray-600 ring-1 ring-gray-200 transition-colors hover:text-[hsl(var(--primary))] disabled:opacity-40"
      >
        Sebelumnya
      </button>
      <span className="text-label font-bold uppercase tracking-wider text-gray-500">
        Halaman {page} / {totalPages}
      </span>
      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
        className="rounded-lg bg-white px-3 py-1.5 text-label font-bold uppercase tracking-wider text-gray-600 ring-1 ring-gray-200 transition-colors hover:text-[hsl(var(--primary))] disabled:opacity-40"
      >
        Berikutnya
      </button>
    </div>
  );
}

interface PostCardProps {
  post: SearchPost;
  index: number;
  tone: "soft" | "hard";
  commentText: string;
  /** Sudah ada komentar tersimpan di DB → tombol "Buat Komentar" disembunyikan. */
  hasComment: boolean;
  busy: boolean;
  onToggle: () => void;
  onDelete: () => void;
  onGenerate: () => void;
  onCopy: () => void;
}

/** Satu kartu posting: status sudah/belum dikomen langsung terlihat dari warna & badge. */
function PostCard({
  post,
  index,
  tone,
  commentText,
  hasComment,
  busy,
  onToggle,
  onDelete,
  onGenerate,
  onCopy,
}: PostCardProps) {
  const done = post.saved;
  /** Naskah komentar disembunyikan (cuma 2 baris) supaya daftar tidak kepanjangan. */
  const [expanded, setExpanded] = useState(false);
  return (
    <li
      className={cn(
        "overflow-hidden rounded-2xl border bg-white transition-colors",
        done ? "border-[#18a05e]/40" : "border-gray-200",
      )}
    >
      {/* Baris atas: nomor, platform, status, aksi */}
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3",
          done ? "bg-emerald-50/70" : "bg-gray-50",
        )}
      >
        <span
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-label font-bold",
            done ? "bg-[#18a05e] text-white" : "bg-gray-200 text-gray-600",
          )}
        >
          {done ? <Check className="w-4 h-4" /> : index}
        </span>

        <span className="rounded-lg bg-white px-2 py-1 text-label font-bold uppercase tracking-wider text-[hsl(var(--primary))] ring-1 ring-gray-200">
          {post.platform}
        </span>

        <span
          className={cn(
            "rounded-lg px-2 py-1 text-label font-bold uppercase tracking-wider ring-1",
            tone === "hard"
              ? "bg-purple-50 text-purple-700 ring-purple-200"
              : "bg-sky-50 text-sky-700 ring-sky-200",
          )}
        >
          {tone === "hard" ? "Hard" : "Soft"}
        </span>

        <span
          className={cn(
            "rounded-lg px-2.5 py-1 text-label font-bold uppercase tracking-wider",
            done ? "bg-[#18a05e] text-white" : "bg-amber-100 text-amber-800",
          )}
        >
          {done ? "Sudah komen" : "Belum komen"}
        </span>

        {post.author && (
          <span className="truncate text-caption font-medium text-gray-500">
            @{post.author.replace(/^@/, "")}
          </span>
        )}

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={onToggle}
            title={done ? "Batalkan penanda sudah komen" : "Tandai sudah komen"}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-label font-bold uppercase tracking-wider transition-colors",
              done
                ? "bg-white text-[#18a05e] ring-1 ring-[#18a05e]/40 hover:bg-emerald-50"
                : "bg-white text-gray-500 ring-1 ring-gray-200 hover:text-[hsl(var(--primary))] hover:ring-[hsl(var(--primary))]/40",
            )}
          >
            {done ? <CheckCircle2 className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
            {done ? "Batalkan" : "Tandai komen"}
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Hapus posting"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-red-50 hover:text-red-500"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Link posting */}
      <a
        href={post.url}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-2 border-t border-gray-100 px-4 py-2.5 text-body font-medium text-gray-700 transition-colors hover:bg-blue-50/60 hover:text-[hsl(var(--primary))]"
      >
        <span className="truncate">{post.url}</span>
        <ChevronDown className="w-4 h-4 shrink-0 -rotate-90 text-gray-400" />
      </a>

      {/* Komentar: naskah baru muncul setelah user klik "Buat Komentar" */}
      <div className={cn("border-t px-4 py-3", done ? "border-gray-100 bg-white" : "border-blue-100 bg-blue-50/40")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-caption font-bold uppercase tracking-wider text-[hsl(var(--primary))]">
            {hasComment ? "Komentar" : "Belum ada komentar"}
          </span>
          <span className="flex gap-2">
            {!hasComment ? (
              <button
                type="button"
                onClick={onGenerate}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[hsl(var(--primary))] px-2.5 py-1.5 text-label font-bold uppercase tracking-wider text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                Buat Komentar
              </button>
            ) : (
              <button
                type="button"
                onClick={onCopy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-label font-bold uppercase tracking-wider text-gray-600 ring-1 ring-gray-200 transition-colors hover:text-[hsl(var(--primary))] hover:ring-[hsl(var(--primary))]/40"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                Salin
              </button>
            )}
          </span>
        </div>
        {hasComment ? (
          <>
            <p
              className={cn(
                "mt-2 whitespace-pre-wrap text-body leading-relaxed text-gray-700",
                !expanded && "line-clamp-2",
              )}
            >
              {commentText}
            </p>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-1 inline-flex items-center gap-1 text-label font-bold uppercase tracking-wider text-[hsl(var(--primary))] transition-colors hover:underline"
            >
              <ChevronDown
                className={cn("w-3.5 h-3.5 transition-transform", expanded && "rotate-180")}
              />
              {expanded ? "Tutup" : "Lihat comment"}
            </button>
          </>
        ) : (
          <p className="mt-2 text-body font-medium text-gray-500">
            Klik{" "}
            <span className="font-bold text-[hsl(var(--primary))]">Buat Komentar</span>{" "}
            untuk menyusun naskah komentar posting ini.
          </p>
        )}
      </div>
    </li>
  );
}

export default function DailyTaskStagePage() {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [, params] = useRoute("/daily-task/:date/stage/:stage");
  const date = params?.date ?? "";
  const stageNo = Number(params?.stage ?? 1);

  const [stages, setStages] = useState<StageDef[]>(STAGE_FALLBACK);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [posts, setPosts] = useState<SearchPost[]>([]);
  const [settings, setSettings] = useState<SearchSettings>({
    waNumber: "",
    delayMinSec: 30,
    delayMaxSec: 60,
    targetComments: 20,
  });
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    platform: "threads" as "threads" | "x",
    url: "",
    author: "",
    note: "",
  });
  /** Tab aktif di "Kumpulkan link posting": soft dicatat dulu, baru hard. */
  const [tab, setTab] = useState<"soft" | "hard">("soft");
  /** Filter list posting: semua / belum dikomen / sudah dikomen. */
  const [listFilter, setListFilter] = useState<"all" | "pending" | "done">("all");
  /** Halaman aktif tiap kelompok daftar (belum / sudah dikomen). */
  const [pendingPage, setPendingPage] = useState(1);
  const [donePage, setDonePage] = useState(1);
  /** Parameter naskah posting (negara / bulan / fee). */
  const [postParams, setPostParams] = useState({
    negara: DEFAULT_POST_PARAMS.negara,
    bulan: currentMonth(),
    fee: DEFAULT_POST_PARAMS.fee,
  });
  /** Hasil posting per nada: naskah yang sudah diposting + URL-nya. */
  const [postings, setPostings] = useState<
    Record<string, { url: string; caption: string; posted: boolean; saved: boolean }>
  >({});
  /** Naskah posting yang sudah diedit user (kalau kosong = pakai format dari parameter). */
  const [captions, setCaptions] = useState<Record<string, string | undefined>>({});
  const [postingBusy, setPostingBusy] = useState<string | null>(null);
  /** Status pembacaan author otomatis dari link. */
  const [detecting, setDetecting] = useState(false);

  // Jeda simpan posting baru + generator komentar per link
  const [cooldown, setCooldown] = useState(0);
  /**
   * Menunggu user menekan CTA "Mulai": jeda 20 detik TIDAK jalan otomatis.
   * User menekan "Mulai" sebagai penanda "posting sebelumnya baru saja dikoment".
   */
  const [awaitingStart, setAwaitingStart] = useState(false);
  /** Id posting yang memicu gerbang jeda (dib-clear kalau posting itu dihapus). */
  const [gatePostId, setGatePostId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  /** Nomor WA yang terakhir tersimpan di server (bukan nilai ketikan di form). */
  const savedWaRef = useRef("");

  useEffect(() => {
    api<StageDef[]>("/daily-task/stages").then(setStages).catch(() => setStages(STAGE_FALLBACK));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rows, postRows, s, postingRows] = await Promise.all([
        api<TaskRow[]>(`/daily-task/tasks?date=${date}`),
        api<SearchPost[]>("/search-jastiper/posts").catch(() => [] as SearchPost[]),
        api<SearchSettings>("/search-jastiper/settings").catch(
          () =>
            ({
              waNumber: "",
              delayMinSec: 30,
              delayMaxSec: 60,
              targetComments: 20,
            }) as SearchSettings,
        ),
        api<{ tone: string; url: string; caption: string; posted: boolean }[]>(
          `/daily-task/postings?date=${date}`,
        ).catch(
          () => [] as { tone: string; url: string; caption: string; posted: boolean }[],
        ),
      ]);
      setTasks(rows);
      setPosts(postRows);
      setSettings(s);
      savedWaRef.current = s.waNumber ?? "";
      const map: Record<
        string,
        { url: string; caption: string; posted: boolean; saved: boolean }
      > = {};
      for (const row of postingRows) {
        map[row.tone] = {
          url: row.url,
          caption: row.caption ?? "",
          posted: row.posted,
          saved: true,
        };
        if (row.caption) {
          setCaptions(prev => ({ ...prev, [row.tone]: row.caption }));
        }
      }
      setPostings(map);
      const first = rows.find(t => t.stage === stageNo);
      if (first) setActiveTaskId(first.id);
    } catch (err) {
      toast({
        title: "Gagal memuat halaman tahap",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [date, stageNo, toast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  /** Negara & fee disimpan di browser; bulan selalu memakai bulan berjalan. */
  useEffect(() => {
    try {
      const raw = localStorage.getItem("jt_post_params");
      if (!raw) return;
      const saved = JSON.parse(raw) as { negara?: string; fee?: string };
      setPostParams(p => ({
        ...p,
        negara: saved.negara?.trim() || p.negara,
        fee: saved.fee?.trim() || p.fee,
      }));
    } catch {
      /* abaikan parameter rusak */
    }
  }, []);

  const setPostParam = (key: "negara" | "bulan" | "fee", value: string) => {
    const next = { ...postParams, [key]: value };
    setPostParams(next);
    try {
      localStorage.setItem(
        "jt_post_params",
        JSON.stringify({ negara: next.negara, fee: next.fee }),
      );
    } catch {
      /* abaikan */
    }
  };

  const stage = stages.find(s => s.stage === stageNo);
  const items = useMemo(
    () => tasks.filter(t => t.stage === stageNo).sort((a, b) => a.id - b.id),
    [tasks, stageNo],
  );
  const activeTask = items.find(t => t.id === activeTaskId) ?? items[0] ?? null;

  const target = settings.targetComments || 20;

  /** Link dipisahkan per tab: soft dicatat dulu, baru hard. */
  const tabPosts = useMemo(
    () => posts.filter(p => (p.commentTone === "hard" ? "hard" : "soft") === tab),
    [posts, tab],
  );
  const pendingPosts = useMemo(() => tabPosts.filter(p => !p.saved), [tabPosts]);
  const donePosts = useMemo(() => tabPosts.filter(p => p.saved), [tabPosts]);

  /** Paginasi: tiap kelompok daftar dibagi per PAGE_SIZE. */
  const pendingTotalPages = Math.max(1, Math.ceil(pendingPosts.length / PAGE_SIZE));
  const doneTotalPages = Math.max(1, Math.ceil(donePosts.length / PAGE_SIZE));
  const pendingSlice = pendingPosts.slice(
    (Math.min(pendingPage, pendingTotalPages) - 1) * PAGE_SIZE,
    Math.min(pendingPage, pendingTotalPages) * PAGE_SIZE,
  );
  const doneSlice = donePosts.slice(
    (Math.min(donePage, doneTotalPages) - 1) * PAGE_SIZE,
    Math.min(donePage, doneTotalPages) * PAGE_SIZE,
  );

  const totalMarked = posts.filter(p => p.saved).length;
  const globalPercent = Math.min(100, Math.round((totalMarked / Math.max(1, target)) * 100));
  /** Panjang bar progres (persen) untuk bagian yang sudah dikomen & yang masih terkumpul. */
  const donePercent = Math.min(100, (totalMarked / Math.max(1, target)) * 100);
  const pendingPercent = Math.min(
    100 - donePercent,
    ((posts.length - totalMarked) / Math.max(1, target)) * 100,
  );

  const fillWa = (text: string) => text.replace(/\{wa\}/g, settings.waNumber || "nomor WA");

  /** Nada komentar mengikuti tab link-nya. */
  const toneOfPost = (post: SearchPost): "soft" | "hard" =>
    post.commentTone === "hard" ? "hard" : "soft";

  const patchPost = async (post: SearchPost, payload: Record<string, unknown>) => {
    const updated = await api<SearchPost>(`/search-jastiper/posts/${post.id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    setPosts(prev => prev.map(p => (p.id === updated.id ? updated : p)));
    return updated;
  };

  /** Kalau nomor WA diganti, nomor lama di komentar yang tersimpan ikut diganti. */
  const replaceWaInComments = async (oldWa: string, newWa: string) => {
    if (!oldWa || !newWa || oldWa === newWa) return;
    const affected = posts.filter(p => p.commentText.includes(oldWa));
    for (const p of affected) {
      try {
        await patchPost(p, { commentText: p.commentText.split(oldWa).join(newWa) });
      } catch {
        /* biarkan, tidak fatal */
      }
    }
  };

  const saveSettings = async (patch: Partial<SearchSettings>) => {
    const oldWa = savedWaRef.current;
    setSettings(prev => ({ ...prev, ...patch }));
    try {
      const updated = await api<SearchSettings>("/search-jastiper/settings", {
        method: "PUT",
        body: JSON.stringify({ ...settings, ...patch }),
      });
      setSettings(updated);
      if (patch.waNumber !== undefined) {
        savedWaRef.current = updated.waNumber ?? "";
        await replaceWaInComments(oldWa, patch.waNumber);
      }
    } catch {
      toast({ title: "Gagal menyimpan pengaturan", variant: "destructive" });
    }
  };

  /** Ambil author + isi posting otomatis dari URL (Threads / X). */
  const resolveAuthor = async (url: string) => {
    const res = await api<{ author: string | null; text: string | null }>(
      "/search-jastiper/resolve-author",
      { method: "POST", body: JSON.stringify({ url }) },
    );
    return res;
  };

  /** Tombol deteksi manual di samping input author. */
  const detectAuthor = async () => {
    const url = form.url.trim();
    if (!url) return;
    setDetecting(true);
    try {
      const found = await resolveAuthor(url);
      setForm(f => ({
        ...f,
        author: found.author ?? f.author,
        note: f.note.trim() ? f.note : (found.text ?? "").slice(0, 500),
      }));
      toast({
        title: found.author ? `Author: ${found.author}` : "Author tidak ditemukan",
        description: found.author ? undefined : "Isi manual bila perlu.",
      });
    } catch {
      toast({ title: "Gagal membaca link", variant: "destructive" });
    } finally {
      setDetecting(false);
    }
  };

  const addPost = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (awaitingStart) {
      toast({
        title: "Klik dulu CTA Mulai",
        description: "Jeda hanya berjalan setelah posting sebelumnya selesai dikoment.",
        variant: "destructive",
      });
      return;
    }
    if (cooldown > 0) {
      toast({ title: `Tunggu ${cooldown} detik lagi`, variant: "destructive" });
      return;
    }
    if (!form.url.trim()) {
      toast({ title: "Link posting wajib diisi", variant: "destructive" });
      return;
    }
    let author = form.author.trim();
    let note = form.note.trim();
    // Author & isi posting diambil otomatis dari link kalau belum diisi manual.
    if (!author || !note) {
      try {
        const found = await resolveAuthor(form.url.trim());
        if (!author && found.author) author = found.author;
        if (!note && found.text) note = found.text.slice(0, 500);
      } catch {
        /* gagal baca link: biarkan kosong, user bisa isi manual */
      }
    }
    try {
      const created = await api<SearchPost>("/search-jastiper/posts", {
        method: "POST",
        body: JSON.stringify({ ...form, author, note, commentTone: tab }),
      });
      // Link baru BELUM dihitung tersimpan: harus ada penanda "sudah komen".
      setPosts(prev => [...prev, { ...created, saved: false, commentedAt: null }]);
      setForm({ platform: "threads", url: "", author: "", note: "" });
      // Jeda TIDAK jalan otomatis: user harus klik CTA "Mulai" dulu.
      setAwaitingStart(true);
      setGatePostId(created.id);
    } catch (err) {
      toast({
        title: "Gagal menyimpan link",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    }
  };

  /**
   * CTA "Mulai": penanda user baru saja selesai mengoment posting sebelumnya.
   * baru setelah jeda selesai, posting berikutnya boleh ditambahkan.
   */
  const startCooldown = () => {
    setAwaitingStart(false);
    setGatePostId(null);
    setCooldown(SAVE_COOLDOWN_SEC);
  };

  /** Menandai / membatalkan penanda "sudah komen" pada sebuah link. */
  const toggleMarked = async (post: SearchPost) => {
    try {
      await patchPost(post, { saved: !post.saved, commented: !post.saved });
    } catch {
      toast({ title: "Gagal menyimpan status", variant: "destructive" });
    }
  };

  const deletePost = async (post: SearchPost) => {
    try {
      await api(`/search-jastiper/posts/${post.id}`, { method: "DELETE" });
      setPosts(prev => prev.filter(x => x.id !== post.id));
      // Posting yang jadi pemicu gerbang jeda dihapus → gerbang ikut lepas.
      if (gatePostId === post.id) {
        setAwaitingStart(false);
        setGatePostId(null);
      }
    } catch {
      toast({ title: "Gagal menghapus posting", variant: "destructive" });
    }
  };

  const generateComment = async (post: SearchPost, index: number) => {
    const tone = toneOfPost(post);
    setBusyId(post.id);
    try {
      const res = await api<{ text: string }>("/search-jastiper/generate-comment", {
        method: "POST",
        body: JSON.stringify({
          tone,
          waNumber: settings.waNumber,
          postText: post.note || post.url,
          variant: index + 1,
        }),
      });
      const text = res.text?.trim() || fillWa(FALLBACK_COMMENT[tone]);
      await patchPost(post, { commentText: text, commentTone: tone });
    } catch (err) {
      toast({
        title: "Gagal membuat komentar",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setBusyId(null);
    }
  };

  /** Naskah posting dengan parameter yang sudah diisi (negara / bulan / fee / WA). */
  const formatText = (tone: "soft" | "hard") => {
    const fee = postParams.fee.trim() || DEFAULT_POST_PARAMS.fee;
    return POST_FORMAT[tone]
      .replace(/\{negara\}/g, postParams.negara.trim() || DEFAULT_POST_PARAMS.negara)
      .replace(/\{bulan\}/g, postParams.bulan.trim() || currentMonth())
      .replace(/\{fee\}/g, tone === "hard" ? fee.toUpperCase() : fee)
      .replace(/\{wa\}/g, settings.waNumber || "nomor WA");
  };

  /** Naskah yang tampil di field: versi editan user, kalau ada. */
  const captionValue = (tone: "soft" | "hard") => captions[tone] ?? formatText(tone);

  /** Kembalikan naskah ke format dari parameter (dan buang editan yang tersimpan). */
  const resetCaption = (tone: "soft" | "hard") => {
    setCaptions(prev => {
      const next = { ...prev };
      delete next[tone];
      return next;
    });
    savePosting(tone, { caption: "" }, true);
  };

  /** Simpan URL posting + naskah + tanda sudah posting (per nada, per tanggal). */
  const savePosting = async (
    tone: "soft" | "hard",
    patch: { url?: string; posted?: boolean; caption?: string },
    silent = false,
  ) => {
    const current = postings[tone] ?? { url: "", caption: "", posted: false, saved: false };
    const payload = {
      url: patch.url ?? current.url,
      caption: patch.caption ?? captionValue(tone),
      posted: patch.posted ?? current.posted,
    };
    setPostingBusy(tone);
    try {
      const row = await api<{ url: string; caption: string; posted: boolean }>(
        "/daily-task/postings",
        {
          method: "PUT",
          body: JSON.stringify({ date, tone, ...payload }),
        },
      );
      setPostings(prev => ({
        ...prev,
        [tone]: {
          url: row.url,
          caption: row.caption ?? "",
          posted: row.posted,
          saved: true,
        },
      }));
      if (!silent) toast({ title: "Tersimpan" });
    } catch (err) {
      toast({
        title: "Gagal menyimpan posting",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setPostingBusy(null);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Disalin" });
    } catch {
      toast({ title: "Gagal menyalin", variant: "destructive" });
    }
  };

  const toggleDone = async (task: TaskRow) => {
    setSaving(true);
    try {
      const nextStatus = task.status === "done" ? "todo" : "done";
      const updated = await api<TaskRow>(`/daily-task/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setTasks(prev => prev.map(t => (t.id === updated.id ? updated : t)));
    } catch (err) {
      toast({
        title: "Gagal menyimpan status",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[hsl(var(--primary))]" />
      </div>
    );
  }

  const isCollector = stageNo === 1 && activeTask?.title.startsWith("Kumpulkan link posting jastip");
  const isPosting = stageNo === 1 && activeTask?.title.startsWith("Buat posting jastip");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <button
          type="button"
          onClick={() => navigate(`/daily-task/${date}`)}
          className="text-body font-bold text-[hsl(var(--primary))] hover:underline"
        >
          &larr; Kembali ke daftar tahap
        </button>
        <h1 className="text-2xl sm:text-display text-ink font-extrabold mt-1">
          Tahap {stageNo} · {stage?.title}
        </h1>
        <p className="text-caption font-medium text-gray-500 mt-0.5">{fmtDateLong(date)}</p>
      </div>

      {/* Sub task */}
      <div className="flex flex-wrap gap-2">
        {items.map((t, i) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTaskId(t.id)}
            className={[
              "rounded-xl border px-3.5 py-2 text-left transition-colors",
              activeTask?.id === t.id
                ? "border-[hsl(var(--primary))] bg-blue-50"
                : "border-gray-200 bg-white hover:border-gray-300",
            ].join(" ")}
          >
            <span className="flex items-center gap-2">
              <span
                className={[
                  "flex h-6 w-6 items-center justify-center rounded-lg text-label font-bold",
                  t.status === "done" ? "bg-[#18a05e] text-white" : "bg-[hsl(var(--primary))] text-white",
                ].join(" ")}
              >
                {t.status === "done" ? <CheckCircle2 className="w-3.5 h-3.5" /> : i + 1}
              </span>
              <span className="text-caption font-bold text-ink">{t.title}</span>
            </span>
          </button>
        ))}
      </div>

      {activeTask && (
        <section className="overflow-hidden rounded-2xl bg-white shadow-soft">
          <header className="bg-gray-900 px-5 py-3">
            <h3 className="text-body font-bold text-white">{activeTask.title}</h3>
          </header>

          <div className="px-5 py-4 space-y-4">
            {/* ── Panduan + pengaturan (accordion, default minimize) ── */}
            <Accordion type="single" collapsible className="rounded-2xl border border-gray-200 bg-gray-50/60">
              <AccordionItem value="panduan" className="border-0">
                <AccordionTrigger className="rounded-2xl px-4 py-3 hover:no-underline">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-caption font-bold uppercase tracking-wider text-ink">
                      Panduan &amp; Pengaturan
                    </span>
                    <span className="hidden items-center gap-2 sm:flex">
                      <span className="rounded-lg bg-white px-2 py-0.5 text-label font-bold text-gray-500 ring-1 ring-gray-200">
                        WA {settings.waNumber || "—"}
                      </span>
                      {isCollector && (
                        <span className="rounded-lg bg-white px-2 py-0.5 text-label font-bold text-gray-500 ring-1 ring-gray-200">
                          Target {settings.targetComments || target}
                        </span>
                      )}
                    </span>
                  </span>
                </AccordionTrigger>
                <AccordionContent className="px-4 pb-4 pt-0">
                  <div className="space-y-4">
                    {activeTask.steps.length > 0 && (
                      <div>
                        <h4 className="text-caption font-bold uppercase tracking-wider text-gray-500">
                          Langkah kerja
                        </h4>
                        <ol className="mt-2 space-y-2">
                          {activeTask.steps.map((step, i) => (
                            <li key={i} className="flex gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-gray-200">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--primary))] text-label font-bold text-white">
                                {i + 1}
                              </span>
                              <p className="min-w-0 flex-1 text-caption font-medium leading-snug text-ink">
                                {step}
                              </p>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {/* ── Pengaturan nomor WA ── */}
                    {(isCollector || isPosting) && (
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="text-label font-bold uppercase tracking-wider text-gray-500">
                            Nomor WhatsApp
                          </label>
                          <Input
                            value={settings.waNumber}
                            onChange={e => setSettings(s => ({ ...s, waNumber: e.target.value }))}
                            onBlur={() => saveSettings({ waNumber: settings.waNumber })}
                            placeholder="081234567890"
                            className="h-11 rounded-xl text-body font-medium mt-1"
                          />
                        </div>
                        {isCollector && (
                          <div>
                            <label className="text-label font-bold uppercase tracking-wider text-gray-500">
                              Target posting
                            </label>
                            <Input
                              type="number"
                              value={settings.targetComments}
                              onChange={e =>
                                setSettings(s => ({ ...s, targetComments: Number(e.target.value) || 20 }))
                              }
                              onBlur={() => saveSettings({ targetComments: settings.targetComments })}
                              className="h-11 rounded-xl text-body font-medium mt-1"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            {/* ── Kumpulkan posting target ── */}
            {isCollector && (
              <section className="overflow-hidden rounded-2xl border border-gray-200">
                <header className="flex flex-wrap items-center justify-between gap-3 bg-gray-900 px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[hsl(var(--primary))] text-sm font-bold text-white">
                      A
                    </span>
                    <div>
                      <h2 className="text-subtitle font-bold text-white">Kumpulkan Posting Target</h2>
                      <p className="text-caption font-medium text-gray-300">
                        TANDAI SETELAH DIKOMEN · YANG SUDAH DIKOMEN PINDAH KE KELOMPOK BAWAH
                      </p>
                    </div>
                  </div>
                  <span className="rounded-xl bg-white/15 px-3 py-2 text-body font-bold text-white">
                    {cooldown > 0
                      ? `Jeda ${cooldown} detik`
                      : awaitingStart
                        ? "Klik Mulai"
                        : `Jeda ${SAVE_COOLDOWN_SEC} detik`}
                  </span>
                </header>

                <div className="px-5 py-5">
                  {/* Tab: soft dicatat dulu, baru hard */}
                  <div className="flex flex-wrap gap-2">
                    {(["soft", "hard"] as const).map(t => {
                      const tonePosts = posts.filter(
                        p => (p.commentTone === "hard" ? "hard" : "soft") === t,
                      );
                      const toneDone = tonePosts.filter(p => p.saved).length;
                      const active = tab === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            setTab(t);
                            setPendingPage(1);
                            setDonePage(1);
                          }}
                          className={cn(
                            "flex h-11 items-center gap-2 rounded-xl px-4 text-caption font-bold uppercase tracking-wider transition-colors",
                            active
                              ? "bg-[hsl(var(--primary))] text-white hover:bg-blue-700"
                              : "bg-white text-gray-600 ring-2 ring-gray-200 hover:ring-gray-300",
                          )}
                        >
                          {t === "soft" ? "Soft Selling" : "Hard Selling"}
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-label font-bold",
                              active ? "bg-white/20 text-white" : "bg-gray-100 text-gray-500",
                            )}
                            title={`${toneDone} sudah dikomen dari ${tonePosts.length} link terkumpul`}
                          >
                            {toneDone > 0 && (
                              <span
                                className={cn(
                                  "inline-flex items-center gap-0.5 rounded px-1",
                                  active ? "bg-white/25" : "bg-[#18a05e]/15 text-[#18a05e]",
                                )}
                              >
                                <Check className="h-3 w-3" />
                                {toneDone}
                              </span>
                            )}
                            {tonePosts.length} link
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Progres: bar biasa + angka besar, enak dibaca berapa pun targetnya */}
                  <div className="mt-5 rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <p className="text-label font-bold uppercase tracking-wider text-gray-500">
                          Progress pengumpulan
                        </p>
                        <p className="mt-0.5 flex items-baseline gap-1.5">
                          <span className="text-2xl sm:text-display font-extrabold leading-none text-ink">
                            {totalMarked}
                          </span>
                          <span className="text-subtitle font-bold text-gray-400">
                            / {target} posting dikomen
                          </span>
                        </p>
                      </div>
                      <span
                        className={cn(
                          "rounded-xl px-3 py-1.5 text-xl sm:text-title font-extrabold",
                          globalPercent >= 100
                            ? "bg-[#18a05e] text-white"
                            : "bg-[hsl(var(--primary))] text-white",
                        )}
                      >
                        {globalPercent >= 100
                          ? "100%"
                          : globalPercent === 0 && totalMarked > 0
                            ? "<1%"
                            : `${globalPercent}%`}
                      </span>
                    </div>

                    {/* Bar progres biasa: biru = sudah dikomen, biru muda = terkumpul */}
                    <div className="mt-4 flex h-4 w-full overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full bg-[hsl(var(--primary))] transition-all duration-300"
                        style={{ width: `${donePercent}%`, minWidth: totalMarked > 0 ? 6 : 0 }}
                      />
                      <div
                        className="h-full bg-sky-200 transition-all duration-300"
                        style={{ width: `${pendingPercent}%` }}
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-label font-medium text-gray-500">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[hsl(var(--primary))]" />
                        Sudah dikomen ({totalMarked})
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-sky-200" />
                        Terkumpul, belum dikomen ({posts.length - totalMarked})
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-gray-100" />
                        Sisa slot ({Math.max(0, target - posts.length)})
                      </span>
                    </div>
                  </div>

                  {/* CTA Mulai: jeda 20 detik hanya berjalan setelah user menekan tombol ini */}
                  {awaitingStart && (
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[hsl(var(--primary))]/30 bg-[hsl(var(--primary))]/5 px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--primary))] text-white">
                          <Play className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-body font-bold uppercase tracking-wider text-ink">
                            Posting baru sudah tersimpan
                          </p>
                          <p className="text-caption font-medium text-gray-600">
                            Selesai mengoment posting terakhir? Tekan Mulai untuk menjalankan jeda{" "}
                            {SAVE_COOLDOWN_SEC} detik sebelum menambah posting baru.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={startCooldown}
                        className="inline-flex items-center gap-2 rounded-xl bg-[hsl(var(--primary))] px-4 py-2.5 text-body font-bold uppercase tracking-wide text-white transition-colors hover:bg-blue-700"
                      >
                        <Play className="h-4 w-4" />
                        Mulai
                      </button>
                    </div>
                  )}

                  {/* Hitung mundur jeda */}
                  {cooldown > 0 && (
                    <div className="mt-5 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-white">
                        <Timer className="h-4 w-4" />
                      </span>
                      <div className="flex-1">
                        <p className="text-body font-bold uppercase tracking-wider text-amber-900">
                          Menunggu jeda — {cooldown} detik lagi
                        </p>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-amber-200">
                          <div
                            className="h-full rounded-full bg-amber-500 transition-all duration-1000 ease-linear"
                            style={{
                              width: `${((SAVE_COOLDOWN_SEC - cooldown) / SAVE_COOLDOWN_SEC) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={addPost}
                    className="grid gap-2.5 mt-5 sm:grid-cols-[130px_1fr_170px_auto]"
                  >
                    <select
                      value={form.platform}
                      onChange={e =>
                        setForm(f => ({ ...f, platform: e.target.value as "threads" | "x" }))
                      }
                      className="h-11 rounded-xl border border-border bg-white px-3 text-body font-bold"
                    >
                      <option value="threads">Threads</option>
                      <option value="x">X</option>
                    </select>
                    <Input
                      value={form.url}
                      onChange={e => setForm(f => ({ ...f, url: e.target.value }))}
                      placeholder="URL posting target"
                      className="h-11 rounded-xl text-body font-medium"
                      required
                    />
                    <div className="relative">
                      <Input
                        value={form.author}
                        onChange={e => setForm(f => ({ ...f, author: e.target.value }))}
                        placeholder="Author (otomatis)"
                        className="h-11 rounded-xl pr-10 text-body font-medium"
                      />
                      <button
                        type="button"
                        onClick={detectAuthor}
                        disabled={!form.url.trim() || detecting}
                        title="Ambil author dari link"
                        className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-[hsl(var(--primary))] disabled:opacity-40"
                      >
                        {detecting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <UserSearch className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <Button
                      type="submit"
                      disabled={cooldown > 0 || awaitingStart}
                      className="rounded-xl h-11 px-4 text-body font-bold uppercase tracking-wide bg-[hsl(var(--primary))] hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Plus className="w-4 h-4" />
                      {cooldown > 0 ? `${cooldown} dtk` : awaitingStart ? "Klik Mulai dulu" : "Tambah"}
                    </Button>
                  </form>
                  <p className="mt-2 text-label font-medium text-gray-500">
                    Author &amp; isi posting diambil otomatis dari link saat disimpan.
                  </p>

                  {tabPosts.length > 0 && (
                    <div className="mt-6 space-y-5">
                      {/* Filter status: pending / done */}
                      <div className="flex flex-wrap items-center gap-2">
                        {(
                          [
                            { key: "all", label: "Semua" },
                            { key: "pending", label: "Belum dikomen" },
                            { key: "done", label: "Sudah dikomen" },
                          ] as const
                        ).map(f => (
                          <button
                            key={f.key}
                            type="button"
                            onClick={() => {
                              setListFilter(f.key);
                              setPendingPage(1);
                              setDonePage(1);
                            }}
                            className={cn(
                              "rounded-lg px-3 py-1.5 text-label font-bold uppercase tracking-wider transition-colors",
                              listFilter === f.key
                                ? "bg-gray-900 text-white"
                                : "bg-white text-gray-500 ring-1 ring-gray-200 hover:bg-gray-50",
                            )}
                          >
                            {f.label}
                            <span className="ml-1.5 opacity-70">
                              {f.key === "all"
                                ? tabPosts.length
                                : f.key === "pending"
                                  ? pendingPosts.length
                                  : donePosts.length}
                            </span>
                          </button>
                        ))}
                      </div>

                      {/* Grup: belum dikomen */}
                      {listFilter !== "done" && pendingPosts.length > 0 && (
                        <section>
                          <h4 className="flex items-center gap-2 text-label font-bold uppercase tracking-widest text-gray-500">
                            <span className="h-2 w-2 rounded-full bg-amber-400" />
                            Belum dikomen ({pendingPosts.length})
                          </h4>
                          <ul className="mt-3 space-y-3">
                            {pendingSlice.map((p, i) => (
                              <PostCard
                                key={p.id}
                                post={p}
                                index={(pendingPage - 1) * PAGE_SIZE + i + 1}
                                tone={toneOfPost(p)}
                                commentText={p.commentText}
                                hasComment={p.commentText.trim().length > 0}
                                busy={busyId === p.id}
                                onToggle={() => toggleMarked(p)}
                                onDelete={() => deletePost(p)}
                                onGenerate={() => generateComment(p, i)}
                                onCopy={() => copy(p.commentText)}
                              />
                            ))}
                          </ul>
                          <Pager
                            page={Math.min(pendingPage, pendingTotalPages)}
                            totalPages={pendingTotalPages}
                            onChange={setPendingPage}
                          />
                        </section>
                      )}

                      {/* Grup: sudah dikomen */}
                      {listFilter !== "pending" && donePosts.length > 0 && (
                        <section>
                          <h4 className="flex items-center gap-2 text-label font-bold uppercase tracking-widest text-gray-500">
                            <span className="h-2 w-2 rounded-full bg-[#18a05e]" />
                            Sudah dikomen ({donePosts.length})
                          </h4>
                          <ul className="mt-3 space-y-3">
                            {doneSlice.map((p, i) => (
                              <PostCard
                                key={p.id}
                                post={p}
                                index={(donePage - 1) * PAGE_SIZE + i + 1}
                                tone={toneOfPost(p)}
                                commentText={p.commentText}
                                hasComment={p.commentText.trim().length > 0}
                                busy={busyId === p.id}
                                onToggle={() => toggleMarked(p)}
                                onDelete={() => deletePost(p)}
                                onGenerate={() => generateComment(p, i)}
                                onCopy={() => copy(p.commentText)}
                              />
                            ))}
                          </ul>
                          <Pager
                            page={Math.min(donePage, doneTotalPages)}
                            totalPages={doneTotalPages}
                            onChange={setDonePage}
                          />
                        </section>
                      )}

                      {tabPosts.length === 0 && (
                        <p className="mt-6 rounded-xl bg-gray-50 px-4 py-6 text-center text-caption font-medium text-gray-500">
                          Belum ada posting di tab ini. Tambahkan link lewat form di atas.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* ── Posting jastip (sub task 2): format naskah + simpan URL posting ── */}
            {isPosting && (
              <section className="space-y-4">
                {/* Parameter naskah: negara, bulan, fee */}
                <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-label font-bold uppercase tracking-wider text-gray-500">
                      Parameter naskah
                    </h4>
                    <span className="text-label font-medium text-gray-500">
                      Target: 1 soft selling + 1 hard selling
                    </span>
                  </div>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                    <div>
                      <label className="text-label font-bold uppercase tracking-wider text-gray-500">
                        Negara
                      </label>
                      <Input
                        value={postParams.negara}
                        onChange={e => setPostParam("negara", e.target.value)}
                        placeholder="CHINA"
                        className="h-11 rounded-xl text-body font-medium mt-1"
                      />
                    </div>
                    <div>
                      <label className="text-label font-bold uppercase tracking-wider text-gray-500">
                        Bulan
                      </label>
                      <Input
                        value={postParams.bulan}
                        onChange={e => setPostParam("bulan", e.target.value)}
                        placeholder={currentMonth()}
                        className="h-11 rounded-xl text-body font-medium mt-1"
                      />
                    </div>
                    <div>
                      <label className="text-label font-bold uppercase tracking-wider text-gray-500">
                        Fee
                      </label>
                      <Input
                        value={postParams.fee}
                        onChange={e => setPostParam("fee", e.target.value)}
                        placeholder="2.2jt"
                        className="h-11 rounded-xl text-body font-medium mt-1"
                      />
                    </div>
                  </div>
                </div>

                {(["soft", "hard"] as const).map(k => {
                  const posting = postings[k] ?? {
                    url: "",
                    caption: "",
                    posted: false,
                    saved: false,
                  };
                  const text = captionValue(k);
                  return (
                    <div key={k} className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                      {/* Kepala kartu */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 bg-gray-50/70 px-4 py-3">
                        <span className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              "rounded-lg px-2 py-1 text-label font-bold uppercase tracking-wider ring-1",
                              k === "hard"
                                ? "bg-purple-50 text-purple-700 ring-purple-200"
                                : "bg-sky-50 text-sky-700 ring-sky-200",
                            )}
                          >
                            {k === "hard" ? "Hard Selling" : "Soft Selling"}
                          </span>
                          {k === "hard" && (
                            <span className="rounded-lg bg-white px-2 py-1 text-label font-bold uppercase tracking-wider text-gray-500 ring-1 ring-gray-200">
                              Format utama
                            </span>
                          )}
                          {posting.posted && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#18a05e] px-2 py-1 text-label font-bold uppercase tracking-wider text-white">
                              <Check className="w-3.5 h-3.5" />
                              Sudah posting
                            </span>
                          )}
                        </span>
                      </div>

                      {/* Field naskah */}
                      <div className="px-4 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-label font-bold uppercase tracking-wider text-gray-500">
                            Naskah {k === "hard" ? "hard selling" : "soft selling"}
                          </label>
                          <span className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => resetCaption(k)}
                              title="Kembalikan naskah ke format dari parameter"
                              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-label font-bold uppercase tracking-wider text-gray-500 ring-1 ring-gray-200 transition-colors hover:text-[hsl(var(--primary))]"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Reset format
                            </button>
                            <button
                              type="button"
                              onClick={() => copy(text)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[hsl(var(--primary))] px-2.5 py-1 text-label font-bold uppercase tracking-wider text-white transition-colors hover:bg-blue-700"
                            >
                              <ClipboardCopy className="w-3.5 h-3.5" />
                              Salin
                            </button>
                          </span>
                        </div>
                        <Textarea
                          value={text}
                          onChange={e => setCaptions(prev => ({ ...prev, [k]: e.target.value }))}
                          onBlur={() => savePosting(k, { caption: text }, true)}
                          rows={8}
                          className="mt-1.5 resize-y rounded-xl text-body leading-relaxed"
                        />
                      </div>

                      {/* Field URL posting */}
                      <div className="border-t border-gray-100 bg-gray-50/50 px-4 py-3">
                        <label className="text-label font-bold uppercase tracking-wider text-gray-500">
                          URL posting
                        </label>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <Input
                            value={posting.url}
                            onChange={e =>
                              setPostings(prev => ({
                                ...prev,
                                [k]: {
                                  ...(prev[k] ?? {
                                    caption: "",
                                    posted: false,
                                    saved: false,
                                  }),
                                  url: e.target.value,
                                },
                              }))
                            }
                            placeholder="https://www.threads.com/share/..."
                            className="h-11 min-w-0 flex-1 rounded-xl text-body font-medium"
                          />
                          <button
                            type="button"
                            onClick={() => savePosting(k, { url: posting.url })}
                            disabled={postingBusy === k}
                            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[hsl(var(--primary))] px-4 text-label font-bold uppercase tracking-wider text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                          >
                            {postingBusy === k ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            Simpan
                          </button>
                          <button
                            type="button"
                            onClick={() => savePosting(k, { posted: !posting.posted })}
                            disabled={postingBusy === k}
                            className={cn(
                              "inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-label font-bold uppercase tracking-wider transition-colors disabled:opacity-50",
                              posting.posted
                                ? "bg-[#18a05e] text-white hover:bg-emerald-700"
                                : "bg-white text-gray-600 ring-1 ring-gray-200 hover:text-[hsl(var(--primary))]",
                            )}
                          >
                            <Check className="w-3.5 h-3.5" />
                            {posting.posted ? "Batalkan Posting" : "Tandai Posting"}
                          </button>
                        </div>
                        {posting.saved && posting.url && (
                          <p className="mt-2 truncate text-label font-medium text-gray-500">
                            Tersimpan:{" "}
                            <a
                              href={posting.url}
                              target="_blank"
                              rel="noreferrer"
                              className="underline hover:text-[hsl(var(--primary))]"
                            >
                              {posting.url}
                            </a>
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Selesai */}
            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4">
              <Button
                onClick={() => toggleDone(activeTask)}
                disabled={saving}
                className={
                  activeTask.status === "done"
                    ? "rounded-xl bg-white border-2 border-gray-200 hover:bg-gray-50 font-bold h-10 px-4 text-caption uppercase tracking-wider text-gray-600"
                    : "rounded-xl bg-[#18a05e] hover:bg-emerald-700 font-bold h-10 px-4 text-caption uppercase tracking-wider text-white"
                }
              >
                {activeTask.status === "done" ? "Batalkan Selesai" : "Tandai Selesai"}
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
