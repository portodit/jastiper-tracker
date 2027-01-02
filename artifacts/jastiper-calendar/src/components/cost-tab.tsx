import { Fragment, useState, useMemo, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useBatch,
  useIphoneColorVariants,
  useIphoneModels,
  useUpdateIphoneModel,
  useCreateCost,
  useUpdateCost,
  useDeleteCost,
  useCompanions,
  useCreateCompanion,
  useUpdateBatch,
  type CostItem,
  type Currency,
  type IphoneModel,
} from "@/hooks/use-api";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DollarSign,
  Plus,
  Edit,
  Trash2,
  ChevronDown,
  Smartphone,
  Truck,
  Receipt,
  Wrench,
  Package,
  Loader2,
  X,
  Check,
  Barcode,
  Eye,
  CreditCard,
  FileText,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { buildProjectedPriceResolver } from "@/lib/projected-price";
import { HargaJualPanel } from "@/components/harga-jual-panel";
import { useToast } from "@/hooks/use-toast";

const CURRENCIES: Currency[] = ["IDR", "RMB", "YEN", "JPY", "RM", "MYR", "SGD", "USD", "EUR", "THB", "VND", "KRW", "HKD", "TWD"];
const CURRENCY_SYMBOLS: Record<Currency, string> = {
  IDR: "Rp",
  RMB: "¥",
  YEN: "¥",
  JPY: "¥",
  RM: "RM",
  MYR: "RM",
  SGD: "S$",
  USD: "$",
  EUR: "€",
  THB: "฿",
  VND: "₫",
  KRW: "₩",
  HKD: "HK$",
  TWD: "NT$",
};

// Kurs referensi ke IDR (isi manual di form, jadi angka ini hanya titik awal).
const CURRENCY_RATES: Record<Currency, number> = {
  IDR: 1,
  RMB: 2250,
  YEN: 105,
  JPY: 105,
  RM: 3600,
  MYR: 3600,
  SGD: 12000,
  USD: 16000,
  EUR: 17500,
  THB: 460,
  VND: 0.58,
  KRW: 12,
  HKD: 2100,
  TWD: 480,
};

// Negara tujuan ongkir luar negeri -> mata uang default-nya.
const ONGKIR_COUNTRIES: { country: string; currency: Currency }[] = [
  { country: "China", currency: "RMB" },
  { country: "Malaysia", currency: "MYR" },
  { country: "Singapura", currency: "SGD" },
  { country: "Thailand", currency: "THB" },
  { country: "Jepang", currency: "JPY" },
  { country: "Korea Selatan", currency: "KRW" },
  { country: "Vietnam", currency: "VND" },
  { country: "Hongkong", currency: "HKD" },
  { country: "Taiwan", currency: "TWD" },
  { country: "India", currency: "USD" },
  { country: "Uni Emirat Arab", currency: "USD" },
  { country: "Arab Saudi", currency: "USD" },
  { country: "Turki", currency: "USD" },
  { country: "Amerika Serikat", currency: "USD" },
  { country: "Inggris", currency: "USD" },
  { country: "Jerman", currency: "EUR" },
  { country: "Australia", currency: "USD" },
];

const BIAYA_LAINNYA_CATEGORIES = [
  { id: "ongkir_cina", label: "Ongkir Luar Negeri", icon: Truck, currency: "RMB", desc: "Ongkir dari luar negeri, bagi rata ke semua unit" },
  { id: "ongkir_indo", label: "Ongkir Indo", icon: Truck, currency: "IDR", desc: "Ongkir dalam negeri, bagi rata ke semua unit" },
  { id: "fee_jastip", label: "Fee Jastip", icon: DollarSign, currency: "IDR", desc: "Fee jastiper, bagi rata ke semua unit" },
  { id: "pajak", label: "Pajak & Bea", icon: Receipt, currency: "IDR", desc: "Pajak/bea cukai, kaitkan ke IMEI tertentu" },
  { id: "servis", label: "Servis", icon: Wrench, currency: "IDR", desc: "Biaya servis HP, kaitkan ke IMEI tertentu" },
  { id: "dus", label: "Dus", icon: Package, currency: "IDR", desc: "Biaya dus, bagi rata per seri" },
] as const;

const SERVIS_TYPES = [
  { id: "housing", label: "Ganti Housing" },
  { id: "suntik", label: "Suntik" },
  { id: "tagon", label: "Tag On" },
  { id: "lcd", label: "Ganti LCD" },
] as const;

// ============ HELPERS ============
function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(amount);
}

function formatNumber(val: unknown): string {
  if (!val) return "";
  const str = String(val);
  const num = str.replace(/\D/g, "");
  if (!num) return "";
  return new Intl.NumberFormat("id-ID").format(parseInt(num));
}

function parseNumber(val: unknown): number {
  if (!val) return 0;
  const str = String(val);
  return parseInt(str.replace(/\D/g, "")) || 0;
}

type VariantRow = {
  id: number;
  fullName: string;
  color?: string | null;
  series?: string | null;
  variant?: string | null;
  storage?: string | null;
};

// Urutan dropdown master unit: seri terbaru dulu (iPhone 18 -> 8),
// lalu varian, storage terbesar, lalu warna.
const VARIANT_ORDER = ["Basic", "Mini", "Plus", "Air", "Pro", "Pro Max", "Max", "2nd Gen", "3rd Gen"];

function seriesRank(series: string | null | undefined): number {
  const m = /(\d+)/.exec(series || "");
  return m ? parseInt(m[1], 10) : 0;
}

function variantRank(variant: string | null | undefined): number {
  const i = VARIANT_ORDER.indexOf(variant || "");
  return i === -1 ? VARIANT_ORDER.length : i;
}

function storageRank(storage: string | null | undefined): number {
  const s = (storage || "").toUpperCase();
  const m = /(\d+)/.exec(s);
  const value = m ? parseInt(m[1], 10) : 0;
  return s.includes("TB") ? value * 1000 : value;
}

function sortVariants<T extends VariantRow>(variants: T[]): T[] {
  return [...variants].sort((a, b) =>
    seriesRank(b.series) - seriesRank(a.series) ||
    variantRank(a.variant) - variantRank(b.variant) ||
    storageRank(b.storage) - storageRank(a.storage) ||
    (a.fullName || "").localeCompare(b.fullName || ""),
  );
}

// ============ COST TAB ============
interface CostTabProps {
  batchId: number;
  batchData: ReturnType<typeof useBatch>["data"];
  createCost: ReturnType<typeof useCreateCost>;
  updateCost: ReturnType<typeof useUpdateCost>;
  deleteCost: ReturnType<typeof useDeleteCost>;
  /** Officer hanya boleh melihat pendataan unit: tanpa "biaya lainnya" & "modal unit". */
  isOfficer?: boolean;
}

export function CostTab({ batchId, batchData, createCost, updateCost, deleteCost, isOfficer = false }: CostTabProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [activeSubTab, setActiveSubTab] = useState<"biaya" | "modal">("biaya");
  
  // Dialog states
  const [isAddUnitOpen, setIsAddUnitOpen] = useState(false);
  const [isEditUnitOpen, setIsEditUnitOpen] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState<number | null>(null);
  const [isAddLainnyaOpen, setIsAddLainnyaOpen] = useState(false);
  const [isEditLainnyaOpen, setIsEditLainnyaOpen] = useState(false);
  const [editingLainnyaId, setEditingLainnyaId] = useState<number | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("ongkir_cina");
  const [expandedUnits, setExpandedUnits] = useState<Set<number>>(new Set());
  const [barcodeImei, setBarcodeImei] = useState<string | null>(null);
  const [pajakViewMode, setPajakViewMode] = useState<"border" | "unit">("border");
  const [modelPopoverOpen, setModelPopoverOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [ownerPopoverOpen, setOwnerPopoverOpen] = useState(false);
  const [ownerSearch, setOwnerSearch] = useState("");

  const { data: iphoneColorVariantsData } = useIphoneColorVariants();
  const { data: iphoneModelsData } = useIphoneModels();
  const updateIphoneModel = useUpdateIphoneModel();
  const filteredVariants = useMemo(() => {
    const all = iphoneColorVariantsData?.variants || [];
    const search = modelSearch.trim();
    if (!search) return sortVariants(all);
    const terms = search.toLowerCase().split(/\s+/).filter(Boolean);
    return sortVariants(all.filter(v => {
      const full = v.fullName.toLowerCase();
      return terms.every(t => full.includes(t));
    }));
  }, [iphoneColorVariantsData?.variants, modelSearch]);
  const [unitForm, setUnitForm] = useState({
    itemName: "",
    iphoneId: "",
    currency: "IDR" as Currency,
    exchangeRate: "1",
    hargaSatuan: "0",
    quantity: "1",
    paymentStatus: "lunas" as "lunas" | "dp",
    terbayar: "0",
    isFree: false,
    imei: "",
    color: "",
    storeSource: "",
    companionId: "",
    note: "",
  });

  const costs = batchData?.costs || [];
  const units = batchData?.units || [];
  const companions = batchData?.companions || [];
  const profileName = batchData?.profile?.name || "Jastiper";
  const batchProfileId = batchData?.batch?.profileId ?? null;

  // Semua kawan milik jastiper batch ini (bukan cuma yang sudah ikut di batch)
  const { data: profileCompanionsData } = useCompanions(batchProfileId);
  const createCompanion = useCreateCompanion();
  const updateBatch = useUpdateBatch();
  const ownerOptions = profileCompanionsData?.companions || [];
  const filteredOwnerOptions = ownerOptions.filter((c) =>
    c.name.toLowerCase().includes(ownerSearch.trim().toLowerCase()),
  );
  const canCreateOwner =
    ownerSearch.trim().length > 0 &&
    !ownerOptions.some((c) => c.name.toLowerCase() === ownerSearch.trim().toLowerCase());

  const companionName = (companionId: number | null | undefined) =>
    ownerOptions.find(c => c.id === companionId)?.name ||
    companions.find(c => c.id === companionId)?.name ||
    profileName;
  const unitCosts = costs.filter(c => c.category === "unit");
  const unitCount = unitCosts.reduce((s, c) => s + (Number(c.quantity) || 1), 0);

  // Total baris tabel Biaya Unit — nilai dihitung dengan logika yang sama persis dengan tiap baris
  const unitTotalAmount = unitCosts.reduce((s, c) => s + Number(c.amount) * Number(c.quantity), 0);
  const unitTotalPaid = unitCosts.reduce((s, c) => s + Number(c.paidAmount || 0), 0);
  const unitTotalRemaining = unitTotalAmount - unitTotalPaid;
  const unitCurrencies = [...new Set(unitCosts.map(c => (c.currency as Currency) || "IDR"))];
  const unitSingleCurrency = unitCurrencies.length === 1 ? unitCurrencies[0] : null;
  const unitOriginalTotal =
    unitSingleCurrency && unitCosts.every(c => c.originalAmount != null)
      ? unitCosts.reduce((s, c) => s + Number(c.originalAmount || 0), 0)
      : null;
  const unitRates = [...new Set(unitCosts.map(c => Number(c.exchangeRate) || 1))];
  const unitAllLunas = unitCosts.every(
    c => Number(c.amount) * Number(c.quantity) - Number(c.paidAmount || 0) <= 0);
  const unitAllBelum = unitCosts.every(
    c => Number(c.amount) * Number(c.quantity) - Number(c.paidAmount || 0) === Number(c.amount) * Number(c.quantity));
  const unitCompanionCount = unitCosts.filter(c => c.companionId).length;
  const unitCostsAll = costs.filter(c => c.category === "unit");
  const unitMap = useMemo(() => {
    const map = new Map<number, CostItem>();
    unitCostsAll.forEach(c => map.set(c.id, c));
    return map;
  }, [unitCostsAll]);

  // Per-batch unit index (1, 2, 3...) — separate from cost_items.id
  const unitIndexById = useMemo(() => {
    const map = new Map<number, number>();
    unitCostsAll.forEach((c, idx) => map.set(c.id, idx + 1));
    return map;
  }, [unitCostsAll]);

  // IMEI list grouped by series for pajak dialog — id = cost item id for linking
  const unitImeiListBySeries = useMemo(() => {
    // Build a unitId -> full unit map from batchData?.units
    const unitById = new Map<number, { imei: string | null; color: string | null; model: string | null }>();
    (batchData?.units || []).forEach((u: any) => {
      unitById.set(u.id, { imei: u.imei || null, color: u.color || null, model: u.model || null });
    });

    const list = unitCostsAll
      .map(c => {
        // Use unitId (units.id) for lookup, fall back to cost item id
        const lookupId = c.unitId || c.id;
        const unitDetail = unitById.get(lookupId);
        const imei = c.unitImei || c.imei || unitDetail?.imei || "";
        const model = c.unitModel || c.itemName || unitDetail?.model || c.itemName;
        const color = unitDetail?.color || (c as any).color || "";
        const fullLabel = color && !model.toLowerCase().includes(color.toLowerCase()) ? `${model} - ${color}` : model;
        return {
          id: c.id, // cost item id for linking to pajak.unitIds
          unitIndex: unitIndexById.get(c.id) || 0, // per-batch unit index
          label: fullLabel,
          imei,
          model,
          color,
          series: c.unitSeries || c.series || c.itemName,
        };
      });
    const grouped = new Map<string, typeof list>();
    list.forEach(u => {
      const g = grouped.get(u.series) || [];
      g.push(u);
      grouped.set(u.series, g);
    });
    return Array.from(grouped.entries()).map(([series, units]) => ({ series, units }));
  }, [unitCostsAll, batchData?.units]);

  // Dynamic category labels based on batch country
  const categories = useMemo(() => {
    const country = batchData?.country || "";
    const isChina = country.toLowerCase() === "china";
    const isJepang = country.toLowerCase() === "jepang";
    const isSingapura = country.toLowerCase() === "singapura";
    const isMalaysia = country.toLowerCase() === "malaysia";
    const isThailand = country.toLowerCase() === "thailand";
    const isVietnam = country.toLowerCase() === "vietnam";
    const isKorea = country.toLowerCase() === "korea";
    const isHongkong = country.toLowerCase() === "hongkong" || country.toLowerCase() === "hong kong";
    const isTaiwan = country.toLowerCase() === "taiwan";

    return BIAYA_LAINNYA_CATEGORIES.map(cat => {
      if (cat.id === "ongkir_cina") {
        if (isJepang) return { ...cat, label: "Ongkir Jepang", desc: `Ongkir dari Jepang, bagi rata ke semua unit` };
        if (isSingapura) return { ...cat, label: "Ongkir Singapura", desc: `Ongkir dari Singapura, bagi rata ke semua unit` };
        if (isMalaysia) return { ...cat, label: "Ongkir Malaysia", desc: `Ongkir dari Malaysia, bagi rata ke semua unit` };
        if (isThailand) return { ...cat, label: "Ongkir Thailand", desc: `Ongkir dari Thailand, bagi rata ke semua unit` };
        if (isVietnam) return { ...cat, label: "Ongkir Vietnam", desc: `Ongkir dari Vietnam, bagi rata ke semua unit` };
        if (isKorea) return { ...cat, label: "Ongkir Korea", desc: `Ongkir dari Korea, bagi rata ke semua unit` };
        if (isHongkong) return { ...cat, label: "Ongkir Hong Kong", desc: `Ongkir dari Hong Kong, bagi rata ke semua unit` };
        if (isTaiwan) return { ...cat, label: "Ongkir Taiwan", desc: `Ongkir dari Taiwan, bagi rata ke semua unit` };
        return { ...cat }; // China default
      }
      return cat;
    });
  }, [batchData?.country]);

  // IMEI list for pajak/servis selection — all units, id = cost item id
  const unitImeiList = useMemo(() => {
    const unitById = new Map<number, { imei: string | null; color: string | null; model: string | null }>();
    (batchData?.units || []).forEach((u: any) => {
      unitById.set(u.id, { imei: u.imei || null, color: u.color || null, model: u.model || null });
    });
    return unitCostsAll
      .map(c => {
        const lookupId = c.unitId || c.id;
        const unitDetail = unitById.get(lookupId);
        const imei = c.unitImei || c.imei || unitDetail?.imei || "";
        const model = c.unitModel || c.itemName || unitDetail?.model || c.itemName;
        const color = unitDetail?.color || (c as any).color || "";
        const fullLabel = color && !model.toLowerCase().includes(color.toLowerCase()) ? `${model} - ${color}` : model;
        return {
          id: c.id,
          unitIndex: unitIndexById.get(c.id) || 0,
          label: fullLabel,
          imei,
          model,
          color,
        };
      });
  }, [unitCostsAll, batchData?.units]);

  // Series list for dus — includes unit ids array
  const seriesList = useMemo(() => {
    const series = new Map<string, { label: string; unitIds: number[]; units: typeof unitCostsAll }>();
    unitCostsAll.forEach(c => {
      const s = c.unitSeries || c.series || c.itemName;
      const existing = series.get(s);
      if (existing) {
        existing.unitIds.push(c.id);
        existing.units.push(c);
      } else {
        series.set(s, { label: s, unitIds: [c.id], units: [c] });
      }
    });
    return Array.from(series.entries()).map(([k, v]) => ({ series: k, ...v }));
  }, [unitCostsAll]);

  // ============ MODAL UNIT CALCULATION ============
  // Resolver harga jual proyeksi: nama item unit -> model+storage -> projected_price
  const projectedResolver = useMemo(() => {
    const models = (iphoneModelsData?.models || []).map(m => ({
      id: m.id,
      series: m.series,
      variant: m.variant,
      storage: m.storage,
      projectedPrice: m.projectedPrice ?? null,
    }));
    const variants = (iphoneColorVariantsData?.variants || []).map(v => ({
      id: v.id,
      modelId: v.modelId ?? null,
      fullName: v.fullName,
    }));
    return buildProjectedPriceResolver(models, variants);
  }, [iphoneModelsData?.models, iphoneColorVariantsData?.variants]);

  const modelIdsInBatch = useMemo(() => {
    const ids = new Set<number>();
    unitCostsAll.forEach(c => {
      const id = projectedResolver.resolve(c.itemName, c.iphoneId ?? null);
      if (id) ids.add(id);
    });
    return Array.from(ids);
  }, [unitCostsAll, projectedResolver]);

  const modalPerUnit = useMemo(() => {
    const unitCostsAll = costs.filter(c => c.category === "unit");
    const unitCount = unitCostsAll.reduce((s, c) => s + (Number(c.quantity) || 1), 0);
    if (unitCount === 0) return [];

    const ongkirCinaItems = costs.filter(c => c.category === "ongkir_cina");
    const ongkirIndoItems = costs.filter(c => c.category === "ongkir_indo");
    const feeJastipItems = costs.filter(c => c.category === "fee_jastip");
    const pajakItems = costs.filter(c => c.category === "pajak");
    const servisItems = costs.filter(c => c.category === "servis");
    const dusItems = costs.filter(c => c.category === "dus");

    const totalOngkirCina = ongkirCinaItems.reduce((s, c) => s + Number(c.amount) * Number(c.quantity), 0);
    // fee_jastip, ongkir_indo, dus, pajak: amount already = total (not per-unit), quantity = unit count
    const totalOngkirIndo = ongkirIndoItems.reduce((s, c) => s + Number(c.amount), 0);
    const totalFeeJastip = feeJastipItems.reduce((s, c) => s + Number(c.amount), 0);
    const perUnitOngkirCina = totalOngkirCina / unitCount;
    const perUnitOngkirIndo = totalOngkirIndo / unitCount;
    const perUnitFeeJastip = totalFeeJastip / unitCount;

    // Build a unitId -> series map from all unit costs
    const unitSeriesMap = new Map<number, string>();
    unitCostsAll.forEach(c => {
      const series = c.unitSeries || c.series || c.itemName;
      unitSeriesMap.set(c.id, series);
    });

    // Dus totals: key by unitId (NOT series) so each unit gets its own share
    const unitDusTotal = new Map<number, number>();
    dusItems.forEach(d => {
      const unitIds = d.unitIds && d.unitIds.length > 0 ? d.unitIds : [];
      if (unitIds.length > 0) {
        const perUnitAmt = Number(d.amount) / unitIds.length;
        unitIds.forEach(uid => {
          unitDusTotal.set(uid, (unitDusTotal.get(uid) || 0) + perUnitAmt);
        });
      } else if (d.series) {
        // Legacy fallback: distribute by series to all units in that series
        const seriesUnits = unitCostsAll.filter(c => (unitSeriesMap.get(c.id) || c.itemName) === d.series);
        const perUnitAmt = Number(d.amount) / seriesUnits.length;
        seriesUnits.forEach(c => {
          unitDusTotal.set(c.id, (unitDusTotal.get(c.id) || 0) + perUnitAmt);
        });
      }
    });

    // Servis costs from servis table (linked to units via unitId)
    const servisByUnit = new Map<number, number>();
    units.forEach(u => {
      const totalServis = (u.servis || []).reduce((s, sv) => s + Number(sv.price || 0), 0);
      servisByUnit.set(u.id, totalServis);
    });

    return unitCostsAll.map(c => {
      const costId = c.id; // cost item id for linking costs (this IS the unit id for unit-type items)
      const unitCost = Number(c.amount) * Number(c.quantity);
      const unitPaid = Number(c.paidAmount || 0);

      // Pajak linked to this unit (check unitId, unitIds array, and unitAmounts lookup)
      const linkedPajak = pajakItems.filter(p =>
        p.unitId === costId ||
        (Array.isArray(p.unitIds) && p.unitIds.includes(costId)) ||
        (p.unitAmounts && Object.keys(p.unitAmounts).length > 0 && !!p.unitAmounts[String(costId)])
      );
      const pajakCost = linkedPajak.reduce((s, p) => {
        const ids = p.unitIds && p.unitIds.length > 0 ? p.unitIds : (p.unitId ? [p.unitId] : []);
        const count = ids.length || 1;
        // Use custom unitAmounts if available, else bagi rata
        if (p.unitAmounts && Object.keys(p.unitAmounts).length > 0) {
          return s + (p.unitAmounts[String(costId)] || 0);
        }
        return s + Number(p.amount) / count;
      }, 0);
      const pajakPaid = linkedPajak.reduce((s, p) => {
        const ids = p.unitIds && p.unitIds.length > 0 ? p.unitIds : (p.unitId ? [p.unitId] : []);
        const count = ids.length || 1;
        if (p.unitAmounts && Object.keys(p.unitAmounts).length > 0) {
          return s + (p.unitAmounts[String(costId)] || 0);
        }
        return s + Number(p.paidAmount || 0) / count;
      }, 0);

      // Servis cost (linked via unitId or unitIds array)
      const linkedServis = servisItems.filter(sv =>
        sv.unitId === c.id ||
        (Array.isArray(sv.unitIds) && sv.unitIds.includes(c.id))
      );
      const servisCost = linkedServis.reduce((s, sv) => {
        const ids = sv.unitIds && sv.unitIds.length > 0 ? sv.unitIds : (sv.unitId ? [sv.unitId] : []);
        const count = ids.length || 1;
        return s + Number(sv.amount) / count;
      }, 0);
      const servisPaid = linkedServis.reduce((s, sv) => {
        const ids = sv.unitIds && sv.unitIds.length > 0 ? sv.unitIds : (sv.unitId ? [sv.unitId] : []);
        const count = ids.length || 1;
        return s + Number(sv.paidAmount || 0) / count;
      }, 0);

      // Dus: unitDusTotal is keyed by unitId (not series) so each unit gets exactly its share
      const dusCost = unitDusTotal.get(c.id) || 0;
      // dusPaid matches dusCost proportionally (per-unit from same division basis)
      const linkedDusForPaid = dusItems.filter(d =>
        (d.unitIds && d.unitIds.includes(c.id)) || (d.series && (unitSeriesMap.get(c.id) || c.itemName) === d.series)
      );
      const dusPaid = linkedDusForPaid.reduce((s, d) => {
        const ids = d.unitIds && d.unitIds.length > 0 ? d.unitIds : [c.id];
        return s + Number(d.paidAmount || 0) / ids.length;
      }, 0);

      // Total modal for this unit
      const totalModal = unitCost + perUnitOngkirCina + perUnitOngkirIndo + perUnitFeeJastip + pajakCost + servisCost + dusCost;

      // Total terbayar for this unit
      const terbayar = unitPaid + perUnitOngkirCina * (totalOngkirCina > 0 ? (ongkirCinaItems.reduce((s, p) => s + Number(p.paidAmount || 0), 0) / totalOngkirCina) : 0) +
        perUnitOngkirIndo * (totalOngkirIndo > 0 ? (ongkirIndoItems.reduce((s, p) => s + Number(p.paidAmount || 0), 0) / totalOngkirIndo) : 0) +
        perUnitFeeJastip * (totalFeeJastip > 0 ? (feeJastipItems.reduce((s, p) => s + Number(p.paidAmount || 0), 0) / totalFeeJastip) : 0) +
        pajakPaid + servisPaid + dusPaid;

      // Breakdown for accordion
      const breakdown = {
        unit: { amount: unitCost, paid: unitPaid, name: `${c.itemName} (#${unitIndexById.get(c.id)})`, imei: c.unitImei || c.imei, note: (c as any).note || null, currency: c.currency, originalAmount: c.originalAmount, exchangeRate: c.exchangeRate },
        ongkirCina: { amount: perUnitOngkirCina, paid: perUnitOngkirCina > 0 ? perUnitOngkirCina * (totalOngkirCina > 0 ? (ongkirCinaItems.reduce((s, p) => s + Number(p.paidAmount || 0), 0) / totalOngkirCina) : 0) : 0 },
        ongkirIndo: { amount: perUnitOngkirIndo, paid: perUnitOngkirIndo > 0 ? perUnitOngkirIndo * (totalOngkirIndo > 0 ? (ongkirIndoItems.reduce((s, p) => s + Number(p.paidAmount || 0), 0) / totalOngkirIndo) : 0) : 0 },
        feeJastip: { amount: perUnitFeeJastip, paid: perUnitFeeJastip > 0 ? perUnitFeeJastip * (totalFeeJastip > 0 ? (feeJastipItems.reduce((s, p) => s + Number(p.paidAmount || 0), 0) / totalFeeJastip) : 0) : 0 },
        pajak: linkedPajak.map(p => {
          const ids = p.unitIds && p.unitIds.length > 0 ? p.unitIds : (p.unitId ? [p.unitId] : []);
          const count = ids.length || 1;
          const perUnitAmt = p.unitAmounts && Object.keys(p.unitAmounts).length > 0
            ? (p.unitAmounts[String(costId)] || 0)
            : Number(p.amount) / count;
          const perUnitPaid = p.unitAmounts && Object.keys(p.unitAmounts).length > 0
            ? (p.paidAmount || 0) / count
            : Number(p.paidAmount || 0) / count;
          return { name: "Pajak & Bea", amount: perUnitAmt, paid: perUnitPaid };
        }),
        servis: linkedServis.map(sv => {
          const ids = sv.unitIds && sv.unitIds.length > 0 ? sv.unitIds : (sv.unitId ? [sv.unitId] : []);
          const count = ids.length || 1;
          const perUnitAmt = Number(sv.amount) / count;
          const perUnitPaid = Number(sv.paidAmount || 0) / count;
          return { name: sv.itemName, amount: perUnitAmt, paid: perUnitPaid };
        }),
        dus: linkedDusForPaid.map(d => {
          const ids = d.unitIds && d.unitIds.length > 0 ? d.unitIds : [c.id];
          const count = ids.length;
          return { name: d.itemName, amount: Number(d.amount) / count, paid: Number(d.paidAmount || 0) / count };
        }),
      };

      const projectedPrice = projectedResolver.priceOf(
        projectedResolver.resolve(c.itemName, c.iphoneId ?? null),
      );

      return {
        costId,
        itemName: `${c.itemName} (#${unitIndexById.get(c.id)})`,
        imei: c.unitImei || c.imei,
        note: (c as any).note || null,
        model: c.unitModel || c.itemName,
        ownerName: c.companionId ? companionName(c.companionId) : profileName,
        unitCost,
        perUnitOngkirCina,
        perUnitOngkirIndo,
        perUnitFeeJastip,
        pajakCost,
        servisCost,
        dusCost,
        totalModal,
        terbayar,
        sisa: totalModal - terbayar,
        projectedPrice,
        profit: projectedPrice != null ? projectedPrice - totalModal : null,
        breakdown,
      };
    });
  }, [costs, units, projectedResolver]);

  // Unit dikelompokkan per pemilik (jastiper sendiri atau companion).
  // Kalau cuma ada 1 pemilik, tabel tetap ditampilkan datar seperti biasa.
  const modalByOwner = useMemo(() => {
    const map = new Map<string, typeof modalPerUnit>();
    for (const u of modalPerUnit) {
      const key = u.ownerName;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(u);
    }
    return [...map.entries()].map(([owner, units]) => ({ owner, units }));
  }, [modalPerUnit]);

  const toggleExpanded = (id: number) => {
    setExpandedUnits(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // ============ ADD / EDIT UNIT FORM ============

  const openAddUnit = () => {
    setModelPopoverOpen(false);
    setUnitForm({
      itemName: "",
      iphoneId: "",
      currency: "IDR",
      exchangeRate: "1",
      hargaSatuan: "0",
      quantity: "1",
      paymentStatus: "lunas",
      terbayar: "0",
      isFree: false,
      imei: "",
      color: "",
      storeSource: "",
      companionId: "",
      note: "",
    });
    setIsAddUnitOpen(true);
  };

  const openEditUnit = (c: CostItem) => {
    const rate = Number(c.exchangeRate) || 1;
    // terbayar is stored in IDR in DB — convert back to original currency for form display
    const paidInOriginalCurrency = c.paidAmount ? Math.round(Number(c.paidAmount) / rate) : 0;
    // Look up model name from iphoneColorVariants via iphoneId
    const iphoneId = (c as any).iphoneId ? Number((c as any).iphoneId) : "";
    const matchedVariant = iphoneColorVariantsData?.variants?.find(v => v.id === iphoneId);
    const modelItemName = matchedVariant ? matchedVariant.fullName : c.itemName;
    setUnitForm({
      itemName: modelItemName,
      iphoneId: String(iphoneId) || "",
      currency: (c.currency as Currency) || "IDR",
      exchangeRate: rate === 1 ? "1" : String(rate),
      hargaSatuan: String(c.originalAmount ?? c.amount ?? 0),
      quantity: String(c.quantity ?? 1),
      paymentStatus: c.isPaid ? "lunas" : "dp",
      terbayar: rate === 1 ? String(c.paidAmount ?? 0) : String(paidInOriginalCurrency),
      isFree: c.amount === 0,
      imei: c.unitImei || c.imei || "",
      color: matchedVariant?.color || c.color || "",
      storeSource: (c as any).storeSource || "",
      companionId: c.companionId ? String(c.companionId) : "",
      note: (c as any).note || "",
    });
    setEditingUnitId(c.id);
    setIsEditUnitOpen(true);
  };

  // Kawan yang dipilih ikut ke batch ini, supaya sama dengan daftar di form batch
  const attachCompanionToBatch = async (companionId: number) => {
    const currentIds = companions.map(c => c.id);
    if (currentIds.includes(companionId)) return;
    await updateBatch.mutateAsync({ id: batchId, data: { companionIds: [...currentIds, companionId] } });
  };

  const selectOwner = async (companionId: number | null) => {
    if (companionId) {
      try {
        await attachCompanionToBatch(companionId);
      } catch (err: any) {
        toast({
          title: "Gagal menyimpan kawan",
          description: err?.error || err?.message || "Terjadi kesalahan",
          variant: "destructive",
        });
        return;
      }
    }
    setUnitForm(p => ({ ...p, companionId: companionId ? String(companionId) : "" }));
    setOwnerSearch("");
    setOwnerPopoverOpen(false);
  };

  const createOwner = async () => {
    const name = ownerSearch.trim();
    if (!name || !batchProfileId) return;
    try {
      const res = await createCompanion.mutateAsync({ profileId: batchProfileId, name });
      await selectOwner(res.companion.id);
    } catch (err: any) {
      toast({
        title: "Gagal menambah kawan",
        description: err?.error || err?.message || "Terjadi kesalahan",
        variant: "destructive",
      });
    }
  };

  const handleSaveUnit = async () => {
    const hargaSatuan = parseNumber(unitForm.hargaSatuan);
    const qty = parseInt(unitForm.quantity) || 1;
    const rate = unitForm.currency === "IDR" ? 1 : parseFloat(unitForm.exchangeRate) || 1;

    // For "Lunas" status, terbayar must equal hargaSatuan × qty (in original currency)
    const terbayarRaw = unitForm.paymentStatus === "lunas"
      ? hargaSatuan * qty
      : parseNumber(unitForm.terbayar);

    if (!unitForm.itemName.trim() && !unitForm.iphoneId) {
      toast({ title: "Nama item harus diisi!", variant: "destructive" });
      return;
    }

    if (!unitForm.isFree && hargaSatuan <= 0) {
      toast({ title: "Harga harus lebih dari 0!", variant: "destructive" });
      return;
    }

    if (terbayarRaw > hargaSatuan * qty) {
      toast({ title: "Terbayar melebihi total!", variant: "destructive" });
      return;
    }

    const amount = unitForm.isFree ? 0 : hargaSatuan * rate;
    const isPaid = unitForm.isFree || unitForm.paymentStatus === "lunas";
    const paidAmount = isPaid
      ? hargaSatuan * qty * rate
      : (unitForm.currency === "IDR" ? terbayarRaw : terbayarRaw * rate);

    const payload: any = {
      batchId,
      category: "unit",
      itemName: unitForm.itemName || unitForm.itemName,
      amount,
      quantity: qty,
      paidAmount: isPaid
        ? hargaSatuan * qty * rate
        : (unitForm.currency === "IDR" ? terbayarRaw : terbayarRaw * rate),
      isPaid,
      paidDate: isPaid ? new Date().toISOString().split("T")[0] : null,
      currency: unitForm.currency,
      exchangeRate: rate,
      originalAmount: unitForm.currency === "IDR" ? undefined : hargaSatuan,
      imei: unitForm.imei || null,
      color: unitForm.color || null,
      iphoneId: unitForm.iphoneId ? Number(unitForm.iphoneId) : null,
      storeSource: unitForm.storeSource || null,
      companionId: unitForm.companionId ? Number(unitForm.companionId) : null,
      note: unitForm.note || null,
    };

    try {
      if (editingUnitId) {
        const updated = await updateCost.mutateAsync({ id: editingUnitId, data: payload });
        // Directly update React Query cache so UI refreshes instantly
        queryClient.setQueryData(["batch", batchId], (old: any) => {
          if (!old) return old;
          return {
            ...old,
            costs: old.costs.map((c: any) =>
              c.id === editingUnitId ? { ...c, ...updated.cost } : c
            ),
          };
        });
        queryClient.invalidateQueries({ queryKey: ["batch", batchId] });
        toast({ title: "Biaya unit diperbarui!" });
      } else {
        const created = await createCost.mutateAsync(payload);
        queryClient.setQueryData(["batch", batchId], (old: any) => {
          if (!old) return old;
          return { ...old, costs: [...(old.costs || []), created.cost] };
        });
        queryClient.invalidateQueries({ queryKey: ["batch", batchId] });
        toast({ title: "Biaya unit ditambahkan!" });
      }
      setIsAddUnitOpen(false);
      setIsEditUnitOpen(false);
      setEditingUnitId(null);
    } catch (err: any) {
      toast({ title: "Gagal menyimpan biaya unit", description: err?.response?.status === 409 ? "Unit sudah terkait item pajak lain!" : err?.message, variant: "destructive" });
    }
  };

  // ============ ADD / EDIT LAINNYA FORM ============
  const [lainnyaForm, setLainnyaForm] = useState<Record<string, any>>({});

  const openAddLainnya = (category: string) => {
    setSelectedCategory(category);
    setLainnyaForm({}); // reset full form state to avoid bleed from previous edit/category
    const defaults: Record<string, any> = {
      currency: category === "ongkir_cina" ? "RMB" : "IDR",
      exchangeRate: category === "ongkir_cina" ? String(CURRENCY_RATES.RMB) : "1",
      country: category === "ongkir_cina" ? "China" : "",
      terbayar: "0",
      isPaid: true,
      paymentStatus: "lunas",
      isFree: false,
    };
    if (category === "ongkir_cina" || category === "ongkir_indo" || category === "fee_jastip") {
      defaults.nominal = "0";
      defaults.quantity = "1";
    }
    if (category === "pajak") {
      defaults.nominal = "0";
      defaults.selectedUnitIds = []; defaults.selectedImeis = [];
      defaults.divisionMode = "rata";
      defaults.unitAmounts = {};
      defaults.pajakMaxUnits = 0;
    }
    if (category === "servis") {
      defaults.nominal = 0;
      defaults.servisType = "housing";
      defaults.servisUnitIds = []; // User picks units manually, no auto-select
    }
    if (category === "dus") {
      defaults.nominal = "0";
      // Satu unit hanya boleh masuk satu item Dus; unit yang sudah punya biaya
      // lain (pajak, fee_jastip, ...) tetap boleh dipakai untuk Dus.
      const unitsWithDus = new Set(costs.filter(c => c.category === "dus").flatMap(d => d.unitIds || []));
      defaults.dusUnitIds = unitCostsAll
        .filter(c => !unitsWithDus.has(c.id))
        .map(c => c.id);
    }
    setLainnyaForm(defaults);
    setIsAddLainnyaOpen(true);
  };

  // Sync servisUnitIds when servisType changes (in add mode)
  // Only filter out units that already have the SAME servis type — do NOT auto-select
  useEffect(() => {
    if (selectedCategory !== "servis" || editingLainnyaId) return;
    const servisTypeKey = lainnyaForm.servisType || "housing";
    const unitsWithSameServis = new Set(
      costs.filter(c =>
        c.category === "servis" &&
        (c.itemName?.toLowerCase().includes(servisTypeKey) ||
         c.itemName?.toLowerCase().replace("servis ", "").includes(servisTypeKey))
      ).flatMap(d => d.unitIds || [])
    );
    // Remove selected units that are no longer available (same servis type blocked)
    const currentSelected = new Set(lainnyaForm.servisUnitIds || []);
    const stillAvailable = Array.from(currentSelected).filter(id => !unitsWithSameServis.has(id));
    setLainnyaForm(p => ({ ...p, servisUnitIds: stillAvailable }));
  }, [lainnyaForm.servisType, costs]);

  // Safety net: when add dialog opens OR category switches to pajak, ensure form always starts clean
  useEffect(() => {
    if (isAddLainnyaOpen && selectedCategory === "pajak") {
      setLainnyaForm(p => {
        // Only reset if has leftover placeholders or custom division mode
        const hasPlaceholders = (p.selectedUnitIds || []).some((id: any) => id == null || id === -1);
        if (hasPlaceholders || p.divisionMode === "custom" || p.pajakMaxUnits > 0) {
          return {
            ...p,
            selectedUnitIds: [],
            divisionMode: "rata",
            nominal: p.nominal ?? "0",
            pajakMaxUnits: 0,
          };
        }
        return p;
      });
    }
  }, [isAddLainnyaOpen, selectedCategory]);

  const openEditLainnya = (c: CostItem) => {
    setSelectedCategory(c.category);
    const rate = Number(c.exchangeRate) || 1;
    const defaults: Record<string, any> = {
      nominal: String(c.originalAmount ?? c.amount ?? 0),
      currency: (c.currency as Currency) || "IDR",
      exchangeRate: rate === 1 ? "1" : String(rate),
      country: c.country || (c.category === "ongkir_cina" ? "China" : ""),
      terbayar: String(c.paidAmount ?? 0),
      isPaid: c.isPaid,
      paymentStatus: c.isPaid ? "lunas" : "dp",
      isFree: c.amount === 0,
      quantity: String(c.quantity ?? 1),
      selectedUnitIds: (() => {
        if (c.category !== 'pajak') {
          // fee_jastip, ongkir_cina, ongkir_indo bagi rata — selalu gunakan unitIds
          if (c.unitIds && c.unitIds.length > 0) return c.unitIds;
          return c.unitId ? [c.unitId] : [];
        }
        const ids = c.unitIds;
        if (ids && ids.length > 0) return ids;
        // Fallback: parse IMEIs from itemName and match against unitId
        const imeiRegex = /(\d{10,})/g;
        const imeis: string[] = [];
        let match;
        while ((match = imeiRegex.exec(c.itemName)) !== null) imeis.push(match[1]);
        const allUnits = (unitCostsAll || []).filter(x => x.unitImei || x.imei);
        const matchedIds = allUnits.filter(x => imeis.includes(x.unitImei || x.imei || '')).map(x => x.unitId).filter(Boolean);
        return matchedIds.length > 0 ? matchedIds : (c.unitId ? [c.unitId] : []);
      })(),
      pajakMaxUnits: c.category === "pajak" && c.unitIds ? c.unitIds.length : 0,
      divisionMode: c.category === "pajak"
        ? (c.unitAmounts && Object.keys(c.unitAmounts).length > 0 ? "custom" : "rata")
        : undefined,
      unitAmounts: (() => {
        if (c.category !== "pajak") return {};
        if (c.unitAmounts && Object.keys(c.unitAmounts).length > 0) {
          return Object.fromEntries(Object.entries(c.unitAmounts).map(([k, v]) => [k, String(v)]));
        }
        // Bagi rata: hitung per-unit dan pre-fill
        const ids = c.unitIds || [];
        const count = ids.length || 1;
        const perUnit = Math.round((c.amount || 0) / count);
        const result: Record<number, string> = {};
        ids.forEach(id => { result[id] = String(perUnit); });
        return result;
      })(),
      selectedUnitId: c.unitId ? String(c.unitId) : "",
      dusUnitIds: c.category === "dus" && c.unitIds ? c.unitIds : [],
      servisType: (() => {
        const raw = c.itemName?.replace("Servis ", "").toLowerCase() || "housing";
        if (raw.includes("suntik") && raw.includes("tag")) return "suntik";
        if (raw.includes("suntik")) return "suntik";
        if (raw.includes("tag")) return "tagon";
        if (raw.includes("housing")) return "housing";
        if (raw.includes("lcd")) return "lcd";
        return "housing";
      })(),
      servisUnitIds: c.category === "servis" && c.unitIds
        ? c.unitIds
        : (c.category === "servis" && c.unitId ? [c.unitId] : []),
    };
    setLainnyaForm(defaults);
    setEditingLainnyaId(c.id);
    setSelectedCategory(c.category);
    if (c.category === "pajak") {
      setPajakViewMode(c.unitAmounts && Object.keys(c.unitAmounts).length > 0 ? "unit" : "border");
    }
    setIsEditLainnyaOpen(true);
  };

  const handleSaveLainnya = async () => {
    const rate = selectedCategory === "ongkir_cina"
      ? parseFloat(lainnyaForm.exchangeRate) || 1
      : 1;
    const nominal = parseNumber(lainnyaForm.nominal);
    const qty = parseInt(lainnyaForm.quantity) || 1;
    const terbayar = parseNumber(lainnyaForm.terbayar);
    const isPaid = lainnyaForm.isFree || lainnyaForm.isPaid === true;

    // For pajak custom mode, derive total from unit amounts
    let effectiveNominal = nominal;
    if (selectedCategory === "pajak" && lainnyaForm.divisionMode === "custom") {
      const unitAmounts: Record<number, string> = lainnyaForm.unitAmounts || {};
      const selIds = lainnyaForm.selectedUnitIds || [];
      effectiveNominal = selIds.reduce((s, id) => s + parseNumber(unitAmounts[id] || "0"), 0);
    }

    if (!lainnyaForm.isFree && effectiveNominal <= 0) {
      toast({ title: "Nominal harus lebih dari 0!", variant: "destructive" });
      return;
    }

    // Skip terbayar validation for categories that divide per unit (nominal can change without affecting paid)
    const skipValidationCategories = ["dus", "ongkir_indo", "fee_jastip", "ongkir_cina", "pajak", "servis"];
    if (!skipValidationCategories.includes(selectedCategory) && lainnyaForm.divisionMode !== "custom" && terbayar > effectiveNominal) {
      toast({ title: "Terbayar melebihi total!", variant: "destructive" });
      return;
    }

    const amount = lainnyaForm.isFree ? 0 : effectiveNominal * rate;
    // paidAmount: for ongkir_cina, amount is per-item so multiply by qty; for others, amount is already total
    const paidAmount = isPaid ? amount * (selectedCategory === "ongkir_cina" ? qty : 1) : terbayar * rate;

    let itemName = "";
    let unitId: number | null = null;

    switch (selectedCategory) {
      case "ongkir_cina":
        itemName = `Ongkir Luar Negeri - ${lainnyaForm.country || "China"} (${lainnyaForm.currency} ${formatNumber(lainnyaForm.nominal)})`;
        break;
      case "ongkir_indo":
        itemName = "Ongkir Indo";
        break;
      case "fee_jastip":
        itemName = "Fee Jastip";
        break;
      case "pajak": {
        const selIds = lainnyaForm.selectedUnitIds || [];
        const selImeis: typeof unitImeiListBySeries[0]["units"] = [];
        selIds.forEach((id: number) => {
          const u = unitImeiListBySeries.flatMap(g => g.units).find(x => x.id === id);
          if (u) selImeis.push(u);
        });
        itemName = selImeis.map((_, idx) => `Pajak Orang ${idx + 1}`).join(", ") || "Pajak & Bea";
        unitId = selIds[0] || null;
        break;
      }
      case "servis":
        itemName = `Servis ${SERVIS_TYPES.find(s => s.id === lainnyaForm.servisType)?.label || ""}`;
        break;
      case "dus":
        itemName = `Dus HP`;
        break;
    }

    const payload: any = {
      batchId,
      category: selectedCategory,
      itemName,
      amount,
      // quantity: only ongkir_cina uses per-item qty; all other categories = 1 (amount is already total)
      quantity: selectedCategory === "ongkir_cina" ? qty : 1,
      paidAmount,
      isPaid,
      paidDate: isPaid ? new Date().toISOString().split("T")[0] : null,
      currency: lainnyaForm.currency || "IDR",
      exchangeRate: rate,
      country: selectedCategory === "ongkir_cina" ? (lainnyaForm.country || "China") : undefined,
      originalAmount: selectedCategory === "ongkir_cina" ? nominal : undefined,
      unitId,
      unitIds: selectedCategory === "dus"
        ? (lainnyaForm.dusUnitIds && lainnyaForm.dusUnitIds.length > 0 ? lainnyaForm.dusUnitIds : [])
        : (selectedCategory === "servis")
        ? (lainnyaForm.servisUnitIds || [])
        : (selectedCategory === "pajak" || selectedCategory === "fee_jastip" || selectedCategory === "ongkir_cina" || selectedCategory === "ongkir_indo")
        ? (lainnyaForm.selectedUnitIds || [])
        : undefined,
      unitAmounts: selectedCategory === "pajak" && lainnyaForm.divisionMode === "custom" && lainnyaForm.unitAmounts
        ? Object.fromEntries(Object.entries(lainnyaForm.unitAmounts).map(([k, v]) => [k, parseNumber(String(v))]))
        : undefined,
    };

    // Fee jastip hanya boleh SATU item per batch: fee dibagi rata ke semua unit,
    // jadi item kedua bikin alokasi modal per unit salah. Kalau batch ini sudah
    // punya fee, simpan ke item itu (bukan bikin baru) dan pertahankan unitIds-nya.
    const existingFee = selectedCategory === "fee_jastip" && !editingLainnyaId
      ? costs.find((c: CostItem) => c.category === "fee_jastip")
      : undefined;
    const targetId = editingLainnyaId ?? existingFee?.id;
    if (existingFee && (!payload.unitIds || payload.unitIds.length === 0) && existingFee.unitIds?.length) {
      payload.unitIds = existingFee.unitIds;
    }

    try {
      if (targetId) {
        const updated = await updateCost.mutateAsync({ id: targetId, data: payload });
        queryClient.setQueryData(["batch", batchId], (old: any) => {
          if (!old) return old;
          return { ...old, costs: old.costs.map((c: any) => c.id === targetId ? { ...c, ...updated.cost } : c) };
        });
        queryClient.invalidateQueries({ queryKey: ["batch", batchId] });
        toast({ title: "Biaya lain diperbarui!" });
      } else {
        const created = await createCost.mutateAsync(payload);
        queryClient.setQueryData(["batch", batchId], (old: any) => {
          if (!old) return old;
          return { ...old, costs: [...(old.costs || []), created.cost] };
        });
        queryClient.invalidateQueries({ queryKey: ["batch", batchId] });
        toast({ title: "Biaya lain ditambahkan!" });
      }
      setIsAddLainnyaOpen(false);
      setIsEditLainnyaOpen(false);
      setEditingLainnyaId(null);
    } catch (err: any) {
      if (err?.response?.status === 409) {
        toast({ title: "Unit sudah terkait item pajak lain!", description: "Pilih unit lain atau edit/hapus pajak yang sudah ada.", variant: "destructive" });
      } else {
        toast({ title: "Gagal menyimpan biaya lain", description: err?.message, variant: "destructive" });
      }
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Hapus item biaya ini?")) return;
    try {
      await deleteCost.mutateAsync(id);
      queryClient.setQueryData(["batch", batchId], (old: any) => {
        if (!old) return old;
        return { ...old, costs: old.costs.filter((c: any) => c.id !== id) };
      });
      queryClient.invalidateQueries({ queryKey: ["batch", batchId] });
      toast({ title: "Item biaya dihapus!" });
    } catch {
      toast({ title: "Gagal menghapus", variant: "destructive" });
    }
  };

  const handleMarkLunas = async (c: CostItem) => {
    try {
      await updateCost.mutateAsync({
        id: c.id,
        data: {
          isPaid: true,
          paidAmount: Number(c.amount) * Number(c.quantity),
          paidDate: new Date().toISOString().split("T")[0],
        },
      });
      toast({ title: " ditandai lunas!" });
    } catch {
      toast({ title: "Gagal update", variant: "destructive" });
    }
  };

  // ============ RENDER ============
  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <Tabs value={activeSubTab} onValueChange={(v) => setActiveSubTab(v as any)}>
        <TabsList className="rounded-xl border border-border bg-card p-1 h-auto w-fit">
          <TabsTrigger value="biaya" className="flex items-center gap-2 rounded-lg px-5 py-2.5 text-base font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <DollarSign className="h-4 w-4" />
            Biaya
          </TabsTrigger>
          {!isOfficer && (
            <TabsTrigger value="modal" className="flex items-center gap-2 rounded-lg px-5 py-2.5 text-base font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Smartphone className="h-4 w-4" />
              Modal Unit
            </TabsTrigger>
          )}
        </TabsList>

        {/* ============ TAB: BIAYA ============ */}
        <TabsContent value="biaya" className="space-y-6">
          {/* ============ BIAYA UNIT ============ */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h4 className="text-sm font-bold text-muted-foreground uppercase tracking-wider">
                  Biaya Unit
                </h4>
                <Badge variant="outline" className="rounded-lg px-2 py-0.5 text-[10px] font-black tracking-wider border-primary/30 text-primary bg-primary-soft">
                  {unitCount}/{batchData?.batch?.totalUnit || 0}
                </Badge>
              </div>
              <Button
                onClick={() => openAddUnit()}
                disabled={unitCount >= (batchData?.batch?.totalUnit || 0)}
                className="flex items-center gap-1.5 rounded-xl bg-primary text-white hover:bg-primary/90 transition-all"
                size="sm"
                title={unitCount >= (batchData?.batch?.totalUnit || 0) ? `Kuota penuh (${batchData?.batch?.totalUnit} unit)` : "Tambah unit"}
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Unit
              </Button>
            </div>
            {unitCosts.length === 0 ? (
              <Card className="border-border shadow-sm">
                <CardContent className="p-12 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-muted mx-auto flex items-center justify-center mb-4">
                    <Smartphone className="w-8 h-8 text-muted-foreground" />
                  </div>
                  <h3 className="text-base font-bold text-muted-foreground mb-2">
                    Belum Ada Biaya Unit
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Tambahkan harga pembelian setiap unit
                  </p>
                </CardContent>
              </Card>
            ) : (
              <Card className="border-border shadow-sm">
                <div className="overflow-auto">
                  <table className="w-full">
                    <thead className="bg-muted border-b border-border">
                      <tr>
                        {["Nama Item", "Pemilik", "Mata Uang", "Kurs", "Harga Unit", "Harga Konversi", "Terbayar", "Sisa", "Status", "Aksi"].map(h => (
                          <th key={h} className="px-3 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider whitespace-nowrap"
                           >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {unitCosts.map(c => {
                        const total = Number(c.amount) * Number(c.quantity);
                        const paid = Number(c.paidAmount || 0);
                        const remaining = total - paid;
                        const rate = Number(c.exchangeRate) || 1;
                        const isLunas = remaining <= 0;
                        return (
                          <tr key={c.id} className="hover:bg-primary-soft/20 transition-colors group">
                            <td className="px-3 py-3.5">
                              <div>
                                <p className="font-semibold text-sm text-foreground">
                                  {c.itemName} (#{unitIndexById.get(c.id)})
                                </p>
                                {(c.unitImei || c.imei) ? (
                                  <button onClick={() => setBarcodeImei(c.unitImei || c.imei || null)}
                                    className="text-xs text-primary hover:underline font-mono mt-0.5">
                                    {c.unitImei || c.imei}
                                  </button>
                                ) : (
                                  <p className="text-xs text-foreground/60 font-mono mt-0.5">Tanpa IMEI</p>
                                )}
                                {(c as any).storeSource && (
                                  <p className="text-[10px] font-bold uppercase tracking-wide text-blue-600">
                                    🏪 {(c as any).storeSource}
                                  </p>
                                )}
                                {(c as any).note && (
                                  <p className="text-[11px] text-foreground/70 italic mt-1 whitespace-pre-wrap">
                                    📝 {(c as any).note}
                                  </p>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-3.5">
                              {c.companionId ? (
                                <span className="text-[11px] font-bold uppercase px-2 py-1 rounded-lg bg-blue-500/10 text-blue-700">
                                  {companionName(c.companionId)}
                                </span>
                              ) : (
                                <span className="text-[11px] font-bold uppercase px-2 py-1 rounded-lg bg-primary-soft text-primary">
                                  {profileName}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3.5 text-center">
                              <span className="text-xs font-bold uppercase bg-muted px-2 py-1 rounded-lg text-muted-foreground">
                                {c.currency || "IDR"}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 text-right">
                              <span className="text-sm font-medium text-muted-foreground tabular">
                                {rate === 1 ? "-" : `${rate}`}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 text-right">
                              <span className="text-sm font-semibold text-foreground tabular">
                                {c.originalAmount != null && c.originalAmount !== undefined
                                  ? `${CURRENCY_SYMBOLS[(c.currency as Currency) || "IDR"]} ${formatNumber(c.originalAmount ?? c.amount ?? 0)}`
                                  : formatCurrency(Number(c.amount))}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 text-right">
                              <span className="text-sm font-bold text-primary tabular">
                                {formatCurrency(total)}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 text-right">
                              <span className="text-sm font-semibold text-success tabular">
                                {formatCurrency(paid)}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 text-right">
                              <span className="text-sm font-semibold text-destructive tabular">
                                {formatCurrency(remaining)}
                              </span>
                            </td>
                            <td className="px-3 py-3.5 text-center">
                              <span className={cn(
                                "text-[11px] font-bold px-3 py-1 rounded-full uppercase",
                                isLunas ? "bg-success-soft text-success" : remaining === total ? "bg-destructive-soft text-destructive" : "bg-warning-soft text-warning"
                              )}>
                                {isLunas ? "LUNAS" : remaining === total ? "BELUM" : "DP"}
                              </span>
                            </td>
                            <td className="px-3 py-3.5">
                              <div className="flex items-center justify-end gap-1">
                                {!isLunas && (
                                  <button onClick={() => handleMarkLunas(c)}
                                    className="p-1.5 rounded-lg text-success hover:bg-success-soft transition-colors" title="Jadikan Lunas">
                                    <Check className="w-4 h-4" />
                                  </button>
                                )}
                                <button onClick={() => openEditUnit(c)}
                                  className="p-1.5 rounded-lg text-primary hover:bg-primary-soft transition-colors">
                                  <Edit className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleDelete(c.id)}
                                  className="p-1.5 rounded-lg text-destructive hover:bg-destructive-soft transition-colors">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-primary-soft border-t-2 border-primary/20">
                      <tr>
                        <td className="px-3 py-3.5">
                          <span className="text-sm font-bold text-foreground">
                            Total ({unitCosts.length} Unit)
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-center">
                          <span className="text-xs font-bold text-muted-foreground">
                            {unitCompanionCount > 0 ? `${unitCompanionCount} companion` : "—"}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-center">
                          {unitSingleCurrency ? (
                            <span className="text-xs font-bold uppercase bg-muted px-2 py-1 rounded-lg text-muted-foreground">
                              {unitSingleCurrency}
                            </span>
                          ) : (
                            <span className="text-sm text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right">
                          <span className="text-sm font-medium text-muted-foreground tabular">
                            {unitRates.length === 1 ? (unitRates[0] === 1 ? "-" : `${unitRates[0]}`) : "—"}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-right">
                          <span className="text-sm font-semibold text-foreground tabular">
                            {unitOriginalTotal != null
                              ? `${CURRENCY_SYMBOLS[unitSingleCurrency as Currency] || "Rp"} ${formatNumber(unitOriginalTotal)}`
                              : "—"}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-right">
                          <span className="text-sm font-bold text-primary tabular">
                            {formatCurrency(unitTotalAmount)}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-right">
                          <span className="text-sm font-bold text-success tabular">
                            {formatCurrency(unitTotalPaid)}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-right">
                          <span className="text-sm font-bold text-destructive tabular">
                            {formatCurrency(unitTotalRemaining)}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-center">
                          <span className={cn(
                            "text-[11px] font-bold px-3 py-1 rounded-full uppercase",
                            unitAllLunas ? "bg-success-soft text-success" : unitAllBelum ? "bg-destructive-soft text-destructive" : "bg-warning-soft text-warning"
                          )}>
                            {unitAllLunas ? "LUNAS" : unitAllBelum ? "BELUM" : "DP"}
                          </span>
                        </td>
                        <td className="px-3 py-3.5"></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Card>
            )}
          </div>

          {/* ============ BIAYA LAINNYA ============ */}
          {!isOfficer && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-muted-foreground uppercase tracking-wider">
                  Biaya Lainnya
                </h4>
                <div className="flex items-center gap-3">
                  <Button onClick={() => openAddLainnya("ongkir_cina")}
                    className="flex items-center gap-1.5 rounded-xl bg-primary text-white hover:bg-primary/90 transition-all" size="sm">
                    <Plus className="h-3.5 w-3.5" />
                    Tambah
                  </Button>
                </div>
              </div>
              <Card className="border-border shadow-sm">
                <div className="overflow-auto">
                  <table className="w-full">
                    <thead className="bg-muted border-b border-border">
                      <tr>
                        <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-left">Kategori</th>
                        <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-left">Nama Item</th>
                        <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right">Nominal</th>
                        <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right">Terbayar</th>
                        <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right">Sisa</th>
                        <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-center">Status</th>
                        <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {costs.filter(c => c.category !== "unit").length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-10 text-center text-sm text-muted-foreground italic">
                            Belum ada data
                          </td>
                        </tr>
                      ) : (
                        costs.filter(c => c.category !== "unit").reduce((acc, item) => {
                          // Deduplicate: skip if same id already rendered
                          if (acc.find(e => e.id === item.id)) return acc;
                          acc.push(item);
                          return acc;
                        }, [] as typeof costs).map((item) => {
                          // amount × quantity only for ongkir_cina (RMB price × qty); others already have total amount
                          const total = item.category === "ongkir_cina" ? Number(item.amount) * Number(item.quantity) : Number(item.amount);
                          const paid = Number(item.paidAmount ?? 0);
                          const remaining = total - paid;
                          const isLunas = remaining <= 0;
                          const cat = categories.find(x => x.id === item.category);
                          const pajakItems = costs.filter(c => c.category === "pajak");
                          const pajakIdx = item.category === "pajak" ? pajakItems.findIndex(p => p.id === item.id) : -1;
                          return (
                              <tr key={item.id} className="hover:bg-primary-soft/20 transition-colors group">
                                <td className="px-4 py-3.5">
                                  <span className="text-[11px] font-bold uppercase bg-muted px-2.5 py-1 rounded-lg text-muted-foreground">
                                    {cat?.label ?? item.category}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5">
                                  {item.category === "pajak" ? (
                                    <button
                                      onDoubleClick={() => openEditLainnya(item)}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-600 bg-blue-600 hover:border-blue-500 hover:bg-blue-500 transition-all cursor-pointer"
                                      title="Klik 2x untuk edit">
                                      <span className="text-[11px] font-bold text-white tabular-nums">
                                        Pajak Orang {pajakIdx + 1}
                                        </span>
                                      </button>
                                  ) : (
                                    <p className="font-semibold text-sm text-foreground">{item.itemName}</p>
                                  )}
                                {item.series && <p className="text-xs text-muted-foreground mt-0.5">Seri: {item.series}</p>}
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                <span className="text-sm font-bold text-primary tabular">
                                  {item.currency && item.currency !== "IDR"
                                    ? `${CURRENCY_SYMBOLS[item.currency as Currency] || ""} ${formatNumber(item.originalAmount ?? item.amount ?? 0)}`
                                    : formatCurrency(total)}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                <span className="text-sm font-semibold text-success tabular">{formatCurrency(paid)}</span>
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                <span className="text-sm font-semibold text-destructive tabular">{formatCurrency(remaining)}</span>
                              </td>
                              <td className="px-4 py-3.5 text-center">
                                <span className={cn(
                                  "text-[11px] font-bold px-3 py-1 rounded-full uppercase",
                                  isLunas ? "bg-success-soft text-success" : remaining === total ? "bg-destructive-soft text-destructive" : "bg-warning-soft text-warning"
                                )}>
                                  {isLunas ? "LUNAS" : remaining === total ? "BELUM" : "DP"}
                                </span>
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="flex items-center justify-end gap-1">
                                  {!isLunas && (
                                    <button onClick={() => handleMarkLunas(item)}
                                      className="p-1.5 rounded-lg text-success hover:bg-success-soft transition-colors" title="Jadikan Lunas">
                                      <Check className="w-4 h-4" />
                                    </button>
                                  )}
                                  <button onClick={() => openEditLainnya(item)}
                                    className="p-1.5 rounded-lg text-primary hover:bg-primary-soft transition-colors">
                                    <Edit className="w-4 h-4" />
                                  </button>
                                  <button onClick={() => handleDelete(item.id)}
                                    className="p-1.5 rounded-lg text-destructive hover:bg-destructive-soft transition-colors">
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    <tfoot className="bg-primary-soft border-t-2 border-primary/20">
                      <tr>
                        <td colSpan={2} className="px-4 py-3.5">
                          <span className="text-sm font-bold text-foreground">Total</span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span className="text-sm font-bold text-primary tabular">
                            {formatCurrency(costs.filter(c => c.category !== "unit").reduce((s, c) => s + (c.category === "ongkir_cina" ? Number(c.amount) * Number(c.quantity) : Number(c.amount)), 0))}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span className="text-sm font-bold text-success tabular">
                            {formatCurrency(costs.filter(c => c.category !== "unit").reduce((s, c) => s + Number(c.paidAmount ?? 0), 0))}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span className="text-sm font-bold text-destructive tabular">
                            {formatCurrency(costs.filter(c => c.category !== "unit").reduce((s, c) => s + ((c.category === "ongkir_cina" ? Number(c.amount) * Number(c.quantity) : Number(c.amount)) - Number(c.paidAmount ?? 0)), 0))}
                          </span>
                        </td>
                        <td colSpan={2}></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Card>
            </div>
          )}
        </TabsContent>

        {/* ============ TAB: MODAL UNIT ============ */}
        {!isOfficer && (
          <TabsContent value="modal">
            {modalPerUnit.length === 0 ? (
              <Card className="border-border shadow-sm">
                <CardContent className="p-12 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-muted mx-auto flex items-center justify-center mb-4">
                    <Smartphone className="w-8 h-8 text-muted-foreground" />
                  </div>
                  <h3 className="text-base font-bold text-muted-foreground mb-2">
                    Belum Ada Unit
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Tambahkan biaya unit terlebih dahulu
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
              <Card className="border-border shadow-sm overflow-hidden">
                <div className="overflow-auto">
                  <table className="w-full">
                    <thead className="bg-muted border-b border-border">
                      <tr>
                        <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-left">Unit</th>
                        <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right">Total Modal</th>
                        <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right">Terbayar</th>
                        <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right">Sisa</th>
                        <th className="px-4 py-3.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider text-right">Proyeksi Keuntungan</th>
                        <th className="px-4 py-3.5 w-12"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {modalByOwner.map(group => (
                        <Fragment key={group.owner}>
                          {modalByOwner.length > 1 && (
                            <tr className="border-t border-border">
                              <td className="px-4 pt-3.5 pb-1" colSpan={6}>
                                <span className="inline-flex items-center gap-1.5 rounded-md bg-muted/60 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                  <Users className="w-3 h-3" />
                                  {group.owner}
                                  <span className="opacity-50">· {group.units.length} unit</span>
                                </span>
                              </td>
                            </tr>
                          )}
                          {group.units.map(unit => {
                        const sisa = unit.totalModal - unit.terbayar;
                        return (
                          <Fragment key={unit.costId}>
                            <tr className="hover:bg-primary-soft/10 transition-colors group cursor-pointer" onClick={() => toggleExpanded(unit.costId)}>
                              <td className="px-4 py-3.5">
                                <p className="font-semibold text-sm text-foreground">{unit.itemName}</p>
                                {unit.imei && <p className="text-xs text-foreground/60 font-mono mt-0.5">{unit.imei}</p>}
                                {unit.note && <p className="text-[11px] text-foreground/70 italic mt-1">📝 {unit.note}</p>}
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                <span className="text-sm font-bold text-primary tabular">{formatCurrency(unit.totalModal)}</span>
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                <span className="text-sm font-semibold text-success tabular">{formatCurrency(unit.terbayar)}</span>
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                <span className="text-sm font-semibold text-destructive tabular">{formatCurrency(sisa)}</span>
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                {unit.projectedPrice == null ? (
                                  <span className="text-xs text-muted-foreground">-</span>
                                ) : (
                                  <>
                                    <span className={cn("text-sm font-bold tabular", (unit.profit ?? 0) >= 0 ? "text-success" : "text-destructive")}>
                                      {formatCurrency(unit.profit ?? 0)}
                                    </span>
                                    <p className="text-[11px] text-muted-foreground mt-0.5">jual {formatCurrency(unit.projectedPrice)}</p>
                                  </>
                                )}
                              </td>
                              <td className="px-4 py-3.5">
                                <button className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted transition-colors">
                                  <ChevronDown className={cn("w-4 h-4 transition-transform duration-200", expandedUnits.has(unit.costId) ? "rotate-180" : "")} />
                                </button>
                              </td>
                            </tr>
                            {expandedUnits.has(unit.costId) && (
                              <tr key={`${unit.costId}-detail`}>
                                <td colSpan={6} className="px-6 py-5 bg-muted/20">
                                  <div className="space-y-4">
                                    {/* Biaya Unit */}
                                    <div className="rounded-xl border border-border bg-white overflow-hidden">
                                      <div className="px-4 py-3 bg-primary/5 border-b border-border">
                                        <h5 className="text-xs font-bold text-primary uppercase tracking-wider">
                                          Biaya Unit
                                        </h5>
                                      </div>
                                      <div className="p-4">
                                        <div className="flex items-center justify-between">
                                          <div>
                                            <p className="font-semibold text-sm text-foreground">{unit.breakdown.unit.name}</p>
                                            {unit.breakdown.unit.imei && <p className="text-xs text-foreground/60 font-mono mt-0.5">IMEI: {unit.breakdown.unit.imei}</p>}
                                            {unit.breakdown.unit.note && <p className="text-[11px] text-foreground/70 italic mt-1">📝 {unit.breakdown.unit.note}</p>}
                                            {unit.breakdown.unit.currency && unit.breakdown.unit.currency !== "IDR" && (
                                              <p className="text-xs text-muted-foreground mt-0.5">{unit.breakdown.unit.currency} {formatNumber(unit.breakdown.unit.originalAmount ?? 0)} @ kurs {unit.breakdown.unit.exchangeRate}</p>
                                            )}
                                          </div>
                                          <div className="text-right">
                                            <p className="text-sm font-bold text-primary tabular">{formatCurrency(unit.breakdown.unit.amount)}</p>
                                            <p className="text-xs text-success mt-1">{unit.breakdown.unit.paid >= unit.breakdown.unit.amount ? "Lunas" : "Sisa " + formatCurrency(unit.breakdown.unit.amount - unit.breakdown.unit.paid)}</p>
                                          </div>
                                        </div>
                                      </div>
                                    </div>

                                    {/* Biaya Lainnya */}
                                    <div className="rounded-xl border border-border bg-white overflow-hidden">
                                      <div className="px-4 py-3 bg-muted border-b border-border">
                                        <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                                          Biaya Lainnya
                                        </h5>
                                      </div>
                                      <div className="divide-y divide-border">
                                        {[
                                          { label: "Ongkir Luar Negeri", amount: unit.perUnitOngkirCina, paid: unit.breakdown.ongkirCina.paid, icon: Truck },
                                          { label: "Ongkir Indo", amount: unit.perUnitOngkirIndo, paid: unit.breakdown.ongkirIndo.paid, icon: Truck },
                                          { label: "Fee Jastip", amount: unit.perUnitFeeJastip, paid: unit.breakdown.feeJastip.paid, icon: DollarSign },
                                        ].filter(i => i.amount > 0).map(item => {
                                          const s = item.amount - item.paid;
                                          return (
                                            <div key={item.label} className="flex items-center justify-between px-4 py-3">
                                              <div className="flex items-center gap-2">
                                                <item.icon className="w-3.5 h-3.5 text-muted-foreground" />
                                                <span className="text-sm font-medium text-foreground">{item.label}</span>
                                              </div>
                                              <div className="text-right">
                                                <p className="text-sm font-semibold text-foreground tabular">{formatCurrency(item.amount)}</p>
                                                <p className="text-[11px]" style={{ color: s <= 0 ? 'var(--success)' : 'var(--warning)' }}>{s <= 0 ? "Lunas" : "Sisa " + formatCurrency(s)}</p>
                                              </div>
                                            </div>
                                          );
                                        })}

                                        {unit.breakdown.pajak.map((p, i) => {
                                          const s = p.amount - p.paid;
                                          return (
                                            <div key={`pajak-${i}`} className="flex items-center justify-between px-4 py-3">
                                              <div className="flex items-center gap-2">
                                                <Receipt className="w-3.5 h-3.5 text-muted-foreground" />
                                                <span className="text-sm font-medium text-foreground">{p.name}</span>
                                              </div>
                                              <div className="text-right">
                                                <p className="text-sm font-semibold text-foreground tabular">{formatCurrency(p.amount)}</p>
                                                <p className="text-[11px]" style={{ color: s <= 0 ? 'var(--success)' : 'var(--warning)' }}>{s <= 0 ? "Lunas" : "Sisa " + formatCurrency(s)}</p>
                                              </div>
                                            </div>
                                          );
                                        })}

                                        {unit.breakdown.servis.map((s, i) => {
                                          const remaining = s.amount - s.paid;
                                          return (
                                            <div key={`servis-${i}`} className="flex items-center justify-between px-4 py-3">
                                              <div className="flex items-center gap-2">
                                                <Wrench className="w-3.5 h-3.5 text-muted-foreground" />
                                                <span className="text-sm font-medium text-foreground">{s.name}</span>
                                              </div>
                                              <div className="text-right">
                                                <p className="text-sm font-semibold text-foreground tabular">{formatCurrency(s.amount)}</p>
                                                <p className="text-[11px]" style={{ color: remaining <= 0 ? 'var(--success)' : 'var(--warning)' }}>{remaining <= 0 ? "Lunas" : "Sisa " + formatCurrency(remaining)}</p>
                                              </div>
                                            </div>
                                          );
                                        })}

                                        {unit.breakdown.dus.map((d, i) => {
                                          const remaining = d.amount - d.paid;
                                          return (
                                            <div key={`dus-${i}`} className="flex items-center justify-between px-4 py-3">
                                              <div className="flex items-center gap-2">
                                                <Package className="w-3.5 h-3.5 text-muted-foreground" />
                                                <span className="text-sm font-medium text-foreground">{d.name}</span>
                                              </div>
                                              <div className="text-right">
                                                <p className="text-sm font-semibold text-foreground tabular">{formatCurrency(d.amount)}</p>
                                                <p className="text-[11px]" style={{ color: remaining <= 0 ? 'var(--success)' : 'var(--warning)' }}>{remaining <= 0 ? "Lunas" : "Sisa " + formatCurrency(remaining)}</p>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                          {modalByOwner.length > 1 && (
                            <tr className="border-t border-border/60">
                              <td className="px-4 py-2">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                  Subtotal
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <span className="text-xs font-bold text-primary tabular">
                                  {formatCurrency(group.units.reduce((s, u) => s + u.totalModal, 0))}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <span className="text-xs font-bold text-success tabular">
                                  {formatCurrency(group.units.reduce((s, u) => s + u.terbayar, 0))}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <span className="text-xs font-bold text-destructive tabular">
                                  {formatCurrency(group.units.reduce((s, u) => s + (u.totalModal - u.terbayar), 0))}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <span className="text-xs font-bold text-success tabular">
                                  {formatCurrency(group.units.reduce((s, u) => s + (u.profit ?? 0), 0))}
                                </span>
                              </td>
                              <td></td>
                            </tr>
                          )}
                        </Fragment>
                      ))}
                    </tbody>
                    <tfoot className="bg-primary-soft border-t-2 border-primary/20">
                      <tr>
                        <td className="px-4 py-3.5">
                          <span className="text-sm font-bold text-foreground">
                            {modalByOwner.length > 1 ? "Total Keseluruhan" : "Total"} ({modalPerUnit.length} Unit)
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span className="text-sm font-bold text-primary tabular">
                            {formatCurrency(modalPerUnit.reduce((s, u) => s + u.totalModal, 0))}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span className="text-sm font-bold text-success tabular">
                            {formatCurrency(modalPerUnit.reduce((s, u) => s + u.terbayar, 0))}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span className="text-sm font-bold text-destructive tabular">
                            {formatCurrency(modalPerUnit.reduce((s, u) => s + (u.totalModal - u.terbayar), 0))}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span className="text-sm font-bold text-success tabular">
                            {formatCurrency(modalPerUnit.reduce((s, u) => s + (u.profit ?? 0), 0))}
                          </span>
                        </td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Card>
              <Card className="border-border shadow-sm xl:sticky xl:top-4">
                <CardContent className="p-4">
                  <HargaJualPanel modelIds={modelIdsInBatch} />
                </CardContent>
              </Card>
              </div>
            )}
          </TabsContent>
        )}
      </Tabs>


      {/* ============ DIALOGS ============ */}

      {/* Barcode Popup */}
      <Dialog open={!!barcodeImei} onOpenChange={(o) => !o && setBarcodeImei(null)}>
        <DialogContent className="rounded-[2rem] p-8 max-w-sm text-center border-none shadow-2xl bg-white">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">IMEI Barcode</DialogTitle>
          </DialogHeader>
          {barcodeImei && (
            <div className="py-6">
              <div className="bg-white rounded-2xl border-2 border-border p-6 inline-block">
                <Barcode className="w-48 h-24 text-foreground" />
                <p className="text-center font-bold font-mono text-lg mt-2">{barcodeImei}</p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Add / Edit Unit Dialog */}
      <Dialog open={isAddUnitOpen || isEditUnitOpen} onOpenChange={(o) => { if (!o) { setIsAddUnitOpen(false); setIsEditUnitOpen(false); setEditingUnitId(null); } }}>
        <DialogContent className="rounded-[2rem] p-0 max-w-lg overflow-hidden border-none shadow-2xl bg-white max-h-[90vh] flex flex-col">
          <div className="bg-primary px-8 py-6 text-white relative shrink-0">
            <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-bl-[80px]" />
            <DialogHeader>
              <DialogTitle className="text-base font-extrabold text-white uppercase tracking-tight">
                {editingUnitId ? "Edit Biaya Unit" : "Tambah Biaya Unit"}
              </DialogTitle>
              <DialogDescription className="text-primary-foreground/70 font-medium text-sm mt-1">
                Masukkan harga pembelian unit
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="p-8 space-y-5 overflow-y-auto flex-1">
            {/* Item Name — searchable dropdown */}
            <div className="space-y-2">
              <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                Item / Spesifikasi
              </Label>
              <Popover open={modelPopoverOpen} onOpenChange={setModelPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    className={cn(
                      "w-full justify-between h-12 px-3 rounded-xl border-border font-medium text-sm text-left truncate",
                      !unitForm.itemName && "text-muted-foreground"
                    )}
                    onClick={() => setModelPopoverOpen(v => !v)}
                  >
                    {unitForm.itemName || "Ketik atau pilih model iPhone..."}
                    <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[440px] p-0 rounded-xl border shadow-2xl" align="start">
                  <div className="p-2 border-b border-border">
                    <Input
                      autoFocus
                      placeholder="Cari model, contoh: iPhone 13 Basic 128Gb Starlight..."
                      className="h-9 border-border rounded-lg text-sm"
                      value={modelSearch}
                      onChange={e => setModelSearch(e.target.value)}
                    />
                  </div>
                  <div className="max-h-[280px] overflow-y-auto">
                    {filteredVariants.length === 0 ? (
                      <div className="py-8 text-center text-sm text-muted-foreground">
                        Model tidak ditemukan.
                      </div>
                    ) : (
                      <div className="p-1">
                        {filteredVariants.map(variant => {
                          const isSelected = unitForm.iphoneId === String(variant.id);
                          return (
                            <button
                              key={variant.id}
                              onClick={() => {
                                setUnitForm(p => ({ ...p, itemName: variant.fullName, iphoneId: String(variant.id), color: variant.color || "" }));
                                setModelPopoverOpen(false);
                                setModelSearch("");
                              }}
                              className={cn(
                                "w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-left text-sm transition-colors",
                                isSelected ? "bg-primary-soft text-primary" : "hover:bg-muted"
                              )}
                            >
                              <Smartphone className="w-4 h-4 shrink-0 opacity-50" />
                              <span className="font-medium flex-1">{variant.fullName}</span>
                              {isSelected && <Check className="w-4 h-4 shrink-0 text-primary" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
              {/* Free-text override — only show if no item name yet */}
              {!unitForm.itemName && (
                <Input
                  placeholder="Atau ketik manual nama item..."
                  className="h-10 border-border rounded-lg font-medium text-sm mt-1"
                  value={unitForm.itemName}
                  onChange={e => setUnitForm(p => ({ ...p, itemName: e.target.value }))}
                />
              )}
            </div>

            {/* Pemilik unit: jastiper sendiri atau kawannya */}
            <div className="space-y-2">
              <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                Pemilik Unit
              </Label>
              <Popover
                open={ownerPopoverOpen}
                onOpenChange={(v) => { setOwnerPopoverOpen(v); if (v) setOwnerSearch(""); }}
              >
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    className={cn(
                      "w-full justify-between h-12 px-3 rounded-xl border-border font-medium text-sm text-left truncate",
                      !unitForm.companionId && "text-muted-foreground",
                    )}
                  >
                    <span className="truncate">
                      {unitForm.companionId
                        ? companionName(Number(unitForm.companionId))
                        : `${profileName} (Jastiper)`}
                    </span>
                    <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[440px] p-0 rounded-xl border shadow-2xl" align="start">
                  <div className="p-2 border-b border-border">
                    <Input
                      autoFocus
                      placeholder="Cari atau ketik nama kawan..."
                      className="h-9 border-border rounded-lg text-sm"
                      value={ownerSearch}
                      onChange={e => setOwnerSearch(e.target.value)}
                    />
                  </div>
                  <div className="max-h-[280px] overflow-y-auto p-1">
                    <button
                      type="button"
                      onClick={() => selectOwner(null)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted/50 transition-colors text-left"
                    >
                      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                        <span className="text-[10px] font-black text-primary uppercase">{profileName.charAt(0)}</span>
                      </div>
                      <span className="text-sm font-bold text-foreground truncate">{profileName} (Jastiper)</span>
                      <Check className={cn("ml-auto h-4 w-4 shrink-0 text-primary", unitForm.companionId ? "opacity-0" : "opacity-100")} />
                    </button>
                    {filteredOwnerOptions.map(c => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => selectOwner(c.id)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted/50 transition-colors text-left"
                      >
                        <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                          <span className="text-[10px] font-black text-blue-700 uppercase">{c.name.charAt(0)}</span>
                        </div>
                        <span className="text-sm font-bold text-foreground truncate">{c.name}</span>
                        <Check className={cn("ml-auto h-4 w-4 shrink-0 text-primary", unitForm.companionId === String(c.id) ? "opacity-100" : "opacity-0")} />
                      </button>
                    ))}
                    {canCreateOwner && (
                      <button
                        type="button"
                        onClick={createOwner}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-primary-soft transition-colors text-left"
                      >
                        <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shrink-0">
                          <Plus className="w-4 h-4 text-white" />
                        </div>
                        <span className="text-sm font-semibold text-foreground truncate">
                          Tambah "{ownerSearch.trim()}" sebagai kawan
                        </span>
                      </button>
                    )}
                    {filteredOwnerOptions.length === 0 && !canCreateOwner && (
                      <div className="py-8 text-center text-sm text-muted-foreground">
                        Kawan tidak ditemukan.
                      </div>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* Currency + Kurs + Harga */}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                  Mata Uang
                </Label>
                <Select value={unitForm.currency} onValueChange={v => setUnitForm(p => ({ ...p, currency: v as Currency }))}>
                  <SelectTrigger className="h-12 rounded-xl border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {CURRENCIES.map(c => <SelectItem key={c} value={c} className="font-medium">{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                  Kurs {unitForm.currency === "IDR" ? "(auto)" : "(1 = IDR)"}
                </Label>
                <Input
                  type="number"
                  placeholder="1600"
                  className="h-12 border-border rounded-xl font-medium"
                  value={unitForm.exchangeRate}
                  onChange={e => setUnitForm(p => ({ ...p, exchangeRate: e.target.value }))}
                  disabled={unitForm.currency === "IDR"}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                  Harga ({CURRENCY_SYMBOLS[unitForm.currency]})
                </Label>
                <Input
                  type="text"
                  placeholder="0"
                  className="h-12 border-border rounded-xl font-medium"
                  value={formatNumber(unitForm.hargaSatuan)}
                  onChange={e => setUnitForm(p => ({ ...p, hargaSatuan: String(parseNumber(e.target.value)) }))}
                />
              </div>
            </div>

            {/* Qty + Status */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                  Quantity
                </Label>
                <Input
                  type="number"
                  min="1"
                  className="h-12 border-border rounded-xl font-medium"
                  value={unitForm.quantity}
                  onChange={e => setUnitForm(p => ({ ...p, quantity: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                  Status Bayar
                </Label>
                <div className="flex bg-muted p-1 rounded-xl h-12 items-center">
                  {(["lunas", "dp"] as const).map(s => (
                    <button key={s} onClick={() => setUnitForm(p => ({ ...p, paymentStatus: s }))}
                      className={cn("flex-1 h-full rounded-lg text-sm font-semibold uppercase transition-all", unitForm.paymentStatus === s
                        ? s === "lunas" ? "bg-primary text-white shadow" : "bg-blue-600 text-white shadow"
                        : "text-muted-foreground hover:text-foreground")}>
                      {s === "lunas" ? "Lunas" : "DP"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Tempat Beli - only show if batch has procurement method with store info */}
            {(() => {
              const batch = batchData?.batch;
              // store_name holds "AIHUISHOU (Online) & DASHATOU (Offline)".
              // Fallback ke procurement_method hanya untuk batch lama yang kolomnya masih berisi nama store.
              const storeRaw = (batch as any)?.storeName || "";
              const methodRaw = batch?.procurementMethod || "";
              const combined = storeRaw || (/\((Online|Offline)\)/i.test(methodRaw) ? methodRaw : "");
              // Parse stores from "AIHUISHOU (Online) & DASHATOU (Offline)" -> ["AIHUISHOU", "DASHATOU"]
              const stores = combined
                .split(/&/)
                .map((s: string) => s.replace(/\([^)]*\)/g, "").trim())
                .filter((s: string) => s.length > 0);
              if (stores.length === 0) return null;
              return (
                <div className="space-y-2">
                  <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                    Tempat Beli
                  </Label>
                  <div className="flex flex-wrap gap-1 bg-muted p-1 rounded-xl items-center">
                    {stores.map((store: string, storeIdx: number) => (
                      <button
                        key={`${store}-${storeIdx}`}
                        type="button"
                        onClick={() => setUnitForm(p => ({ ...p, storeSource: store }))}
                        className={cn(
                          "flex-1 min-w-[110px] h-10 rounded-lg px-3 text-xs font-semibold uppercase transition-all truncate",
                          unitForm.storeSource === store
                            ? "bg-primary text-white shadow"
                            : "text-muted-foreground hover:text-foreground hover:bg-white/50"
                        )}
                      >
                        {store}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Terbayar */}
            {unitForm.paymentStatus === "dp" && (
              <div className="space-y-2 animate-in fade-in duration-200">
                <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                  Terbayar (Rp)
                </Label>
                <Input
                  type="text"
                  placeholder="0"
                  className="h-12 border-border rounded-xl font-medium"
                  value={formatNumber(unitForm.terbayar)}
                  onChange={e => setUnitForm(p => ({ ...p, terbayar: String(parseNumber(e.target.value)) }))}
                />
              </div>
            )}

            {/* IMEI */}
            <div className="space-y-2">
              <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                IMEI
              </Label>
              <Input
                placeholder="123456789012345"
                className="h-12 border-border rounded-xl font-medium font-mono text-sm"
                value={unitForm.imei}
                onChange={e => setUnitForm(p => ({ ...p, imei: e.target.value }))}
              />
            </div>

            {/* Catatan */}
            <div className="space-y-2">
              <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                Catatan
              </Label>
              <Textarea
                placeholder="Contoh: tidak perlu ganti housing"
                className="border-border rounded-xl font-medium text-sm min-h-[80px]"
                value={unitForm.note}
                onChange={e => setUnitForm(p => ({ ...p, note: e.target.value }))}
              />
            </div>

            {/* Total Estimasi */}
            <div className="rounded-2xl bg-muted p-4 border border-border">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-foreground/60 tracking-wider">
                  Total Estimasi
                </span>
                <span className="text-xl font-extrabold text-primary tabular">
                  {formatCurrency(
                    (unitForm.currency === "IDR"
                      ? parseNumber(unitForm.hargaSatuan)
                      : parseNumber(unitForm.hargaSatuan) * (parseFloat(unitForm.exchangeRate) || 1)
                    ) * (parseInt(unitForm.quantity) || 1)
                  )}
                </span>
              </div>
            </div>
          </div>
          <div className="p-8 pt-0 shrink-0">
            <Button
              onClick={handleSaveUnit}
              className="w-full h-14 rounded-[2rem] font-semibold text-base bg-primary hover:bg-primary/90 shadow-xl"
              disabled={createCost.isPending || updateCost.isPending}>
              {(createCost.isPending || updateCost.isPending) ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5 mr-2" />}
              {editingUnitId ? "Simpan Perubahan" : "Tambah Unit"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Biaya Lainnya Dialog */}
      <Dialog open={isAddLainnyaOpen || isEditLainnyaOpen} onOpenChange={(o) => { if (!o) { setIsAddLainnyaOpen(false); setIsEditLainnyaOpen(false); setEditingLainnyaId(null); setSelectedCategory("ongkir_cina"); setPajakViewMode("border"); } }}>
        <DialogContent className="rounded-[2rem] p-0 max-w-lg overflow-hidden border-none shadow-2xl bg-white max-h-[90vh] flex flex-col">
          <div className="bg-primary px-8 py-6 text-white relative shrink-0">
            <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-bl-[80px]" />
            <DialogHeader>
              <DialogTitle className="text-base font-extrabold text-white uppercase tracking-tight">
                {editingLainnyaId ? "Edit Biaya Lainnya" : "Tambah Biaya Lainnya"}
              </DialogTitle>
              <DialogDescription className="text-primary-foreground/70 font-medium text-sm mt-1">
                {editingLainnyaId
                  ? (categories.find(c => c.id === selectedCategory)?.desc || "")
                  : (categories.find(c => c.id === selectedCategory)?.desc || "")}
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="p-8 space-y-5 overflow-y-auto flex-1">
            {/* Category Selector (only on add) */}
            {!editingLainnyaId && (
              <div className="space-y-2">
                <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                  Kategori
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  {categories.map(cat => {
                    const Icon = cat.icon;
                    return (
                      <button key={cat.id} onClick={() => { setSelectedCategory(cat.id); setEditingLainnyaId(null); openAddLainnya(cat.id); }}
                        className={cn("flex items-center gap-2 p-3 rounded-xl border-2 transition-all text-left",
                          selectedCategory === cat.id ? "border-primary bg-primary-soft text-primary" : "border-border bg-white text-muted-foreground hover:border-primary/30")}>
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="text-sm font-semibold">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Category-specific fields */}
            {selectedCategory === "ongkir_cina" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                      Negara
                    </Label>
                    <Select value={lainnyaForm.country || "China"}
                      onValueChange={v => {
                        const target = ONGKIR_COUNTRIES.find(c => c.country === v);
                        setLainnyaForm(p => ({
                          ...p,
                          country: v,
                          ...(target ? { currency: target.currency, exchangeRate: String(CURRENCY_RATES[target.currency]) } : {}),
                        }));
                      }}>
                      <SelectTrigger className="h-12 rounded-xl border-border">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl max-h-64">
                        {ONGKIR_COUNTRIES.map(c => (
                          <SelectItem key={c.country} value={c.country} className="font-medium py-2.5">{c.country}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                      Mata Uang
                    </Label>
                    <Select value={lainnyaForm.currency || "RMB"}
                      onValueChange={v => setLainnyaForm(p => ({
                        ...p,
                        currency: v,
                        exchangeRate: String(CURRENCY_RATES[v as Currency] ?? p.exchangeRate),
                      }))}>
                      <SelectTrigger className="h-12 rounded-xl border-border">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl max-h-64">
                        {CURRENCIES.map(c => (
                          <SelectItem key={c} value={c} className="font-medium py-2.5">
                            {c} — {CURRENCY_SYMBOLS[c]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                      Nominal ({lainnyaForm.currency || "RMB"})
                    </Label>
                    <Input type="text" placeholder="0"
                      className="h-12 border-border rounded-xl font-medium"
                      value={formatNumber(lainnyaForm.nominal)}
                      onChange={e => setLainnyaForm(p => ({ ...p, nominal: parseNumber(e.target.value) }))} />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                      Kurs (1 {lainnyaForm.currency || "RMB"} = IDR)
                    </Label>
                    <Input type="number" placeholder="2250"
                      className="h-12 border-border rounded-xl font-medium"
                      value={lainnyaForm.exchangeRate}
                      onChange={e => setLainnyaForm(p => ({ ...p, exchangeRate: e.target.value }))} />
                  </div>
                </div>
                <div className="rounded-2xl bg-muted p-4">
                  <p className="text-xs text-foreground/60 uppercase tracking-wide mb-1">Konversi</p>
                  <p className="text-lg font-bold text-primary tabular">{formatCurrency(parseNumber(lainnyaForm.nominal) * (parseFloat(lainnyaForm.exchangeRate) || 1))}</p>
                  <p className="text-[11px] text-foreground/50 mt-1">Kurs di atas adalah kurs referensi — sesuaikan dengan kurs harian.</p>
                </div>
              </div>
            )}

            {selectedCategory === "ongkir_indo" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                    Nominal (IDR)
                  </Label>
                  <Input type="text" placeholder="0"
                    className="h-12 border-border rounded-xl font-medium"
                    value={formatNumber(lainnyaForm.nominal)}
                    onChange={e => setLainnyaForm(p => ({ ...p, nominal: parseNumber(e.target.value) }))} />
                </div>
                <div className="rounded-2xl bg-muted p-4 flex items-center justify-between">
                  <span className="text-xs text-foreground/60 uppercase tracking-wide">
                    Per Unit ({unitCount} unit)
                  </span>
                  <span className="text-lg font-bold text-primary tabular">
                    {unitCount > 0 ? formatCurrency(parseNumber(lainnyaForm.nominal) / unitCount) : "-"}
                  </span>
                </div>
              </div>
            )}

            {selectedCategory === "fee_jastip" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                    Nominal Total (IDR)
                  </Label>
                  <Input type="text" placeholder="0"
                    className="h-12 border-border rounded-xl font-medium"
                    value={formatNumber(lainnyaForm.nominal)}
                    onChange={e => setLainnyaForm(p => ({ ...p, nominal: parseNumber(e.target.value) }))} />
                </div>
                <div className="rounded-2xl bg-muted p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-foreground/60 uppercase tracking-wide">
                      Unit: {unitCount} | Bagi Rata
                    </span>
                  </div>
                  <p className="text-lg font-bold text-primary tabular">
                    {unitCount > 0 ? formatCurrency(parseNumber(lainnyaForm.nominal) / unitCount) + " / unit" : "-"}
                  </p>
                </div>
              </div>
            )}

            {selectedCategory === "pajak" && (() => {
              const allUnits = unitImeiListBySeries.flatMap(g => g.units);
              const isEditMode = !!editingLainnyaId;
              const selectedIds = new Set(lainnyaForm.selectedUnitIds || []);
              const selectedUnits = allUnits.filter(u => selectedIds.has(u.id));
              const nominal = parseNumber(lainnyaForm.nominal);
              const unitAmounts: Record<number, string> = lainnyaForm.unitAmounts || {};
              const pajakMaxUnits = lainnyaForm.pajakMaxUnits || 0;
              const selectedCount = selectedUnits.length;

              // Full step-by-step flow — works for both add and edit modes
              const coveredIds = new Set(
                costs.filter(c => c.category === "pajak" && c.id !== editingLainnyaId)
                  .flatMap(c => {
                    if (c.unitIds && c.unitIds.length > 0) return c.unitIds;
                    const first = allUnits.find(u => u.id === c.unitId);
                    if (!first) return [];
                    const series = first.series;
                    return allUnits.filter(u => u.series === series).map(u => u.id);
                  })
              );
              const availableCount = allUnits.filter(u => !coveredIds.has(u.id)).length;
              const divisionMode = lainnyaForm.divisionMode || "rata";
              const nominalLocked = divisionMode === "custom";
              const computedTotal = selectedUnits.reduce((s, u) => s + parseNumber(unitAmounts[u.id] || "0"), 0);
              const shownNominal = nominalLocked ? computedTotal : nominal;
              const unitLabel = (u: typeof allUnits[0]) => {
                const model = u.model || "";
                const color = u.color || "";
                if (!color) return model;
                // Model dari master sudah mengandung warna (mis. "iPhone 13 Basic 256Gb Starlight")
                if (model.toLowerCase().includes(color.toLowerCase())) return model;
                return `${model} - ${color}`;
              };

              return (
                <div className="space-y-5">
                  {/* Step 1: Unit count selector */}
                  {(availableCount > 0 || isEditMode) && (
                    <div className="space-y-2">
                      <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                        Pajak untuk berapa unit?
                      </Label>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setLainnyaForm(p => ({ ...p, selectedUnitIds: [], pajakMaxUnits: 1 }))}
                          className={cn(
                            "flex flex-col items-center gap-1 p-4 rounded-xl border-2 transition-all",
                            pajakMaxUnits === 1
                              ? "border-primary bg-primary-soft text-primary"
                              : "border-border bg-white text-foreground/60 hover:border-primary/40"
                          )}>
                          <span className="text-2xl font-extrabold">1</span>
                          <span className="text-xs font-medium">Unit</span>
                        </button>
                        <button
                          type="button"
                          disabled={availableCount < 2}
                          onClick={() => setLainnyaForm(p => ({ ...p, selectedUnitIds: [], pajakMaxUnits: 2 }))}
                          className={cn(
                            "flex flex-col items-center gap-1 p-4 rounded-xl border-2 transition-all",
                            pajakMaxUnits === 2
                              ? "border-primary bg-primary-soft text-primary"
                              : "border-border bg-white text-foreground/60 hover:border-primary/40",
                            availableCount < 2 && "opacity-40 cursor-not-allowed"
                          )}>
                          <span className="text-2xl font-extrabold">2</span>
                          <span className="text-xs font-medium">Unit</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* No units available */}
                  {availableCount === 0 && (
                    <div className="rounded-2xl bg-warning/10 border border-warning/30 p-4 text-center">
                      <p className="text-sm font-semibold text-warning">Semua unit sudah terkait pajak lain</p>
                      <p className="text-xs text-foreground/60 mt-1">Edit pajak yang ada atau hapus dulu untuk menambah baru.</p>
                    </div>
                  )}

                  {/* Unit selection list */}
                  {pajakMaxUnits > 0 && (
                    <div className="space-y-2">
                      <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                        Pilih Unit ({selectedCount} unit)
                      </Label>
                      <div className="rounded-xl border border-border bg-white max-h-48 overflow-y-auto">
                        {unitImeiListBySeries.map(group => {
                          const hasAvailable = group.units.some(u => !coveredIds.has(u.id));
                          if (!hasAvailable && !group.units.some(u => selectedIds.has(u.id))) return null;
                          return (
                            <div key={group.series}>
                              <div className="px-4 py-2 bg-muted border-b border-border">
                                <span className="text-[11px] font-bold text-foreground/60 uppercase tracking-wide">
                                  {group.series}
                                </span>
                              </div>
                              {group.units.map(u => {
                                const isCovered = coveredIds.has(u.id);
                                const isSelected = selectedIds.has(u.id);
                                return (
                                  <label key={u.id} className={cn(
                                    "flex items-center gap-3 px-4 py-3 hover:bg-primary-soft/20 cursor-pointer border-b border-border last:border-b-0 transition-colors",
                                    isCovered && !isSelected && "opacity-40 cursor-not-allowed"
                                  )}>
                                    <input
                                      type="checkbox"
                                      className="w-5 h-5 rounded border-border text-primary accent-primary"
                                      checked={isSelected}
                                      disabled={!isSelected && (isCovered || (pajakMaxUnits > 0 && selectedCount >= pajakMaxUnits))}
                                      onChange={(e) => {
                                        const newIds = new Set(selectedIds);
                                        if (e.target.checked) {
                                          if (pajakMaxUnits > 0 && selectedCount >= pajakMaxUnits) return;
                                          newIds.add(u.id);
                                        } else {
                                          newIds.delete(u.id);
                                        }
                                        setLainnyaForm(p => ({ ...p, selectedUnitIds: Array.from(newIds) }));
                                      }}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm font-semibold text-foreground truncate">
                                        {unitLabel(u)}{u.imei ? ` (${u.imei})` : ""} #{u.unitIndex}
                                      </p>
                                      {isCovered && !isSelected && <span className="text-[11px] text-foreground/50">Sudah terkait pajak lain</span>}
                                    </div>
                                  </label>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Nominal */}
                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                      Nominal Total (IDR)
                    </Label>
                    <Input type="text" placeholder="0"
                      readOnly={nominalLocked}
                      className={cn(
                        "h-12 border-border rounded-xl font-semibold",
                        nominalLocked && "bg-muted text-foreground/70 cursor-not-allowed"
                      )}
                      value={formatNumber(shownNominal)}
                      onChange={e => setLainnyaForm(p => ({ ...p, nominal: parseNumber(e.target.value) }))} />
                    {nominalLocked && (
                      <p className="text-[11px] text-foreground/60">
                        Terkunci — dihitung otomatis dari total input per unit.
                      </p>
                    )}
                  </div>

                  {/* Division mode toggle */}
                  {selectedCount > 0 && (
                    <div className="space-y-2">
                      <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                        Pembagian
                      </Label>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setLainnyaForm(p => {
                            const ua = p.unitAmounts || {};
                            const ids = p.selectedUnitIds || [];
                            const t = ids.reduce((s, id) => s + parseNumber(ua[id] || "0"), 0);
                            return { ...p, divisionMode: "rata", nominal: t > 0 ? t : p.nominal };
                          })}
                          className={cn(
                            "flex items-center justify-center gap-2 h-11 rounded-xl border-2 font-bold text-xs transition-all",
                            divisionMode === "rata"
                              ? "border-blue-700 bg-blue-700 text-white"
                              : "border-border bg-white text-foreground/60 hover:border-blue-400"
                          )}>
                          <Receipt className="w-3.5 h-3.5" />
                          BAGI RATA
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const perUnit = nominal / selectedCount;
                            const existingAmounts: Record<number, string> = lainnyaForm.unitAmounts || {};
                            const newAmounts: Record<number, string> = { ...existingAmounts };
                            selectedIds.forEach((id: number) => {
                              if (!newAmounts[id]) {
                                newAmounts[id] = String(Math.round(perUnit));
                              }
                            });
                            setLainnyaForm(p => ({ ...p, divisionMode: "custom", unitAmounts: newAmounts }));
                          }}
                          className={cn(
                            "flex items-center justify-center gap-2 h-11 rounded-xl border-2 font-bold text-xs transition-all",
                            divisionMode === "custom"
                              ? "border-blue-700 bg-blue-700 text-white"
                              : "border-border bg-white text-foreground/60 hover:border-blue-400"
                          )}>
                          <Edit className="w-3.5 h-3.5" />
                          PER UNIT
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Input Per Unit — only when PER UNIT mode */}
                  {selectedCount > 0 && divisionMode === "custom" && (
                    <div className="space-y-3">
                      <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                        Input Per Unit
                      </Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {selectedUnits.map(u => {
                          return (
                            <div key={u.id} className="rounded-xl border border-border px-3 py-2 space-y-1.5">
                              <p className="text-[11px] font-semibold text-foreground/80 truncate" title={`${unitLabel(u)}${u.imei ? ` (${u.imei})` : ""} #${u.unitIndex}`}>
                                {unitLabel(u)} #{u.unitIndex}
                              </p>
                              <div className="flex items-center gap-2">
                                <Input type="text" placeholder="0"
                                  className="h-9 border-border rounded-lg font-semibold text-right text-sm flex-1"
                                  value={formatNumber(unitAmounts[u.id] || "0")}
                                  onChange={e => {
                                    const newAmounts = { ...unitAmounts, [u.id]: parseNumber(e.target.value) };
                                    setLainnyaForm(p => ({ ...p, unitAmounts: newAmounts }));
                                  }} />
                                <span className="text-[11px] font-semibold text-foreground/50 shrink-0">Rp</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Summary table */}
                  {selectedCount > 0 && shownNominal > 0 && (
                    <div className="rounded-xl border border-border overflow-hidden">
                      {pajakViewMode === "border" ? (
                        <>
                          <div className="bg-muted px-4 py-2 border-b border-border">
                            <span className="text-[11px] font-bold text-foreground/60 uppercase tracking-wide">
                              {selectedCount} ITEM
                            </span>
                          </div>
                          {selectedUnits.map(u => {
                            const perUnitVal = divisionMode === "custom"
                              ? parseNumber(unitAmounts[u.id] || "0")
                              : Math.round(nominal / selectedCount);
                            return (
                              <div key={u.id} className="flex items-center justify-between px-4 py-3 border-b border-border last:border-b-0">
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-semibold text-foreground truncate">
                                    {unitLabel(u)}{u.imei ? ` (${u.imei})` : ""} #{u.unitIndex}
                                  </p>
                                </div>
                                <span className="text-sm font-bold text-foreground tabular ml-4 shrink-0">
                                  {formatCurrency(perUnitVal)}
                                </span>
                              </div>
                            );
                          })}
                          <div className="flex items-center justify-between px-4 py-3 bg-blue-50 border-t-2 border-blue-600">
                            <span className="text-sm font-bold text-blue-900 uppercase">Total</span>
                            <span className="text-base font-extrabold text-blue-900 tabular">
                              {formatCurrency(divisionMode === "custom"
                                ? selectedUnits.reduce((s, u) => s + parseNumber(unitAmounts[u.id] || "0"), 0)
                                : nominal)}
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="bg-blue-700 px-4 py-3">
                            <span className="text-xs font-bold text-white uppercase tracking-wider">
                              {selectedCount} Unit - Per Unit
                            </span>
                          </div>
                          {selectedUnits.map(u => {
                            const perUnitVal = parseNumber(unitAmounts[u.id] || "0");
                            return (
                              <div key={u.id} className="flex items-center justify-between px-4 py-3 border-b border-border last:border-b-0">
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-semibold text-foreground truncate">
                                    {unitLabel(u)}{u.imei ? ` (${u.imei})` : ""} #{u.unitIndex}
                                  </p>
                                </div>
                                <span className="text-sm font-bold text-blue-700 tabular ml-4 shrink-0">
                                  {formatCurrency(perUnitVal)}
                                </span>
                              </div>
                            );
                          })}
                          <div className="flex items-center justify-between px-4 py-3 bg-blue-50 border-t-2 border-blue-600">
                            <span className="text-sm font-bold text-blue-900 uppercase">Total</span>
                            <span className="text-base font-extrabold text-blue-900 tabular">
                              {formatCurrency(selectedUnits.reduce((s, u) => s + parseNumber(unitAmounts[u.id] || "0"), 0))}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                </div>
              );
            })()}
            {selectedCategory === "servis" && (() => {
              const allUnits = unitImeiListBySeries.flatMap(g => g.units);
              const servisTypeKey = lainnyaForm.servisType || "housing";
              // Unit IDs yang sudah punya servis JENIS YANG SAMA
              const unitsWithSameServis = new Set(
                costs.filter(c =>
                  c.category === "servis" &&
                  (c.itemName?.toLowerCase().includes(servisTypeKey) ||
                   c.itemName?.toLowerCase().replace("servis ", "").includes(servisTypeKey))
                ).flatMap(d => d.unitIds || [])
              );

              // In ADD mode: only filter out units that already have the SAME servis type
              // NOTE: Servis is independent — other biaya (pajak, dus, fee_jastip, dll) do NOT block servis
              const isAddMode = !editingLainnyaId;
              const filteredGroups = isAddMode
                ? unitImeiListBySeries
                    .map(g => ({
                      ...g,
                      units: g.units.filter(u => !unitsWithSameServis.has(u.id))
                    }))
                    .filter(g => g.units.length > 0)
                : unitImeiListBySeries;

              const filteredUnits = filteredGroups.flatMap(g => g.units);
              const selected = new Set(lainnyaForm.servisUnitIds || []);
              const selectedCount = selected.size || filteredUnits.length;

              // Block adding new servis only if all available units already have this SAME type
              const allUnitsHaveThisServisType = isAddMode && filteredUnits.length === 0;

              if (allUnitsHaveThisServisType) {
                return (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 text-center">
                    <p className="text-sm font-semibold text-amber-700">Semua unit sudah terkait servis "{SERVIS_TYPES.find(s => s.id === servisTypeKey)?.label}"</p>
                    <p className="text-xs text-foreground/60 mt-1">Pilih jenis servis lain atau edit/hapus yang sudah ada.</p>
                  </div>
                );
              }

              return (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                      {isAddMode ? "Pilih Unit" : "Unit Terkait"}
                      {!isAddMode && <span className="ml-2 text-[10px] font-normal text-amber-600">(tidak bisa diubah — hapus & buat baru untuk ganti unit)</span>}
                    </Label>
                    {!isAddMode ? (
                      // Edit mode: show linked units as read-only chips
                      <div className="rounded-xl border border-border bg-white p-4">
                        {selected.size > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {Array.from(selected).map(uid => {
                              const unit = unitImeiListBySeries.flatMap(g => g.units).find(u => u.id === uid);
                              return unit ? (
                                <span key={uid} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold">
                                  {unit.label} #{unit.unitIndex}
                                </span>
                              ) : null;
                            })}
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground italic">Tidak ada unit terkait</p>
                        )}
                      </div>
                    ) : (
                      // Add mode: show selectable checkboxes
                      <div className="rounded-xl border border-border bg-white max-h-48 overflow-y-auto">
                        {filteredGroups.map(group => (
                          <div key={group.series}>
                            <div className="px-4 py-2 bg-muted border-b border-border">
                              <span className="text-[11px] font-bold text-foreground/60 uppercase tracking-wide">
                                {group.series}
                              </span>
                            </div>
                            {group.units.map(u => {
                              const isSelected = selected.has(u.id);
                              return (
                                <label key={u.id} className="flex items-center gap-3 px-4 py-3 border-b border-border last:border-b-0 transition-colors hover:bg-primary-soft/20 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    className="w-5 h-5 rounded border-border text-primary accent-primary"
                                    checked={isSelected}
                                    onChange={e => {
                                      const newIds = new Set(selected);
                                      if (e.target.checked) newIds.add(u.id);
                                      else newIds.delete(u.id);
                                      setLainnyaForm(p => ({ ...p, servisUnitIds: Array.from(newIds) }));
                                    }}
                                  />
                                  <p className="text-sm font-semibold flex-1 text-foreground">
                                    {u.label} #{u.unitIndex}
                                  </p>
                                </label>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    )}
                    {/* Jenis Servis */}
                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                      Jenis Servis
                    </Label>
                    <Select value={lainnyaForm.servisType || "housing"}
                      onValueChange={v => setLainnyaForm(p => ({ ...p, servisType: v }))}>
                      <SelectTrigger className="h-12 rounded-xl border-border">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {SERVIS_TYPES.map(s => (
                          <SelectItem key={s.id} value={s.id} className="font-medium py-2.5">{s.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  </div>

                  {/* Nominal */}
                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                      Nominal Total (IDR)
                    </Label>
                    <Input type="text" placeholder="0"
                      className="h-12 border-border rounded-xl font-medium"
                      value={formatNumber(lainnyaForm.nominal)}
                      onChange={e => setLainnyaForm(p => ({ ...p, nominal: parseNumber(e.target.value) }))} />
                  </div>
                  {selectedCount > 0 && (
                    <div className="rounded-2xl bg-muted p-4">
                      <p className="text-xs text-foreground/60 uppercase tracking-wide mb-1">
                        Per Unit ({selectedCount} unit)
                      </p>
                      <p className="text-lg font-bold text-primary tabular">
                        {formatCurrency(
                          parseNumber(lainnyaForm.nominal) / selectedCount
                        )} / unit
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}

            {selectedCategory === "dus" && (() => {
              const allUnits = unitImeiListBySeries.flatMap(g => g.units);
              // Unit IDs yang sudah punya dus (satu unit hanya boleh satu item Dus)
              const unitsWithDus = new Set(costs.filter(c => c.category === "dus").flatMap(d => d.unitIds || []));

              // In ADD mode: filter out unit yang sudah punya dus.
              // Unit yang sudah terkait biaya lain (pajak, fee_jastip, ...) tetap boleh.
              const isAddMode = !editingLainnyaId;
              const filteredGroups = isAddMode
                ? unitImeiListBySeries
                    .map(g => ({
                      ...g,
                      units: g.units.filter(u => !unitsWithDus.has(u.id))
                    }))
                    .filter(g => g.units.length > 0)
                : unitImeiListBySeries;

              const filteredUnits = filteredGroups.flatMap(g => g.units);
              const selected = new Set(lainnyaForm.dusUnitIds || []);
              const selectedCount = selected.size || filteredUnits.length;

              // Block adding new dus kalau memang semua unit sudah punya dus
              const allUnitsHaveDus = isAddMode && filteredUnits.length === 0;

              if (allUnitsHaveDus) {
                return (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 text-center">
                    <p className="text-sm font-semibold text-amber-700">Semua unit sudah terkait biaya Dus</p>
                    <p className="text-xs text-foreground/60 mt-1">Edit atau hapus biaya Dus yang ada untuk menambah baru.</p>
                  </div>
                );
              }

              return (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                      Pilih Unit ({selectedCount} unit)
                    </Label>
                    <div className="rounded-xl border border-border bg-white max-h-48 overflow-y-auto">
                      {filteredGroups.map(group => (
                        <div key={group.series}>
                          <div className="px-4 py-2 bg-muted border-b border-border">
                            <span className="text-[11px] font-bold text-foreground/60 uppercase tracking-wide">
                              {group.series}
                            </span>
                          </div>
                          {group.units.map(u => {
                            const isSelected = isAddMode ? true : selected.has(u.id);
                            return (
                              <label key={u.id} className={`flex items-center gap-3 px-4 py-3 border-b border-border last:border-b-0 transition-colors hover:bg-primary-soft/20 cursor-pointer`}>
                                <input
                                  type="checkbox"
                                  className="w-5 h-5 rounded border-border text-primary accent-primary"
                                  checked={isSelected}
                                  onChange={e => {
                                    const newIds = new Set(selected);
                                    if (e.target.checked) newIds.add(u.id);
                                    else newIds.delete(u.id);
                                    setLainnyaForm(p => ({ ...p, dusUnitIds: Array.from(newIds) }));
                                  }}
                                />
                                <p className="text-sm font-semibold flex-1 text-foreground">
                                  {u.label} #{u.unitIndex}
                                </p>
                              </label>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                      Nominal Total (IDR)
                    </Label>
                    <Input type="text" placeholder="0"
                      className="h-12 border-border rounded-xl font-medium"
                      value={formatNumber(lainnyaForm.nominal)}
                      onChange={e => setLainnyaForm(p => ({ ...p, nominal: parseNumber(e.target.value) }))} />
                  </div>
                  {selectedCount > 0 && (
                    <div className="rounded-2xl bg-muted p-4">
                      <p className="text-xs text-foreground/60 uppercase tracking-wide mb-1">
                        Per Unit ({selectedCount} unit)
                      </p>
                      <p className="text-lg font-bold text-primary tabular">
                        {formatCurrency(
                          parseNumber(lainnyaForm.nominal) / selectedCount
                        )} / unit
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}


            {/* Status Bayar */}
            <div className="space-y-2">
              <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                Status Pembayaran
              </Label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setLainnyaForm(p => ({ ...p, isPaid: true }))}
                  className={cn(
                    "flex items-center justify-center gap-2 h-12 rounded-xl border-2 font-bold text-sm transition-all",
                    lainnyaForm.isPaid
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-white text-foreground/60 hover:border-primary/40"
                  )}>
                  <Check className="w-4 h-4" />
                  LUNAS
                </button>
                <button
                  type="button"
                  onClick={() => setLainnyaForm(p => ({ ...p, isPaid: false }))}
                  className={cn(
                    "flex items-center justify-center gap-2 h-12 rounded-xl border-2 font-bold text-sm transition-all",
                    !lainnyaForm.isPaid
                      ? "border-warning bg-warning/10 text-warning"
                      : "border-border bg-white text-foreground/60 hover:border-warning/40"
                  )}>
                  <CreditCard className="w-4 h-4" />
                  DP
                </button>
              </div>
            </div>

            {/* Terbayar */}
            {!lainnyaForm.isPaid && (
              <div className="space-y-2">
                <Label className="text-[11px] font-bold uppercase text-foreground tracking-wider">
                  Terbayar (Rp)
                </Label>
                <Input type="text" placeholder="0"
                  className="h-12 border-border rounded-xl font-medium"
                  value={formatNumber(lainnyaForm.terbayar)}
                  onChange={e => setLainnyaForm(p => ({ ...p, terbayar: parseNumber(e.target.value) }))} />
              </div>
            )}
          </div>
          <div className="p-8 pt-0 shrink-0">
            <Button
              onClick={handleSaveLainnya}
              className="w-full h-14 rounded-[2rem] font-semibold text-base bg-primary hover:bg-primary/90 shadow-xl"
              disabled={createCost.isPending || updateCost.isPending}>
              {(createCost.isPending || updateCost.isPending) ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5 mr-2" />}
              {editingLainnyaId ? "Simpan Perubahan" : "Tambah"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
