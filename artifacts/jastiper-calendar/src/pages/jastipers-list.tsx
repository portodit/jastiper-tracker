"use client"

import React, { useState, useMemo } from "react";

import { Link } from "wouter";

import { format } from "date-fns";

import { id as localeId } from "date-fns/locale";

import { motion, AnimatePresence } from "framer-motion";

import {
  Search,
  Trash2,
  Plus,
  Users,
  UserRound,
  ChevronDown,
  ExternalLink,
  CheckCircle2,
  Plane,
  Briefcase,
  Package,
  Wallet,
  TrendingUp,
  CalendarDays,
  CircleDollarSign,
  Globe,
  ArrowUpDown,
  ArrowUp,
} from "lucide-react";

import {
  useJastiperSummaries,
  useDeleteProfile,
} from "@/hooks/use-api";
import type { BatchFinance, JastiperSummary } from "@/hooks/use-api";
import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { useToast } from "@/hooks/use-toast";
import { useIsOfficer } from "@/hooks/use-auth";
import { CountryFlag } from "@/components/country-flag";
import { cn, batchSeq } from "@/lib/utils";
import { JastiperProfileFormDialog } from "@/components/jastiper-profile-form-dialog";

type BatchStatus = "ongoing" | "completed" | "all";

/** Kriteria pengurutan daftar batch. */
type BatchSort = "id" | "departure" | "profit" | "modal" | "unit";

type SummaryBatch = JastiperSummary["batches"][number];

/** Statistik yang dipakai baris jastiper, dihitung ulang per periode. */
type ScopedStats = {
  totalUnits: number;
  totalModal: number;
  totalKekurangan: number;
  totalProfit: number;
  totalPax: number;
};

type ScopedSummary = {
  profile: JastiperSummary["profile"];
  batches: SummaryBatch[];
  stats: ScopedStats;
};

/** Satu batch dengan pemiliknya, untuk daftar batch tanpa dikelompokkan. */
type FlatBatch = {
  profile: JastiperSummary["profile"];
  batch: SummaryBatch;
};

/** Kunci periode "YYYY-MM" dari tanggal batch, tanpa terpengaruh zona waktu. */
const periodKeyOf = (value?: string | null): string | null => {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})/.exec(value);
  return match ? `${match[1]}-${match[2]}` : null;
};

const periodLabelOf = (key: string): string => {
  const [year, month] = key.split("-");
  return format(new Date(Number(year), Number(month) - 1, 1), "MMMM yyyy", {
    locale: localeId,
  });
};

const formatCurrency = (amount: number) => {
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  const formatted = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(absAmount);
  return isNegative ? `-${formatted}` : formatted;
};

// Ringkas untuk kartu statistik supaya nominal panjang tidak terpotong.
const formatCompactCurrency = (amount: number) => {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`;
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  if (abs >= 1_000) return `${sign}Rp ${(abs / 1_000).toLocaleString("id-ID", { maximumFractionDigits: 0 })} rb`;
  return formatCurrency(amount);
};

// Persen untuk margin profit terhadap modal.
const formatPercent = (value: number) =>
  `${value.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;

const isDone = (b: { status?: string | null }) => b.status === "selesai" || b.status === "tutup";

/** Kolom tabel rincian. */
type DetailColumn = { key: string; label: string };

/** Satu baris rincian: sumber angka (jastiper / batch) + nilai per kolom. */
type DetailRow = {
  key: string;
  primary: string;
  /** Nama orang yang perlu disamarkan saat mode sensor aktif. */
  owner?: string;
  secondary?: string;
  badge?: string;
  href?: string;
  values: Record<string, string>;
  /** Nilai angka mentah per kolom, dipakai untuk pengurutan. */
  sort: Record<string, number>;
};

type DetailData = {
  title: string;
  description: string;
  columns: DetailColumn[];
  rows: DetailRow[];
  total?: Record<string, string>;
};

/**
 * Popup rincian: menampilkan dari mana sebuah angka pada kartu statistik berasal.
 */
function StatDetailDialog({
  data,
  onClose,
  mask,
  maskName,
}: {
  data: DetailData | null;
  onClose: () => void;
  mask: (value: string) => string;
  maskName?: (value: string) => string;
}) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const titleRef = React.useRef<HTMLHeadingElement>(null);

  // Ganti kartu → urutanku kembali ke urutan bawaan.
  React.useEffect(() => {
    setSortKey(null);
    setSortDir("desc");
  }, [data?.title]);

  const rows = useMemo(() => {
    if (!data) return [];
    if (!sortKey) return data.rows;
    const dir = sortDir === "desc" ? -1 : 1;
    return [...data.rows].sort((a, b) => {
      const av = a.sort?.[sortKey] ?? 0;
      const bv = b.sort?.[sortKey] ?? 0;
      if (av !== bv) return (av - bv) * dir;
      return a.primary.localeCompare(b.primary);
    });
  }, [data, sortKey, sortDir]);

  if (!data) return null;

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const gridStyle = {
    gridTemplateColumns: `minmax(0,2.2fr) repeat(${data.columns.length}, minmax(0,1fr))`,
  };

  return (
    <Dialog open={!!data} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        className="rounded-2xl p-0 max-w-4xl max-h-[88vh] overflow-hidden border-none shadow-2xl bg-white"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          titleRef.current?.focus();
        }}
      >
        <DialogHeader className="px-4 sm:px-6 pt-4 sm:pt-6 pb-4 border-b border-gray-100">
          <DialogTitle
            ref={titleRef}
            tabIndex={-1}
            className="text-base font-extrabold text-slate-950 uppercase tracking-tight outline-none"
          >
            {data.title}
          </DialogTitle>
          <DialogDescription className="text-xs font-semibold text-gray-500">
            {data.description}
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-auto max-h-[68vh] px-4 sm:px-6 py-4">
          {rows.length === 0 ? (
            <p className="text-center text-sm font-bold text-gray-500 py-10">
              Tidak ada data untuk rincian ini
            </p>
          ) : (
            <div className="min-w-[540px]">
              {/* Header */}
              <div
                className="grid gap-3 px-3 pb-2 border-b border-gray-100 text-[10px] font-bold text-gray-500 uppercase tracking-widest"
                style={gridStyle}
              >
                <span>Sumber</span>
                {data.columns.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => toggleSort(c.key)}
                    className={cn(
                      "inline-flex w-fit ml-auto text-right uppercase tracking-widest hover:text-blue-600 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-200 rounded-sm",
                      sortKey === c.key && "text-blue-600",
                    )}
                    title={`Urutkan ${c.label}`}
                  >
                    {c.label}
                    {sortKey === c.key ? (sortDir === "desc" ? " ↓" : " ↑") : ""}
                  </button>
                ))}
              </div>

              {/* Rows */}
              <div className="divide-y divide-gray-50">
                {rows.map((row) => {
                  const body = (
                    <div className="grid gap-3 px-3 py-2.5 hover:bg-gray-50/80 transition-colors items-center" style={gridStyle}>
                      <div className="min-w-0">
                        <p className="text-[13px] font-extrabold text-slate-950 truncate" title={row.primary}>
                          {row.owner === row.primary && maskName ? maskName(row.primary) : row.primary}
                          {row.badge && (
                            <span className="ml-2 text-[9px] font-bold uppercase tracking-widest text-gray-400">
                              {row.badge}
                            </span>
                          )}
                        </p>
                        {(row.secondary || (row.owner && row.owner !== row.primary)) && (
                          <p
                            className="text-[10px] font-semibold text-gray-500 truncate"
                            title={row.owner && row.owner !== row.primary ? `${row.owner} · ${row.secondary ?? ""}` : row.secondary}
                          >
                            {row.owner && row.owner !== row.primary
                              ? `${maskName ? maskName(row.owner) : row.owner}${row.secondary ? ` · ${row.secondary}` : ""}`
                              : row.secondary}
                          </p>
                        )}
                      </div>
                      {data.columns.map((c) => {
                        const raw = row.values[c.key] ?? "-";
                        const isMoney = raw.startsWith("Rp") || raw.startsWith("-Rp") || raw.startsWith("+Rp");
                        const tone = raw.startsWith("-") || raw.startsWith("−") ? "text-red-600" : "";
                        return (
                          <p
                            key={c.key}
                            className={cn(
                              "text-[13px] font-bold tabular-nums text-right truncate",
                              isMoney ? "text-slate-800" : "text-slate-700",
                              tone,
                            )}
                            title={raw}
                          >
                            {isMoney ? mask(raw) : raw}
                          </p>
                        );
                      })}
                    </div>
                  );

                  return row.href ? (
                    <a key={row.key} href={row.href} className="block">
                      {body}
                    </a>
                  ) : (
                    <div key={row.key}>{body}</div>
                  );
                })}
              </div>

              {/* Total */}
              {data.total && (
                <div
                  className="grid gap-3 px-3 pt-3 mt-2 border-t-2 border-gray-200 text-[13px] font-extrabold text-slate-950"
                  style={gridStyle}
                >
                  <span>Total</span>
                  {data.columns.map((c) => {
                    const raw = data.total?.[c.key] ?? "-";
                    const isMoney = raw.startsWith("Rp") || raw.startsWith("-Rp") || raw.startsWith("+Rp");
                    return (
                      <span key={c.key} className="text-right tabular-nums">
                        {isMoney ? mask(raw) : raw}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Negara yang dipakai batch-batch satu jastiper (urut, tanpa duplikat). */
const countriesOf = (batches: SummaryBatch[]): string[] => {
  const seen = new Set<string>();
  for (const b of batches) {
    if (b.country) seen.add(b.country);
  }
  return [...seen];
};

function FinanceTile({
  label,
  value,
  tone = "neutral",
  hint,
}: {
  label: string;
  value: string;
  tone?: "neutral" | "danger" | "success" | "primary";
  hint?: string;
}) {
  const toneClass = {
    neutral: "text-slate-800",
    danger: "text-red-600",
    success: "text-emerald-700",
    primary: "text-blue-600",
  }[tone];

  return (
    <div className="rounded-xl bg-gray-50 border border-gray-100 px-3 py-2.5 text-left">
      <p className="text-[11px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-widest leading-none">{label}</p>
      <p className={cn("text-sm sm:text-base font-extrabold tabular-nums leading-none mt-1.5 truncate", toneClass)} title={value}>
        {value}
      </p>
      {hint && <p className="text-[11px] sm:text-[10px] font-semibold text-gray-500 leading-none mt-1.5">{hint}</p>}
    </div>
  );
}

function BatchCard({ batch, isSensorMode, isOfficer }: { batch: SummaryBatch; isSensorMode: boolean; isOfficer: boolean }) {
  const finance: BatchFinance = batch.finance;
  const completed = isDone(batch);
  const mask = (v: string) => (isSensorMode ? "Rp ***" : v);

  const code = batch.batchCode?.trim() || "";
  const name = batch.batchName?.trim() || "";
  const date = batch.departureDate
    ? format(new Date(batch.departureDate), "dd MMM yyyy", { locale: localeId })
    : "";
  const subtitle = [
    code && name ? name : null,
    batch.country,
    date,
    `${batch.pax || 1} pax`,
  ]
    .filter(Boolean)
    .join(" · ");

  // Kuota (slot yang dibawa) vs unit nyata (sudah dibeli). Selisihnya = sisa unit
  // yang belum dibeli, jadi ditampilkan supaya tidak tertukar dengan angka unit.
  const quota = batch.totalUnit || 0;
  const filled = finance.totalUnits || 0;
  const leftover = quota > filled ? quota - filled : 0;

  return (
    <Link href={`/batch/${batchSeq(batch.batchCode)}`}>
      <div
        className={cn(
          "h-full bg-white rounded-xl border p-4 hover:shadow-lg transition-all cursor-pointer",
          completed ? "border-emerald-200 hover:border-emerald-300" : "border-gray-200 hover:border-blue-300"
        )}
      >
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="min-w-0">
            <h4
              className="font-extrabold text-slate-950 text-base sm:text-lg uppercase tracking-tight leading-tight truncate"
              title={code || name}
            >
              {code || name || "Batch"}
            </h4>
            {subtitle && (
              <p className="text-[11px] font-semibold text-gray-500 mt-1 truncate" title={subtitle}>
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <CountryFlag country={batch.country} className="w-6 h-4" />
            <Badge
              className={cn(
                "border-none text-[10px] font-bold px-2.5 py-1 shrink-0 uppercase tracking-wide",
                completed ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700"
              )}
            >
              {batch.status}
            </Badge>
          </div>
        </div>

        <div className={cn("grid gap-2 pt-3 border-t border-gray-100", isOfficer ? "grid-cols-1" : "grid-cols-2")}>
          <FinanceTile
            label="Unit"
            value={leftover > 0 ? `${filled}/${quota}` : `${filled}`}
            tone="primary"
            hint={leftover > 0 ? `Sisa ${leftover} belum dibeli` : undefined}
          />
          {!isOfficer && (
            <>
              <FinanceTile label="Modal" value={mask(formatCurrency(finance.totalModal))} />
              <FinanceTile
                label="Kurang"
                value={mask(formatCurrency(finance.totalKekurangan))}
                tone={finance.totalKekurangan > 0 ? "danger" : "neutral"}
              />
              <FinanceTile
                label="Profit"
                value={`${finance.profit > 0 ? "+" : ""}${mask(formatCurrency(finance.profit))}`}
                tone={finance.profit > 0 ? "success" : "danger"}
                hint={finance.profitIsProjected ? "Proyeksi" : "Real"}
              />
            </>
          )}
        </div>

        {/* Audit — akun yang membuat & terakhir mengubah batch */}
        {(batch.createdBy || batch.updatedBy) && (
          <p className="pt-2 mt-1 border-t border-gray-100 text-[10px] font-semibold text-gray-400 truncate">
            Dibuat: {batch.createdBy || "-"} · Diupdate: {batch.updatedBy || "-"}
          </p>
        )}
      </div>
    </Link>
  );
}

function JastiperRow({ summary, onDelete, isSensorMode, isOfficer }: {
  summary: ScopedSummary;
  onDelete: (id: number) => void;
  isSensorMode: boolean;
  isOfficer: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const allBatches = summary.batches || [];
  const ongoingBatches = allBatches.filter((b) => !isDone(b));
  const completedBatches = allBatches.filter((b) => isDone(b));
  const stats = summary.stats;

  const maskName = (name: string) => {
    if (!isSensorMode) return name;
    return name.charAt(0) + "*".repeat(Math.max(0, name.length - 1)).substring(0, 5);
  };
  const maskValue = (val: string) => (isSensorMode ? "Rp ***" : val);

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm hover:shadow-md transition-all duration-200">
      {/* Row Header */}
      <div
        className="flex flex-wrap items-center gap-4 sm:gap-6 p-4 sm:p-5 cursor-pointer hover:bg-gray-50/70 transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        {/* Avatar */}
        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-blue-600/10 text-blue-600 flex items-center justify-center font-extrabold text-xl sm:text-2xl shrink-0">
          {summary.profile.name.charAt(0)}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-[160px] sm:min-w-[190px]">
          <h3
            className="font-extrabold text-ink text-base sm:text-title uppercase tracking-tight leading-tight line-clamp-2 sm:truncate"
            title={maskName(summary.profile.name)}
          >
            {maskName(summary.profile.name)}
          </h3>
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            {ongoingBatches.length > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-blue-700 bg-blue-50 rounded-full px-2.5 py-1">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                {ongoingBatches.length} Berlangsung
              </span>
            )}
            {completedBatches.length > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-emerald-700 bg-emerald-50 rounded-full px-2.5 py-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {completedBatches.length} Selesai
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-gray-600 bg-gray-100 rounded-full px-2.5 py-1">
              <Briefcase className="w-3.5 h-3.5" />
              {allBatches.length} Total Batch
            </span>
            {countriesOf(allBatches).map((c) => (
              <CountryFlag key={c} country={c} className="w-5 h-3.5" />
            ))}
          </div>
        </div>

        {/* Stats - always visible, wraps on small screens */}
        <div className="order-3 lg:order-none w-full lg:w-auto shrink-0">
          <div className={cn("grid gap-px bg-gray-100 border border-gray-100 rounded-xl overflow-hidden", isOfficer ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-5")}>
            <div className="bg-white px-3 sm:px-5 py-2.5 text-center min-w-0">
              <p className="text-[11px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-widest leading-none">Unit</p>
              <p className="text-lg sm:text-xl font-extrabold text-slate-950 tabular-nums leading-none mt-1.5">{stats.totalUnits}</p>
            </div>
            <div className="bg-white px-3 sm:px-5 py-2.5 text-center min-w-0">
              <p className="text-[11px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-widest leading-none">Pax</p>
              <p className="text-lg sm:text-xl font-extrabold text-slate-950 tabular-nums leading-none mt-1.5">{stats.totalPax}</p>
            </div>
            {!isOfficer && (
              <>
                <div className="bg-white px-3 sm:px-5 py-2.5 text-center min-w-0">
                  <p className="text-[11px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-widest leading-none">Modal</p>
                  <p className="text-[13px] sm:text-base font-bold text-slate-800 tabular-nums leading-none mt-1.5 break-words sm:whitespace-nowrap">
                    {maskValue(formatCurrency(stats.totalModal))}
                  </p>
                </div>
                <div className="bg-white px-3 sm:px-5 py-2.5 text-center min-w-0">
                  <p className="text-[11px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-widest leading-none">Kurang</p>
                  <p className={cn("text-[13px] sm:text-base font-bold tabular-nums leading-none mt-1.5 break-words sm:whitespace-nowrap", stats.totalKekurangan > 0 ? "text-red-600" : "text-gray-500")}>
                    {maskValue(formatCurrency(stats.totalKekurangan))}
                  </p>
                </div>
                <div className="bg-white px-3 sm:px-5 py-2.5 text-center min-w-0">
                  <p className="text-[11px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-widest leading-none">Profit</p>
                  <p className={cn("text-[13px] sm:text-base font-bold tabular-nums leading-none mt-1.5 break-words sm:whitespace-nowrap", stats.totalProfit > 0 ? "text-emerald-700" : "text-red-600")}>
                    {stats.totalProfit > 0 ? "+" : ""}{maskValue(formatCurrency(stats.totalProfit))}
                  </p>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="order-4 lg:order-none w-full lg:w-auto flex items-center justify-end gap-1 shrink-0 ml-auto">
          {!isOfficer && (
            <Link href={`/jastiper/${summary.profile.id}`} onClick={(e) => e.stopPropagation()}>
              <Button variant="ghost" size="icon" className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl text-gray-500 hover:text-blue-600 transition-colors">
                <ExternalLink className="w-5 h-5" />
              </Button>
            </Link>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl text-gray-500 hover:text-red-500 transition-colors"
            onClick={(e) => { e.stopPropagation(); onDelete(summary.profile.id); }}
          >
            <Trash2 className="w-5 h-5" />
          </Button>
          <div className={cn("w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center transition-all duration-200", expanded ? "bg-blue-600 text-white rotate-180" : "bg-gray-100 text-gray-600")}>
            <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>
      </div>

      {/* Expanded Batch List */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="border-t border-gray-100 bg-gray-50 p-4 sm:p-5">
              {allBatches.length === 0 ? (
                <p className="text-center text-sm font-bold text-gray-500 py-8">Tidak ada data batch</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
                  {allBatches.map((batch) => (
                    <BatchCard key={batch.id} batch={batch} isSensorMode={isSensorMode} isOfficer={isOfficer} />
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Daftar batch tanpa dikelompokkan per jastiper: satu baris per batch.
 * Tabel untuk layar lebar, kartu untuk layar kecil.
 */
function BatchFlatList({
  rows,
  isSensorMode,
  isOfficer,
}: {
  rows: FlatBatch[];
  isSensorMode: boolean;
  isOfficer: boolean;
}) {
  const maskName = (name: string) =>
    isSensorMode
      ? name.charAt(0) + "*".repeat(Math.max(0, name.length - 1)).substring(0, 5)
      : name;
  const maskValue = (value: string) => (isSensorMode ? "Rp ***" : value);

  const tanggal = (value?: string | null) =>
    value ? format(new Date(value), "dd MMM yyyy", { locale: localeId }) : "-";

  return (
    <>
      {/* Layar lebar: tabel */}
      <div className="hidden md:block bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="text-left px-4 py-3 text-[10px] font-extrabold uppercase tracking-widest text-gray-500">
                Batch
              </th>
              <th className="text-left px-4 py-3 text-[10px] font-extrabold uppercase tracking-widest text-gray-500">
                Jastiper
              </th>
              <th className="text-left px-4 py-3 text-[10px] font-extrabold uppercase tracking-widest text-gray-500">
                Negara
              </th>
              <th className="text-left px-4 py-3 text-[10px] font-extrabold uppercase tracking-widest text-gray-500">
                Periode
              </th>
              <th className="text-right px-4 py-3 text-[10px] font-extrabold uppercase tracking-widest text-gray-500">
                Unit
              </th>
              {!isOfficer && (
                <>
                  <th className="text-right px-4 py-3 text-[10px] font-extrabold uppercase tracking-widest text-gray-500">
                    Modal
                  </th>
                  <th className="text-right px-4 py-3 text-[10px] font-extrabold uppercase tracking-widest text-gray-500">
                    Profit
                  </th>
                </>
              )}
              <th className="text-left px-4 py-3 text-[10px] font-extrabold uppercase tracking-widest text-gray-500">
                Status
              </th>
              <th className="px-2 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ profile, batch }) => {
              const finance = batch.finance;
              const completed = isDone(batch);
              const quota = batch.totalUnit || 0;
              const filled = finance.totalUnits || 0;
              const leftover = quota > filled ? quota - filled : 0;
              const code = batch.batchCode?.trim() || batch.batchName?.trim() || "Batch";
              const seq = batchSeq(batch.batchCode);

              return (
                <tr
                  key={batch.id}
                  className="border-b border-gray-100 last:border-b-0 hover:bg-gray-50/70 transition-colors"
                >
                  <td className="px-4 py-3">
                    <Link
                      href={`/batch/${seq}`}
                      className="font-extrabold uppercase tracking-tight text-slate-950 hover:text-blue-700"
                    >
                      {code}
                    </Link>
                    {batch.batchName?.trim() && batch.batchName.trim() !== code && (
                      <p className="text-[11px] font-semibold text-gray-500 mt-0.5 truncate">
                        {batch.batchName}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-800 truncate" title={maskName(profile.name)}>
                      {maskName(profile.name)}
                    </p>
                    <p className="text-[11px] font-semibold text-gray-500 mt-0.5 truncate">
                      {batch.pax || 1} pax
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600">
                      <CountryFlag country={batch.country} className="w-5 h-3.5" />
                      {batch.country || "-"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs font-bold text-slate-700 whitespace-nowrap">
                      {tanggal(batch.departureDate)} → {tanggal(batch.returnDate)}
                    </p>
                    <p className="text-[11px] font-semibold text-gray-500 mt-0.5">
                      {batch.totalDays || 0} hari
                    </p>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <p className="text-sm font-extrabold text-slate-950 tabular-nums whitespace-nowrap">
                      {leftover > 0 ? `${filled}/${quota}` : `${filled}`}
                    </p>
                    {leftover > 0 && (
                      <p className="text-[11px] font-semibold text-gray-500 mt-0.5">
                        sisa {leftover}
                      </p>
                    )}
                  </td>
                  {!isOfficer && (
                    <>
                      <td className="px-4 py-3 text-right text-sm font-bold text-slate-800 tabular-nums whitespace-nowrap">
                        {maskValue(formatCurrency(finance.totalModal))}
                      </td>
                      <td
                        className={cn(
                          "px-4 py-3 text-right text-sm font-extrabold tabular-nums whitespace-nowrap",
                          finance.profit > 0 ? "text-emerald-700" : "text-red-600",
                        )}
                      >
                        {finance.profit > 0 ? "+" : ""}
                        {maskValue(formatCurrency(finance.profit))}
                      </td>
                    </>
                  )}
                  <td className="px-4 py-3">
                    <Badge
                      className={cn(
                        "border-none text-[10px] font-bold px-2.5 py-1 uppercase tracking-wide",
                        completed ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700",
                      )}
                    >
                      {batch.status}
                    </Badge>
                  </td>
                  <td className="px-2 py-3 text-right">
                    <Link
                      href={`/batch/${seq}`}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-xl text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                      aria-label={`Buka ${code}`}
                    >
                      <ExternalLink className="w-4 h-4" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Layar kecil: kartu */}
      <div className="md:hidden space-y-3">
        {rows.map(({ profile, batch }) => {
          const finance = batch.finance;
          const completed = isDone(batch);
          const quota = batch.totalUnit || 0;
          const filled = finance.totalUnits || 0;
          const leftover = quota > filled ? quota - filled : 0;
          const code = batch.batchCode?.trim() || batch.batchName?.trim() || "Batch";
          const seq = batchSeq(batch.batchCode);

          return (
            <Link key={batch.id} href={`/batch/${seq}`}>
              <div
                className={cn(
                  "bg-white rounded-2xl border p-4 shadow-sm transition-all",
                  completed
                    ? "border-emerald-200 hover:border-emerald-300"
                    : "border-gray-200 hover:border-blue-300",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-extrabold uppercase tracking-tight text-slate-950 text-base truncate">
                      {code}
                    </p>
                    <p className="text-[11px] font-semibold text-gray-500 mt-0.5 truncate">
                      {maskName(profile.name)} · {batch.country || "-"} · {batch.pax || 1} pax
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <CountryFlag country={batch.country} className="w-6 h-4" />
                    <Badge
                      className={cn(
                        "border-none text-[10px] font-bold px-2.5 py-1 uppercase tracking-wide",
                        completed ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700",
                      )}
                    >
                      {batch.status}
                    </Badge>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                      Periode
                    </p>
                    <p className="text-xs font-bold text-slate-700 mt-1">
                      {tanggal(batch.departureDate)} → {tanggal(batch.returnDate)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                      Unit
                    </p>
                    <p className="text-sm font-extrabold text-slate-950 tabular-nums mt-1">
                      {leftover > 0 ? `${filled}/${quota}` : `${filled}`}
                    </p>
                  </div>
                  {!isOfficer && (
                    <>
                      <div>
                        <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                          Modal
                        </p>
                        <p className="text-xs font-bold text-slate-800 tabular-nums mt-1">
                          {maskValue(formatCurrency(finance.totalModal))}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                          Profit
                        </p>
                        <p
                          className={cn(
                            "text-xs font-extrabold tabular-nums mt-1",
                            finance.profit > 0 ? "text-emerald-700" : "text-red-600",
                          )}
                        >
                          {finance.profit > 0 ? "+" : ""}
                          {maskValue(formatCurrency(finance.profit))}
                        </p>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}

export default function JastipersList() {
  const [search, setSearch] = useState("");
  const [batchStatus, setBatchStatus] = useState<BatchStatus>("all");
  const [period, setPeriod] = useState("all");
  const [country, setCountry] = useState("all");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSensorMode, setIsSensorMode] = useState(false);
  /** Tampilan daftar: dikelompokkan per jastiper, atau langsung daftar batch. */
  const [view, setView] = useState<"jastiper" | "batch">("jastiper");
  /** Pengurutan daftar batch + arahnya. */
  const [sortKey, setSortKey] = useState<BatchSort>("id");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  /** Label kartu statistik yang sedang dibuka rinciannya. */
  const [detailKey, setDetailKey] = useState<string | null>(null);

  const { toast } = useToast();
  const { data, isLoading } = useJastiperSummaries();
  const deleteMutation = useDeleteProfile();
  const isOfficer = useIsOfficer();

  const summaries: JastiperSummary[] = data?.summaries || [];

  const handleDelete = (id: number) => {
    if (confirm("Hapus jastiper ini beserta semua batch?")) {
      deleteMutation.mutate(id, {
        onSuccess: () => toast({ title: "Jastiper dihapus" }),
        onError: () => toast({ title: "Gagal menghapus", variant: "destructive" }),
      });
    }
  };

  /** Bulan yang punya batch, terbaru dulu. */
  const periodOptions = useMemo(() => {
    const keys = new Set<string>();
    for (const s of summaries) {
      for (const b of s.batches || []) {
        const key = periodKeyOf(b.departureDate);
        if (key) keys.add(key);
      }
    }
    return [...keys].sort().reverse();
  }, [summaries]);

  /** Negara yang punya batch, untuk filter. */
  const countryOptions = useMemo(() => {
    const keys = new Set<string>();
    for (const s of summaries) {
      for (const b of s.batches || []) {
        if (b.country) keys.add(b.country);
      }
    }
    return [...keys].sort();
  }, [summaries]);

  /**
   * Periode dan negara membatasi batch yang dihitung: batch di luar filter
   * dibuang dan statistik jastiper dihitung ulang dari batch yang tersisa,
   * supaya kartu statistik dan daftar selalu memakai angka yang sama.
   */
  const scoped = useMemo<ScopedSummary[]>(() => {
    return summaries
      .map((s) => {
        const batches = (s.batches || []).filter(
          (b) =>
            (period === "all" || periodKeyOf(b.departureDate) === period) &&
            (country === "all" || (b.country || "") === country),
        );
        const stats = batches.reduce(
          (acc, b) => {
            const f = b.finance;
            if (!f) return acc;
            return {
              totalUnits: acc.totalUnits + (f.totalUnits || 0),
              totalModal: acc.totalModal + (f.totalModal || 0),
              totalKekurangan: acc.totalKekurangan + (f.totalKekurangan || 0),
              totalProfit: acc.totalProfit + (f.profit || 0),
              totalPax: acc.totalPax + (b.pax || 1),
            };
          },
          { totalUnits: 0, totalModal: 0, totalKekurangan: 0, totalProfit: 0, totalPax: 0 },
        );
        return { profile: s.profile, batches, stats };
      })
      .filter((s) => s.batches.length > 0);
  }, [summaries, period, country]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return scoped.filter((s) => {
      if (q) {
        const haystack = [
          s.profile.name,
          ...s.batches.flatMap((b) => [b.batchCode ?? "", b.batchName ?? ""]),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (batchStatus === "ongoing") {
        return s.batches.some((b) => !isDone(b));
      }
      if (batchStatus === "completed") {
        return s.batches.some((b) => isDone(b));
      }
      return true;
    });
  }, [scoped, search, batchStatus]);

  /**
   * Daftar batch datar: semua batch yang lolos filter, satu baris per batch
   * (bukan per jastiper). Pencarian & status dihitung per batch, lalu diurut
   * sesuai pilihan (no id, tanggal, profit, modal, unit).
   */
  const flatBatches = useMemo<FlatBatch[]>(() => {
    const q = search.toLowerCase().trim();
    const rows: FlatBatch[] = [];
    for (const s of scoped) {
      for (const b of s.batches) {
        if (batchStatus === "ongoing" && isDone(b)) continue;
        if (batchStatus === "completed" && !isDone(b)) continue;
        if (q) {
          const haystack = [s.profile.name, b.batchCode ?? "", b.batchName ?? ""]
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(q)) continue;
        }
        rows.push({ profile: s.profile, batch: b });
      }
    }

    // Nomor urut yang tampil di kode batch (mis. AJCH1-040 -> 40).
    const noId = (b: SummaryBatch) => {
      const dariKode = parseInt(batchSeq(b.batchCode), 10);
      return Number.isNaN(dariKode) ? b.id ?? 0 : dariKode;
    };

    const arah = sortDir === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      switch (sortKey) {
        case "departure":
          return arah * (a.batch.departureDate || "").localeCompare(b.batch.departureDate || "");
        case "profit":
          return arah * ((a.batch.finance.profit || 0) - (b.batch.finance.profit || 0));
        case "modal":
          return arah * ((a.batch.finance.totalModal || 0) - (b.batch.finance.totalModal || 0));
        case "unit":
          return arah * ((a.batch.finance.totalUnits || 0) - (b.batch.finance.totalUnits || 0));
        case "id":
        default:
          return arah * (noId(a.batch) - noId(b.batch));
      }
    });
    return rows;
  }, [scoped, search, batchStatus, sortKey, sortDir]);

  // Global stats
  const totalJastiper = scoped.length;
  const totalBatch = scoped.reduce((acc, s) => acc + s.batches.length, 0);
  const totalOngoing = scoped.reduce((acc, s) => acc + s.batches.filter((b) => !isDone(b)).length, 0);
  const totalCompleted = scoped.reduce((acc, s) => acc + s.batches.filter((b) => isDone(b)).length, 0);
  const totalUnit = scoped.reduce((acc, s) => acc + (s.stats.totalUnits || 0), 0);
  const totalQuota = scoped.reduce(
    (acc, s) => acc + s.batches.reduce((a, b) => a + (b.totalUnit || 0), 0),
    0,
  );
  const totalModal = scoped.reduce((acc, s) => acc + (s.stats.totalModal || 0), 0);
  // Total pax = jumlah orang yang membawa unit di seluruh batch yang tampil.
  const totalPax = scoped.reduce((acc, s) => acc + (s.stats.totalPax || 0), 0);

  // Profit dipisah per status batch: yang sudah selesai vs yang masih berjalan.
  // Batch tanpa unit item (masih DP fee, unit belum ada) belum punya pendapatan
  // yang bisa dihitung, jadi tidak dihitung sama sekali — bukan pengurang.
  const profitSplit = useMemo(() => {
    let modalSelesai = 0;
    let profitSelesai = 0;
    let modalOngoing = 0;
    let profitOngoing = 0;
    let paxSelesai = 0;
    let paxOngoing = 0;
    let skipSelesai = 0;
    let skipOngoing = 0;
    for (const s of scoped) {
      for (const b of s.batches) {
        const f = b.finance;
        if (!f) continue;
        if ((f.totalUnits || 0) === 0) {
          if (isDone(b)) skipSelesai += 1;
          else skipOngoing += 1;
          continue;
        }
        if (isDone(b)) {
          modalSelesai += f.totalModal || 0;
          profitSelesai += f.profit || 0;
          paxSelesai += b.pax || 1;
        } else {
          modalOngoing += f.totalModal || 0;
          profitOngoing += f.profit || 0;
          paxOngoing += b.pax || 1;
        }
      }
    }
    return {
      modalSelesai,
      profitSelesai,
      modalOngoing,
      profitOngoing,
      paxSelesai,
      paxOngoing,
      skipSelesai,
      skipOngoing,
    };
  }, [scoped]);

  // Margin profit batch aktif terhadap modalnya (kasih persennya).
  const ongoingMargin =
    profitSplit.modalOngoing > 0 ? (profitSplit.profitOngoing / profitSplit.modalOngoing) * 100 : null;
  const selesaiMargin =
    profitSplit.modalSelesai > 0 ? (profitSplit.profitSelesai / profitSplit.modalSelesai) * 100 : null;

  // Profit per pax: rata-rata profit tiap orang di tiap kelompok status.
  const profitPerPaxSelesai =
    profitSplit.paxSelesai > 0 ? profitSplit.profitSelesai / profitSplit.paxSelesai : null;
  const profitPerPaxOngoing =
    profitSplit.paxOngoing > 0 ? profitSplit.profitOngoing / profitSplit.paxOngoing : null;

  // Profit keseluruhan = selesai + ongoing, dipakai kartu ringkasan total.
  const profitTotal = profitSplit.profitSelesai + profitSplit.profitOngoing;
  const modalTotal = profitSplit.modalSelesai + profitSplit.modalOngoing;
  const paxTotal = profitSplit.paxSelesai + profitSplit.paxOngoing;
  const totalMargin = modalTotal > 0 ? (profitTotal / modalTotal) * 100 : null;
  const profitPerPaxTotal = paxTotal > 0 ? profitTotal / paxTotal : null;

  /**
   * Rincian asal angka tiap kartu statistik: daftar jastiper/batch yang
   * menyusun angka tersebut, supaya bisa ditelusuri.
   */
  const detailData = useMemo<Record<string, DetailData>>(() => {
    const out: Record<string, DetailData> = {};
    const money = (v: number) => formatCurrency(v);
    const percent = (v: number, base: number) =>
      base > 0 ? formatPercent((v / base) * 100) : "-";

    /** Baris per batch (dipakai kartu profit & batch). */
    const batchRows = (
      pick: (b: SummaryBatch) => boolean,
      cols: { key: string; label: string }[],
      onlyWithUnit = false,
    ): { rows: DetailRow[]; total: Record<string, string>; skipped: number } => {
      const rows: DetailRow[] = [];
      const total: Record<string, string> = {};
      let skipped = 0;
      for (const s of scoped) {
        for (const b of s.batches) {
          if (!pick(b)) continue;
          const f = b.finance;
          if (!f) continue;
          const code = b.batchCode?.trim() || b.batchName?.trim() || "Batch";
          const quota = b.totalUnit || 0;
          const filled = f.totalUnits || 0;
          // Tanpa unit item belum ada pendapatan yang bisa dihitung.
          if (onlyWithUnit && filled === 0) {
            skipped += 1;
            continue;
          }
          const values: Record<string, string> = {
            unit: quota > filled ? `${filled}/${quota}` : String(filled),
            pax: String(b.pax || 1),
            modal: money(f.totalModal || 0),
            kurang: money(f.totalKekurangan || 0),
            profit: `${(f.profit || 0) > 0 ? "+" : ""}${money(f.profit || 0)}`,
            persen: percent(f.profit || 0, f.totalModal || 0),
          };
          const sort: Record<string, number> = {
            unit: filled,
            pax: b.pax || 1,
            modal: f.totalModal || 0,
            kurang: f.totalKekurangan || 0,
            profit: f.profit || 0,
            persen: f.totalModal > 0 ? (f.profit || 0) / f.totalModal : 0,
          };
          rows.push({
            key: `${s.profile.id}-${b.id}`,
            primary: code,
            owner: s.profile.name,
            secondary: [b.batchName, b.country].filter(Boolean).join(" · "),
            badge: b.status || undefined,
            href: `/batch/${batchSeq(b.batchCode)}`,
            values,
            sort,
          });
        }
      }
      const sum = (fn: (r: DetailRow) => number) => rows.reduce((acc, r) => acc + fn(r), 0);
      for (const c of cols) {
        if (c.key === "unit") total[c.key] = String(sum((r) => r.sort.unit));
        else if (c.key === "pax") total[c.key] = String(sum((r) => r.sort.pax));
        else if (c.key === "modal") total[c.key] = money(sum((r) => r.sort.modal));
        else if (c.key === "kurang") total[c.key] = money(sum((r) => r.sort.kurang));
        else if (c.key === "profit")
          total[c.key] = `${sum((r) => r.sort.profit) > 0 ? "+" : ""}${money(sum((r) => r.sort.profit))}`;
        else if (c.key === "persen")
          total[c.key] = percent(sum((r) => r.sort.profit), sum((r) => r.sort.modal));
      }
      return { rows, total, skipped };
    };

    /** Baris per jastiper (dipakai kartu modal, unit, pax, profit total). */
    const profileRows = (
      cols: { key: string; label: string }[],
    ): { rows: DetailRow[]; total: Record<string, string> } => {
      const rows: DetailRow[] = scoped.map((s) => {
        const quota = s.batches.reduce((a, b) => a + (b.totalUnit || 0), 0);
        const filled = s.stats.totalUnits || 0;
        const firstBatch = s.batches[0];
        const values: Record<string, string> = {
          batch: String(s.batches.length),
          unit: quota > filled ? `${filled}/${quota}` : String(filled),
          pax: String(s.stats.totalPax || 0),
          modal: money(s.stats.totalModal || 0),
          kurang: money(s.stats.totalKekurangan || 0),
          profit: `${(s.stats.totalProfit || 0) > 0 ? "+" : ""}${money(s.stats.totalProfit || 0)}`,
          persen: percent(s.stats.totalProfit || 0, s.stats.totalModal || 0),
        };
        const sort: Record<string, number> = {
          batch: s.batches.length,
          unit: filled,
          pax: s.stats.totalPax || 0,
          modal: s.stats.totalModal || 0,
          kurang: s.stats.totalKekurangan || 0,
          profit: s.stats.totalProfit || 0,
          persen:
            s.stats.totalModal > 0 ? (s.stats.totalProfit || 0) / s.stats.totalModal : 0,
        };
        return {
          key: `p${s.profile.id}`,
          primary: s.profile.name,
          owner: s.profile.name,
          secondary: `${s.batches.length} batch`,
          // Officer tidak punya halaman detail jastiper, arahkan ke batch pertama.
          href: isOfficer
            ? firstBatch
              ? `/batch/${batchSeq(firstBatch.batchCode)}`
              : undefined
            : `/jastiper/${s.profile.id}`,
          values,
          sort,
        };
      });
      const sum = (fn: (r: DetailRow) => number) => rows.reduce((acc, r) => acc + fn(r), 0);
      const total: Record<string, string> = {};
      for (const c of cols) {
        if (c.key === "batch") total[c.key] = String(sum((r) => r.sort.batch));
        else if (c.key === "unit") total[c.key] = String(sum((r) => r.sort.unit));
        else if (c.key === "pax") total[c.key] = String(sum((r) => r.sort.pax));
        else if (c.key === "modal") total[c.key] = money(sum((r) => r.sort.modal));
        else if (c.key === "kurang") total[c.key] = money(sum((r) => r.sort.kurang));
        else if (c.key === "profit")
          total[c.key] = `${sum((r) => r.sort.profit) > 0 ? "+" : ""}${money(sum((r) => r.sort.profit))}`;
        else if (c.key === "persen")
          total[c.key] = percent(sum((r) => r.sort.profit), sum((r) => r.sort.modal));
      }
      return { rows, total };
    };

    /** Label kolom rincian, dipakai bersama oleh sisi batch & sisi jastiper. */
    const COLUMN_LABELS: Record<string, string> = {
      batch: "Batch",
      unit: "Unit",
      pax: "Pax",
      modal: "Modal",
      kurang: "Kurang",
      profit: "Profit",
      persen: "% Modal",
    };
    const colsOf = (keys: string[]): DetailColumn[] =>
      keys.map((k) => ({ key: k, label: COLUMN_LABELS[k] ?? k }));

    // --- Total Jastiper ---
    {
      const { rows, total } = profileRows(colsOf(["batch", "unit", "pax"]));
      out["Total Jastiper"] = {
        title: "Total Jastiper",
        description: `${rows.length} jastiper punya batch pada filter yang aktif`,
        columns: colsOf(["batch", "unit", "pax"]),
        rows,
        total,
      };
    }
    // --- Batch Aktif ---
    {
      const cols = colsOf(["unit", "pax"]);
      const { rows, total } = batchRows((b) => !isDone(b), cols);
      out["Batch Aktif"] = {
        title: "Batch Aktif",
        description: `${rows.length} batch belum selesai (status selain selesai/tutup)`,
        columns: cols,
        rows,
        total,
      };
    }
    // --- Batch Selesai ---
    {
      const cols = colsOf(["unit", "pax"]);
      const { rows, total } = batchRows((b) => isDone(b), cols);
      out["Batch Selesai"] = {
        title: "Batch Selesai",
        description: `${rows.length} batch berstatus selesai atau tutup`,
        columns: cols,
        rows,
        total,
      };
    }
    // --- Total Batch ---
    {
      const cols = colsOf(["unit", "pax"]);
      const { rows, total } = batchRows(() => true, cols);
      out["Total Batch"] = {
        title: "Total Batch",
        description: `${rows.length} batch pada filter yang aktif`,
        columns: cols,
        rows,
        total,
      };
    }
    // --- Total Pax ---
    {
      const cols = colsOf(["batch", "pax"]);
      const { rows, total } = profileRows(cols);
      out["Total Pax"] = {
        title: "Total Pax",
        description: "Jumlah orang yang membawa unit, per jastiper",
        columns: cols,
        rows,
        total,
      };
    }
    // --- Total Unit ---
    {
      const cols = colsOf(["batch", "unit"]);
      const { rows, total } = profileRows(cols);
      out["Total Unit"] = {
        title: "Total Unit",
        description: "Unit nyata yang sudah dibeli, per jastiper (kuota di kurung)",
        columns: cols,
        rows,
        total,
      };
    }
    // --- Total Modal ---
    {
      const cols = colsOf(["batch", "modal", "kurang"]);
      const { rows, total } = profileRows(cols);
      out["Total Modal"] = {
        title: "Total Modal",
        description: "Total modal per jastiper, beserta sisa tagihan",
        columns: cols,
        rows,
        total,
      };
    }
    // --- Total Profit (Selesai) ---
    {
      const cols = colsOf(["modal", "profit", "persen"]);
      const { rows, total, skipped } = batchRows((b) => isDone(b), cols, true);
      out["Total Profit (Selesai)"] = {
        title: "Total Profit (Selesai)",
        description: `Profit tiap batch yang sudah selesai${
          skipped ? ` · ${skipped} batch tanpa unit item belum dihitung` : ""
        }`,
        columns: cols,
        rows,
        total,
      };
    }
    // --- Total Profit (Ongoing) ---
    {
      const cols = colsOf(["modal", "profit", "persen"]);
      const { rows, total, skipped } = batchRows((b) => !isDone(b), cols, true);
      out["Total Profit (Ongoing)"] = {
        title: "Total Profit (Ongoing)",
        description: `Profit tiap batch yang masih berjalan dan sudah punya unit item${
          skipped
            ? ` · ${skipped} batch tanpa unit item (DP fee) belum dihitung, bukan pengurang`
            : ""
        }`,
        columns: cols,
        rows,
        total,
      };
    }
    // --- Total Profit Keseluruhan ---
    {
      const cols = colsOf(["modal", "profit", "persen"]);
      const { rows, total, skipped } = batchRows(() => true, cols, true);
      out["Total Profit Keseluruhan"] = {
        title: "Total Profit Keseluruhan",
        description: `Profit seluruh batch (selesai + ongoing)${
          skipped ? ` · ${skipped} batch tanpa unit item belum dihitung` : ""
        }`,
        columns: cols,
        rows,
        total,
      };
    }

    return out;
  }, [scoped, isOfficer]);

  const statCards: {
    label: string;
    value: string;
    full: string;
    note?: string;
    money: boolean;
    icon: LucideIcon;
    color: string;
    bg: string;
    detail: DetailData | null;
  }[] = [
    { label: "Total Jastiper", value: String(totalJastiper), full: String(totalJastiper), money: false, icon: Users, color: "text-blue-600", bg: "bg-blue-50", detail: detailData["Total Jastiper"] },
    { label: "Batch Aktif", value: String(totalOngoing), full: String(totalOngoing), money: false, icon: Plane, color: "text-amber-600", bg: "bg-amber-50", detail: detailData["Batch Aktif"] },
    { label: "Batch Selesai", value: String(totalCompleted), full: String(totalCompleted), money: false, icon: CheckCircle2, color: "text-emerald-700", bg: "bg-emerald-50", detail: detailData["Batch Selesai"] },
    { label: "Total Batch", value: String(totalBatch), full: String(totalBatch), money: false, icon: Briefcase, color: "text-violet-600", bg: "bg-violet-50", detail: detailData["Total Batch"] },
    {
      label: "Total Pax",
      value: String(totalPax),
      full: String(totalPax),
      note: totalBatch > 0 ? `${(totalPax / totalBatch).toFixed(1)} per batch` : undefined,
      money: false,
      icon: UserRound,
      color: "text-cyan-600",
      bg: "bg-cyan-50",
      detail: detailData["Total Pax"],
    },
    {
      label: "Total Unit",
      value: String(totalUnit),
      full: String(totalUnit),
      note: totalQuota > totalUnit ? `dari ${totalQuota} kuota` : undefined,
      money: false,
      icon: Package,
      color: "text-sky-600",
      bg: "bg-sky-50",
      detail: detailData["Total Unit"],
    },
    { label: "Total Modal", value: formatCompactCurrency(totalModal), full: formatCurrency(totalModal), money: true, icon: Wallet, color: "text-slate-700", bg: "bg-slate-100", detail: detailData["Total Modal"] },
    {
      label: "Total Profit (Selesai)",
      value: formatCompactCurrency(profitSplit.profitSelesai),
      full:
        selesaiMargin != null
          ? `${formatCurrency(profitSplit.profitSelesai)} (${formatPercent(selesaiMargin)} dari modal)`
          : formatCurrency(profitSplit.profitSelesai),
      note:
        selesaiMargin != null
          ? `${formatPercent(selesaiMargin)} modal${
              profitPerPaxSelesai != null ? ` · ${formatCompactCurrency(profitPerPaxSelesai)}/pax` : ""
            }`
          : undefined,
      money: true,
      icon: CheckCircle2,
      color: profitSplit.profitSelesai > 0 ? "text-emerald-700" : "text-red-600",
      bg: "bg-emerald-50",
      detail: detailData["Total Profit (Selesai)"],
    },
    {
      label: "Total Profit (Ongoing)",
      value: formatCompactCurrency(profitSplit.profitOngoing),
      full:
        ongoingMargin != null
          ? `${formatCurrency(profitSplit.profitOngoing)} (${formatPercent(ongoingMargin)} dari modal)`
          : formatCurrency(profitSplit.profitOngoing),
      note:
        ongoingMargin != null
          ? `${formatPercent(ongoingMargin)} modal${
              profitPerPaxOngoing != null ? ` · ${formatCompactCurrency(profitPerPaxOngoing)}/pax` : ""
            }${profitSplit.skipOngoing ? ` · ${profitSplit.skipOngoing} batch DP belum dihitung` : ""}`
          : "tidak ada batch aktif",
      money: true,
      icon: TrendingUp,
      color: profitSplit.profitOngoing > 0 ? "text-amber-600" : "text-red-600",
      bg: "bg-amber-50",
      detail: detailData["Total Profit (Ongoing)"],
    },
    {
      label: "Total Profit Keseluruhan",
      value: formatCompactCurrency(profitTotal),
      full:
        totalMargin != null
          ? `${formatCurrency(profitTotal)} (${formatPercent(totalMargin)} dari modal · selesai + ongoing)`
          : `${formatCurrency(profitTotal)} (selesai + ongoing)`,
      note:
        totalMargin != null
          ? `${formatPercent(totalMargin)} modal${
              profitPerPaxTotal != null ? ` · ${formatCompactCurrency(profitPerPaxTotal)}/pax` : ""
            }${
              profitSplit.skipSelesai + profitSplit.skipOngoing
                ? ` · ${profitSplit.skipSelesai + profitSplit.skipOngoing} batch tanpa unit belum dihitung`
                : ""
            }`
          : undefined,
      money: true,
      icon: CircleDollarSign,
      color: profitTotal > 0 ? "text-indigo-600" : "text-red-600",
      bg: "bg-indigo-50",
      detail: detailData["Total Profit Keseluruhan"],
    },
  ];

  return (
    <div className="space-y-6 md:space-y-8 pb-20">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 lg:gap-6">
        <div>
          <h1 className="text-2xl sm:text-display text-ink">
            Database Jastiper
          </h1>
          <p className="text-xs sm:text-body text-gray-500 mt-1.5 sm:mt-2">
            Daftar semua jastiper dan batch
          </p>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          {/* Tampilan daftar: per jastiper atau langsung daftar batch */}
          <div className="inline-flex items-center gap-1 rounded-full bg-gray-100 p-1">
            {([
              { value: "jastiper" as const, label: "Per Jastiper", icon: Users },
              { value: "batch" as const, label: "Per Batch", icon: Package },
            ]).map((v) => (
              <button
                key={v.value}
                onClick={() => setView(v.value)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 sm:px-4 py-2 text-[10px] font-bold uppercase tracking-widest transition-all",
                  view === v.value
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-gray-600 hover:text-gray-900",
                )}
              >
                <v.icon className="w-3.5 h-3.5" />
                {v.label}
              </button>
            ))}
          </div>
          <Button
            variant={isSensorMode ? "default" : "outline"}
            size="sm"
            onClick={() => setIsSensorMode(!isSensorMode)}
            className={cn(
              "rounded-full px-4 sm:px-5 font-bold text-[10px] uppercase tracking-widest transition-all shadow-md",
              isSensorMode ? "bg-red-600 hover:bg-red-700 text-white" : "bg-white border-gray-300 text-gray-700"
            )}
          >
            {isSensorMode ? "Sensor: AKTIF" : "Sensor: OFF"}
          </Button>
          <Button
            onClick={() => setIsAddOpen(true)}
            className="rounded-full px-5 sm:px-6 font-bold text-sm gap-2 shadow-lg bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Plus className="w-4 h-4" /> Tambah Jastiper
          </Button>
        </div>
      </div>

      {/* Stats Row */}
      <div className={cn("grid gap-3 sm:gap-4", isOfficer ? "grid-cols-2 md:grid-cols-3 lg:grid-cols-6" : "grid-cols-2 md:grid-cols-3 lg:grid-cols-5")}>
        {statCards.filter((stat) => !isOfficer || !stat.money).map((stat) => (
          <Card
            key={stat.label}
            className={cn(
              "border-none shadow-sm bg-white rounded-2xl overflow-hidden transition-all",
              stat.detail && "cursor-pointer hover:shadow-md hover:-translate-y-0.5"
            )}
            onClick={() => stat.detail && setDetailKey(stat.label)}
            role={stat.detail ? "button" : undefined}
            tabIndex={stat.detail ? 0 : undefined}
            onKeyDown={(e) => {
              if (stat.detail && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                setDetailKey(stat.label);
              }
            }}
          >
            <CardContent className="p-3.5 sm:p-4 flex items-center gap-2.5 sm:gap-3">
              <div className={cn("w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0", stat.bg)}>
                <stat.icon className={cn("w-5 h-5", stat.color)} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-wider leading-tight">
                  {stat.label}
                </p>
                <p
                  className={cn(
                    "font-extrabold text-slate-950 tabular-nums leading-none mt-1 truncate",
                    stat.money ? "text-base sm:text-lg" : "text-lg sm:text-xl"
                  )}
                  title={stat.full}
                >
                  {stat.value}
                </p>
                {stat.note && (
                  <p className="text-[11px] sm:text-[10px] font-semibold text-gray-500 leading-tight mt-1 truncate" title={stat.note}>
                    {stat.note}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filter Bar */}
      <Card className="border-none shadow-sm bg-white rounded-2xl overflow-hidden">
        <CardContent className="p-4 sm:p-5 flex flex-col md:flex-row md:flex-wrap items-stretch md:items-center gap-3 md:gap-4">
          {/* Search */}
          <div className="relative flex-1 w-full min-w-[220px]">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-gray-500" />
            <Input
              placeholder="Cari nama jastiper atau kode batch..."
              className="pl-11 h-11 sm:h-12 rounded-xl border-gray-200 bg-gray-50 font-semibold text-slate-950 placeholder:text-gray-500 focus-visible:ring-blue-600"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Periode Filter */}
          <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
            <CalendarDays className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 shrink-0" />
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger className="h-11 sm:h-12 w-full md:w-[200px] rounded-xl border-gray-200 bg-gray-50 font-bold uppercase tracking-wider text-slate-950 text-xs sm:text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua periode</SelectItem>
                {periodOptions.map((key) => (
                  <SelectItem key={key} value={key}>
                    {periodLabelOf(key)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Filter Negara */}
          <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
            <Globe className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 shrink-0" />
            <Select value={country} onValueChange={setCountry}>
              <SelectTrigger className="h-11 sm:h-12 w-full md:w-[200px] rounded-xl border-gray-200 bg-gray-50 font-bold uppercase tracking-wider text-slate-950 text-xs sm:text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua negara</SelectItem>
                {countryOptions.map((c) => (
                  <SelectItem key={c} value={c}>
                    <span className="flex items-center gap-2">
                      <CountryFlag country={c} className="w-5 h-3.5" />
                      {c}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Urutan daftar batch (hanya dipakai di tampilan Per Batch) */}
          {view === "batch" && (
            <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
              <ArrowUpDown className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500 shrink-0" />
              <Select value={sortKey} onValueChange={(v) => setSortKey(v as BatchSort)}>
                <SelectTrigger className="h-11 sm:h-12 w-full md:w-[210px] rounded-xl border-gray-200 bg-gray-50 font-bold uppercase tracking-wider text-slate-950 text-xs sm:text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="id">Urut No. ID</SelectItem>
                  <SelectItem value="departure">Urut Tanggal Berangkat</SelectItem>
                  <SelectItem value="profit">Urut Profit</SelectItem>
                  <SelectItem value="modal">Urut Modal</SelectItem>
                  <SelectItem value="unit">Urut Unit</SelectItem>
                </SelectContent>
              </Select>
              <button
                onClick={() => setSortDir(sortDir === "asc" ? "desc" : "asc")}
                title={sortDir === "asc" ? "Naik → Turun" : "Turun → Naik"}
                aria-label="Ubah arah urutan"
                className="h-11 sm:h-12 w-11 sm:w-12 shrink-0 rounded-xl bg-gray-50 border border-gray-200 text-gray-600 hover:text-slate-950 hover:bg-gray-100 transition-colors inline-flex items-center justify-center"
              >
                <ArrowUp className={cn("w-4 h-4 sm:w-5 sm:h-5", sortDir === "desc" && "rotate-180")} />
              </button>
            </div>
          )}

          {/* Status Filter */}
          <div className="flex items-center gap-2 shrink-0 overflow-x-auto">
            {[
              { value: "all" as BatchStatus, label: "Semua" },
              { value: "ongoing" as BatchStatus, label: "Berlangsung" },
              { value: "completed" as BatchStatus, label: "Selesai" },
            ].map((f) => (
              <button
                key={f.value}
                onClick={() => setBatchStatus(f.value)}
                className={cn(
                  "px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-bold uppercase tracking-widest transition-all whitespace-nowrap",
                  batchStatus === f.value
                    ? "bg-blue-600 text-white shadow-lg"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Result count */}
      <div className="flex items-center justify-between">
        <p className="text-xs sm:text-sm font-bold text-gray-500 uppercase tracking-widest">
          {view === "batch"
            ? `Menampilkan ${flatBatches.length} dari ${totalBatch} batch`
            : `Menampilkan ${filtered.length} dari ${totalJastiper} jastiper`}
          {period !== "all" ? ` · ${periodLabelOf(period)}` : ""}
          {country !== "all" ? ` · ${country}` : ""}
        </p>
      </div>

      {/* Data List */}
      {isLoading ? (
        <div className="space-y-3 sm:space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl border border-gray-200 p-5 animate-pulse">
              <div className="flex items-center gap-5">
                <div className="w-12 h-12 rounded-xl bg-gray-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-gray-100 rounded w-32" />
                  <div className="h-3 bg-gray-100 rounded w-48" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (view === "batch" ? flatBatches.length : filtered.length) === 0 ? (
        <div className="py-20 sm:py-24 text-center">
          <Users className="w-14 h-14 sm:w-16 sm:h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-xl sm:text-title font-semibold text-gray-500 uppercase tracking-tight">Tidak ada data</h3>
          <p className="text-sm font-bold text-gray-500 mt-2">
            {search ? "Coba kata kunci lain" : "Tambahkan jastiper pertama"}
          </p>
        </div>
      ) : view === "batch" ? (
        <BatchFlatList
          rows={flatBatches}
          isSensorMode={isSensorMode}
          isOfficer={isOfficer}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((summary) => (
            <JastiperRow
              key={summary.profile.id}
              summary={summary}
              onDelete={handleDelete}
              isSensorMode={isSensorMode}
              isOfficer={isOfficer}
            />
          ))}
        </div>
      )}

      <JastiperProfileFormDialog open={isAddOpen} onOpenChange={setIsAddOpen} />

      <StatDetailDialog
        data={detailKey ? detailData[detailKey] ?? null : null}
        onClose={() => setDetailKey(null)}
        mask={(value) => (isSensorMode ? "Rp ***" : value)}
        maskName={
          isSensorMode
            ? (name) => name.charAt(0) + "*".repeat(Math.max(0, name.length - 1)).substring(0, 5)
            : undefined
        }
      />
    </div>
  );
}
