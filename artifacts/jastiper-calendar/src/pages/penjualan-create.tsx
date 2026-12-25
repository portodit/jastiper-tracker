"use client";

import React, { useState, useMemo, useCallback, useRef } from "react";
import { useToast } from "@/hooks/use-toast";
import {
  Users,
  Package,
  TrendingUp,
  Loader2,
  Plus,
  X,
  ChevronRight,
  ChevronLeft,
  Upload,
  Check,
  Image as ImageIcon,
  FileText,
  CreditCard,
  ShoppingBag,
  Eye,
  Trash2,
  Receipt,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useProfiles, useBatches, useSellers, useCreateSeller } from "@/hooks/use-api";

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
  customerEmail: string;
  customerAddress: string;
  channel: string;
  handledBy: string;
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

// ─── Step Indicator ───────────────────────────────────────────────────────────

const STEPS = [
  { num: 1, label: "Info Pelanggan" },
  { num: 2, label: "Pilih Unit" },
  { num: 3, label: "Pembayaran" },
  { num: 4, label: "Ringkasan" },
];

function StepIndicator({ current }: { current: number }) {
  return (
    <div className="flex gap-1.5 p-1.5 bg-muted rounded-xl border border-border mb-6">
      {STEPS.map((step, idx) => {
        const done = step.num < current;
        const active = step.num === current;
        return (
          <button
            key={step.num}
            onClick={() => {
              /* navigation handled by form state */
            }}
            className={cn(
              "flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-bold uppercase tracking-wide transition-all duration-200",
              "font-heading",
              active
                ? "bg-white text-primary shadow-sm"
                : done
                  ? "text-success"
                  : "text-muted-foreground"
            )}
          >
            <span
              className={cn(
                "w-5 h-5 rounded-full border-2 flex items-center justify-center text-[10px] shrink-0",
                active
                  ? "border-primary bg-primary text-white"
                  : done
                    ? "border-success bg-success text-white"
                    : "border-current"
              )}
            >
              {done ? <Check className="w-3 h-3" /> : step.num}
            </span>
            <span className="hidden sm:inline">{step.label}</span>
          </button>
        );
      })}
    </div>
  );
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
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // ─── Data ─────────────────────────────────────────────────────────────────
  const { data: profilesData } = useProfiles();
  const { data: batchesData } = useBatches();
  const { data: sellersData } = useSellers();
  const createSeller = useCreateSeller();

  // ─── Form State ────────────────────────────────────────────────────────────
  const [form, setForm] = useState<FormState>({
    customerName: "",
    customerPhone: "",
    customerEmail: "",
    customerAddress: "",
    channel: "pos",
    handledBy: "",
    notes: "",
    paymentMethod: "transfer_bca",
    paymentRef: "",
    amountPaid: "",
    discountAmount: "0",
    shippingCost: "0",
    paymentProofUrl: "",
    documentationUrls: [],
  });

  // ─── IMEI / Unit Selection ────────────────────────────────────────────────
  // Build a flat list of available units from all batches
  const availableUnits = useMemo(() => {
    if (!batchesData?.batches) return [];
    return batchesData.batches.flatMap((batch) =>
      (batch as any).units?.map((unit: any) => ({
        id: unit.id,
        batchId: batch.id,
        batchName: batch.batchName,
        model: unit.model,
        imei: unit.imei || "",
        color: unit.color || "",
        storage: unit.region || "",
        purchasePrice: unit.purchasePrice,
        // Default selling price = purchase price (user adjusts later)
        sellingPrice: unit.purchasePrice,
      })) ?? []
    );
  }, [batchesData]);

  const [selectedUnits, setSelectedUnits] = useState<Map<number, { qty: number; sellingPrice: number }>>(new Map());
  const [selectAll, setSelectAll] = useState(false);

  // ─── Accessories ────────────────────────────────────────────────────────────
  const [accessories, setAccessories] = useState<InvoiceItem[]>([]);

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
          imei: unit.imeei,
          color: unit.color,
          storage: unit.storage,
          quantity: data.qty,
          unitPrice: data.sellingPrice,
          isAccessory: false,
          selected: true,
        });
      }
    });

    return [...items, ...accessories.filter((a) => a.itemName.trim() !== "")];
  }, [selectedUnits, availableUnits, accessories]);

  const subtotal = useMemo(
    () => invoiceItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [invoiceItems]
  );
  const discount = parseCurrency(form.discountAmount);
  const shipping = parseCurrency(form.shippingCost);
  const total = subtotal - discount + shipping;
  const amountPaid = parseCurrency(form.amountPaid);
  const balanceDue = total - amountPaid;

  // ─── Handlers ──────────────────────────────────────────────────────────────
  const updateForm = useCallback((field: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  }, []);

  const toggleUnit = useCallback((unitId: number) => {
    setSelectedUnits((prev) => {
      const next = new Map(prev);
      if (next.has(unitId)) {
        next.delete(unitId);
      } else {
        const unit = availableUnits.find((u) => u.id === unitId);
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
      availableUnits.forEach((u) => all.set(u.id, { qty: 1, sellingPrice: u.sellingPrice }));
      setSelectedUnits(all);
    }
    setSelectAll(!selectAll);
  }, [selectAll, availableUnits]);

  const addAccessory = useCallback(() => {
    setAccessories((prev) => [
      ...prev,
      {
        id: `acc-${Date.now()}`,
        itemName: "",
        quantity: 1,
        unitPrice: 0,
        isAccessory: true,
        selected: true,
      },
    ]);
  }, []);

  const updateAccessory = useCallback((id: string, field: keyof InvoiceItem, value: string | number | boolean) => {
    setAccessories((prev) =>
      prev.map((a) => (a.id === id ? { ...a, [field]: value } : a))
    );
  }, []);

  const removeAccessory = useCallback((id: string) => {
    setAccessories((prev) => prev.filter((a) => a.id !== id));
  }, []);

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
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: form.customerName,
          customerPhone: form.customerPhone,
          customerEmail: form.customerEmail,
          customerAddress: form.customerAddress,
          channel: form.channel,
          sellerId: form.handledBy ? parseInt(form.handledBy) : undefined,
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
        }),
      });

      if (!res.ok) throw new Error("Failed to create invoice");

      const data = await res.json();
      toast({
        title: "Invoice berhasil dibuat!",
        description: `No. Invoice: ${data.invoice.invoiceNumber}`,
        variant: "default",
      });

      // Reset form
      setForm({
        customerName: "", customerPhone: "", customerEmail: "",
        customerAddress: "", channel: "pos", handledBy: "", notes: "",
        paymentMethod: "transfer_bca", paymentRef: "",
        amountPaid: "", discountAmount: "0", shippingCost: "0",
        paymentProofUrl: "", documentationUrls: [],
      });
      setSelectedUnits(new Map());
      setAccessories([]);
      setStep(1);
    } catch (err) {
      toast({ title: "Gagal membuat invoice", description: String(err), variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const goNext = () => setStep((s) => Math.min(s + 1, 4));
  const goPrev = () => setStep((s) => Math.max(s - 1, 1));

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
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
                customerName: "", customerPhone: "", customerEmail: "",
                customerAddress: "", channel: "pos", handledBy: "", notes: "",
                paymentMethod: "transfer_bca", paymentRef: "",
                amountPaid: "", discountAmount: "0", shippingCost: "0",
                paymentProofUrl: "", documentationUrls: [],
              });
              setSelectedUnits(new Map());
              setAccessories([]);
              setStep(1);
            }
          }}>
            Reset
          </Button>
        </div>
      </div>

      <StepIndicator current={step} />

      {/* ─── STEP 1: Customer Info ──────────────────────────────────────── */}
      {step === 1 && (
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 pb-4">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <Users className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-subtitle font-semibold text-ink">Informasi Pelanggan</h2>
              <p className="text-caption text-gray-500">Nama lengkap, kontak, dan alamat pelanggan</p>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <Label htmlFor="customerName" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Nama Pelanggan <span className="text-destructive">*</span>
              </Label>
              <Input
                id="customerName"
                placeholder="cth: Budi Santoso"
                value={form.customerName}
                onChange={(e) => updateForm("customerName", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="customerPhone" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                No. Telepon / WhatsApp
              </Label>
              <Input
                id="customerPhone"
                placeholder="cth: 0812-3456-7890"
                value={form.customerPhone}
                onChange={(e) => updateForm("customerPhone", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="customerEmail" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Email
              </Label>
              <Input
                id="customerEmail"
                type="email"
                placeholder="cth: budi@email.com"
                value={form.customerEmail}
                onChange={(e) => updateForm("customerEmail", e.target.value)}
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
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="customerAddress" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Alamat Pengiriman
              </Label>
              <Textarea
                id="customerAddress"
                placeholder="cth: Jl. Ahmad Yani No. 12, Surabaya 60271"
                value={form.customerAddress}
                onChange={(e) => updateForm("customerAddress", e.target.value)}
                rows={2}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="handledBy" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Petugas / Kasir
              </Label>
              <Select value={form.handledBy} onValueChange={(v) => updateForm("handledBy", v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih petugas..." />
                </SelectTrigger>
                <SelectContent>
                  {sellersData?.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
          <div className="px-6 pb-6 flex justify-end">
            <Button onClick={goNext} className="gap-2">
              Lanjut: Pilih Unit <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </Card>
      )}

      {/* ─── STEP 2: Select Units ────────────────────────────────────────── */}
      {step === 2 && (
        <>
          {/* IMEI Table */}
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
                    {availableUnits.map((unit) => {
                      const isSelected = selectedUnits.has(unit.id);
                      return (
                        <tr
                          key={unit.id}
                          className={cn(
                            "border-b border-border/50 cursor-pointer transition-colors",
                            isSelected ? "bg-primary/5" : "hover:bg-muted/50"
                          )}
                          onClick={() => toggleUnit(unit.id)}
                        >
                          <td className="p-3" onClick={(e) => e.stopPropagation()}>
                            <CheckboxCell
                              checked={isSelected}
                              onChange={() => toggleUnit(unit.id)}
                            />
                          </td>
                          <td className="p-3">
                            <span className="text-xs font-semibold text-muted-foreground">{unit.batchName}</span>
                          </td>
                          <td className="p-3 font-semibold text-foreground">{unit.model}</td>
                          <td className="p-3 font-mono text-xs text-muted-foreground">{unit.imei || "—"}</td>
                          <td className="p-3 text-muted-foreground">{unit.color || "—"}</td>
                          <td className="p-3 text-right">
                            {isSelected ? (
                              <Input
                                type="text"
                                className="w-32 text-right ml-auto font-semibold"
                                value={formatInputCurrency(String(selectedUnits.get(unit.id)?.sellingPrice || 0))}
                                onChange={(e) => {
                                  const num = parseCurrency(e.target.value);
                                  updateUnitPrice(unit.id, num);
                                }}
                                onClick={(e) => e.stopPropagation()}
                              />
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

          {/* Accessories */}
          <Card className="mb-4">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-warning/10 flex items-center justify-center">
                  <ShoppingBag className="w-5 h-5 text-warning" />
                </div>
                <div>
                  <h2 className="text-subtitle font-semibold text-ink">Tambah Accessories</h2>
                  <p className="text-xs text-muted-foreground">Item non-IMEI: case, charger, tempered glass, dll.</p>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={addAccessory} className="gap-1.5">
                <Plus className="w-3.5 h-3.5" /> Tambah Item
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {accessories.length === 0 ? (
                <div className="p-6 text-center">
                  <p className="text-xs text-muted-foreground">
                    Belum ada accessories. Klik "Tambah Item" untuk menambah.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border/50">
                  {accessories.map((acc) => (
                    <div key={acc.id} className="flex items-center gap-3 p-3">
                      <Input
                        placeholder="Nama item (cth: iPhone Case)"
                        className="flex-1 text-sm"
                        value={acc.itemName}
                        onChange={(e) => updateAccessory(acc.id, "itemName", e.target.value)}
                      />
                      <Input
                        type="text"
                        placeholder="Harga"
                        className="w-32 text-sm text-right"
                        value={formatInputCurrency(String(acc.unitPrice))}
                        onChange={(e) => updateAccessory(acc.id, "unitPrice", parseCurrency(e.target.value))}
                      />
                      <Input
                        type="number"
                        placeholder="Qty"
                        className="w-16 text-sm text-center"
                        value={acc.quantity}
                        min={1}
                        onChange={(e) => updateAccessory(acc.id, "quantity", parseInt(e.target.value) || 1)}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:bg-destructive/10 shrink-0"
                        onClick={() => removeAccessory(acc.id)}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Summary mini */}
          {invoiceItems.length > 0 && (
            <Card className="mb-4 bg-muted/50 border-dashed">
              <CardContent className="py-4 flex justify-between items-center">
                <div>
                  <p className="text-sm font-semibold text-foreground">{invoiceItems.length} item dipilih</p>
                  <p className="text-xs text-muted-foreground">
                    {invoiceItems.filter((i) => !i.isAccessory).length} unit + {invoiceItems.filter((i) => i.isAccessory).length} accessories
                  </p>
                </div>
                <p className="text-lg font-black font-heading text-foreground">
                  {formatCurrency(subtotal)}
                </p>
              </CardContent>
            </Card>
          )}

          <div className="flex justify-between">
            <Button variant="outline" onClick={goPrev} className="gap-2">
              <ChevronLeft className="w-4 h-4" /> Kembali
            </Button>
            <Button onClick={goNext} className="gap-2">
              Lanjut: Pembayaran <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </>
      )}

      {/* ─── STEP 3: Payment ──────────────────────────────────────────────── */}
      {step === 3 && (
        <>
          {/* Payment Method */}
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
                <div className="flex flex-wrap gap-2">
                  {[
                    { value: "transfer_bca", label: "Transfer BCA" },
                    { value: "transfer_mandiri", label: "Transfer Mandiri" },
                    { value: "transfer_bri", label: "Transfer BRI" },
                    { value: "cash", label: "Tunai" },
                    { value: "qris", label: "QRIS" },
                    { value: "cicilan", label: "Cicilan" },
                  ].map((method) => (
                    <button
                      key={method.value}
                      onClick={() => updateForm("paymentMethod", method.value)}
                      className={cn(
                        "px-4 py-2 rounded-lg border-2 text-xs font-bold font-heading uppercase tracking-wide transition-all duration-150",
                        form.paymentMethod === method.value
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-border text-muted-foreground hover:border-primary hover:text-primary"
                      )}
                    >
                      {method.label}
                    </button>
                  ))}
                </div>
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

          {/* Photo uploads */}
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

          <div className="flex justify-between">
            <Button variant="outline" onClick={goPrev} className="gap-2">
              <ChevronLeft className="w-4 h-4" /> Kembali
            </Button>
            <Button onClick={goNext} className="gap-2">
              Lanjut: Ringkasan <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </>
      )}

      {/* ─── STEP 4: Summary ──────────────────────────────────────────────── */}
      {step === 4 && (
        <>
          <Card className="mb-4">
            <CardHeader className="flex flex-row items-center gap-3 pb-4">
              <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center">
                <Receipt className="w-5 h-5 text-success" />
              </div>
              <div>
                <h2 className="text-subtitle font-semibold text-ink">Ringkasan Invoice</h2>
                <p className="text-xs text-muted-foreground">Periksa kembali sebelum membuat invoice</p>
              </div>
            </CardHeader>
            <CardContent>
              {/* Info grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">
                    Info Pelanggan
                  </p>
                  <p className="text-base font-bold text-foreground">{form.customerName || "—"}</p>
                  <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                    {form.customerPhone && <>Telp: {form.customerPhone}<br /></>}
                    {form.customerEmail && <>Email: {form.customerEmail}<br /></>}
                    {form.customerAddress && <>{form.customerAddress}</>}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">
                    Info Pembayaran
                  </p>
                  <div className="space-y-1 text-sm">
                    <p>
                      <span className="text-muted-foreground">Metode: </span>
                      <span className="font-semibold capitalize">{form.paymentMethod.replace(/_/g, " ")}</span>
                    </p>
                    <p>
                      <span className="text-muted-foreground">Referensi: </span>
                      <span className="font-semibold font-mono text-xs">{form.paymentRef || "—"}</span>
                    </p>
                    <p>
                      <span className="text-muted-foreground">Dibayar: </span>
                      <span className="font-bold text-success">
                        {form.amountPaid ? formatCurrency(parseCurrency(form.amountPaid)) : "—"}
                      </span>
                    </p>
                    <p>
                      <span className="text-muted-foreground">Bukti: </span>
                      <span className={cn("font-semibold", form.paymentProofUrl ? "text-success" : "text-muted-foreground")}>
                        {form.paymentProofUrl ? "✓ Terupload" : "— belum upload"}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Items */}
              <div className="mb-6">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-2">
                  Item yang Dibeli ({invoiceItems.length})
                </p>
                <div className="divide-y divide-border/50 border-y border-border">
                  {invoiceItems.map((item) => (
                    <div key={item.id} className="flex justify-between py-2.5 px-1">
                      <div>
                        <p className="text-sm font-semibold text-foreground">{item.itemName}</p>
                        {item.imei && (
                          <p className="text-xs font-mono text-muted-foreground mt-0.5">IMEI: {item.imei}</p>
                        )}
                        {item.isAccessory && item.quantity > 1 && (
                          <p className="text-xs text-muted-foreground">× {item.quantity}</p>
                        )}
                      </div>
                      <div className="text-right font-bold text-foreground shrink-0 ml-4">
                        {formatCurrency(item.unitPrice * item.quantity)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Summary panel */}
              <div className="bg-muted rounded-xl p-4 border border-border">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground font-semibold">Subtotal</span>
                    <span className="font-semibold tabular-nums">{formatCurrency(subtotal)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground font-semibold">Diskon</span>
                      <span className="font-semibold text-primary tabular-nums">(-) {formatCurrency(discount)}</span>
                    </div>
                  )}
                  {shipping > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground font-semibold">Ongkos Kirim</span>
                      <span className="font-semibold tabular-nums">{formatCurrency(shipping)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t-2 border-foreground pt-2 mt-1">
                    <span className="text-sm font-bold uppercase text-foreground font-heading">Total</span>
                    <span className="text-lg font-black tabular-nums font-heading">{formatCurrency(total)}</span>
                  </div>
                  <div className="flex justify-between text-sm pt-1 border-t border-border/50">
                    <span className="text-muted-foreground font-semibold">Sudah Dibayar</span>
                    <span className="font-bold text-success tabular-nums">
                      {form.amountPaid ? formatCurrency(amountPaid) : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="font-bold text-foreground">Sisa Saldo</span>
                    <span className={cn("font-bold tabular-nums", balanceDue > 0 ? "text-destructive" : "text-success")}>
                      {formatCurrency(Math.max(0, balanceDue))}
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-between">
            <Button variant="outline" onClick={goPrev} className="gap-2">
              <ChevronLeft className="w-4 h-4" /> Kembali
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitting}
              className="gap-2"
              size="lg"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              {submitting ? "Membuat Invoice..." : "Konfirmasi & Buat Invoice"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
