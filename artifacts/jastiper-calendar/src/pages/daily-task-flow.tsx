import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useRoute } from "wouter";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  Eye,
  Loader2,
  Lock,
  Play,
  Unlock,
} from "lucide-react";
import {
  api,
  fmtDateLong,
  StageDef,
  STAGE_FALLBACK,
  TaskRow,
  todayStr,
} from "@/lib/daily-task";

type Tab = "materi" | "rekap";

interface Settings {
  youtubeUrl: string;
  blockers: string;
  nextPlan: string;
}

export default function DailyTaskFlowPage() {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [, params] = useRoute("/daily-task/:date");
  const date = params?.date ?? todayStr();

  const [stages, setStages] = useState<StageDef[]>(STAGE_FALLBACK);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [settings, setSettings] = useState<Settings>({ youtubeUrl: "", blockers: "", nextPlan: "" });
  const [tab, setTab] = useState<Tab>("materi");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [ownerPreview, setOwnerPreview] = useState(
    () => typeof localStorage !== "undefined" && localStorage.getItem("jt_owner_preview") === "1",
  );

  useEffect(() => {
    api<StageDef[]>("/daily-task/stages").then(setStages).catch(() => setStages(STAGE_FALLBACK));
    api<Settings>("/daily-task/settings")
      .then(s =>
        setSettings({
          youtubeUrl: s.youtubeUrl ?? "",
          blockers: s.blockers ?? "",
          nextPlan: s.nextPlan ?? "",
        }),
      )
      .catch(() => undefined);
  }, []);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      let rows = await api<TaskRow[]>(`/daily-task/tasks?date=${date}`);
      if (rows.length === 0) {
        const res = await api<{ created: number; tasks: TaskRow[] }>("/daily-task/tasks/generate", {
          method: "POST",
          body: JSON.stringify({ date }),
        });
        rows = res.tasks;
      }
      setTasks(rows);
    } catch (err) {
      toast({
        title: "Gagal memuat task",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [date, toast]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const stageCards = useMemo(
    () =>
      stages.map(s => {
        const items = tasks.filter(t => t.stage === s.stage);
        const done = items.filter(t => t.status === "done").length;
        return {
          stage: s,
          items,
          done,
          percent: items.length === 0 ? 0 : Math.round((done / items.length) * 100),
          complete: items.length > 0 && done === items.length,
        };
      }),
    [stages, tasks],
  );

  /** Tahap berikutnya terkunci sampai tahap sebelumnya selesai. */
  const isStageOpen = useCallback(
    (stageNo: number) => {
      if (ownerPreview) return true;
      if (stageNo <= 1) return true;
      const prev = stageCards.find(c => c.stage.stage === stageNo - 1);
      if (!prev) return true;
      if (prev.items.length === 0) return true;
      return prev.complete;
    },
    [ownerPreview, stageCards],
  );

  const totalTasks = tasks.length;
  const doneTasks = tasks.filter(t => t.status === "done").length;
  const doneStages = stageCards.filter(c => c.complete).length;
  const overallPercent = totalTasks === 0 ? 0 : Math.round((doneTasks / totalTasks) * 100);

  const saveSettings = async (patch: Partial<Settings>) => {
    setSaving(true);
    try {
      const updated = await api<Settings>("/daily-task/settings", {
        method: "PUT",
        body: JSON.stringify(patch),
      });
      setSettings(prev => ({
        youtubeUrl: updated.youtubeUrl ?? prev.youtubeUrl,
        blockers: updated.blockers ?? "",
        nextPlan: updated.nextPlan ?? "",
      }));
      toast({ title: "Tersimpan" });
    } catch (err) {
      toast({
        title: "Gagal menyimpan",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const togglePreview = () => {
    const next = !ownerPreview;
    setOwnerPreview(next);
    localStorage.setItem("jt_owner_preview", next ? "1" : "0");
  };

  const recapRows = tasks.filter(t => t.status === "done");

  const recapText = useMemo(() => {
    const lines = [
      `Rekap Task Harian — ${fmtDateLong(date)}`,
      `Tahap selesai: ${doneStages}/${stages.length} · Sub task selesai: ${doneTasks}/${totalTasks}`,
      "",
      ...recapRows.map(
        t =>
          `- [Tahap ${t.stage}] ${t.title} (${
            t.completedAt
              ? new Date(t.completedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
              : "-"
          })${t.resultNote.trim() ? `\n  ${t.resultNote.trim()}` : ""}`,
      ),
    ];
    if (settings.blockers.trim()) lines.push("", `Kendala: ${settings.blockers.trim()}`);
    if (settings.nextPlan.trim()) lines.push(`Rencana besok: ${settings.nextPlan.trim()}`);
    return lines.join("\n");
  }, [
    date,
    doneStages,
    stages.length,
    doneTasks,
    totalTasks,
    recapRows,
    settings.blockers,
    settings.nextPlan,
  ]);

  const copyRecap = async () => {
    try {
      await navigator.clipboard.writeText(recapText);
      toast({ title: "Rekap disalin" });
    } catch {
      toast({
        title: "Gagal menyalin",
        description: "Salin manual dari teks rekap.",
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[hsl(var(--primary))]" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => navigate("/daily-task")}
            className="text-body font-bold text-[hsl(var(--primary))] hover:underline"
          >
            &larr; Kembali ke kalender
          </button>
          <h1 className="text-2xl sm:text-display text-ink font-extrabold mt-1">{fmtDateLong(date)}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={togglePreview}
            className="rounded-xl font-bold h-10 px-3.5 text-caption uppercase tracking-wider"
          >
            {ownerPreview ? <Unlock className="w-4 h-4 mr-2" /> : <Eye className="w-4 h-4 mr-2" />}
            {ownerPreview ? "Pratinjau aktif" : "Pratinjau pemilik"}
          </Button>
          {settings.youtubeUrl && (
            <a
              href={settings.youtubeUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-[hsl(var(--primary))] px-3.5 py-2 text-caption font-bold uppercase tracking-wider text-[hsl(var(--primary))] hover:bg-blue-50"
            >
              <Play className="w-4 h-4" />
              Video Panduan
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* Progres + tabs */}
      <section className="overflow-hidden rounded-2xl bg-white shadow-soft">
        <header className="flex flex-wrap items-center justify-between gap-3 bg-gray-900 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[hsl(var(--primary))] text-caption font-bold text-white">
              R
            </span>
            <h2 className="text-body font-bold text-white">Progres 6 Tahap</h2>
          </div>
          <p className="text-body text-white font-extrabold leading-none">
            {doneStages}/{stages.length} tahap · {overallPercent}%
          </p>
        </header>

        <div className="px-5 py-4 space-y-4">
          <Progress value={overallPercent} className="h-2.5" />

          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => setTab("materi")}
              className={
                tab === "materi"
                  ? "rounded-xl bg-[hsl(var(--primary))] hover:bg-blue-700 font-bold h-10 px-4 text-caption uppercase tracking-wider"
                  : "rounded-xl bg-white border-2 border-gray-200 font-bold h-10 px-4 text-caption uppercase tracking-wider text-gray-600"
              }
            >
              Materi Hari Ini
            </Button>
            <Button
              onClick={() => setTab("rekap")}
              className={
                tab === "rekap"
                  ? "rounded-xl bg-[hsl(var(--primary))] hover:bg-blue-700 font-bold h-10 px-4 text-caption uppercase tracking-wider"
                  : "rounded-xl bg-white border-2 border-gray-200 font-bold h-10 px-4 text-caption uppercase tracking-wider text-gray-600"
              }
            >
              Rekap Harian
            </Button>
          </div>
        </div>
      </section>

      {tab === "rekap" ? (
        <div className="grid gap-5 lg:grid-cols-3">
          <section className="lg:col-span-2 overflow-hidden rounded-2xl bg-white shadow-soft">
            <header className="flex items-center justify-between gap-3 bg-gray-900 px-5 py-3">
              <h3 className="text-body font-bold text-white">Rekap Task Selesai</h3>
              <button
                type="button"
                onClick={copyRecap}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-label font-bold uppercase tracking-wider text-white hover:bg-white/25"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                Salin
              </button>
            </header>
            <div className="px-5 py-4 space-y-3">
              {recapRows.length === 0 ? (
                <p className="text-caption text-gray-500">Belum ada task yang ditandai selesai hari ini.</p>
              ) : (
                recapRows.map(t => (
                  <div key={t.id} className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5">
                    <p className="text-caption font-bold text-ink">
                      [Tahap {t.stage}] {t.title}
                      <span className="ml-2 text-label font-semibold text-gray-500">
                        {t.completedAt
                          ? new Date(t.completedAt).toLocaleTimeString("id-ID", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : ""}
                      </span>
                    </p>
                    {t.resultNote.trim() ? (
                      <p className="text-caption text-gray-600 mt-1 whitespace-pre-wrap">{t.resultNote}</p>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </section>

          <div className="space-y-5">
            <section className="overflow-hidden rounded-2xl bg-white shadow-soft">
              <header className="bg-gray-900 px-5 py-3">
                <h3 className="text-body font-bold text-white">Kendala</h3>
              </header>
              <div className="px-5 py-4 space-y-3">
                <Textarea
                  value={settings.blockers}
                  onChange={e => setSettings(s => ({ ...s, blockers: e.target.value }))}
                  placeholder="Kendala hari ini…"
                  className="min-h-[80px]"
                />
                <div className="flex justify-end">
                  <Button
                    onClick={() => saveSettings({ blockers: settings.blockers })}
                    disabled={saving}
                    className="rounded-xl bg-[hsl(var(--primary))] hover:bg-blue-700 font-bold h-9 px-3.5 text-caption uppercase tracking-wider"
                  >
                    Simpan
                  </Button>
                </div>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl bg-white shadow-soft">
              <header className="bg-gray-900 px-5 py-3">
                <h3 className="text-body font-bold text-white">Rencana Besok</h3>
              </header>
              <div className="px-5 py-4 space-y-3">
                <Textarea
                  value={settings.nextPlan}
                  onChange={e => setSettings(s => ({ ...s, nextPlan: e.target.value }))}
                  placeholder="Rencana besok…"
                  className="min-h-[80px]"
                />
                <div className="flex justify-end">
                  <Button
                    onClick={() => saveSettings({ nextPlan: settings.nextPlan })}
                    disabled={saving}
                    className="rounded-xl bg-[hsl(var(--primary))] hover:bg-blue-700 font-bold h-9 px-3.5 text-caption uppercase tracking-wider"
                  >
                    Simpan
                  </Button>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border-2 border-amber-200 bg-amber-50 p-4">
              <h3 className="text-body font-bold text-amber-900">Catatan Peraturan</h3>
              <p className="text-caption text-amber-900/90 mt-2 leading-relaxed">
                Pendaftaran IMEI melalui Bea Cukai dibatasi maksimal 2 unit per penumpang, dan ketentuan
                barang bawaan tersebut diperuntukkan bagi pemakaian pribadi, bukan untuk dijual kembali.
                Karena itu jalur yang sah untuk tujuan perdagangan perlu dikonfirmasi lebih dulu kepada
                Bea Cukai.
              </p>
            </section>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {stageCards.map(c => {
            const unlocked = isStageOpen(c.stage.stage);
            return (
              <section
                key={c.stage.stage}
                className={[
                  "flex flex-col overflow-hidden rounded-2xl bg-white shadow-soft",
                  unlocked ? "" : "opacity-70",
                ].join(" ")}
              >
                <header className="flex items-center gap-3 bg-gray-900 px-5 py-3.5">
                  <span
                    className={[
                      "flex h-9 w-9 items-center justify-center rounded-xl text-body font-bold text-white",
                      c.complete ? "bg-[#18a05e]" : "bg-[hsl(var(--primary))]",
                    ].join(" ")}
                  >
                    {c.complete ? <CheckCircle2 className="w-5 h-5" /> : c.stage.stage}
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-subtitle font-bold text-white">Tahap {c.stage.stage}</h2>
                    <p className="text-caption font-medium text-gray-300 truncate">{c.stage.title}</p>
                  </div>
                  {!unlocked && <Lock className="ml-auto w-4 h-4 text-gray-400 shrink-0" />}
                </header>

                <div className="flex flex-1 flex-col px-5 py-4 space-y-3">
                  <p className="text-caption text-gray-600 leading-relaxed">{c.stage.subtitle}</p>

                  <div className="flex items-center gap-3">
                    <Progress value={c.percent} className="h-2 flex-1" />
                    <span className="text-label font-bold uppercase tracking-wider text-gray-500 shrink-0">
                      {c.done}/{c.items.length} task
                    </span>
                  </div>

                  <p className="text-label font-semibold text-gray-500">
                    Kriteria selesai: {c.stage.doneWhen}
                  </p>

                  <div className="mt-auto pt-2 flex justify-end">
                    <Button
                      disabled={!unlocked}
                      onClick={() => navigate(`/daily-task/${date}/stage/${c.stage.stage}`)}
                      className="rounded-xl bg-[hsl(var(--primary))] hover:bg-blue-700 font-bold h-10 px-4 text-caption uppercase tracking-wider disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {c.complete ? "Tinjau Laporan" : c.done > 0 ? "Lanjutkan" : "Mulai"}
                      <Play className="w-3.5 h-3.5 ml-2" />
                    </Button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
