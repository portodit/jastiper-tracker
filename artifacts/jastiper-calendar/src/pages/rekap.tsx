"use client"

import React, { useState, useMemo } from "react";
import { Link } from "wouter";
import { format, addDays } from "date-fns";
import { id as localeId } from "date-fns/locale";
import {
  Package,
  Loader2,
  CheckCircle2,
  Truck,
  ShoppingBag,
  Copy,
  Check,
  ChevronDown,
  ChevronRight,
  Search,
  FileText,
  ArrowUpDown,
  AlertCircle,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useJastiperSummaries } from "@/hooks/use-api";
import { computeUnitModal } from "@/lib/unit-modal";
import { cn, batchSeq } from "@/lib/utils";

type SortCol = "model" | "jastiper" | "arrival";

/** Filter unit berdasarkan status batch-nya. */
type BatchFilter = "all" | "ongoing" | "done";

const BATCH_FILTER_LABEL: Record<BatchFilter, string> = {
  all: "Total Keseluruhan",
  ongoing: "Total Batch Belum Selesai",
  done: "Total Batch Selesai",
};

const isBatchDone = (status: string) => status === "selesai" || status === "tutup";

/** Buang non-alphanumeric supaya IMEI yang diketik dengan spasi/dash tetap cocok. */
const normalizeImei = (s: string) => s.replace(/[^0-9a-z]/gi, "").toLowerCase();

interface FlatUnit {
  id: number;
  model: string;
  color: string;
  region: string;
  imei: string;
  purchasePrice: number;
  totalModal: number | null;
  batchId: number;
  batchName: string;
  batchCode: string;
  batchStatus: string;
  batchReturnDate: string;
  jastiperName: string;
  sold: boolean;
  estimatedArrival: Date;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(amount);
}

export default function RekapPage() {
  const [activeTab, setActiveTab] = useState<"tabel" | "copywriting">("tabel");
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied">("idle");
  const [sortBy, setSortBy] = useState<SortCol>("arrival");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [search, setSearch] = useState("");
  const [batchFilter, setBatchFilter] = useState<BatchFilter>("all");

  const { data, isLoading } = useJastiperSummaries();

  // Build flat unit list
  const allUnits = useMemo<FlatUnit[]>(() => {
    if (!data?.summaries) return [];
    const units: FlatUnit[] = [];
    // Modal per unit mengikuti aturan alokasi biaya bersama yang sama dengan
    // tab "Modal Unit" (ongkir, pajak, fee, servis, dus dibagi ke tiap unit).
    const modalByUnitId = new Map<number, number>();
    data.summaries.forEach((summary) => {
      summary.batches.forEach((batch: any) => {
        const costs = batch.costs || [];
        if (costs.length === 0) return;
        computeUnitModal(costs).forEach((m) => modalByUnitId.set(m.costId, m.totalModal));
      });
    });
    data.summaries.forEach((summary) => {
      const soldIds = new Set(summary.salesUnitIds || []);
      summary.batches.forEach((batch: any) => {
        (batch.units || []).forEach((unit: any) => {
          const rawModel = unit.model || unit.itemName || "Unknown";
          const color = unit.color || "";
          // itemName sudah memuat warna (mis. "iPhone 13 Basic 128Gb Starlight"),
          // jadi jangan tampilkan warna dua kali.
          const model = color && rawModel.toLowerCase().endsWith(color.toLowerCase())
            ? rawModel.slice(0, rawModel.length - color.length).trim()
            : rawModel;
          units.push({
            id: unit.id,
            model,
            color,
            region: unit.region || "",
            imei: unit.imei || "",
            purchasePrice: Number(unit.purchasePrice || unit.amount || 0),
            totalModal: modalByUnitId.get(unit.id) ?? null,
            batchId: batch.id,
            batchName: batch.batchName || batch.batchCode || "",
            batchCode: batch.batchCode || ``,
            batchStatus: batch.status,
            batchReturnDate: batch.returnDate,
            jastiperName: summary.profile.name,
            sold: soldIds.has(unit.id),
            estimatedArrival: addDays(new Date(batch.returnDate), 2),
          });
        });
      });
    });
    return units;
  }, [data]);

  // Stats
  const stats = useMemo(() => {
    // onTheWay = units with cost items where batch is NOT selesai/tutup
    const onTheWay = allUnits.filter((u) => !u.sold && u.batchStatus !== "selesai" && u.batchStatus !== "tutup").length;
    // onReady = units with cost items where batch IS selesai/tutup
    const onReady = allUnits.filter((u) => !u.sold && (u.batchStatus === "selesai" || u.batchStatus === "tutup")).length;
    // sold = units that have been sold
    const sold = allUnits.filter((u) => u.sold).length;
    // tanpaData = sum of unitsWithoutCost across all profiles
    const tanpaData = (data?.summaries || []).reduce((acc, s) => acc + (s.stats?.unitsWithoutCost || 0), 0);
    return { onTheWay, onReady, sold, total: allUnits.length, tanpaData };
  }, [allUnits, data]);

  // Sort & filter
  const displayUnits = useMemo(() => {
    let filtered = [...allUnits];
    const q = search.toLowerCase().trim();
    if (q) {
      const imeiQuery = normalizeImei(q);
      filtered = filtered.filter(
        (u) =>
          u.model.toLowerCase().includes(q) ||
          u.jastiperName.toLowerCase().includes(q) ||
          u.batchName.toLowerCase().includes(q) ||
          u.batchCode.toLowerCase().includes(q) ||
          (imeiQuery.length > 0 && normalizeImei(u.imei).includes(imeiQuery))
      );
    }
    if (batchFilter === "ongoing") {
      filtered = filtered.filter((u) => !isBatchDone(u.batchStatus));
    } else if (batchFilter === "done") {
      filtered = filtered.filter((u) => isBatchDone(u.batchStatus));
    }
    filtered.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "model") cmp = a.model.localeCompare(b.model);
      else if (sortBy === "jastiper") cmp = a.jastiperName.localeCompare(b.jastiperName);
      else cmp = a.estimatedArrival.getTime() - b.estimatedArrival.getTime();
      return sortDir === "asc" ? cmp : -cmp;
    });
    return filtered;
  }, [allUnits, search, sortBy, sortDir, batchFilter]);

  // Total modal unit yang sedang ditampilkan (unit tanpa data biaya diabaikan).
  const totalModalTerfilter = useMemo(
    () => displayUnits.reduce((s, u) => s + (u.totalModal ?? 0), 0),
    [displayUnits]
  );

  // Copywriting
  const copywritingText = useMemo(() => {
    const unitsToShow = allUnits.filter((u) => !u.sold);
    if (unitsToShow.length === 0) return "Tidak ada unit yang sedang dalam perjalanan.";

    // Group by estimated arrival date
    const grouped = new Map<string, FlatUnit[]>();
    unitsToShow.forEach((u) => {
      const key = format(u.estimatedArrival, "yyyy-MM-dd");
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(u);
    });

    const sortedDates = [...grouped.keys()].sort();

    // Get period name
    const periods = new Set<string>();
    unitsToShow.forEach((u) => {
      periods.add(format(new Date(u.batchReturnDate), "MMMM yyyy", { locale: localeId }));
    });
    const periodStr = [...periods].join(", ") || "Periode Tidak Diketahui";

    // Get location
    const locations = new Set<string>();
    unitsToShow.forEach((u) => {
      if (u.region) locations.add(u.region);
    });
    const locationStr = [...locations].join(", ") || "Surabaya";

    const lines: string[] = [];

    lines.push(`Tanggal Masuk iPhone ${locationStr} Periode ${periodStr}`);
    lines.push(`IN TOTAL ${unitsToShow.length} unit yang sudah pasti tanggalnya`);
    lines.push("aslinya banyak cuma belum di order 🤣🤣");
    lines.push("");
    lines.push("Ini adalah tanggal estimasi onhand di surabaya, jadi ditanggal tersebut boleh COD");
    lines.push("");

    sortedDates.forEach((dateKey) => {
      const dayUnits = grouped.get(dateKey)!;
      const dateObj = new Date(dateKey);
      const dateFormatted = format(dateObj, "dd MMMM yyyy", { locale: localeId });

      // Group by model + region for display
      const byKey = new Map<string, FlatUnit[]>();
      dayUnits.forEach((u) => {
        const key = `${u.model}${u.color ? ` ${u.color}` : ""}__${u.region}`;
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key)!.push(u);
      });

      const parts: string[] = [];
      byKey.forEach((group, key) => {
        const [modelColor, region] = key.split("__");
        const parts2 = modelColor.split(" ");
        const model = parts2.slice(0, 2).join(" "); // "iPhone 13"
        const rest = parts2.slice(2).join(" "); // "128gb Pink"
        const fullName = `${model}${rest ? ` ${rest}` : ""}`.trim();
        parts.push(`${group.length}x ${fullName} ${region}`.trim());
      });

      lines.push(`**${dateFormatted}** ${parts.join(" ")}`);
    });

    return lines.join("\n");
  }, [allUnits]);

  const handleCopy = () => {
    navigator.clipboard.writeText(copywritingText);
    setCopyStatus("copied");
    setTimeout(() => setCopyStatus("idle"), 2000);
  };

  const toggleSort = (col: SortCol) => {
    if (sortBy === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortBy(col); setSortDir("asc"); }
  };

  const SortIcon = ({ col }: { col: SortCol }) => (
    <span className={cn("inline-flex ml-1", sortBy !== col && "opacity-0")}>
      {sortDir === "asc" ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
    </span>
  );

  return (
    <div className="space-y-8 pb-20">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <h1 className="text-2xl sm:text-display text-ink flex items-center gap-4">
            Rekap Unit
          </h1>
          <p className="text-body text-gray-500 mt-2">
            Pantau status seluruh unit jastiper
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex bg-gray-200 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab("tabel")}
              className={cn(
                "px-5 py-3 rounded-lg text-sm font-bold uppercase tracking-widest transition-all",
                activeTab === "tabel" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
              )}
            >
              <span className="flex items-center gap-2"><FileText className="w-4 h-4" /> Tabel</span>
            </button>
            <button
              onClick={() => setActiveTab("copywriting")}
              className={cn(
                "px-5 py-3 rounded-lg text-sm font-bold uppercase tracking-widest transition-all",
                activeTab === "copywriting" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
              )}
            >
              <span className="flex items-center gap-2"><Copy className="w-4 h-4" /> Copywriting</span>
            </button>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Unit", value: stats.total, icon: Package, color: "text-primary", bg: "bg-primary/10" },
          { label: "Dalam Perjalanan", value: stats.onTheWay, icon: Truck, color: "text-blue-600", bg: "bg-blue-50" },
          { label: "On Ready", value: stats.onReady, icon: CheckCircle2, color: "text-emerald-700", bg: "bg-emerald-50" },
          { label: "Tanpa Data Biaya", value: stats.tanpaData, icon: AlertCircle, color: "text-red-600", bg: "bg-red-50" },
        ].map((stat) => (
          <Card key={stat.label} className="border-none shadow-sm bg-white rounded-2xl overflow-hidden">
            <CardContent className="p-5 flex items-center gap-4">
              <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center shrink-0", stat.bg)}>
                <stat.icon className={cn("w-6 h-6", stat.color)} />
              </div>
              <div>
                <p className="text-xs font-bold text-gray-600 uppercase tracking-widest leading-none">{stat.label}</p>
                <p className="text-3xl font-extrabold text-gray-900 tabular-nums leading-none mt-1">{stat.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tabel Tab */}
      {activeTab === "tabel" && (
        <>
          {/* Filter */}
          <Card className="border-none shadow-sm bg-white rounded-2xl overflow-hidden">
            <CardContent className="p-5 flex flex-col md:flex-row items-center gap-4">
              <div className="relative flex-1 w-full">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-600" />
                <Input
                  placeholder="Cari IMEI, nama jastiper, atau model..."
                  className="pl-12 h-12 rounded-xl border-gray-200 bg-gray-100 font-semibold text-gray-900 placeholder:text-gray-600 focus-visible:ring-primary"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-bold text-gray-600 uppercase">Status Batch:</span>
                <Select value={batchFilter} onValueChange={(v) => setBatchFilter(v as BatchFilter)}>
                  <SelectTrigger className="h-12 w-full md:w-[230px] rounded-xl border-gray-200 bg-gray-100 font-bold uppercase tracking-wider text-gray-900 text-xs sm:text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Batch</SelectItem>
                    <SelectItem value="ongoing">Batch Belum Selesai</SelectItem>
                    <SelectItem value="done">Batch Selesai</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs font-bold text-gray-600">
                <span className="uppercase">Urut:</span>
                {(["arrival", "model", "jastiper"] as SortCol[]).map((col) => (
                  <button
                    key={col}
                    onClick={() => toggleSort(col)}
                    className={cn(
                      "px-4 py-2 min-h-10 rounded-lg border transition-all flex items-center",
                      sortBy === col ? "bg-gray-900 text-white border-gray-900" : "bg-white border-gray-200 text-gray-700 hover:bg-gray-100"
                    )}
                  >
                    {col === "arrival" ? "Estimasi Tiba" : col === "model" ? "Model" : "Jastiper"}
                    <SortIcon col={col} />
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Table */}
          {isLoading ? (
            <div className="flex items-center justify-center py-24">
              <Loader2 className="w-8 h-8 text-gray-300 animate-spin" />
            </div>
          ) : (
            <Card className="border-none shadow-sm bg-white rounded-2xl overflow-hidden">
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-left min-w-[720px]">
                    <thead>
                      <tr className="bg-gray-100 border-b border-gray-200">
                        <th className="px-3 sm:px-6 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider w-12">No</th>
                        <th className="px-3 sm:px-6 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider">Model iPhone</th>
                        <th className="px-3 sm:px-6 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider">Sumber</th>
                        <th className="px-3 sm:px-6 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider">Batch</th>
                        <th className="px-3 sm:px-6 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider">Estimasi Tiba</th>
                        <th className="px-3 sm:px-6 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider text-right">Total Modal</th>
                        <th className="px-3 sm:px-6 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                      {displayUnits.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-6 py-12 text-center">
                            <Package className="w-12 h-12 text-gray-200 mx-auto mb-3" />
                            <p className="text-base font-bold text-gray-500">Tidak ada data unit</p>
                          </td>
                        </tr>
                      ) : (
                        displayUnits.map((item, i) => (
                          <tr key={item.id} className="hover:bg-gray-50 transition-all">
                            <td className="px-3 sm:px-6 py-4 sm:py-5 text-sm font-semibold text-gray-600 w-12">{i + 1}</td>
                            <td className="px-3 sm:px-6 py-4 sm:py-5">
                              <p className="text-sm font-semibold text-gray-900 uppercase tracking-tight">
                                {item.model}
                                {item.color && <span className="text-gray-500 font-medium ml-1">{item.color}</span>}
                              </p>
                              {item.imei ? (
                                <p className="text-xs font-medium text-gray-500 mt-1 tabular-nums tracking-wide">
                                  {item.imei}
                                </p>
                              ) : (
                                <p className="text-xs font-medium text-gray-400 mt-1 italic">Tanpa IMEI</p>
                              )}
                            </td>
                            <td className="px-3 sm:px-6 py-4 sm:py-5">
                              <Badge className="bg-blue-50 text-blue-700 border-none text-xs font-bold">
                                {item.jastiperName}
                              </Badge>
                            </td>
                            <td className="px-3 sm:px-6 py-4 sm:py-5">
                              {item.batchCode ? (
                                <Link to={`/batch/${batchSeq(item.batchCode)}`} className="inline-block py-2 text-xs font-semibold text-primary hover:underline">{item.batchName}</Link>
                              ) : (
                                <span className="text-xs font-semibold text-gray-700">{item.batchName}</span>
                              )}
                            </td>
                            <td className="px-3 sm:px-6 py-4 sm:py-5">
                              <p className="text-sm font-semibold text-gray-700">
                                {format(item.estimatedArrival, "dd MMM yyyy", { locale: localeId })}
                              </p>
                            </td>
                            <td className="px-3 sm:px-6 py-4 sm:py-5 text-right">
                              {item.totalModal != null ? (
                                <p className="text-sm font-bold text-gray-900 tabular-nums whitespace-nowrap">
                                  {formatCurrency(item.totalModal)}
                                </p>
                              ) : (
                                <p className="text-sm font-medium text-gray-400 italic">Tanpa data</p>
                              )}
                            </td>
                            <td className="px-3 sm:px-6 py-4 sm:py-5 text-right">
                              {item.sold ? (
                                <Badge className="bg-amber-100 text-amber-700 border-none text-xs font-bold">
                                  <ShoppingBag className="w-3 h-3 mr-1" /> Terjual
                                </Badge>
                              ) : (item.batchStatus === "selesai" || item.batchStatus === "tutup") ? (
                                <Badge className="bg-emerald-100 text-emerald-700 border-none text-xs font-bold">
                                  <CheckCircle2 className="w-3 h-3 mr-1" /> On Ready
                                </Badge>
                              ) : (
                                <Badge className="bg-blue-100 text-blue-700 border-none text-xs font-bold">
                                  <Truck className="w-3 h-3 mr-1" /> Perjalanan
                                </Badge>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {displayUnits.length > 0 && (
                      <tfoot>
                        <tr className="bg-gray-100 border-t border-gray-200">
                          <td colSpan={5} className="px-3 sm:px-6 py-4 sm:py-5 text-sm font-semibold text-gray-900 uppercase">
                            {BATCH_FILTER_LABEL[batchFilter]}
                          </td>
                          <td className="px-3 sm:px-6 py-4 sm:py-5 text-right">
                            <span className="text-xl font-semibold text-gray-900 tabular-nums">
                              {formatCurrency(totalModalTerfilter)}
                            </span>
                          </td>
                          <td className="px-3 sm:px-6 py-4 sm:py-5 text-right">
                            <span className="text-xl font-semibold text-primary">{displayUnits.length} UNIT</span>
                            {batchFilter !== "all" && (
                              <span className="text-xs font-semibold text-gray-500 ml-2">dari {allUnits.length}</span>
                            )}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Copywriting Tab */}
      {activeTab === "copywriting" && (
        <Card className="border-none shadow-sm bg-white rounded-2xl overflow-hidden">
          <CardContent className="p-8 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl sm:text-title text-ink">Tool Copywriting</h2>
                <p className="text-body text-gray-500 mt-1">
                  Generate jadwal kedatangan unit untuk di-share ke publik
                </p>
              </div>
              <Button
                onClick={handleCopy}
                className={cn(
                  "rounded-xl h-12 px-6 font-bold text-sm gap-2 shadow-lg transition-all",
                  copyStatus === "copied"
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : "bg-gray-900 hover:bg-gray-800 text-white"
                )}
              >
                {copyStatus === "copied" ? (
                  <><Check className="w-5 h-5" /> Tersalin!</>
                ) : (
                  <><Copy className="w-5 h-5" /> Copy Teks</>
                )}
              </Button>
            </div>

            <div className="bg-gray-100 rounded-2xl p-6">
              <pre className="text-sm font-medium text-gray-800 whitespace-pre-wrap leading-relaxed">
                {copywritingText}
              </pre>
            </div>

            <p className="text-xs font-bold text-gray-500 text-center">
              * Estimasi tiba = tanggal pulang batch + 2 hari. Unit terjual tidak ditampilkan.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
