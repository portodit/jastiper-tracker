import { useState, useMemo } from "react";
import {
  format, parseISO, startOfMonth, endOfMonth, eachDayOfInterval,
  isSameDay, isSameMonth, isToday, startOfWeek, endOfWeek,
  addMonths, subMonths, addDays,
} from "date-fns";
import { id as localeId } from "date-fns/locale";
import { Link } from "wouter";
import {
  useGetMonthlyStats, useGetWeeklyBreakdown, useListJastipers,
  useParseJastiperText, useUpdateTarget,
  getGetMonthlyStatsQueryKey, getGetWeeklyBreakdownQueryKey, getListJastipersQueryKey,
  getGetTargetQueryKey,
  JastiperInput, Jastiper,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { JastiperStatusBadge } from "@/components/jastiper-status-badge";
import { JastiperFormDialog } from "@/components/jastiper-form-dialog";
import {
  Sparkles, Loader2, Send, ChevronLeft, ChevronRight,
  MapPin, Smartphone, ArrowRight, Target, Pencil, Check, X,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

type View = "harian" | "mingguan" | "bulanan";

function fmtDate(d: string | Date | null | undefined, fmt = "d MMM") {
  if (!d) return "—";
  return format(typeof d === "string" ? parseISO(d.substring(0, 10)) : d, fmt, { locale: localeId });
}

function useParsedMonth(month: string) {
  const [yr, mo] = month.split("-").map(Number);
  return new Date(yr, mo - 1, 1);
}

// ─── Jastiper micro-card ──────────────────────────────────────────────────────
function JCard({ j, compact = false }: { j: Jastiper; compact?: boolean }) {
  return (
    <Link href={`/jastiper/${j.id}`}>
      <div
        className="group flex flex-col gap-1.5 rounded-lg border border-border bg-card px-3 py-2.5 hover:border-foreground/20 hover:shadow-sm transition-all cursor-pointer"
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-[13px] font-semibold leading-tight group-hover:underline decoration-dotted underline-offset-2">{j.name}</p>
          <JastiperStatusBadge status={j.status ?? "deal"} />
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="flex items-center gap-1 text-[11px] font-medium text-foreground/70">
            <MapPin className="w-3 h-3" />{j.destination}
          </span>
          <span className="flex items-center gap-1 text-[11px] font-semibold text-foreground/80">
            <Smartphone className="w-3 h-3" />{(j.iPhoneQuantity ?? 1)} iPhone
          </span>
        </div>
        {!compact && (
          <div className="flex items-center gap-1.5 text-[11px] text-foreground/60 tabular mt-0.5 flex-wrap">
            <span className="font-medium text-foreground/50">Berangkat:</span>
            <span>{fmtDate(j.departureDate)}</span>
            {j.returnDate && (
              <>
                <ArrowRight className="w-2.5 h-2.5 text-foreground/30" />
                <span className="font-medium text-foreground/50">Pulang:</span>
                <span>{fmtDate(j.returnDate)}</span>
              </>
            )}
          </div>
        )}
        {compact && (
          <div className="flex items-center gap-1.5 text-[11px] text-foreground/60 tabular flex-wrap">
            <span className="font-medium text-foreground/50">Brgkt:</span>
            <span>{fmtDate(j.departureDate)}</span>
          </div>
        )}
      </div>
    </Link>
  );
}

// ─── Editable Target Pill ─────────────────────────────────────────────────────
function TargetPill({ stats, month }: {
  stats: { totalDeal: number; target: number; weeklyTarget: number; progressPercent: number };
  month: string;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [monthly, setMonthly] = useState(String(stats.target));
  const [weekly, setWeekly] = useState(String(stats.weeklyTarget));

  const updateMutation = useUpdateTarget();

  const handleSave = () => {
    const monthlyTarget = parseInt(monthly, 10);
    const weeklyTarget = parseInt(weekly, 10);
    if (isNaN(monthlyTarget) || monthlyTarget < 1) return;
    if (isNaN(weeklyTarget) || weeklyTarget < 1) return;

    updateMutation.mutate(
      { month, data: { monthlyTarget, weeklyTarget } },
      {
        onSuccess: () => {
          toast({ title: "Target berhasil diperbarui" });
          queryClient.invalidateQueries({ queryKey: getGetMonthlyStatsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetTargetQueryKey(month) });
          setEditing(false);
        },
        onError: () => toast({ title: "Gagal update target", variant: "destructive" }),
      }
    );
  };

  const handleCancel = () => {
    setMonthly(String(stats.target));
    setWeekly(String(stats.weeklyTarget));
    setEditing(false);
  };

  const progress = Math.min((stats.totalDeal / stats.target) * 100, 100);

  if (editing) {
    return (
      <div className="flex items-center gap-3 bg-card border rounded-lg px-4 py-2.5 shrink-0">
        <Target className="w-3.5 h-3.5 text-muted-foreground" />
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground w-20">Target/bulan</span>
            <Input
              type="number"
              min={1}
              value={monthly}
              onChange={e => setMonthly(e.target.value)}
              className="h-7 w-16 text-sm text-center"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground w-20">Target/minggu</span>
            <Input
              type="number"
              min={1}
              value={weekly}
              onChange={e => setWeekly(e.target.value)}
              className="h-7 w-16 text-sm text-center"
            />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Button size="icon" variant="default" className="h-6 w-6" onClick={handleSave} disabled={updateMutation.isPending}>
            {updateMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
          </Button>
          <Button size="icon" variant="ghost" className="h-6 w-6" onClick={handleCancel}>
            <X className="w-3 h-3" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 bg-card border rounded-lg px-4 py-2.5 shrink-0 group">
      <Target className="w-3.5 h-3.5 text-muted-foreground" />
      <div>
        <div className="flex items-baseline gap-1">
          <span className="text-xl font-bold tabular">{stats.totalDeal}</span>
          <span className="text-sm text-muted-foreground">/ {stats.target}</span>
          <span className="text-[10px] text-muted-foreground ml-1">bulan</span>
        </div>
        <div className="w-28 h-1 rounded-full bg-muted mt-1 overflow-hidden">
          <div className="h-full bg-foreground rounded-full transition-all" style={{ width: `${progress}%` }} />
        </div>
        <p className="text-[10px] text-muted-foreground mt-0.5">
          Target mingguan: <span className="font-semibold text-foreground">{stats.weeklyTarget}</span>
        </p>
      </div>
      <div className="flex flex-col items-end gap-1">
        <p className="text-[11px] font-semibold tabular">{progress.toFixed(0)}%</p>
        <button
          onClick={() => setEditing(true)}
          className="opacity-0 group-hover:opacity-100 transition-opacity"
          title="Edit target"
        >
          <Pencil className="w-3 h-3 text-muted-foreground hover:text-foreground" />
        </button>
      </div>
    </div>
  );
}

// ─── Harian View ──────────────────────────────────────────────────────────────
function ViewHarian({ jastipers }: { jastipers: Jastiper[] }) {
  const [offset, setOffset] = useState(0);
  const day = addDays(new Date(), offset);
  const dayStr = format(day, "yyyy-MM-dd");

  const events = useMemo(() => {
    const dep: Jastiper[] = [], ret: Jastiper[] = [], pur: Jastiper[] = [];
    jastipers.forEach((j) => {
      if (j.departureDate?.startsWith(dayStr)) dep.push(j);
      if (j.returnDate?.startsWith(dayStr)) ret.push(j);
      if (j.purchaseDate?.startsWith(dayStr)) pur.push(j);
    });
    return { dep, ret, pur };
  }, [jastipers, dayStr]);

  const total = events.dep.length + events.ret.length + events.pur.length;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => setOffset(o => o - 1)}>
          <ChevronLeft className="w-3.5 h-3.5" />
        </Button>
        <div className="text-center flex-1">
          <p className="text-[13px] font-semibold">{format(day, "EEEE, d MMMM yyyy", { locale: localeId })}</p>
          {offset === 0 && <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Hari ini</span>}
        </div>
        <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => setOffset(o => o + 1)}>
          <ChevronRight className="w-3.5 h-3.5" />
        </Button>
      </div>

      {total === 0 ? (
        <div className="border border-dashed rounded-lg py-16 text-center">
          <p className="text-sm text-muted-foreground">Tidak ada event hari ini</p>
          {offset !== 0 && (
            <button className="text-[12px] text-muted-foreground underline mt-2" onClick={() => setOffset(0)}>
              Kembali ke hari ini
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {events.dep.length > 0 && (
            <Section title="Berangkat" count={events.dep.length} color="bg-amber-400"
              items={events.dep.map(j => <JCard key={j.id} j={j} />)} />
          )}
          {events.pur.length > 0 && (
            <Section title="Beli HP" count={events.pur.length} color="bg-blue-400"
              items={events.pur.map(j => <JCard key={j.id} j={j} />)} />
          )}
          {events.ret.length > 0 && (
            <Section title="Kembali" count={events.ret.length} color="bg-emerald-400"
              items={events.ret.map(j => <JCard key={j.id} j={j} />)} />
          )}
        </div>
      )}
    </div>
  );
}

function Section({ title, count, color, items }: { title: string; count: number; color: string; items: React.ReactNode[] }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <span className={`w-2 h-2 rounded-full ${color}`} />
        <p className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
        <span className="text-[11px] text-muted-foreground">({count})</span>
      </div>
      <div className="space-y-2">{items}</div>
    </div>
  );
}

// ─── Mingguan View ─────────────────────────────────────────────────────────────
function ViewMingguan({ weeklyData, isLoading, weeklyTarget }: {
  weeklyData: { weekNumber: number; weekLabel: string; startDate: string; endDate: string; jastipers: Jastiper[]; count: number }[] | undefined;
  isLoading: boolean;
  weeklyTarget: number;
}) {
  if (isLoading || !weeklyData) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="rounded-lg border bg-card p-4 space-y-3 animate-pulse">
            <div className="h-3.5 bg-muted rounded w-2/3" />
            <div className="h-3 bg-muted rounded w-1/3" />
            <div className="space-y-2 pt-1">
              <div className="h-14 bg-muted rounded-lg" />
              <div className="h-14 bg-muted rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
      {weeklyData.map((week) => {
        const reached = week.count >= weeklyTarget;
        return (
          <div key={week.weekNumber} className="flex flex-col rounded-lg border bg-card overflow-hidden">
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b bg-muted/40">
              <div>
                <p className="text-[12px] font-semibold">Minggu {week.weekNumber}</p>
                <p className="text-[10px] text-muted-foreground tabular">
                  {fmtDate(week.startDate)} – {fmtDate(week.endDate)}
                </p>
              </div>
              <div className="flex flex-col items-end gap-0.5">
                <span className={`min-w-[28px] h-5 px-1.5 flex items-center justify-center rounded-full text-[10px] font-bold tabular
                  ${reached ? "bg-emerald-500 text-white" : week.count > 0 ? "bg-foreground text-background" : "bg-muted text-muted-foreground"}`}>
                  {week.count}
                </span>
                <span className="text-[9px] text-muted-foreground">/ {weeklyTarget}</span>
              </div>
            </div>
            <div className="p-2 space-y-1.5">
              {week.jastipers.length === 0 ? (
                <div className="py-8 text-center">
                  <p className="text-[11px] text-muted-foreground">Kosong</p>
                </div>
              ) : (
                week.jastipers.map(j => <JCard key={j.id} j={j} compact />)
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Bulanan View ──────────────────────────────────────────────────────────────
function ViewBulanan({ jastipers, month, onMonthChange }: {
  jastipers: Jastiper[];
  month: string;
  onMonthChange: (m: string) => void;
}) {
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const monthDate = useParsedMonth(month);
  const monthStart = startOfMonth(monthDate);
  const monthEnd = endOfMonth(monthDate);

  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

  const dayMap = useMemo(() => {
    const map: Record<string, { type: "dep" | "ret" | "pur"; j: Jastiper }[]> = {};
    const add = (dateStr: string | null | undefined, j: Jastiper, type: "dep" | "ret" | "pur") => {
      if (!dateStr) return;
      const key = dateStr.substring(0, 10);
      (map[key] ??= []).push({ type, j });
    };
    jastipers.forEach(j => {
      add(j.departureDate, j, "dep");
      add(j.returnDate, j, "ret");
      add(j.purchaseDate, j, "pur");
    });
    return map;
  }, [jastipers]);

  const DOT_COLOR = { dep: "bg-amber-400", ret: "bg-emerald-400", pur: "bg-blue-400" };
  const selectedDayStr = selectedDay ? format(selectedDay, "yyyy-MM-dd") : null;
  const selectedEvents = selectedDayStr ? (dayMap[selectedDayStr] ?? []) : [];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" className="h-7 w-7"
          onClick={() => onMonthChange(format(subMonths(monthDate, 1), "yyyy-MM"))}>
          <ChevronLeft className="w-3.5 h-3.5" />
        </Button>
        <p className="flex-1 text-center text-[14px] font-semibold">
          {format(monthDate, "MMMM yyyy", { locale: localeId })}
        </p>
        <Button variant="outline" size="icon" className="h-7 w-7"
          onClick={() => onMonthChange(format(addMonths(monthDate, 1), "yyyy-MM"))}>
          <ChevronRight className="w-3.5 h-3.5" />
        </Button>
      </div>

      <div className="rounded-lg border bg-card overflow-hidden">
        <div className="grid grid-cols-7 border-b">
          {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map(d => (
            <div key={d} className="py-2 text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day, i) => {
            const key = format(day, "yyyy-MM-dd");
            const events = dayMap[key] ?? [];
            const inMonth = isSameMonth(day, monthDate);
            const isSelected = selectedDay ? isSameDay(day, selectedDay) : false;
            const today = isToday(day);

            return (
              <button
                key={i}
                onClick={() => setSelectedDay(isSelected ? null : day)}
                className={`relative min-h-[56px] flex flex-col items-center pt-1.5 pb-1 px-1 border-b border-r last-of-type:border-r-0 transition-colors
                  ${!inMonth ? "bg-muted/20" : "bg-card hover:bg-muted/30"}
                  ${isSelected ? "ring-2 ring-inset ring-foreground" : ""}`}
              >
                <span className={`w-6 h-6 flex items-center justify-center rounded-full text-[12px] font-medium tabular
                  ${today ? "bg-foreground text-background font-bold" : inMonth ? "text-foreground" : "text-muted-foreground/40"}`}>
                  {format(day, "d")}
                </span>
                {events.length > 0 && (
                  <div className="flex items-center gap-0.5 mt-1 flex-wrap justify-center">
                    {events.slice(0, 3).map((ev, ei) => (
                      <span key={ei} className={`w-1.5 h-1.5 rounded-full ${DOT_COLOR[ev.type]}`} />
                    ))}
                    {events.length > 3 && (
                      <span className="text-[8px] text-muted-foreground">+{events.length - 3}</span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-4 text-[11px] text-foreground/60">
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-400" />Berangkat</span>
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-400" />Kembali</span>
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-400" />Beli HP</span>
      </div>

      {selectedDay && (
        <div>
          <p className="text-[12px] font-semibold mb-2 text-muted-foreground uppercase tracking-wider">
            {format(selectedDay, "EEEE, d MMMM", { locale: localeId })}
          </p>
          {selectedEvents.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center border border-dashed rounded-lg">
              Tidak ada event di hari ini
            </p>
          ) : (
            <div className="space-y-2">
              {selectedEvents.map((ev, i) => {
                const typeLabel = ev.type === "dep" ? "Berangkat" : ev.type === "ret" ? "Kembali" : "Beli HP";
                const dotColor = DOT_COLOR[ev.type];
                return (
                  <Link key={i} href={`/jastiper/${ev.j.id}`}>
                    <div className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2.5 hover:border-foreground/20 hover:shadow-sm transition-all cursor-pointer group">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold group-hover:underline decoration-dotted">{ev.j.name}</p>
                        <p className="text-[11px] text-foreground/60 flex items-center gap-1">
                          <MapPin className="w-2.5 h-2.5" />{ev.j.destination}
                          <span className="ml-1">· {ev.j.iPhoneQuantity ?? 1} iPhone</span>
                        </p>
                      </div>
                      <span className="text-[11px] font-medium text-muted-foreground shrink-0">{typeLabel}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main ──────────────────────────────────────────────────────────────────────
export default function Home() {
  const { toast } = useToast();
  const [view, setView] = useState<View>("mingguan");
  const [month, setMonth] = useState(() => format(new Date(), "yyyy-MM"));
  const monthDate = useParsedMonth(month);

  const { data: stats, isLoading: isStatsLoading } = useGetMonthlyStats(
    { month }, { query: { queryKey: getGetMonthlyStatsQueryKey({ month }) } }
  );
  const { data: weeklyData, isLoading: isWeeklyLoading } = useGetWeeklyBreakdown(
    { month }, { query: { queryKey: getGetWeeklyBreakdownQueryKey({ month }) } }
  );
  const { data: allJastipers = [] } = useListJastipers(
    {}, { query: { queryKey: getListJastipersQueryKey({}) } }
  );

  const parseMutation = useParseJastiperText();
  const [aiInput, setAiInput] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [parsedData, setParsedData] = useState<Partial<JastiperInput> | null>(null);

  const handleParse = () => {
    if (!aiInput.trim()) return;
    parseMutation.mutate({ data: { text: aiInput } }, {
      onSuccess: (res) => { setParsedData(res.parsed); setIsDialogOpen(true); setAiInput(""); },
      onError: () => toast({ title: "Gagal memproses teks", variant: "destructive" }),
    });
  };

  return (
    <div className="space-y-6">
      {/* Top bar */}
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="flex-1">
          <p className="text-label font-semibold uppercase tracking-widest text-gray-500 mb-0.5">
            {format(monthDate, "MMMM yyyy", { locale: localeId })}
          </p>
          <h1 className="text-xl sm:text-title text-ink">Kalender Jastiper</h1>
        </div>

        {!isStatsLoading && stats && (
          <TargetPill
            stats={{
              totalDeal: stats.totalDeal,
              target: stats.target,
              weeklyTarget: stats.weeklyTarget ?? 8,
              progressPercent: stats.progressPercent,
            }}
            month={month}
          />
        )}
      </div>

      {/* AI Input */}
      <div className="rounded-lg border bg-card">
        <div className="flex items-center gap-2 px-3.5 py-2.5 border-b">
          <Sparkles className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-[12px] font-medium text-muted-foreground">Input via teks — AI akan parsing otomatis</span>
        </div>
        <div className="flex gap-2 p-2.5">
          <Textarea
            placeholder='Contoh: "Budi mau jastip ke Singapura, berangkat 25 Mei, balik 30 Mei, bawa 3 iPhone 15 Pro"'
            className="resize-none min-h-[64px] text-[13px] border-0 bg-transparent shadow-none focus-visible:ring-0 p-1"
            value={aiInput}
            onChange={e => setAiInput(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleParse(); } }}
          />
          <Button
            size="sm" variant="outline" className="shrink-0 self-end"
            onClick={handleParse}
            disabled={parseMutation.isPending || !aiInput.trim()}
          >
            {parseMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>

      {/* View tabs */}
      <div className="flex items-center gap-1 bg-muted rounded-lg p-1 w-fit">
        {(["harian", "mingguan", "bulanan"] as View[]).map(v => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={`px-3.5 py-1.5 rounded-md text-[12px] font-medium capitalize transition-all
              ${view === v ? "bg-card shadow-sm text-foreground font-semibold" : "text-muted-foreground hover:text-foreground"}`}
          >
            {v.charAt(0).toUpperCase() + v.slice(1)}
          </button>
        ))}
      </div>

      {/* Views */}
      {view === "harian" && <ViewHarian jastipers={allJastipers} />}
      {view === "mingguan" && (
        <ViewMingguan
          weeklyData={weeklyData}
          isLoading={isWeeklyLoading}
          weeklyTarget={stats?.weeklyTarget ?? 8}
        />
      )}
      {view === "bulanan" && <ViewBulanan jastipers={allJastipers} month={month} onMonthChange={setMonth} />}

      <JastiperFormDialog open={isDialogOpen} onOpenChange={setIsDialogOpen} defaultValues={parsedData} />
    </div>
  );
}
