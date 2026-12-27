"use client";

import React, { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { useToast } from "@/hooks/use-toast";
import {
  Users,
  Package,
  Loader2,
  X,
  Upload,
  Check,
  Image as ImageIcon,
  CreditCard,
  Search,
  RotateCcw,
  UserRound,
  Plus,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { InvoiceDocumentA4, type InvoiceView } from "@/lib/invoice-document";
import { useAuth } from "@/hooks/use-auth";
import { useProfiles, useBatches, useSellers, useCreateSeller, useInvoices, useInvoiceCustomers, useSellableUnits, api } from "@/hooks/use-api";

// ─── Types ────────────────────────────────────────────────────────────────────

interface InvoiceItem {
  id: string;
  unitId?: number;
  saleId?: number;
  itemName: string;
  imei?: string;
  color?: string;
  storage?: string;
  quantity: number;
  unitPrice: number;
  isAccessory: boolean;
  selected: boolean;
}

interface FormState {
  customerName: string;
  customerPhone: string;
  channel: string;
  notes: string;
  paymentMethod: string;
  paymentRef: string;
  amountPaid: string;
  discountAmount: string;
  shippingCost: string;
  paymentProofUrl: string;
  documentationUrls: string[];
}

interface UploadedFile {
  url: string;
  name: string;
  type: "payment" | "documentation";
}

// ─── Utilities ────────────────────────────────────────────────────────────────

function formatCurrency(num: number) {
  return "Rp " + num.toLocaleString("id-ID");
}

function parseCurrency(str: string): number {
  return parseInt(str.replace(/\D/g, "")) || 0;
}

function formatInputCurrency(value: string): string {
  const num = parseCurrency(value);
  return num ? num.toLocaleString("id-ID") : "";
}

// ─── Checkbox Cell ────────────────────────────────────────────────────────────

function CheckboxCell({ checked, indeterminate, onChange }: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
}) {
  return (
    <div
      className={cn(
        "w-[18px] h-[18px] border-2 rounded flex items-center justify-center cursor-pointer transition-all duration-150",
        checked
          ? "border-primary bg-primary"
          : indeterminate
            ? "border-primary bg-primary"
            : "border-border hover:border-primary"
      )}
      onClick={onChange}
    >
      {checked && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
      {indeterminate && !checked && (
        <div className="w-2 h-0.5 bg-white rounded" />
      )}
    </div>
  );
}

// ─── Photo Upload Box ─────────────────────────────────────────────────────────

function PhotoUploadBox({
  label,
  hint,
  icon,
  value,
  onChange,
  onRemove,
}: {
  label: string;
  hint: string;
  icon: React.ReactNode;
  value?: string;
  onChange: (file: File) => void;
  onRemove: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | undefined>(value);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setPreview(ev.target?.result as string);
    reader.readAsDataURL(file);
    onChange(file);
  };

  return (
    <div
      className={cn(
        "relative border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all duration-200",
        preview
          ? "border-success bg-success/5"
          : "border-border hover:border-primary hover:bg-primary/5"
      )}
      onClick={() => !preview && inputRef.current?.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleChange}
      />
      {preview ? (
        <>
          <img
            src={preview}
            alt={label}
            className="w-full h-32 object-cover rounded-lg mb-3"
          />
          <p className="text-xs font-semibold text-success truncate">{label}</p>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setPreview(undefined);
              onRemove();
            }}
            className="mt-1 text-[10px] font-bold text-destructive uppercase tracking-wide flex items-center gap-1 mx-auto"
          >
            <X className="w-3 h-3" /> Hapus
          </button>
        </>
      ) : (
        <>
          <div className="w-12 h-12 rounded-full bg-white shadow-sm flex items-center justify-center mx-auto mb-3">
            {icon}
          </div>
          <p className="text-sm font-bold text-foreground mb-0.5">{label}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function PenjualanCreatePage() {
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  // ─── Data ─────────────────────────────────────────────────────────────────
  const { data: profilesData } = useProfiles();
  const { data: batchesData } = useBatches();
  const { data: sellersData } = useSellers();
  const { data: invoiceData } = useInvoices();
  const { data: customerData } = useInvoiceCustomers();
  const { data: sellableData } = useSellableUnits();
  const createSeller = useCreateSeller();

  // ─── Form State ────────────────────────────────────────────────────────────
  const [form, setForm] = useState<FormState>({
    customerName: "",
    customerPhone: "",
    channel: "pos",
    notes: "",
    paymentMethod: "transfer_bca",
    paymentRef: "",
    amountPaid: "",
    discountAmount: "0",
    shippingCost: "0",
    paymentProofUrl: "",
    documentationUrls: [],
  });

  // ─── Petugas: otomatis dari akun yang sedang login ────────────────────────
  const { user, refreshUser } = useAuth();
  const accountName = user?.email ?? "";

  // Kalau data akun belum tersimpan di browser, ambil dari server.
  useEffect(() => {
    if (!user) void refreshUser();
  }, [user, refreshUser]);

  const petugas = useMemo(() => {
    const list = (sellersData ?? []) as { id: number; name: string }[];
    return list.find((s) => s.name.toLowerCase() === accountName.toLowerCase());
  }, [sellersData, accountName]);

  // Kalau belum ada petugas untuk akun ini, buat dari akun yang sedang login.
  const sellerCreated = useRef(false);
  useEffect(() => {
    if (!accountName || petugas || sellerCreated.current) return;
    sellerCreated.current = true;
    createSeller.mutate({ name: accountName });
  }, [accountName, petugas, createSeller]);

  // ─── IMEI / Unit Selection ────────────────────────────────────────────────
  // Unit yang bisa dijual diambil dari cost item kategori "unit" tiap batch,
  // karena di situ tersimpan model, IMEI, dan harga yang dipakai batch.
  const soldUnitIds = useMemo(() => {
    const ids = new Set<number>();
    for (const inv of (invoiceData?.invoices ?? []) as any[]) {
      for (const item of inv.items ?? []) {
        if (item.unitId) ids.add(item.unitId);
      }
    }
    return ids;
  }, [invoiceData]);

  const availableUnits = useMemo(() => {
    return (sellableData?.units ?? []).map((u) => ({
      id: u.id,
      batchId: u.batchId,
      batchName: u.batchName || "",
      batchCode: u.batchCode || "",
      model: u.itemName || "",
      imei: u.imei || "",
      color: u.color || "",
      storage: "",
      // Harga dari batch: modal unit yang tercatat di batch tersebut.
      batchPrice: Number(u.amount) || 0,
      // Bawaan invoice = harga dari batch, bisa diubah manual.
      sellingPrice: Number(u.amount) || 0,
      sold: soldUnitIds.has(u.id),
    }));
  }, [sellableData, soldUnitIds]);

  /** Pencarian IMEI/model + filter batch. */
  const [unitSearch, setUnitSearch] = useState("");
  const [unitBatch, setUnitBatch] = useState("all");

  const filteredUnits = useMemo(() => {
    const q = unitSearch.toLowerCase().trim();
    return availableUnits.filter((u) => {
      if (unitBatch !== "all" && String(u.batchId) !== unitBatch) return false;
      if (q) {
        const haystack = `${u.imei} ${u.model} ${u.color}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [availableUnits, unitSearch, unitBatch]);

  const [selectedUnits, setSelectedUnits] = useState<Map<number, { qty: number; sellingPrice: number }>>(new Map());
  const [selectAll, setSelectAll] = useState(false);

  // ─── Computed Items ───────────────────────────────────────────────────────
  const invoiceItems = useMemo<InvoiceItem[]>(() => {
    const items: InvoiceItem[] = [];

    selectedUnits.forEach((data, unitId) => {
      const unit = availableUnits.find((u) => u.id === unitId);
      if (unit) {
        items.push({
          id: `unit-${unitId}`,
          unitId,
          itemName: unit.model,
          imei: unit.imei,
          color: unit.color,
          storage: unit.storage,
          quantity: data.qty,
          unitPrice: data.sellingPrice,
          isAccessory: false,
          selected: true,
        });
      }
    });

    return items;
  }, [selectedUnits, availableUnits]);

  const subtotal = useMemo(
    () => invoiceItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [invoiceItems]
  );
  const discount = parseCurrency(form.discountAmount);
  const shipping = parseCurrency(form.shippingCost);
  const total = subtotal - discount + shipping;
  const amountPaid = parseCurrency(form.amountPaid);
  const balanceDue = total - amountPaid;

  /** Invoice draf untuk preview di kolom kanan. */
  const draftInvoice = useMemo<InvoiceView>(
    () => ({
      invoiceNumber: "DRAFT",
      invoiceDate: new Date().toISOString(),
      customerName: form.customerName || "—",
      customerPhone: form.customerPhone || null,
      customerAddress: null,
      subtotal,
      discountAmount: discount,
      shippingCost: shipping,
      total,
      amountPaid,
      balanceDue,
      paymentMethod: form.paymentMethod,
      paymentStatus: balanceDue > 0 ? "piutang" : "lunas",
      channel: form.channel,
      notes: form.notes,
      items: invoiceItems.map((item) => ({
        itemName: item.itemName,
        imei: item.imei || null,
        color: item.color || null,
        storage: item.storage || null,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        isAccessory: item.isAccessory,
      })),
    }),
    [
      form.customerName,
      form.customerPhone,
      form.paymentMethod,
      form.channel,
      form.notes,
      subtotal,
      discount,
      shipping,
      total,
      amountPaid,
      balanceDue,
      invoiceItems,
    ],
  );

  // ─── Handlers ──────────────────────────────────────────────────────────────
  const updateForm = useCallback((field: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  }, []);

  /**
   * Customer: bisa dicari dari nama yang sudah tersimpan. Kalau tidak ada,
   * teks yang diketik dipakai sebagai customer baru (otomatis tersimpan
   * saat invoice dibuat).
   */
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerQuery, setCustomerQuery] = useState("");

  const savedCustomers = useMemo(
    () => (customerData?.customers ?? []) as { name: string; phone?: string | null; count?: number }[],
    [customerData],
  );

  const matchedCustomers = useMemo(() => {
    const q = customerQuery.toLowerCase().trim();
    if (!q) return savedCustomers;
    return savedCustomers.filter((c) => c.name.toLowerCase().includes(q));
  }, [savedCustomers, customerQuery]);

  const isNewCustomer = useMemo(() => {
    const q = customerQuery.trim();
    if (!q) return false;
    return !savedCustomers.some((c) => c.name.toLowerCase() === q.toLowerCase());
  }, [savedCustomers, customerQuery]);

  /** Pilih customer yang sudah tersimpan: nama + WhatsApp ikut terisi. */
  const pickSavedCustomer = useCallback((customer: { name: string; phone?: string | null }) => {
    setForm((prev) => ({
      ...prev,
      customerName: customer.name,
      customerPhone: customer.phone || prev.customerPhone || "",
    }));
    setCustomerQuery(customer.name);
    setCustomerOpen(false);
  }, []);

  /** Pakai teks yang diketik sebagai customer baru. */
  const useTypedCustomer = useCallback(() => {
    const name = customerQuery.trim();
    if (!name) return;
    setForm((prev) => ({ ...prev, customerName: name }));
    setCustomerOpen(false);
  }, [customerQuery]);

  const toggleUnit = useCallback((unitId: number) => {
    setSelectedUnits((prev) => {
      const next = new Map(prev);
      if (next.has(unitId)) {
        next.delete(unitId);
      } else {
        const unit = availableUnits.find((u) => u.id === unitId);
        if (unit?.sold) return prev;
        next.set(unitId, { qty: 1, sellingPrice: unit?.sellingPrice || 0 });
      }
      return next;
    });
  }, [availableUnits]);

  const updateUnitPrice = useCallback((unitId: number, price: number) => {
    setSelectedUnits((prev) => {
      const next = new Map(prev);
      const existing = next.get(unitId);
      if (existing) next.set(unitId, { ...existing, sellingPrice: price });
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    if (selectAll) {
      setSelectedUnits(new Map());
    } else {
      const all = new Map<number, { qty: number; sellingPrice: number }>();
      filteredUnits
        .filter((u) => !u.sold)
        .forEach((u) => all.set(u.id, { qty: 1, sellingPrice: u.sellingPrice }));
      setSelectedUnits(all);
    }
    setSelectAll(!selectAll);
  }, [selectAll, filteredUnits]);

  const handleFileUpload = useCallback((type: "payment" | "doc", file: File) => {
    // For now, just store as data URL for preview. In production, upload to /api/invoices/upload
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      if (type === "payment") {
        updateForm("paymentProofUrl", dataUrl);
      } else {
        setForm((prev) => ({
          ...prev,
          documentationUrls: [...prev.documentationUrls, dataUrl],
        }));
      }
    };
    reader.readAsDataURL(file);
  }, [updateForm]);

  const handleSubmit = async () => {
    if (!form.customerName.trim()) {
      toast({ title: "Nama pelanggan wajib diisi", variant: "destructive" });
      return;
    }
    if (invoiceItems.length === 0) {
      toast({ title: "Pilih minimal 1 unit/item", variant: "destructive" });
      return;
    }

    setSubmitting(true);
    try {
      // Kalau semua unit dari satu batch, invoice-nya dikaitkan ke batch itu.
      const batchIds = [
        ...new Set(
          [...selectedUnits.keys()]
            .map((id) => availableUnits.find((u) => u.id === id)?.batchId)
            .filter(Boolean),
        ),
      ] as number[];

      const data = (await api.createInvoice({
        customerName: form.customerName,
        customerPhone: form.customerPhone,
        channel: form.channel,
        batchId: batchIds.length === 1 ? batchIds[0] : undefined,
        sellerId: petugas?.id,
        subtotal,
        discountAmount: discount,
        discountCode: discount > 0 ? "DISKON" : undefined,
        shippingCost: shipping,
        total,
        amountPaid,
        balanceDue,
        paymentMethod: form.paymentMethod,
        paymentReference: form.paymentRef,
        paymentStatus: balanceDue > 0 ? "piutang" : "lunas",
        notes: form.notes,
        paymentProofUrl: form.paymentProofUrl,
        documentationUrls: form.documentationUrls,
        items: invoiceItems.map((item) => ({
          unitId: item.unitId,
          saleId: item.saleId,
          itemName: item.itemName,
          imei: item.imei,
          color: item.color,
          storage: item.storage,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          isAccessory: item.isAccessory,
        })),
      })) as { invoice: { invoiceNumber: string } };

      toast({
        title: "Invoice berhasil dibuat!",
        description: `No. Invoice: ${data.invoice.invoiceNumber}`,
        variant: "default",
      });

      // Reset form
      setForm({
        customerName: "", customerPhone: "",
        channel: "pos", notes: "",
        paymentMethod: "transfer_bca", paymentRef: "",
        amountPaid: "", discountAmount: "0", shippingCost: "0",
        paymentProofUrl: "", documentationUrls: [],
      });
      setSelectedUnits(new Map());
      setCustomerQuery("");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : (err as { error?: string })?.error ?? String(err);
      toast({ title: "Gagal membuat invoice", description: message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="mx-auto max-w-7xl grid gap-6 lg:grid-cols-[minmax(0,1fr)_470px]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 lg:col-span-2">
        <div>
          <h1 className="text-2xl sm:text-display text-ink">
            Invoice Baru
          </h1>
          <p className="text-body text-gray-500 mt-1">
            Bakulan iPhone — Buat invoice penjualan
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => {
            if (confirm("Reset semua data?")) {
              setForm({
                customerName: "", customerPhone: "",
                channel: "pos", notes: "",
                paymentMethod: "transfer_bca", paymentRef: "",
                amountPaid: "", discountAmount: "0", shippingCost: "0",
                paymentProofUrl: "", documentationUrls: [],
              });
              setSelectedUnits(new Map());
              setCustomerQuery("");
            }
          }}>
            Reset
          </Button>
        </div>
      </div>

      {/* Isian (kiri) */}
      <div className="min-w-0">
        {/* ─── Data invoice ──────────────────────────────────────────────── */}
        <Card className="mb-4">
          <CardHeader className="flex flex-row items-center gap-3 pb-4">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <Users className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-subtitle font-semibold text-ink">Informasi Pelanggan</h2>
              <p className="text-caption text-gray-500">Cari customer tersimpan atau pakai nama baru</p>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="customerName" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Nama Pelanggan <span className="text-destructive">*</span>
              </Label>
              <Popover open={customerOpen} onOpenChange={setCustomerOpen}>
                <PopoverAnchor className="block">
                  <Input
                    id="customerName"
                    role="combobox"
                    aria-expanded={customerOpen}
                    placeholder="Cari nama customer..."
                    value={customerQuery}
                    onFocus={() => setCustomerOpen(true)}
                    onChange={(e) => {
                      setCustomerQuery(e.target.value);
                      setForm((prev) => ({ ...prev, customerName: e.target.value }));
                      setCustomerOpen(true);
                    }}
                  />
                </PopoverAnchor>
                <PopoverContent
                  className="w-[var(--radix-popover-trigger-width)] p-0"
                  align="start"
                  sideOffset={4}
                >
                  <Command>
                    <CommandList>
                      <CommandEmpty>
                        {isNewCustomer ? (
                          <button
                            type="button"
                            onClick={useTypedCustomer}
                            className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm font-semibold text-primary hover:bg-primary/5"
                          >
                            <Plus className="w-4 h-4" />
                            Tambah "{customerQuery.trim()}" sebagai customer baru
                          </button>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Belum ada customer tersimpan
                          </span>
                        )}
                      </CommandEmpty>
                      <CommandGroup heading="Customer tersimpan">
                        {matchedCustomers.map((c) => (
                          <CommandItem
                            key={c.name}
                            value={c.name}
                            onSelect={() => pickSavedCustomer(c)}
                          >
                            <span className="font-semibold">{c.name}</span>
                            <span className="ml-auto text-xs text-muted-foreground">
                              {c.phone || "tanpa WA"}
                            </span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <p className="text-[11px] text-muted-foreground">
                {savedCustomers.length > 0
                  ? `${savedCustomers.length} customer tersimpan — ketik untuk mencari, klik untuk memakai`
                  : "Belum ada customer tersimpan — nama baru otomatis tersimpan saat invoice dibuat"}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="customerPhone" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                No. WhatsApp
              </Label>
              <Input
                id="customerPhone"
                placeholder="cth: 0812-3456-7890"
                value={form.customerPhone}
                onChange={(e) => updateForm("customerPhone", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="channel" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Channel Penjualan
              </Label>
              <Select value={form.channel} onValueChange={(v) => updateForm("channel", v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pos">Offline Store via POS</SelectItem>
                  <SelectItem value="website">Website / Online</SelectItem>
                  <SelectItem value="marketplace">Marketplace</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Petugas / Kasir
              </Label>
              <div className="flex h-10 items-center gap-2 rounded-lg border border-input bg-muted/40 px-3">
                <UserRound className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm font-semibold text-foreground truncate">
                  {accountName || "Akun login"}
                </span>
                <Badge variant="outline" className="ml-auto text-[10px] font-bold uppercase tracking-wide">
                  {user?.role ?? "officer"}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Otomatis dari akun yang sedang login
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="notes" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Catatan Transaksi
              </Label>
              <Input
                id="notes"
                placeholder="Catatan opsional..."
                value={form.notes}
                onChange={(e) => updateForm("notes", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {/* ─── Pilih unit ────────────────────────────────────────────────── */}
        <Card className="mb-4">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center">
                <Package className="w-5 h-5 text-success" />
              </div>
              <div>
                <h2 className="text-subtitle font-semibold text-ink">Pilih Unit iPhone</h2>
                <p className="text-xs text-muted-foreground">
                  {selectedUnits.size} unit dipilih dari {availableUnits.length} unit tersedia
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={toggleSelectAll}
              className="text-xs"
            >
              {selectAll ? "Batal Pilih Semua" : "Pilih Semua"}
            </Button>
          </CardHeader>

          {/* Cari IMEI + filter batch */}
          <div className="px-4 sm:px-6 pb-3 flex flex-col sm:flex-row gap-2 sm:gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Cari IMEI atau model HP..."
                className="pl-9 h-10"
                value={unitSearch}
                onChange={(e) => setUnitSearch(e.target.value)}
              />
            </div>
            <Select value={unitBatch} onValueChange={setUnitBatch}>
              <SelectTrigger className="h-10 sm:w-[220px]">
                <SelectValue placeholder="Semua batch" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua batch</SelectItem>
                {(batchesData?.batches ?? []).map((b: any) => (
                  <SelectItem key={b.id} value={String(b.id)}>
                    {b.batchCode || b.batchName} · {b.batchName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="px-4 sm:px-6 pb-2 flex items-center justify-between">
            <p className="text-[11px] font-semibold text-muted-foreground">
              Menampilkan {filteredUnits.length} dari {availableUnits.length} unit
              {unitSearch ? ` · pencarian "${unitSearch}"` : ""}
            </p>
            {(unitSearch || unitBatch !== "all") && (
              <button
                onClick={() => {
                  setUnitSearch("");
                  setUnitBatch("all");
                }}
                className="text-[11px] font-bold text-primary hover:underline"
              >
                Bersihkan filter
              </button>
            )}
          </div>

          <CardContent className="p-0 overflow-x-auto">
            {availableUnits.length === 0 ? (
              <div className="p-8 text-center">
                <Package className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm font-semibold text-muted-foreground">
                  Tidak ada unit tersedia
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Unit akan muncul setelah ada batch dengan unit di sistem
                </p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="w-10 p-3 text-left">
                      <CheckboxCell
                        checked={selectAll}
                        indeterminate={selectedUnits.size > 0 && !selectAll}
                        onChange={toggleSelectAll}
                      />
                    </th>
                    <th className="p-3 text-left text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Batch</th>
                    <th className="p-3 text-left text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Model</th>
                    <th className="p-3 text-left text-[10px] font-bold uppercase tracking-widest text-muted-foreground">IMEI</th>
                    <th className="p-3 text-left text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Warna</th>
                    <th className="p-3 text-right text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Harga Jual</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUnits.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-8 text-center">
                        <p className="text-sm font-semibold text-muted-foreground">
                          Tidak ada unit yang cocok
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Ubah kata kunci IMEI atau pilih batch lain
                        </p>
                      </td>
                    </tr>
                  )}
                  {filteredUnits.map((unit) => {
                    const isSelected = selectedUnits.has(unit.id);
                    return (
                      <tr
                        key={unit.id}
                        className={cn(
                          "border-b border-border/50 transition-colors",
                          unit.sold
                            ? "opacity-50"
                            : "cursor-pointer hover:bg-muted/50",
                          isSelected && "bg-primary/5"
                        )}
                        onClick={() => !unit.sold && toggleUnit(unit.id)}
                      >
                        <td className="p-3" onClick={(e) => e.stopPropagation()}>
                          {unit.sold ? (
                            <Badge
                              variant="outline"
                              className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground"
                            >
                              Terjual
                            </Badge>
                          ) : (
                            <CheckboxCell
                              checked={isSelected}
                              onChange={() => toggleUnit(unit.id)}
                            />
                          )}
                        </td>
                        <td className="p-3">
                          <span className="text-xs font-semibold text-muted-foreground">
                            {unit.batchName}
                          </span>
                          {unit.batchCode && (
                            <span className="block text-[10px] font-bold text-muted-foreground/70">
                              {unit.batchCode}
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-semibold text-foreground">{unit.model}</td>
                        <td className="p-3 font-mono text-xs text-muted-foreground">{unit.imei || "—"}</td>
                        <td className="p-3 text-muted-foreground">{unit.color || "—"}</td>
                        <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                          {isSelected ? (
                            <div className="ml-auto w-36">
                              <Input
                                type="text"
                                className="text-right font-semibold"
                                value={formatInputCurrency(
                                  String(selectedUnits.get(unit.id)?.sellingPrice || 0),
                                )}
                                onChange={(e) => {
                                  const num = parseCurrency(e.target.value);
                                  updateUnitPrice(unit.id, num);
                                }}
                              />
                              <div className="mt-1 flex items-center justify-end gap-1">
                                <span className="text-[10px] text-muted-foreground">
                                  Batch: {formatCurrency(unit.batchPrice)}
                                </span>
                                <button
                                  onClick={() => updateUnitPrice(unit.id, unit.batchPrice)}
                                  title="Kembalikan ke harga batch"
                                  className="text-muted-foreground hover:text-primary transition-colors"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <span className="font-semibold">{formatCurrency(unit.sellingPrice)}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {/* ─── Pembayaran ────────────────────────────────────────────────── */}
        <Card className="mb-4">
          <CardHeader className="flex flex-row items-center gap-3 pb-4">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <CreditCard className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-subtitle font-semibold text-ink">Metode & Bukti Pembayaran</h2>
              <p className="text-xs text-muted-foreground">Pilih metode dan upload bukti transfer</p>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-1.5 mb-5">
              <Label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Metode Pembayaran
              </Label>
              <Select
                value={form.paymentMethod}
                onValueChange={(v) => updateForm("paymentMethod", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih metode pembayaran" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Tunai</SelectItem>
                  <SelectItem value="transfer_bca">Transfer BCA</SelectItem>
                  <SelectItem value="transfer_mandiri">Transfer Mandiri</SelectItem>
                  <SelectItem value="transfer_bri">Transfer BRI</SelectItem>
                  <SelectItem value="qris">QRIS</SelectItem>
                  <SelectItem value="cicilan">Cicilan</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="paymentRef" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  No. Referensi Pembayaran
                </Label>
                <Input
                  id="paymentRef"
                  placeholder="cth: TRF-987654"
                  value={form.paymentRef}
                  onChange={(e) => updateForm("paymentRef", e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="amountPaid" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Jumlah Dibayar
                </Label>
                <Input
                  id="amountPaid"
                  placeholder="cth: 26799000"
                  value={form.amountPaid}
                  onChange={(e) => updateForm("amountPaid", formatInputCurrency(e.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="discount" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Diskon (Rp)
                </Label>
                <Input
                  id="discount"
                  placeholder="0"
                  value={form.discountAmount}
                  onChange={(e) => updateForm("discountAmount", formatInputCurrency(e.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="shipping" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  Ongkos Kirim (Rp)
                </Label>
                <Input
                  id="shipping"
                  placeholder="0"
                  value={form.shippingCost}
                  onChange={(e) => updateForm("shippingCost", formatInputCurrency(e.target.value))}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ─── Bukti pembayaran & dokumentasi ────────────────────────────── */}
        <Card className="mb-4">
          <CardHeader className="flex flex-row items-center gap-3 pb-4">
            <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center">
              <ImageIcon className="w-5 h-5 text-success" />
            </div>
            <div>
              <h2 className="text-subtitle font-semibold text-ink">Upload Bukti & Dokumentasi</h2>
              <p className="text-xs text-muted-foreground">Foto bukti pembayaran & dokumentasi barang</p>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <PhotoUploadBox
                label="Bukti Pembayaran"
                hint="Klik atau drag foto bukti transfer"
                icon={<Upload className="w-5 h-5 text-primary" />}
                value={form.paymentProofUrl}
                onChange={(file) => handleFileUpload("payment", file)}
                onRemove={() => updateForm("paymentProofUrl", "")}
              />
              <PhotoUploadBox
                label="Dokumentasi Barang"
                hint="Foto barang saat diserahkan"
                icon={<ImageIcon className="w-5 h-5 text-primary" />}
                value={form.documentationUrls[0]}
                onChange={(file) => handleFileUpload("doc", file)}
                onRemove={() => setForm((p) => ({ ...p, documentationUrls: [] }))}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Preview invoice di sisi kanan: ikut berubah saat form diisi */}
      <InvoicePreview
        invoice={draftInvoice}
        submitting={submitting}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

/**
 * Preview dokumen invoice (A4) di kolom kanan. Dokumen aslinya lebar 794px,
 * jadi diperkecil dengan transform supaya muat di kolom sempit.
 */
function InvoicePreview({
  invoice,
  submitting,
  onSubmit,
}: {
  invoice: InvoiceView;
  submitting: boolean;
  onSubmit: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(470 / 794);
  const [docHeight, setDocHeight] = useState(0);

  // Skala mengikuti lebar kolom, jadi preview pas di layar besar maupun kecil.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () =>
      setScale(Math.min(1, Math.max(0.3, (el.clientWidth - 24) / 794)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = docRef.current;
    if (!el) return;
    const update = () => setDocHeight(el.scrollHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-w-0 space-y-4">
      <div ref={wrapRef}>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[10px] font-extrabold uppercase tracking-widest text-muted-foreground">
            Preview Invoice
          </p>
          <Badge variant="outline" className="text-[10px] font-bold uppercase tracking-wide">
            Draft
          </Badge>
        </div>
        <div
          className="relative overflow-hidden rounded-xl border border-border bg-gray-100"
          style={{ height: docHeight * scale + 24 }}
        >
          <div
            ref={docRef}
            className="origin-top-left absolute left-3 top-3"
            style={{ transform: `scale(${scale})`, width: 794 }}
          >
            <InvoiceDocumentA4 invoice={invoice} />
          </div>
        </div>
      </div>

      {/* Ringkasan + tombol simpan, menempel di bawah layar */}
      <div className="lg:sticky lg:bottom-4">
        <Card>
          <CardContent className="p-4 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Total Invoice
              </span>
              <span className="text-xl font-black font-heading tabular-nums text-foreground">
                {formatCurrency(invoice.total)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                {invoice.items.length} item ·{" "}
                {invoice.paymentStatus === "lunas" ? "Lunas" : "Piutang"}
              </span>
              <span
                className={cn(
                  "font-bold tabular-nums",
                  invoice.balanceDue > 0 ? "text-destructive" : "text-success",
                )}
              >
                Sisa {formatCurrency(Math.max(0, invoice.balanceDue))}
              </span>
            </div>
            <Button onClick={onSubmit} disabled={submitting} size="lg" className="w-full gap-2">
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              {submitting ? "Membuat Invoice..." : "Konfirmasi & Buat Invoice"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
