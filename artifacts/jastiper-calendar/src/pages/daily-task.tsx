import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { ArrowRight, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import {
  api,
  DayStat,
  dayStatus,
  fmtDateLong,
  monthGrid,
  parseKey,
  todayStr,
  toKey,
  WEEKDAYS,
} from "@/lib/daily-task";

const STATUS_STYLE: Record<string, { ring: string; dot: string; label: string }> = {
  done: { ring: "bg-[#18a05e]", dot: "rounded-full", label: "Semua selesai" },
  progress: { ring: "bg-[hsl(var(--primary))]", dot: "rotate-45 rounded-[2px]", label: "Sebagian selesai" },
  skipped: { ring: "bg-[#b85c00]", dot: "rotate-45 rounded-[2px]", label: "Ada yang dilewati" },
  empty: { ring: "bg-[#7c889b]", dot: "rounded-full", label: "Belum diisi" },
  none: { ring: "bg-[#cbd2dd]", dot: "rounded-full", label: "Belum ada task" },
};

export default function DailyTaskCalendarPage() {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const today = todayStr();
  const [cursor, setCursor] = useState(() => {
    const d = parseKey(today);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [stats, setStats] = useState<Record<string, DayStat>>({});
  const [loading, setLoading] = useState(true);

  const cells = useMemo(() => monthGrid(cursor), [cursor]);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const year = cursor.getFullYear();
      const month = cursor.getMonth();
      const first = toKey(new Date(year, month, 1));
      const last = toKey(new Date(year, month + 1, 0));
      const rows = await api<DayStat[]>(
        `/daily-task/days?from=${first}&to=${last}`,
      );
      const map: Record<string, DayStat> = {};
      rows.forEach(r => {
        map[r.date] = r;
      });
      setStats(map);
    } catch (err) {
      toast({
        title: "Gagal memuat kalender",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [cursor, toast]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const firstCell = cells.find(Boolean);
  const lastCell = [...cells].reverse().find(Boolean);
  const monthLabel = cursor.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  const rangeLabel =
    firstCell && lastCell
      ? `${fmtDateLong(firstCell).replace(/^\w+, /, "")} - ${fmtDateLong(lastCell).replace(/^\w+, /, "")}`
      : "";

  const todayStat = stats[today];
  const todayDone = todayStat?.done ?? 0;
  const todayTotal = todayStat?.total ?? 0;

  const canGoNext = (() => {
    const now = parseKey(today);
    return (
      cursor.getFullYear() < now.getFullYear() ||
      (cursor.getFullYear() === now.getFullYear() && cursor.getMonth() < now.getMonth())
    );
  })();

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl sm:text-display text-ink font-extrabold">Daily Task</h1>
        <p className="text-body font-semibold text-gray-600 mt-1">
          Kalender task harian. Pilih tanggal untuk mengerjakan dan melihat rekap hari itu.
        </p>
      </header>

      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
          aria-label="Periode sebelumnya"
          className="w-9 h-9 rounded-xl bg-white border border-gray-200 shadow-soft flex items-center justify-center text-gray-500 hover:text-gray-900 hover:border-gray-300 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="text-center">
          <p className="text-xl sm:text-title text-ink font-extrabold capitalize">{monthLabel}</p>
          <p className="text-caption font-semibold text-gray-600 mt-0.5">{rangeLabel}</p>
        </div>
        <button
          type="button"
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
          aria-label="Periode berikutnya"
          disabled={!canGoNext}
          className="w-9 h-9 rounded-xl bg-white border border-gray-200 shadow-soft flex items-center justify-center text-gray-500 hover:text-gray-900 hover:border-gray-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <Card className="border-none shadow-soft bg-white">
        <CardContent className="p-4 md:p-6">
          {loading ? (
            <div className="py-16 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-[hsl(var(--primary))]" />
            </div>
          ) : (
            <table className="w-full table-fixed">
              <thead>
                <tr>
                  {WEEKDAYS.map(d => (
                    <th key={d} scope="col" className="text-label font-bold uppercase tracking-wider text-[hsl(var(--primary))] pb-3">
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: cells.length / 7 }, (_, row) => (
                  <tr key={row}>
                    {cells.slice(row * 7, row * 7 + 7).map((date, col) => {
                      if (!date) {
                        return (
                          <td key={`empty-${row}-${col}`} className="p-1" />
                        );
                      }
                      const stat = stats[date];
                      const status = dayStatus(stat);
                      const style = STATUS_STYLE[status];
                      const isToday = date === today;
                      const isFuture = date > today;
                      const dayNumber = Number(date.slice(-2));

                      return (
                        <td key={date} className="p-1 text-center">
                          <button
                            type="button"
                            disabled={isFuture}
                            onClick={() => navigate(`/daily-task/${date}`)}
                            aria-current={isToday ? "date" : undefined}
                            aria-label={`${fmtDateLong(date)}, ${style.label}`}
                            className={[
                              "w-full rounded-xl py-2 flex flex-col items-center gap-1 transition-colors",
                              isFuture
                                ? "text-gray-500 cursor-not-allowed"
                                : "text-gray-800 hover:bg-gray-50",
                              isToday && !isFuture && "ring-2 ring-[hsl(var(--primary))] ring-offset-2",
                            ].join(" ")}
                          >
                            <span className={`text-body ${isFuture ? "font-semibold" : "font-bold"}`}>
                              {dayNumber}
                            </span>
                            <span className="flex h-2.5 items-center">
                              {status === "none" ? (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#e2e6ee]" />
                              ) : (
                                <span
                                  className={`w-2 h-2 ${style.ring} ${style.dot}`}
                                  style={{ boxShadow: `0 0 0 2px #fff` }}
                                />
                              )}
                            </span>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mt-5 pt-4 border-t border-gray-100">
            {[
              { cls: "bg-[#18a05e] rounded-full", text: "Semua selesai" },
              { cls: "bg-[hsl(var(--primary))] rotate-45 rounded-[2px]", text: "Sebagian selesai" },
              { cls: "bg-[#b85c00] rotate-45 rounded-[2px]", text: "Ada yang dilewati" },
              { cls: "bg-[#7c889b] rounded-full", text: "Belum diisi" },
              { cls: "bg-[#e2e6ee] rounded-full", text: "Belum ada task" },
            ].map(item => (
              <span key={item.text} className="flex items-center gap-2 text-caption font-semibold text-gray-600">
                <span className={`w-2 h-2 ${item.cls}`} />
                {item.text}
              </span>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-none shadow-soft bg-white">
        <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-label font-bold uppercase tracking-widest text-[hsl(var(--primary))]">Hari Ini</p>
            <p className="text-xl sm:text-title text-ink font-extrabold mt-1">{fmtDateLong(today)}</p>
            <p className="text-caption font-semibold text-gray-600 mt-1">
              {todayTotal === 0
                ? "Belum ada task untuk hari ini."
                : `${todayDone} dari ${todayTotal} task utama selesai.`}
            </p>
          </div>
          <Button
            onClick={() => navigate(`/daily-task/${today}`)}
            className="rounded-xl bg-[hsl(var(--primary))] hover:bg-blue-700 font-bold h-11 px-5 text-body"
          >
            Kerjakan hari ini
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
