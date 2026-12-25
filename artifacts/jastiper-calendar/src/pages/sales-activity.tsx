"use client";

import { useState, useMemo } from "react";
import { Trophy, TrendingUp, Filter, ChevronDown, Medal, Loader2, RefreshCw } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";

const API_BASE = "/api";

async function fetchSalesActivity(params: { year?: string; month?: string }) {
  const token = localStorage.getItem("jt_token");
  const query = new URLSearchParams();
  if (params.year) query.set("year", params.year);
  if (params.month) query.set("month", params.month);

  const res = await fetch(`${API_BASE}/sales-activity?${query}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error("Failed to fetch sales activity");
  return res.json();
}

function formatRupiah(value: number): string {
  if (value >= 1_000_000_000) {
    return `Rp${(value / 1_000_000_000).toFixed(1)}M`;
  }
  if (value >= 1_000_000) {
    return `Rp${(value / 1_000_000).toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `Rp${(value / 1_000).toFixed(0)}Jt`;
  }
  return `Rp${value}`;
}

const MEDALS = ["🥇", "🥈", "🥉"];

export default function SalesActivityPage() {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState<string>(currentYear.toString());

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["sales-activity", year],
    queryFn: () => fetchSalesActivity({ year }),
    placeholderData: (prev) => prev,
  });

  const leaderboard = data?.leaderboard ?? [];
  const snapshot = data?.snapshot ?? year;
  const filter = data?.filter ?? "all";

  // Stats summary
  const stats = useMemo(() => {
    if (leaderboard.length === 0) return null;
    const totalSold = leaderboard.reduce((s: number, r: LeaderboardRow) => s + r.totalSold, 0);
    const totalUnits = leaderboard.reduce((s: number, r: LeaderboardRow) => s + r.totalUnits, 0);
    const totalPipeline = leaderboard.reduce((s: number, r: LeaderboardRow) => s + r.pipeline, 0);
    const avgCR = leaderboard.reduce((s: number, r: LeaderboardRow) => s + r.cr, 0) / leaderboard.length;
    return { totalSold, totalUnits, totalPipeline, avgCR: Math.round(avgCR * 10) / 10 };
  }, [leaderboard]);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-yellow-400 to-orange-500 flex items-center justify-center">
            <Trophy className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl sm:text-title text-ink">PAPAN PERINGKAT SALES FUNNEL</h1>
            <p className="text-caption text-gray-500">
              Snapshot: {snapshot} &bull; Filter: {filter === "all" ? "Semua Channel" : filter}
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
          className="text-gray-500 hover:text-gray-600"
        >
          <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 bg-white rounded-xl border border-gray-100 p-3 shadow-sm">
        <Filter className="w-4 h-4 text-gray-500" />
        <span className="text-sm font-semibold text-gray-500">Filter:</span>
        <Select value={year} onValueChange={setYear}>
          <SelectTrigger className="w-[140px] border-0 shadow-none bg-gray-50 text-sm font-semibold">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[currentYear, currentYear - 1, currentYear - 2].map((y) => (
              <SelectItem key={y} value={y.toString()}>
                Nilai per {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Stats Summary */}
      {stats && (
        <div className="grid grid-cols-4 gap-3">
          <Card className="border-gray-100 shadow-sm">
            <CardContent className="p-3 text-center">
              <div className="text-lg font-black text-gray-900">{stats.totalUnits}</div>
              <div className="text-[10px] text-gray-500 font-semibold uppercase tracking-wide">Total Unit</div>
            </CardContent>
          </Card>
          <Card className="border-gray-100 shadow-sm">
            <CardContent className="p-3 text-center">
              <div className="text-lg font-black text-green-700">{stats.totalSold}</div>
              <div className="text-[10px] text-gray-500 font-semibold uppercase tracking-wide">Terjual</div>
            </CardContent>
          </Card>
          <Card className="border-gray-100 shadow-sm">
            <CardContent className="p-3 text-center">
              <div className="text-lg font-black text-blue-600">{formatRupiah(stats.totalPipeline)}</div>
              <div className="text-[10px] text-gray-500 font-semibold uppercase tracking-wide">Pipeline</div>
            </CardContent>
          </Card>
          <Card className="border-gray-100 shadow-sm">
            <CardContent className="p-3 text-center">
              <div className="text-lg font-black text-orange-600">{stats.avgCR}%</div>
              <div className="text-[10px] text-gray-500 font-semibold uppercase tracking-wide">Avg CR</div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-gray-300" />
        </div>
      )}

      {/* Empty */}
      {!isLoading && leaderboard.length === 0 && (
        <Card className="border-gray-100 shadow-sm">
          <CardContent className="py-16 text-center">
            <TrendingUp className="w-12 h-12 text-gray-200 mx-auto mb-3" />
            <p className="text-gray-500 font-medium">Belum ada data sales funnel</p>
            <p className="text-xs text-gray-500 mt-1">Data akan muncul setelah ada batch dan unit</p>
          </CardContent>
        </Card>
      )}

      {/* Leaderboard */}
      {!isLoading && leaderboard.length > 0 && (
        <div className="space-y-2">
          {leaderboard.map((row: LeaderboardRow, index: number) => (
            <Card
              key={row.id}
              className={`border-gray-100 shadow-sm transition-all duration-200 hover:shadow-md hover:border-gray-200 ${
                index < 3 ? "bg-gradient-to-r from-gray-50 to-white" : ""
              }`}
            >
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  {/* Rank */}
                  <div className="w-12 text-center shrink-0">
                    {index < 3 ? (
                      <span className="text-2xl">{MEDALS[index]}</span>
                    ) : (
                      <span className="text-sm font-black text-gray-500">#{index + 1}</span>
                    )}
                  </div>

                  {/* Name */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-gray-900 truncate">
                        {row.name}
                      </span>
                      {index === 0 && (
                        <Badge className="bg-yellow-100 text-yellow-700 text-[9px] font-black shrink-0">
                          TERBAIK
                        </Badge>
                      )}
                    </div>
                    <div className="text-[10px] text-gray-500 font-medium mt-0.5">
                      {row.totalBatches} batch
                    </div>
                  </div>

                  {/* Metrics */}
                  <div className="flex items-center gap-4 shrink-0">
                    {/* CR */}
                    <div className="text-right">
                      <div className={`text-sm font-black ${row.cr >= 80 ? "text-green-700" : row.cr >= 50 ? "text-blue-600" : "text-gray-500"}`}>
                        {row.cr}%
                      </div>
                      <div className="text-[9px] text-gray-500 font-semibold uppercase">CR</div>
                    </div>

                    {/* LOP */}
                    <div className="text-right">
                      <div className="text-sm font-black text-gray-700">{row.lop}</div>
                      <div className="text-[9px] text-gray-500 font-semibold uppercase">LOP</div>
                    </div>

                    {/* Pipeline */}
                    <div className="text-right min-w-[80px]">
                      <div className="text-sm font-black text-blue-600">{formatRupiah(row.pipeline)}</div>
                      <div className="text-[9px] text-gray-500 font-semibold uppercase">Pipeline</div>
                    </div>
                  </div>
                </div>

                {/* Progress bar for CR */}
                <div className="mt-3">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-green-400 to-green-600 rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(row.cr, 100)}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-gray-500 w-12 text-right">
                      {row.totalSold}/{row.totalUnits}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Legend */}
      <div className="flex items-center justify-center gap-6 pt-2">
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-full bg-green-500" />
          <span className="text-[10px] font-semibold text-gray-500">CR = Conversion Rate (Terjual / Total Unit)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-full bg-gray-400" />
          <span className="text-[10px] font-semibold text-gray-500">LOP = Batch Ditutup</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-full bg-blue-500" />
          <span className="text-[10px] font-semibold text-gray-500">Pipeline = Nilai Unit Belum Terjual</span>
        </div>
      </div>
    </div>
  );
}

interface LeaderboardRow {
  id: number;
  name: string;
  code: string;
  totalBatches: number;
  lop: number;
  totalSold: number;
  totalUnits: number;
  pipeline: number;
  cr: number;
}
