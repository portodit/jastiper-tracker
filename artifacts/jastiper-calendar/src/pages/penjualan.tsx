"use client";

import React, { useState, useMemo } from "react";
import { useLocation } from "wouter";
import { format, startOfMonth, endOfMonth, parseISO } from "date-fns";
import { id as localeId } from "date-fns/locale";
import {
  Plus,
  Receipt,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  Eye,
  Trash2,
  Download,
  Loader2,
  TrendingUp,
  BarChart3,
  PieChart,
  DollarSign,
  ShoppingCart,
  CheckCircle,
  Clock,
  X,
  Calendar,
  XCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useInvoices, useDeleteInvoice, useBatches } from "@/hooks/use-api";
import { cn } from "@/lib/utils";

// ─── Utilities ────────────────────────────────────────────────────────────────

function formatCurrency(num: number) {
  return "Rp " + num.toLocaleString("id-ID");
}

function formatDate(iso: string) {
  try {
    return format(parseISO(iso), "dd MMM yyyy", { locale: localeId });
  } catch {
    return iso;
  }
}

function formatDateInput(d: Date) {
  return format(d, "yyyy-MM-dd");
}

// ─── Status Badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  if (status === "lunas") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide bg-success/10 text-success border border-success/20">
        <CheckCircle className="w-3 h-3" />
        Lunas
      </span>
    );
  }
  if (status === "piutang") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide bg-warning/10 text-warning border border-warning/20">
        <Clock className="w-3 h-3" />
        Piutang
      </span>
    );
  }
  if (status === "void") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide bg-destructive/10 text-destructive border border-destructive/20">
        <XCircle className="w-3 h-3" />
        Void
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide bg-muted text-muted-foreground border border-border">
      {status}
    </span>
  );
}

// ─── Invoice List Tab ─────────────────────────────────────────────────────────

function InvoiceListTab() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dateRange, setDateRange] = useState<{ from: Date; to: Date }>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date()),
  });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [datePreset, setDatePreset] = useState<"today" | "week" | "month" | "all">("month");

  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [detailInvoice, setDetailInvoice] = useState<any>(null);

  const { data, isLoading } = useInvoices();
  const deleteInvoice = useDeleteInvoice();

  // Filter invoices
  const filteredInvoices = useMemo(() => {
    if (!data?.invoices) return [];

    return data.invoices.filter((inv: any) => {
      // Status filter
      if (statusFilter !== "all" && inv.paymentStatus !== statusFilter) return false;

      // Date range filter
      if (datePreset !== "all") {
        const invDate = parseISO(inv.invoiceDate || inv.createdAt);
        if (invDate < dateRange.from || invDate > endOfDay(dateRange.to)) return false;
      }

      // Search filter
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        if (
          !inv.invoiceNumber?.toLowerCase().includes(q) &&
          !inv.customerName?.toLowerCase().includes(q) &&
          !inv.customerPhone?.includes(q) &&
          !inv.paymentReference?.toLowerCase().includes(q)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [data?.invoices, searchQuery, statusFilter, dateRange, datePreset]);

  // Stats
  const stats = useMemo(() => {
    if (!filteredInvoices.length) return { count: 0, total: 0, paid: 0, outstanding: 0, lunas: 0, piutang: 0 };
    const count = filteredInvoices.length;
    const total = filteredInvoices.reduce((s: number, i: any) => s + (i.total || 0), 0);
    const paid = filteredInvoices.reduce((s: number, i: any) => s + (i.amountPaid || 0), 0);
    const outstanding = filteredInvoices.reduce((s: number, i: any) => s + (i.balanceDue || 0), 0);
    const lunas = filteredInvoices.filter((i: any) => i.paymentStatus === "lunas").length;
    const piutang = filteredInvoices.filter((i: any) => i.paymentStatus === "piutang").length;
    return { count, total, paid, outstanding, lunas, piutang };
  }, [filteredInvoices]);

  function endOfDay(d: Date) {
    const end = new Date(d);
    end.setHours(23, 59, 59, 999);
    return end;
  }

  function setDatePresetFn(preset: "today" | "week" | "month" | "all") {
    setDatePreset(preset);
    const now = new Date();
    if (preset === "today") {
      setDateRange({ from: now, to: now });
    } else if (preset === "week") {
      const start = new Date(now);
      start.setDate(start.getDate() - 7);
      setDateRange({ from: start, to: now });
    } else if (preset === "month") {
      setDateRange({ from: startOfMonth(now), to: endOfMonth(now) });
    }
  }

  function handleDelete(id: number) {
    deleteInvoice.mutate(id, {
      onSuccess: () => {
        toast({ title: "Invoice dihapus", variant: "default" });
        setDeleteTarget(null);
      },
      onError: () => {
        toast({ title: "Gagal menghapus invoice", variant: "destructive" });
      },
    });
  }

  return (
    <div>
      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
        <Card className="bg-white">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1">
              <Receipt className="w-4 h-4 text-muted-foreground" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Total Invoice</span>
            </div>
            <p className="text-xl font-black font-heading text-foreground">{stats.count}</p>
          </CardContent>
        </Card>
        <Card className="bg-white">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1">
              <DollarSign className="w-4 h-4 text-muted-foreground" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Total Penjualan</span>
            </div>
            <p className="text-lg font-black font-heading text-foreground tabular-nums">{formatCurrency(stats.total)}</p>
          </CardContent>
        </Card>
        <Card className="bg-white">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle className="w-4 h-4 text-success" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Sudah Bayar</span>
            </div>
            <p className="text-lg font-black font-heading text-success tabular-nums">{formatCurrency(stats.paid)}</p>
          </CardContent>
        </Card>
        <Card className="bg-white">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1">
              <Clock className="w-4 h-4 text-warning" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Piutang</span>
            </div>
            <p className="text-lg font-black font-heading text-warning tabular-nums">{formatCurrency(stats.outstanding)}</p>
          </CardContent>
        </Card>
        <Card className="bg-white">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1">
              <ShoppingCart className="w-4 h-4 text-muted-foreground" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Lunas / Piutang</span>
            </div>
            <p className="text-xl font-black font-heading">
              <span className="text-success">{stats.lunas}</span>
              <span className="text-muted-foreground mx-1">/</span>
              <span className="text-warning">{stats.piutang}</span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filter bar */}
      <Card className="mb-4">
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-center">
            {/* Search */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Cari invoice, pelanggan, no. referensi..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            {/* Status filter */}
            <div className="flex gap-1">
              {[
                { value: "all", label: "Semua" },
                { value: "lunas", label: "Lunas" },
                { value: "piutang", label: "Piutang" },
                { value: "void", label: "Void" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setStatusFilter(opt.value)}
                  className={cn(
                    "px-3 py-2 min-h-10 rounded-lg text-xs font-bold font-heading uppercase tracking-wide transition-all",
                    statusFilter === opt.value
                      ? "bg-primary text-white"
                      : "bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Date preset */}
            <div className="flex gap-1">
              {[
                { value: "today" as const, label: "Hari Ini" },
                { value: "week" as const, label: "7 Hari" },
                { value: "month" as const, label: "Bulan Ini" },
                { value: "all" as const, label: "Semua" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setDatePresetFn(opt.value)}
                  className={cn(
                    "px-3 py-2 min-h-10 rounded-lg text-xs font-bold font-heading transition-all",
                    datePreset === opt.value
                      ? "bg-muted text-foreground border border-border"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Custom date range */}
            <Popover open={showDatePicker} onOpenChange={setShowDatePicker}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2 text-xs">
                  <Calendar className="w-3.5 h-3.5" />
                  {datePreset === "all"
                    ? "Semua Tanggal"
                    : `${format(dateRange.from, "dd MMM", { locale: localeId })} - ${format(dateRange.to, "dd MMM yyyy", { locale: localeId })}`}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-4" align="end">
                <div className="space-y-3">
                  <p className="text-xs font-bold text-muted-foreground">Dari Tanggal</p>
                  <input
                    type="date"
                    className="w-full border border-border rounded-lg px-3 py-2 text-sm"
                    value={formatDateInput(dateRange.from)}
                    onChange={(e) => {
                      const from = new Date(e.target.value);
                      from.setHours(0, 0, 0, 0);
                      setDateRange((p) => ({ ...p, from }));
                      setDatePreset("all");
                    }}
                  />
                  <p className="text-xs font-bold text-muted-foreground">Sampai Tanggal</p>
                  <input
                    type="date"
                    className="w-full border border-border rounded-lg px-3 py-2 text-sm"
                    value={formatDateInput(dateRange.to)}
                    onChange={(e) => {
                      const to = new Date(e.target.value);
                      to.setHours(23, 59, 59, 999);
                      setDateRange((p) => ({ ...p, to }));
                      setDatePreset("all");
                    }}
                  />
                  <div className="flex gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-xs"
                      onClick={() => setShowDatePicker(false)}
                    >
                      Tutup
                    </Button>
                    <Button
                      size="sm"
                      className="flex-1 text-xs"
                      onClick={() => setShowDatePicker(false)}
                    >
                      Terapkan
                    </Button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </CardContent>
      </Card>

      {/* Invoice Table */}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <div className="flex items-center justify-center h-48">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : filteredInvoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-center px-8">
              <Receipt className="w-12 h-12 text-muted-foreground/50 mb-3" />
              <p className="text-sm font-semibold text-muted-foreground">Belum ada invoice</p>
              <p className="text-xs text-muted-foreground mt-1">
                Klik "Buat Invoice" untuk membuat invoice pertama
              </p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="text-left p-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Invoice
                  </th>
                  <th className="text-left p-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Pelanggan
                  </th>
                  <th className="text-left p-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Tanggal
                  </th>
                  <th className="text-left p-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Metode Bayar
                  </th>
                  <th className="text-right p-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Total
                  </th>
                  <th className="text-right p-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Dibayar
                  </th>
                  <th className="text-right p-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Sisa
                  </th>
                  <th className="text-left p-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Status
                  </th>
                  <th className="text-right p-4 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.map((inv: any) => (
                  <tr key={inv.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors cursor-pointer" onClick={() => setDetailInvoice(inv)}>
                    <td className="p-4">
                      <p className="font-bold font-mono text-xs text-foreground">{inv.invoiceNumber}</p>
                      {inv.channel && (
                        <p className="text-[10px] text-muted-foreground capitalize">
                          {inv.channel === "pos" ? "Offline Store" : inv.channel}
                        </p>
                      )}
                    </td>
                    <td className="p-4">
                      <p className="font-semibold text-foreground">{inv.customerName}</p>
                      {inv.customerPhone && (
                        <p className="text-xs text-muted-foreground">{inv.customerPhone}</p>
                      )}
                    </td>
                    <td className="p-4">
                      <p className="text-xs">{formatDate(inv.invoiceDate || inv.createdAt)}</p>
                    </td>
                    <td className="p-4">
                      <p className="text-xs capitalize">{inv.paymentMethod?.replace(/_/g, " ") || "—"}</p>
                      {inv.paymentReference && (
                        <p className="text-[10px] font-mono text-muted-foreground">{inv.paymentReference}</p>
                      )}
                    </td>
                    <td className="p-4 text-right">
                      <p className="font-bold tabular-nums">{formatCurrency(inv.total || 0)}</p>
                    </td>
                    <td className="p-4 text-right">
                      <p className="font-bold text-success tabular-nums">{formatCurrency(inv.amountPaid || 0)}</p>
                    </td>
                    <td className="p-4 text-right">
                      <p className={cn("font-bold tabular-nums", (inv.balanceDue || 0) > 0 ? "text-destructive" : "text-muted-foreground")}>
                        {formatCurrency(inv.balanceDue || 0)}
                      </p>
                    </td>
                    <td className="p-4">
                      <StatusBadge status={inv.paymentStatus || "lunas"} />
                    </td>
                    <td className="p-4" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 hover:bg-primary/10 hover:text-primary"
                          onClick={() => setDetailInvoice(inv)}
                        >
                          <Eye className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => setDeleteTarget(inv.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Delete confirmation dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Invoice</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Yakin ingin menghapus invoice ini? Tindakan ini tidak dapat dibatalkan.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Batal</Button>
            <Button
              variant="destructive"
              onClick={() => deleteTarget && handleDelete(deleteTarget)}
              disabled={deleteInvoice.isPending}
            >
              {deleteInvoice.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Invoice detail dialog */}
      <Dialog open={!!detailInvoice} onOpenChange={() => setDetailInvoice(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-heading">
              Invoice {detailInvoice?.invoiceNumber}
            </DialogTitle>
          </DialogHeader>
          {detailInvoice && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Pelanggan</p>
                  <p className="font-semibold">{detailInvoice.customerName}</p>
                  {detailInvoice.customerPhone && <p className="text-xs text-muted-foreground">{detailInvoice.customerPhone}</p>}
                  {detailInvoice.customerAddress && <p className="text-xs text-muted-foreground mt-1">{detailInvoice.customerAddress}</p>}
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Tanggal</p>
                  <p className="text-sm font-semibold">{formatDate(detailInvoice.invoiceDate || detailInvoice.createdAt)}</p>
                  {detailInvoice.paymentMethod && (
                    <p className="text-xs text-muted-foreground capitalize mt-1">
                      {detailInvoice.paymentMethod.replace(/_/g, " ")}
                    </p>
                  )}
                  {detailInvoice.paymentReference && (
                    <p className="text-xs font-mono text-muted-foreground">{detailInvoice.paymentReference}</p>
                  )}
                </div>
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">Item</p>
                <div className="space-y-1.5">
                  {(detailInvoice.items || []).map((item: any, idx: number) => (
                    <div key={idx} className="flex justify-between text-sm border-b border-border/50 pb-1.5">
                      <div>
                        <p className="font-semibold">{item.itemName}</p>
                        {item.imei && <p className="text-[10px] font-mono text-muted-foreground">IMEI: {item.imei}</p>}
                      </div>
                      <div className="text-right shrink-0 ml-4">
                        <p className="font-bold tabular-nums">{formatCurrency(item.unitPrice * item.quantity)}</p>
                        {item.quantity > 1 && <p className="text-[10px] text-muted-foreground">× {item.quantity}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-muted rounded-lg p-3 space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-semibold tabular-nums">{formatCurrency(detailInvoice.subtotal)}</span>
                </div>
                {detailInvoice.discountAmount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Diskon</span>
                    <span className="font-semibold text-primary tabular-nums">(-) {formatCurrency(detailInvoice.discountAmount)}</span>
                  </div>
                )}
                {detailInvoice.shippingCost > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Ongkos Kirim</span>
                    <span className="font-semibold tabular-nums">{formatCurrency(detailInvoice.shippingCost)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-border pt-1.5">
                  <span className="font-bold font-heading">Total</span>
                  <span className="font-black tabular-nums font-heading">{formatCurrency(detailInvoice.total)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Dibayar</span>
                  <span className="font-bold text-success tabular-nums">{formatCurrency(detailInvoice.amountPaid)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="font-bold">Sisa</span>
                  <span className={cn("font-bold tabular-nums", (detailInvoice.balanceDue || 0) > 0 ? "text-destructive" : "text-muted-foreground")}>
                    {formatCurrency(detailInvoice.balanceDue || 0)}
                  </span>
                </div>
              </div>

              {detailInvoice.paymentProofUrl && (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">Bukti Pembayaran</p>
                  <img
                    src={detailInvoice.paymentProofUrl}
                    alt="Bukti Pembayaran"
                    className="w-full max-h-48 object-contain rounded-lg border border-border"
                  />
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailInvoice(null)}>Tutup</Button>
            <Button onClick={() => {/* TODO: download PDF */}} className="gap-2">
              <Download className="w-4 h-4" />
              Download PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Visualisasi Tab ─────────────────────────────────────────────────────────

function VisualisasiTab() {
  const { data } = useInvoices();
  const { data: batchesData } = useBatches();

  const invoices = data?.invoices || [];

  const stats = useMemo(() => {
    const totalInvoice = invoices.length;
    const totalOmzet = invoices.reduce((s: number, i: any) => s + (i.total || 0), 0);
    const totalPaid = invoices.reduce((s: number, i: any) => s + (i.amountPaid || 0), 0);
    const totalPiutang = invoices.reduce((s: number, i: any) => s + (i.balanceDue || 0), 0);
    const lunas = invoices.filter((i: any) => i.paymentStatus === "lunas").length;
    const piutang = invoices.filter((i: any) => i.paymentStatus === "piutang").length;
    const avgOrderValue = totalInvoice > 0 ? Math.round(totalOmzet / totalInvoice) : 0;

    // Monthly data (last 6 months)
    const monthlyMap = new Map<string, { count: number; omzet: number }>();
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = format(d, "yyyy-MM");
      monthlyMap.set(key, { count: 0, omzet: 0 });
    }
    invoices.forEach((inv: any) => {
      const key = (inv.invoiceDate || inv.createdAt || "").substring(0, 7);
      const entry = monthlyMap.get(key);
      if (entry) {
        entry.count += 1;
        entry.omzet += inv.total || 0;
      }
    });

    // Payment method breakdown
    const methodMap = new Map<string, number>();
    invoices.forEach((inv: any) => {
      const method = inv.paymentMethod || "unknown";
      methodMap.set(method, (methodMap.get(method) || 0) + 1);
    });

    return {
      totalInvoice,
      totalOmzet,
      totalPaid,
      totalPiutang,
      lunas,
      piutang,
      avgOrderValue,
      monthlyData: Array.from(monthlyMap.entries()).map(([key, val]) => ({
        month: format(parseISO(`${key}-01`), "MMM yyyy", { locale: localeId }),
        ...val,
      })),
      methodData: Array.from(methodMap.entries()).map(([method, count]) => ({
        method: method.replace(/_/g, " "),
        count,
      })),
    };
  }, [invoices]);

  const maxOmzet = Math.max(...stats.monthlyData.map((m) => m.omzet), 1);

  if (invoices.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-96 text-center px-8">
        <BarChart3 className="w-16 h-16 text-muted-foreground/40 mb-4" />
        <p className="text-lg font-bold text-muted-foreground">Belum Ada Data</p>
        <p className="text-sm text-muted-foreground mt-2 max-w-sm">
          Data visualisasi akan muncul setelah ada invoice yang dibuat. Buat invoice pertama untuk melihat statistik penjualan.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-600 to-blue-700 text-white">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-3">
              <Receipt className="w-6 h-6 text-blue-200" />
              <TrendingUp className="w-5 h-5 text-blue-200" />
            </div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-blue-200 mb-1">Total Invoice</p>
            <p className="text-3xl font-black tabular-nums">{stats.totalInvoice}</p>
            <p className="text-xs text-blue-200 mt-1">invoice dibuat</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-success to-green-700 text-white">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-3">
              <DollarSign className="w-6 h-6 text-green-200" />
              <TrendingUp className="w-5 h-5 text-green-200" />
            </div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-green-200 mb-1">Total Omzet</p>
            <p className="text-2xl font-black tabular-nums">{formatCurrency(stats.totalOmzet)}</p>
            <p className="text-xs text-green-200 mt-1">dari semua invoice</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-warning to-orange-600 text-white">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-3">
              <Clock className="w-6 h-6 text-orange-200" />
              <TrendingUp className="w-5 h-5 text-orange-200" />
            </div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-orange-200 mb-1">Piutang</p>
            <p className="text-2xl font-black tabular-nums">{formatCurrency(stats.totalPiutang)}</p>
            <p className="text-xs text-orange-200 mt-1">dari {stats.piutang} invoice</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-600 to-purple-700 text-white">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-3">
              <PieChart className="w-6 h-6 text-purple-200" />
              <TrendingUp className="w-5 h-5 text-purple-200" />
            </div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-purple-200 mb-1">Avg. Order Value</p>
            <p className="text-2xl font-black tabular-nums">{formatCurrency(stats.avgOrderValue)}</p>
            <p className="text-xs text-purple-200 mt-1">per transaksi</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Revenue Chart */}
        <Card>
          <CardHeader className="pb-2">
            <h3 className="font-heading font-bold text-foreground">Omzet per Bulan</h3>
            <p className="text-xs text-muted-foreground">6 bulan terakhir</p>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {stats.monthlyData.map((month, idx) => (
                <div key={idx}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold">{month.month}</span>
                    <span className="text-muted-foreground tabular-nums">{formatCurrency(month.omzet)}</span>
                  </div>
                  <div className="h-6 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-500 flex items-center justify-end pr-2"
                      style={{ width: `${Math.max((month.omzet / maxOmzet) * 100, month.omzet > 0 ? 4 : 0)}%` }}
                    >
                      <span className="text-[9px] font-bold text-white tabular-nums whitespace-nowrap">
                        {month.omzet > 0 ? formatCurrency(month.omzet) : ""}
                      </span>
                    </div>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">{month.count} invoice</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Payment Method Breakdown */}
        <Card>
          <CardHeader className="pb-2">
            <h3 className="font-heading font-bold text-foreground">Metode Pembayaran</h3>
            <p className="text-xs text-muted-foreground">Distribusi metode bayar</p>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats.methodData.map((item, idx) => {
                const pct = Math.round((item.count / stats.totalInvoice) * 100);
                const colors = ["bg-primary", "bg-success", "bg-warning", "bg-destructive", "bg-purple-500", "bg-cyan-500"];
                const color = colors[idx % colors.length];
                return (
                  <div key={idx}>
                    <div className="flex justify-between text-sm mb-1.5">
                      <span className="font-semibold capitalize">{item.method}</span>
                      <span className="text-muted-foreground tabular-nums">{item.count} ({pct}%)</span>
                    </div>
                    <div className="h-3 bg-muted rounded-full overflow-hidden">
                      <div
                        className={cn("h-full rounded-full transition-all duration-500", color)}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Lunas vs Piutang */}
            <div className="mt-6 pt-4 border-t border-border">
              <div className="flex justify-between text-sm mb-2">
                <span className="font-semibold">Lunas vs Piutang</span>
              </div>
              <div className="h-4 bg-muted rounded-full overflow-hidden flex">
                {stats.lunas > 0 && (
                  <div
                    className="h-full bg-success transition-all duration-500 flex items-center justify-center"
                    style={{ width: `${(stats.lunas / stats.totalInvoice) * 100}%` }}
                  >
                    {stats.lunas > stats.totalInvoice * 0.2 && (
                      <span className="text-[8px] font-bold text-white whitespace-nowrap">
                        {stats.lunas} lunas
                      </span>
                    )}
                  </div>
                )}
                {stats.piutang > 0 && (
                  <div
                    className="h-full bg-warning transition-all duration-500 flex items-center justify-center"
                    style={{ width: `${(stats.piutang / stats.totalInvoice) * 100}%` }}
                  >
                    {stats.piutang > stats.totalInvoice * 0.2 && (
                      <span className="text-[8px] font-bold text-white whitespace-nowrap">
                        {stats.piutang} piutang
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function PenjualanPage() {
  const [, setLocation] = useLocation();

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl sm:text-display text-ink">
            Penjualan
          </h1>
          <p className="text-body text-gray-500 mt-1">
            Kelola invoice & lihat statistik penjualan
          </p>
        </div>
        <Button
          onClick={() => setLocation("/penjualan/create")}
          className="gap-2 shadow-md"
        >
          <Plus className="w-4 h-4" />
          Buat Invoice
        </Button>
      </div>

      <Tabs defaultValue="invoice" className="w-full">
        <TabsList className="mb-6 max-w-full overflow-x-auto">
          <TabsTrigger value="invoice" className="gap-2">
            <Receipt className="w-4 h-4" />
            Invoice
          </TabsTrigger>
          <TabsTrigger value="visualisasi" className="gap-2">
            <BarChart3 className="w-4 h-4" />
            Visualisasi Data
          </TabsTrigger>
        </TabsList>

        <TabsContent value="invoice">
          <InvoiceListTab />
        </TabsContent>

        <TabsContent value="visualisasi">
          <VisualisasiTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
