import { useParams, useLocation } from "wouter";

import { format, differenceInDays, parseISO } from "date-fns";

import { id as localeId } from "date-fns/locale";

import { useState, useMemo, useEffect } from "react";

import {

  useBatch,

  useSellers,

  useCreateSeller,

  useUpdateBatch,

  useCreateCost,

  useUpdateCost,

  useDeleteCost,

  useCreateSale,

  useUpdateSale,

  useDeleteSale,

  useDeleteBatch,

  useIphoneModels,

  useIphoneColorVariants,

  useMasterServices,

  useDocuments,
  useUploadDocument,
  useDeleteDocument,
  type BatchDocument,
} from "@/hooks/use-api";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { Badge } from "@/components/ui/badge";

import { Card, CardContent } from "@/components/ui/card";

import { Progress } from "@/components/ui/progress";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { Input } from "@/components/ui/input";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

import { Label } from "@/components/ui/label";

import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { cn } from "@/lib/utils";

import {

  Loader2,

  ArrowLeft,

  Plus,

  Edit,

  Trash2,

  DollarSign,

  ShoppingCart,

  Plane,

  Home,

  AlertCircle,

  Clock,

  PlusCircle,

  History,

  CheckCircle,

  Square,

  CheckSquare,

  ChevronDown,

  Smartphone,

  Wrench,

  Package,

  Truck,

  Receipt,

  Store,

  Globe,

  XCircle,

  Check,

  Download,

  FileText,

  Eye,

  Upload,

  X,

  MessageCircle,

  Banknote,

  CreditCard,

  ShoppingBag,

  Calendar,

  MapPin,

  Instagram,

  Users,

} from "lucide-react";

import { useToast } from "@/hooks/use-toast";
import { useIsOfficer } from "@/hooks/use-auth";

import { BatchFormDialog } from "@/components/batch-form-dialog";
import { CostTab } from "@/components/cost-tab";
import { downloadBatchReportPdf } from "@/lib/batch-report-pdf";
import { buildProjectedPriceResolver } from "@/lib/projected-price";

type TabType = "timeline" | "biaya" | "sales";

// Base URL API: pakai path relatif supaya production (nginx proxy /api) aman.
// .env frontend di-gitignore, jadi VITE_API_BASE_URL bisa tidak ada di build CI.
const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

/** Ambil urutan (bagian akhir kode batch) dari kode batch, mis. "AJCH1-040" -> 40. */
function urutanDariKode(kode: string | undefined | null): number | null {
  if (!kode) return null;
  const bagian = kode.split("-");
  const urutan = parseInt(bagian[bagian.length - 1], 10);
  return Number.isNaN(urutan) ? null : urutan;
}

const COST_CATEGORIES = [

  { id: "unit", label: "Modal Unit", icon: Smartphone },

  { id: "Fee Jastip", label: "Fee Jastip", icon: DollarSign },

  { id: "Pajak & Bea Cukai", label: "Pajak & Bea", icon: Receipt },

  { id: "Servis (Suntik/Tag On)", label: "Servis", icon: Wrench },

  { id: "Ongkir Luar Negeri", label: "Ongkir Luar Negeri", icon: Truck },

  { id: "Ongkir Indonesia", label: "Ongkir Indo", icon: Truck },

  { id: "Packaging (Box/Lainnya)", label: "Packaging", icon: Package },

  { id: "Lain-lain", label: "Lain-Lain", icon: PlusCircle }

];

const ACTIVITY_TYPES = [

  { id: "berangkat", label: "Berangkat", icon: Plane },

  { id: "transfer_uang", label: "Transfer Uang", icon: Banknote },

  { id: "pembelian_unit", label: "Pembelian Unit", icon: ShoppingBag },

  { id: "pelunasan_biaya", label: "Pelunasan Biaya", icon: CreditCard },

  { id: "pulang", label: "Pulang", icon: Home },

  { id: "Fee + Pajak Jastiper", label: "Fee + Pajak", icon: Receipt },

  { id: "Pengiriman HP", label: "Pengiriman HP", icon: Truck },

  { id: "Checkout Online", label: "Checkout Online", icon: ShoppingCart },

  { id: "Lainnya", label: "Lainnya", icon: PlusCircle }

];

// Jadwal kepulangan per orang disimpan sebagai event terpisah supaya tiap
// teman bisa punya tanggal tiba dan kota/rute yang berbeda.
const PAX_RETURN_TYPE = "pulang_pax";

// Lead time (hari): link HP harus dikirim paling lambat H - lead time dari tanggal tiba.
const HP_LEAD_DAYS = 10;

// Nilai khusus untuk "jastiper itu sendiri" di dropdown (Radix Select ban nilai kosong).
const JASTIPER_PAX_ID = "__jastiper__";

const COUNTRY_FLAGS: Record<string, string> = {
  "singapura": "/flags/flag-sg.png",
  "singapore": "/flags/flag-sg.png",
  "malaysia": "/flags/flag-my.png",
  "thailand": "/flags/flag-my.png",
  "vietnam": "/flags/flag-my.png",
  "viet nam": "/flags/flag-my.png",
  "jepang": "/flags/flag-jp.png",
  "japan": "/flags/flag-jp.png",
  "korea": "/flags/flag-jp.png",
  "south korea": "/flags/flag-jp.png",
  "korea selatan": "/flags/flag-jp.png",
  "cina": "/flags/flag-cn.png",
  "china": "/flags/flag-cn.png",
  "hongkong": "/flags/flag-cn.png",
  "hong kong": "/flags/flag-cn.png",
  "taiwan": "/flags/flag-cn.png",
  "australia": "/flags/flag-jp.png",
  "amerika": "/flags/flag-sg.png",
  "amerika serikat": "/flags/flag-sg.png",
  "united states": "/flags/flag-sg.png",
  "usa": "/flags/flag-sg.png",
  "eropa": "/flags/flag-sg.png",
  "europe": "/flags/flag-sg.png",
  "dubai": "/flags/flag-sg.png",
  "uae": "/flags/flag-sg.png",
  "turki": "/flags/flag-sg.png",
  "turkey": "/flags/flag-sg.png",
  "indonesia": "/flags/flag-sg.png",
  "bali": "/flags/flag-sg.png",
};

// Batch lama menyimpan nama store di procurement_method, jadi keduanya bisa sama.
// Tampilkan metode + store tanpa mengulang nama yang identik.
function formatTujuanMetode(
  procurementMethod?: string | null,
  storeName?: string | null,
  city?: string | null,
) {
  const method = (procurementMethod || "").trim();
  const store = (storeName || "").trim();
  if (method && store && method.toLowerCase() !== store.toLowerCase()) return `${method} — ${store}`;
  if (method) return method;
  if (store) return store;
  return city ? `Offline Store (${city})` : "-";
}

// store_name berisi "NAMA (Offline) & NAMA (Online)" — satu batch boleh punya banyak.
function parseStoreEntries(storeName?: string | null): { name: string; kind: string }[] {
  return (storeName || "")
    .split("&")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(/^(.*?)\s*\((Offline|Online)\)\s*$/);
      return match ? { name: match[1].trim(), kind: match[2] } : { name: part, kind: "" };
    })
    .filter((entry) => entry.name);
}

export default function BatchDetail() {

  const { id: idStr } = useParams();

  // If idStr is a padded 3-digit number (e.g., "006", "007", "011"), resolve to DB ID first
  const [resolvedId, setResolvedId] = useState<number | null>(null);
  const [idResolutionError, setIdResolutionError] = useState<string | null>(null);

  useEffect(() => {
    if (!idStr) return;
    const num = Number(idStr);
    const token = localStorage.getItem("jt_token");
    const fetchOpts: RequestInit = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
    // If it's a padded 3+ digit number (e.g. "006", "007"), treat as padded sequence — resolve via by-sequence endpoint
    if (!isNaN(num) && String(num).padStart(3, "0") === idStr && idStr.length >= 3) {
      fetch(`${API_BASE}/api/batches/by-sequence/${idStr}`, fetchOpts)
        .then(r => r.json())
        .then(data => {
          if (data.id) setResolvedId(data.id);
          else setIdResolutionError("Batch tidak ditemukan");
        })
        .catch(() => setIdResolutionError("Gagal memuat batch"));
      return;
    }
    // Otherwise treat as plain number — bisa urutan batch, bisa id database
    if (!isNaN(num) && String(num) === idStr) {
      fetch(`${API_BASE}/api/batches/by-sequence/${idStr}`, fetchOpts)
        .then(r => r.json())
        .then(data => {
          if (data.id) {
            setResolvedId(data.id);
            return;
          }
          // Bukan urutan: baru coba id database, dan hanya kalau urutannya memang sama.
          // Kalau tidak cocok jangan tampilkan batch lain yang kebetulan punya id sama.
          return fetch(`${API_BASE}/api/batches/${num}`, fetchOpts)
            .then(r => r.json())
            .then(batch => {
              if (urutanDariKode(batch?.batch?.batchCode) === num) setResolvedId(num);
              else setIdResolutionError("Batch tidak ditemukan");
            })
            .catch(() => setIdResolutionError("Batch tidak ditemukan"));
        })
        .catch(() => setIdResolutionError("Gagal memuat batch"));
      return;
    }
  }, [idStr]);

  const [, setLocation] = useLocation();

  const { toast } = useToast();
  const isOfficer = useIsOfficer();

  const [activeTab, setActiveTab] = useState<TabType>("timeline");

  // Read hash from URL on mount to support deep-linking from Telegram buttons
  useEffect(() => {
    const hash = window.location.hash.replace("#", "");
    if (hash === "biaya" || hash === "sales" || hash === "timeline") {
      setActiveTab(hash as TabType);
    }
  }, []);

  // Dialog States
  const [isEditBatchOpen, setIsEditBatchOpen] = useState(false);
  const [isAddActivityOpen, setIsAddActivityOpen] = useState(false);
  const [isFinishBatchOpen, setIsFinishBatchOpen] = useState(false);
  const [isDeleteBatchOpen, setIsDeleteBatchOpen] = useState(false);

  // Jadwal kepulangan per orang (tanggal + kota/rute bisa beda-beda)
  const [isPaxReturnOpen, setIsPaxReturnOpen] = useState(false);
  const [paxReturnEditingIdx, setPaxReturnEditingIdx] = useState<number | null>(null);
  const [paxReturnForm, setPaxReturnForm] = useState({ companionId: "", date: "", notes: "", hpDeadline: "", departureDate: "" });

  // Finish Batch Validation Errors
  const [finishErrorBiaya, setFinishErrorBiaya] = useState("");
  const [finishErrorAktivitas, setFinishErrorAktivitas] = useState("");
  const [finishErrorUnit, setFinishErrorUnit] = useState("");

  // Sales Form States

  const [isAddingSale, setIsAddingSale] = useState(false);

  const [isEditSaleOpen, setIsEditSaleOpen] = useState(false);

  const [editingSaleId, setEditingSaleId] = useState<number | null>(null);

  const [isAddingNewSeller, setIsAddingNewSeller] = useState(false);

  const [newSellerName, setNewSellerName] = useState("");

  const [saleForm, setSaleForm] = useState({

    sellerId: "",

    costItemId: "",

    sellingPrice: "0",

    paymentStatus: "lunas" as "lunas" | "dp",

    paidAmount: "0",

    saleDate: new Date().toISOString().split("T")[0],

  });

  // Document States
  const [previewDoc, setPreviewDoc] = useState<BatchDocument | null>(null);
  const [expandedFolder, setExpandedFolder] = useState<string | null>(null);
  const fileInputRef = { current: null as HTMLInputElement | null };

  const [newActivityType, setNewActivityType] = useState("");

  const [customActivityType, setCustomActivityType] = useState("");

  const [newActivityDate, setNewActivityDate] = useState(new Date().toISOString().split("T")[0]);
  const [isEditingActivity, setIsEditingActivity] = useState(false);
  const [editingActivityIdx, setEditingActivityIdx] = useState<number | string | null>(null);

  const [confirmStatusIndex, setConfirmStatusIndex] = useState<number | "departure" | "return" | null>(null);

  const [isConfirmActivityOpen, setIsConfirmActivityOpen] = useState(false);

  const [activityToConfirm, setActivityToConfirm] = useState<{ index: number | "departure" | "return"; label: string } | null>(null);

  const { data: batchDetail, isLoading: batchLoading } = useBatch(resolvedId ?? 0);

  const { data: sellers = [] } = useSellers();

  const { data: iphoneModelsData } = useIphoneModels();

  const { data: iphoneColorVariantsData } = useIphoneColorVariants();

  const { data: masterServicesData } = useMasterServices();

  const iphoneModels = iphoneModelsData?.models || [];

  // Resolver harga jual proyeksi per unit (dipakai di laporan PDF)
  const projectedResolver = useMemo(() => {
    const models = (iphoneModelsData?.models || []).map((m: any) => ({
      id: m.id,
      series: m.series,
      variant: m.variant,
      storage: m.storage,
      projectedPrice: m.projectedPrice ?? null,
    }));
    const variants = (iphoneColorVariantsData?.variants || []).map((v: any) => ({
      id: v.id,
      modelId: v.modelId ?? null,
      fullName: v.fullName,
    }));
    return buildProjectedPriceResolver(models, variants);
  }, [iphoneModelsData?.models, iphoneColorVariantsData?.variants]);

  const masterServices = masterServicesData?.services || [];

  const updateBatch = useUpdateBatch();

  const deleteBatch = useDeleteBatch();

  const createCost = useCreateCost();

  const updateCost = useUpdateCost();

  const deleteCost = useDeleteCost();

  const createSale = useCreateSale();

  const updateSale = useUpdateSale();

  const deleteSale = useDeleteSale();

  const createSeller = useCreateSeller();

  const { data: documentsData } = useDocuments(resolvedId ?? 0);
  const documents: BatchDocument[] = documentsData?.documents || [];
  const uploadDocument = useUploadDocument();
  const deleteDocument = useDeleteDocument();

  const batch = batchDetail?.batch;
  const profile = batchDetail?.profile;
  const batchCompanions = batchDetail?.companions || [];

  // Generate batch code: use API batchCode if available, else compute from profile
  const computedBatchCode = useMemo(() => {
    if (!profile?.name || !batch?.id) return "";
    const words = profile.name.trim().split(/\s+/).filter(Boolean);
    const initials = words.length === 0
      ? "XX"
      : words.length === 1
        ? words[0].slice(0, 2).toUpperCase()
        : (words[0][0] + words[1][0]).toUpperCase();
    const countryMap: Record<string, string> = {
      "singapura": "SG", "singapore": "SG", "malaysia": "MY", "thailand": "TH",
      "vietnam": "VN", "jepang": "JP", "japan": "JP", "korea": "KR",
      "cina": "CH", "china": "CH", "hong kong": "HK", "hongkong": "HK",
      "taiwan": "TW", "amerika": "US", "united states": "US", "usa": "US",
      "eropa": "EU", "europe": "EU", "dubai": "AE", "uae": "AE",
      "indonesia": "ID", "bali": "ID",
    };
    const countryKey = batch.country?.toLowerCase().trim() || "";
    const countryCode = countryMap[countryKey] || (batch.country?.substring(0, 2).toUpperCase() || "XX");
    return `${initials}${countryCode}-${String(batch.batchOrder || 1).padStart(3, "0")}`;
  }, [profile?.name, batch?.id, batch?.country, batch?.batchOrder]);
  const batchCode = batch?.batchCode || computedBatchCode;
  const storeEntries = useMemo(() => parseStoreEntries(batch?.storeName), [batch?.storeName]);

  // Status label
  const statusLabel = useMemo(() => {
    switch (batch?.status) {
      case "deal": return "PROSES";
      case "berangkat": return "PROSES";
      case "selesai": return "SELESAI";
      case "sampai": return "SELESAI";
      case "tutup": return "SELESAI";
      default: return batch?.status === "deal" || batch?.status === "berangkat" ? "PROSES" : "SELESAI";
    }
  }, [batch?.status]);

  const costs = batchDetail?.costs || [];

  const sales = batchDetail?.sales || [];

  const summary = batchDetail?.summary;
  const units = batchDetail?.units || [];

  const currentUnitCount = useMemo(() => {

    return costs

      .filter(c => c.category === "unit")

      .reduce((sum, c) => sum + Number(c.quantity), 0);

  }, [costs]);

  const isQuotaFull = currentUnitCount >= (batch?.totalUnit || 0);

  const isOverLimit = currentUnitCount > (batch?.totalUnit || 0);

  const availableUnits = useMemo(() => {

    return costs.filter(c => {

      const isUnit = c.category === "unit";

      const isAlreadySold = sales.some(s => s.unitId === c.id || s.itemName === c.itemName);

      return isUnit && !isAlreadySold;

    });

  }, [costs, sales]);

  const formatCurrency = (amount: number) => {

    return new Intl.NumberFormat("id-ID", {

      style: "currency",

      currency: "IDR",

      minimumFractionDigits: 0,

    }).format(amount);

  };

  const formatNumber = (val: string) => {

    if (!val) return "";

    const num = val.replace(/\D/g, "");

    if (!num) return "";

    return new Intl.NumberFormat("id-ID").format(parseInt(num));

  };

  const parseNumber = (val: string) => {

    return val.replace(/\./g, "");

  };

  const handleTrimUnits = async () => {

    if (!batch) return;

    const unitCosts = costs.filter(c => c.category === "unit");

    let excess = currentUnitCount - (batch.totalUnit || 0);

    if (excess <= 0) return;

    if (confirm(`Hapus ${excess} unit terakhir untuk menyesuaikan kuota?`)) {

      const sortedUnits = [...unitCosts].sort((a, b) => b.id - a.id);

      let currentExcess = excess;

      for (const unit of sortedUnits) {

        if (currentExcess <= 0) break;

        await deleteCost.mutateAsync(unit.id);

        currentExcess -= unit.quantity;

      }

      toast({ title: "Unit berlebih berhasil dihapus!" });

    }

  };

  const handleUpdateBatchField = (field: keyof JastiperBatch, value: any) => {

    updateBatch.mutate({ id: resolvedId ?? 0, data: { [field]: value } });

  };

  const toggleEventStatus = (index: number | "departure" | "return") => {

    if (!batch) return;

    // Tentukan label untuk konfirmasi

    let label = "";

    if (index === "departure") {

      label = "Berangkat";

    } else if (index === "return") {

      label = "Pulang";

    } else {

      label = (batch.optionalEvents || [])[index as number]?.type || "Aktivitas";

    }

    setActivityToConfirm({ index, label });

    setIsConfirmActivityOpen(true);

  };

  const handleConfirmActivity = () => {

    if (activityToConfirm === null) return;

    const index = activityToConfirm.index;

    if (index === "departure") {

      handleUpdateBatchField("status", batch.status === "deal" ? "berangkat" : "deal");

    } else if (index === "return") {

      handleUpdateBatchField("status", (batch.status === "selesai" || batch.status === "sampai") ? "berangkat" : "selesai");

    } else {

      const events = [...(batch.optionalEvents || [])];

      const idx = index as number;

      events[idx] = { ...events[idx], isCompleted: !events[idx].isCompleted };

      handleUpdateBatchField("optionalEvents", events);

    }

    setIsConfirmActivityOpen(false);

    setActivityToConfirm(null);

  };

  const handleAddActivity = () => {
    if (!batch) return;
    const type = newActivityType === "Lainnya" ? customActivityType : newActivityType;
    if (!type) return;

    if (editingActivityIdx === "departure") {
      handleUpdateBatchField("departureDate", newActivityDate); 
    } else if (editingActivityIdx === "return") {
      handleUpdateBatchField("returnDate", newActivityDate);    
    } else {
      const events = [...(batch.optionalEvents || [])];
      if (isEditingActivity && typeof editingActivityIdx === "number" && editingActivityIdx >= 0) {
        events[editingActivityIdx] = { ...events[editingActivityIdx], type, date: newActivityDate };
      } else {
        events.push({ type, date: newActivityDate, isCompleted: false });
      }
      events.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      handleUpdateBatchField("optionalEvents", events);
    }

    setIsAddActivityOpen(false);
    setNewActivityType("");
    setCustomActivityType("");
    setIsEditingActivity(false);
    setEditingActivityIdx(null);
  };
  const handleCreateSeller = async () => {

    if (!newSellerName.trim()) return;

    try {

      const seller = await createSeller.mutateAsync({ name: newSellerName.trim() });

      setSaleForm({ ...saleForm, sellerId: String(seller.id) });

      setIsAddingNewSeller(false);

      setNewSellerName("");

      toast({ title: "Seller ditambahkan!" });

    } catch (err) {

      toast({ title: "Gagal menambah seller", variant: "destructive" });

    }

  };

  const handleEditSale = async () => {

    if (!editingSaleId) return;

    try {

      await updateSale.mutateAsync({

        id: editingSaleId,

        data: {

          sellerId: parseInt(saleForm.sellerId),

          sellingPrice: parseInt(saleForm.sellingPrice) || 0,

          paidAmount: saleForm.paymentStatus === "lunas" ? (parseInt(saleForm.sellingPrice) || 0) : (parseInt(saleForm.paidAmount) || 0),

          paymentStatus: saleForm.paymentStatus,

          saleDate: saleForm.saleDate,

        }

      });

      toast({ title: "Penjualan diperbarui!" });

      setIsEditSaleOpen(false);

      setEditingSaleId(null);

    } catch (err) {

      toast({ title: "Gagal memperbarui penjualan", variant: "destructive" });

    }

  };

  const handleAddSale = async () => {

    const selectedUnit = costs.find(c => String(c.id) === saleForm.costItemId);

    if (!selectedUnit || !saleForm.sellerId) {

      toast({ title: "Mohon lengkapi data", variant: "destructive" });

      return;

    }

    try {

      await createSale.mutateAsync({

        costItemId: selectedUnit.id,

        sellerId: parseInt(saleForm.sellerId),

        sellingPrice: parseInt(saleForm.sellingPrice) || 0,

        paidAmount: saleForm.paymentStatus === "lunas" ? (parseInt(saleForm.sellingPrice) || 0) : (parseInt(saleForm.paidAmount) || 0),

        paymentStatus: saleForm.paymentStatus,

        saleDate: saleForm.saleDate,

        itemName: selectedUnit.itemName,

        imei: selectedUnit.imei,

      });

      toast({ title: "Penjualan tercatat!" });

      setIsAddingSale(false);

      setSaleForm({ 

        sellerId: "", 

        costItemId: "", 

        sellingPrice: "0", 

        paymentStatus: "lunas",

        paidAmount: "0",

        saleDate: new Date().toISOString().split("T")[0] 

      });

    } catch (err) {

      toast({ title: "Gagal mencatat penjualan", variant: "destructive" });

    }

  };

  const handleFinishBatch = async () => {

    if (!batch) return;

    // Syarat 1: Semua slot unit harus terisi
    const unitCosts = costs.filter(c => c.category === "unit" || c.category === "unit");
    const filledUnits = unitCosts.length;
    const capacity = batch.totalUnit || 0;

    if (filledUnits < capacity) {
      setFinishErrorUnit(`${filledUnits} dari ${capacity} slot unit terisi. Semua unit harus ditulis terlebih dahulu.`);
      return;
    } else {
      setFinishErrorUnit("");
    }

    // Syarat 2: Semua item biaya harus lunas
    const unpaidCosts = costs.filter(c => (Number(c.amount) * Number(c.quantity)) - (Number(c.paidAmount) || 0) > 0);

    if (unpaidCosts.length > 0) {
      const names = unpaidCosts.slice(0, 3).map(c => c.itemName).join(", ");
      const suffix = unpaidCosts.length > 3 ? ` dan ${unpaidCosts.length - 3} lainnya` : "";
      setFinishErrorBiaya(`${unpaidCosts.length} item belum lunas: ${names}${suffix}`);
      return;
    } else {
      setFinishErrorBiaya("");
    }

    // Syarat 3: Semua aktivitas di timeline harus sudah dicentang selesai
    const optionalEvents = batch.optionalEvents || [];

    // Jadwal kepulangan per orang: batch baru bisa ditutup setelah semua orang
    // sudah berangkat (beli & kirim HP) dan sudah sampai membawa HP-nya.
    const paxRows = optionalEvents.filter((e: any) => e.type === PAX_RETURN_TYPE);
    const pendingPax = paxRows.filter((e: any) => !e.isCompleted || !e.isDeparted);
    const incompleteEvents = optionalEvents.filter((e: any) => e.type !== PAX_RETURN_TYPE && !e.isCompleted);

    if (pendingPax.length > 0) {
      const names = pendingPax.slice(0, 3).map((e: any) => e.travelerName || "orang").join(", ");
      const suffix = pendingPax.length > 3 ? ` dan ${pendingPax.length - 3} lainnya` : "";
      setFinishErrorAktivitas(`${pendingPax.length} orang belum lengkap (berangkat & pulang): ${names}${suffix}`);
      return;
    } else if (incompleteEvents.length > 0) {
      const names = incompleteEvents.slice(0, 3).map((e: any) => e.type).join(", ");
      const suffix = incompleteEvents.length > 3 ? ` dan ${incompleteEvents.length - 3} lainnya` : "";
      setFinishErrorAktivitas(`${incompleteEvents.length} aktivitas belum dicentang selesai: ${names}${suffix}`);
      return;
    } else {
      setFinishErrorAktivitas("");
    }
    try {

      await updateBatch.mutateAsync({ id: resolvedId ?? 0, data: { status: "selesai" } });

      toast({ title: "Status batch diperbarui!" });

      setIsFinishBatchOpen(false);

    } catch (err) {

      toast({ title: "Gagal update status", variant: "destructive" });

    }

  };

  const getAgentInfo = () => {

    if (!batch?.notes) return null;

    const match = batch.notes.match(/Kirim HP oleh (.*?)\n/);

    return match ? match[1] : null;

  };

  const agentInfo = getAgentInfo();

  const generatePDF = () => {
    if (!batch || !profile || !summary) return;

    downloadBatchReportPdf({
      batch,
      profile,
      summary,
      costs,
      sales,
      companions: batchCompanions,
      storeEntries,
      projectedPriceOf: (itemName: string, iphoneId?: number | null) =>
        projectedResolver.priceOf(projectedResolver.resolve(itemName, iphoneId ?? null)),
      formatCurrency,
      fileName: `PENGADAAN_UNIT_${(batch.batchCode || batch.batchName || "batch").replace(/\s+/g, "_")}.pdf`,
    });
  };

  const FIXED_ACTIVITIES = [
    { id: "berangkat", label: "Berangkat", wajib: true },
    { id: "transfer_uang", label: "Transfer Uang", wajib: false },
    { id: "pembelian_unit", label: "Pembelian Unit", wajib: false },
    { id: "pelunasan_biaya", label: "Pelunasan Biaya", wajib: false },
    { id: "pulang", label: "Pulang", wajib: true },
  ];

  const getOptionalActivity = (type: string) => {
    return (batch.optionalEvents || []).find((e: any) => e.type === type);
  };

  const handleUploadDocuments = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    if (!expandedFolder) return;
    try {
      await uploadDocument.mutateAsync({ batchId: resolvedId ?? 0, files, category: expandedFolder });
      toast({ title: "Berhasil", description: `${files.length} file berhasil diupload` });
    } catch {
      toast({ title: "Gagal", description: "Gagal upload dokumen", variant: "destructive" });
    }
    e.target.value = "";
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const isPdf = (doc: BatchDocument) => doc.fileType === "application/pdf";
  const isImage = (doc: BatchDocument) => doc.fileType.startsWith("image/");

  const sortedEvents = useMemo(() => {
   return [...(batch?.optionalEvents || [])]
     .map((ev, originalIndex) => ({ ...ev, originalIndex }))
     .filter(ev => {
       const type = ev.type?.toLowerCase() || "";
       return !type.includes("berangkat") && !type.includes("pulang");
     })
     .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [batch?.optionalEvents]);

  // Jadwal kepulangan per orang. Teman satu batch bisa punya tanggal & kota berbeda,
  // jadi disimpan sebagai event terpisah (type "pulang_pax"), bukan satu tanggal batch.
  const paxReturnEvents = useMemo(() => {
    return [...(batch?.optionalEvents || [])]
      .map((ev, originalIndex) => ({ ...ev, originalIndex }))
      .filter(ev => ev.type === PAX_RETURN_TYPE)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [batch?.optionalEvents]);

  const paxOptions = useMemo(() => {
    const opts: { id: string; label: string }[] = [];
    // Radix Select tidak boleh memakai string kosong sebagai value.
    if (profile?.name) opts.push({ id: JASTIPER_PAX_ID, label: `${profile.name} (jastiper)` });
    for (const c of batchCompanions) {
      opts.push({ id: String(c.id), label: c.name });
    }
    return opts;
  }, [profile?.name, batchCompanions]);

  const hpDeadlineOf = (date: string): Date | null => {
    if (!date) return null;
    const d = new Date(date);
    d.setDate(d.getDate() - HP_LEAD_DAYS);
    return d;
  };

  // Batas beli HP: kalau diisi manual pakai itu, kalau tidak diturunkan dari tanggal tiba.
  const deadlineOfEvent = (ev: any): Date | null => {
    if (ev.hpDeadline) return new Date(ev.hpDeadline);
    return hpDeadlineOf(ev.date);
  };

  const openPaxReturnDialog = (ev?: any) => {
    if (ev) {
      setPaxReturnEditingIdx(ev.originalIndex);
      setPaxReturnForm({
        companionId: ev.companionId != null ? String(ev.companionId) : JASTIPER_PAX_ID,
        date: ev.date || "",
        notes: ev.notes || "",
        hpDeadline: ev.hpDeadline || "",
        departureDate: ev.departureDate || "",
      });
    } else {
      setPaxReturnEditingIdx(null);
      setPaxReturnForm({ companionId: JASTIPER_PAX_ID, date: batch?.returnDate || "", notes: "", hpDeadline: "", departureDate: batch?.departureDate || "" });
    }
    setIsPaxReturnOpen(true);
  };

  const savePaxReturn = () => {
    if (!batch) return;
    const events = [...(batch.optionalEvents || [])];
    const companionId = paxReturnForm.companionId === JASTIPER_PAX_ID
      ? null
      : Number(paxReturnForm.companionId);
    const travelerName = companionId == null
      ? (profile?.name || "Jastiper")
      : (paxOptions.find(o => o.id === paxReturnForm.companionId)?.label || "");
    const entry = {
      type: PAX_RETURN_TYPE,
      date: paxReturnForm.date,
      notes: paxReturnForm.notes,
      companionId,
      travelerName,
      hpDeadline: paxReturnForm.hpDeadline || undefined,
    };
    if (paxReturnEditingIdx != null && paxReturnEditingIdx >= 0) {
      events[paxReturnEditingIdx] = { ...events[paxReturnEditingIdx], ...entry };
    } else {
      events.push({ ...entry, isCompleted: false });
    }
    events.sort((a, b) => {
      // Yang tanggalnya belum diatur selalu di akhir.
      if (!a.date) return 1;
      if (!b.date) return -1;
      return new Date(a.date).getTime() - new Date(b.date).getTime();
    });
    handleUpdateBatchField("optionalEvents", events);
    setIsPaxReturnOpen(false);
    setPaxReturnEditingIdx(null);
    setPaxReturnForm({ companionId: "", date: "", notes: "", hpDeadline: "", departureDate: "" });
  };

  const togglePaxReturn = (index: number) => {
    if (!batch) return;
    const events = [...(batch.optionalEvents || [])];
    events[index] = { ...events[index], isCompleted: !events[index].isCompleted };
    handleUpdateBatchField("optionalEvents", events);
  };

  // Berangkat & pulang dipisah statusnya: berangkat = sudah beli & kirim HP,
  // pulang = sudah sampai membawa HP.
  const togglePaxEvent = (index: number, kind: "berangkat" | "pulang") => {
    if (!batch) return;
    const events = [...(batch.optionalEvents || [])];
    const ev = events[index];
    if (!ev) return;
    events[index] = kind === "berangkat"
      ? { ...ev, isDeparted: !ev.isDeparted }
      : { ...ev, isCompleted: !ev.isCompleted };
    handleUpdateBatchField("optionalEvents", events);
  };

  const removePaxReturn = (index: number) => {
    if (!batch) return;
    const events = [...(batch.optionalEvents || [])];
    events.splice(index, 1);
    handleUpdateBatchField("optionalEvents", events);
  };

  if (idResolutionError) return <div className="py-20 text-center text-red-500 font-medium">{idResolutionError}</div>;
  if (batchLoading) return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;

  if (!batch) return <div className="py-20 text-center text-muted-foreground font-medium">Batch tidak ditemukan.</div>;

  const estDays = differenceInDays(new Date(batch.returnDate), new Date());

  const isDepartureDone = batch.status !== "deal" && batch.status !== "tutup";

  const isReturnDone = (batch.status === "selesai" || batch.status === "sampai") && batch.status !== "tutup";


  return (

  <div className="pb-20">

    {/* ===== PAGE HEADER ===== */}
    <div className="pt-2 md:pt-8 pb-0">
      <div className="flex items-start gap-4 mb-5">
        <button
          onClick={() => setLocation("/")}
          aria-label="Kembali"
          className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <div className="flex-1 min-w-0">
          {/* Row 1: Title + Code + Status */}
          <div className="flex flex-wrap items-center gap-3 mb-2">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <h1 className="text-2xl font-bold text-foreground leading-tight">
                PENGADAAN UNIT
              </h1>
              <span className="rounded-full px-3 sm:px-5 py-1 sm:py-2 text-xs sm:text-base font-bold uppercase tracking-wider bg-muted text-muted-foreground">
                {batchCode}
              </span>
              <span
                className={cn(
                  "rounded-full px-3 sm:px-4 py-1 sm:py-1.5 text-xs sm:text-base font-semibold uppercase tracking-[0.12em]",
                  statusLabel === "SELESAI"
                    ? "bg-success-soft text-success"
                    : "bg-primary-soft text-primary"
                )}
              >
                {statusLabel}
              </span>
            </div>
            {/* Tombol di sebelah kanan dengan jarak 100px */}
            <div className="flex flex-wrap items-center gap-2 ml-0 md:ml-[100px]">
              {!isOfficer && (
                <button
                  onClick={generatePDF}
                  className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted shadow-sm"
                >
                  <Download className="h-4 w-4" />
                  Unduh PDF
                </button>
              )}

              {batch.status !== "selesai" && batch.status !== "sampai" && batch.status !== "tutup" && (
                <button
                  onClick={() => setIsFinishBatchOpen(true)}
                  className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 shadow-sm"
                >
                  <CheckCircle className="h-4 w-4" />
                  Jadikan Selesai
                </button>
              )}

              {(batch.status === "selesai" || batch.status === "sampai") && batch.status !== "tutup" && (
                <button
                  onClick={() => handleUpdateBatchField("status", "berangkat")}
                  className="flex items-center gap-2 rounded-xl bg-primary text-white px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-85 shadow-sm"
                >
                  <XCircle className="h-4 w-4" />
                  Batalkan Selesai
                </button>
              )}

              <button
                onClick={() => setIsEditBatchOpen(true)}
                className="flex items-center gap-2 rounded-xl bg-secondary px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted shadow-sm"
              >
                <Edit className="h-4 w-4" />
                Edit Data
              </button>

              <button
                onClick={() => setIsDeleteBatchOpen(true)}
                className="flex items-center gap-2 rounded-xl bg-destructive px-4 py-2.5 text-sm font-semibold text-destructive-foreground transition-opacity hover:opacity-90 shadow-sm"
              >
                <Trash2 className="h-4 w-4" />
                Hapus
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>


    {/* ===== MAIN CONTENT ===== */}
    <div className="pt-4 md:pt-6">

      {/* Closed Batch Banner */}
      {batch.status === "tutup" && (
        <div className="mb-6 p-4 rounded-2xl bg-destructive-soft border border-destructive/20 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-destructive-soft0 text-white flex items-center justify-center shrink-0">
            <XCircle className="w-5 h-5" />
          </div>
          <div>
            <p className="font-bold text-red-800 text-base">Batch Ditutup</p>
            <p className="text-base text-destructive mt-0.5">Alasan: {batch.closeReason}</p>
          </div>
        </div>
      )}

      {/* ===== ROW 1: INFORMASI UMUM ===== */}
      <section className="rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)] mb-5 overflow-hidden">
        <div className="grid grid-cols-1 divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">

          {/* JASTIPER */}
          <div className="p-6">
            <p className="label-eyebrow text-foreground mb-2">Jastiper</p>
            <p className="text-xl font-bold text-foreground mb-1">{profile?.name}</p>
            <p className="text-xs font-medium text-primary mb-4">Batch #{batch.batchOrder}</p>
            <div className="flex items-center gap-2 flex-wrap">
              {profile?.whatsapp ? (
                <a href={profile.whatsapp.startsWith("http") ? profile.whatsapp : `https://wa.me/${profile.whatsapp.replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-whatsapp px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-85">
                  <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                  {profile.whatsapp.replace(/[^0-9]/g, "").replace(/^62/, "0").replace(/(.{4})/g, "$1 ").trim()}
                </a>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-muted-foreground">
                  <MessageCircle className="h-4 w-4" />
                  Belum diatur
                </span>
              )}
              {profile?.instagram ? (
                <a href={profile.instagram.startsWith("http") ? profile.instagram : `https://instagram.com/${profile.instagram.replace("@", "")}`} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#E1306C] px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-85">
                  <Instagram className="h-4 w-4" aria-hidden="true" />
                  @{profile.instagram.replace("@", "")}
                </a>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-muted-foreground">
                  <Instagram className="h-4 w-4" />
                  Belum diatur
                </span>
              )}
            </div>
          </div>

          {/* PERIODE BATCH */}
          <div className="p-6">
            <p className="label-eyebrow text-foreground mb-3">Periode Batch</p>
            <dl className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-foreground text-sm font-bold">
                  <Plane className="h-3.5 w-3.5 text-primary" />
                  Berangkat
                </dt>
                <dd className="font-bold text-foreground text-sm">{format(new Date(batch.departureDate), "dd MMM yyyy")}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-foreground text-sm font-bold">
                  <Home className="h-3.5 w-3.5 text-primary" />
                  Pulang
                </dt>
                <dd className="font-bold text-foreground text-sm">{format(new Date(batch.returnDate), "dd MMM yyyy")}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-foreground text-sm font-bold">
                  <Clock className="h-3.5 w-3.5 text-primary" />
                  Durasi
                </dt>
                <dd className="font-bold text-foreground text-sm">{batch.totalDays || Math.max(1, differenceInDays(new Date(batch.returnDate), new Date(batch.departureDate)))} Hari</dd>
              </div>
            </dl>
          </div>

          {/* TUJUAN & METODE */}
          <div className="p-6">
            <p className="label-eyebrow text-foreground mb-3">Tujuan &amp; Metode</p>
            <div className="flex items-center gap-2 mb-3">
              <img src={COUNTRY_FLAGS[batch.country?.toLowerCase().trim()] || "/flags/flag-sg.png"} alt={batch.country || ""} className="w-7 h-5 object-cover rounded-sm" />
              <span className="text-base font-bold text-foreground">{batch.country || "-"}</span>
            </div>
            <span className="inline-flex items-center rounded-lg bg-primary-soft px-3 py-1.5 text-sm font-bold text-primary">
              {storeEntries.length > 0
                ? (batch.procurementMethod || "Offline Store")
                : formatTujuanMetode(batch.procurementMethod, batch.storeName, batch.city)}
            </span>
            {storeEntries.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {storeEntries.map((entry) => (
                  <span
                    key={`${entry.kind}-${entry.name}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-primary/20 bg-white px-2.5 py-1 text-[11px] font-bold text-foreground"
                  >
                    {entry.kind === "Online" ? (
                      <Globe className="w-3 h-3 text-primary" />
                    ) : (
                      <Store className="w-3 h-3 text-primary" />
                    )}
                    {entry.name}
                  </span>
                ))}
              </div>
            )}
            {batchCompanions.length > 0 && (
              <div className="mt-4 pt-4 border-t border-border">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Kawan Jastiper</p>
                <div className="flex flex-wrap gap-1.5">
                  {batchCompanions.map((c) => (
                    <span
                      key={c.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-primary/20 bg-white px-2.5 py-1 text-[11px] font-bold text-foreground"
                    >
                      <Users className="w-3 h-3 text-primary" />
                      {c.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* AUDIT — akun yang membuat & terakhir mengubah batch */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-border bg-muted/30 px-6 py-3">
          <span className="label-eyebrow text-foreground">Audit</span>
          <span className="text-xs font-semibold text-muted-foreground">
            Dibuat oleh: <span className="text-foreground">{batch.createdBy || "-"}</span>
          </span>
          <span className="text-xs font-semibold text-muted-foreground">
            Diupdate oleh: <span className="text-foreground">{batch.updatedBy || "-"}</span>
          </span>
        </div>
      </section>

      {/* ===== ROW 2: KAPASITAS & RINGKASAN KEUANGAN ===== */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5 mb-6">

        {/* Kapasitas & Unit */}
        <section className="rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)] lg:col-span-2">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="text-base font-bold text-foreground">
              Kapasitas &amp; Unit
            </h2>
          </div>
          <div className="p-5">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-muted/50 p-4">
                <p className="text-5xl font-extrabold leading-none text-foreground">{batch.totalUnit}</p>
                <p className="mt-2 text-sm font-bold text-foreground uppercase tracking-wide">Kapasitas</p>
              </div>
              <div className="rounded-xl bg-primary-soft p-4">
                <p className="text-5xl font-extrabold leading-none text-primary">{currentUnitCount}</p>
                <p className="mt-2 text-sm font-semibold text-primary uppercase tracking-wide">Aktual</p>
              </div>
              <div className="rounded-xl bg-success-soft p-4">
                <p className="text-5xl font-extrabold leading-none text-success">{batch.totalUnit - currentUnitCount}</p>
                <p className="mt-2 text-sm font-semibold text-success uppercase tracking-wide">Sisa</p>
              </div>
            </div>
          </div>
        </section>

        {/* Ringkasan Keuangan */}
        {!isOfficer && (
        <section className="rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)] lg:col-span-3">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="text-base font-bold text-foreground">
              Ringkasan Keuangan
            </h2>
          </div>
          <div className="p-5">
            {/* Total Modal */}
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-foreground uppercase tracking-wide">Total Modal</span>
              <span className="text-base font-bold text-foreground tabular">{formatCurrency(summary?.totalModal || 0)}</span>
            </div>
            {/* Sisa / DP */}
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-foreground uppercase tracking-wide">Sisa / DP</span>
              <span className="text-base font-bold text-warning tabular">{formatCurrency(summary?.totalKekurangan || 0)}</span>
            </div>
            {/* Sudah Dibayar */}
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-foreground uppercase tracking-wide">Sudah Dibayar</span>
              <span className="text-base font-bold text-success tabular">{formatCurrency(summary?.totalModalLunas || 0)}</span>
            </div>
            {/* Estimasi Profit */}
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-foreground uppercase tracking-wide">
                Estimasi Profit {summary?.profitIsProjected && "(Proyeksi)"}
              </span>
              <span className={cn("text-base font-bold tabular", (summary?.totalProfit || 0) > 0 ? "text-success" : "text-destructive")}>
                {formatCurrency(summary?.totalProfit || 0)}
              </span>
            </div>
          </div>
        </section>
        )}
      </div>
      {/* ===== TABS ===== */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabType)}>
        <TabsList className="mb-5 w-full md:w-auto rounded-xl border border-border bg-card p-1 h-auto overflow-x-auto">
          <TabsTrigger value="timeline" className="flex items-center gap-2 rounded-lg px-3 sm:px-5 py-2 sm:py-2.5 text-sm sm:text-base font-semibold whitespace-nowrap data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <History className="h-4 w-4" />
            Timeline
          </TabsTrigger>
          <TabsTrigger value="biaya" className="flex items-center gap-2 rounded-lg px-3 sm:px-5 py-2 sm:py-2.5 text-sm sm:text-base font-semibold whitespace-nowrap data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <DollarSign className="h-4 w-4" />
            Biaya
          </TabsTrigger>
          <TabsTrigger value="sales" className="flex items-center gap-2 rounded-lg px-3 sm:px-5 py-2 sm:py-2.5 text-sm sm:text-base font-semibold whitespace-nowrap data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <FileText className="h-4 w-4" />
            Dokumen Pendukung
          </TabsTrigger>
        </TabsList>

      {/* ===== TAB CONTENT ===== */}

      {/* TIMELINE */}
      <TabsContent value="timeline">
        <div className="space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-foreground">Timeline Aktivitas</h3>
          </div>

          {/* Visual Timeline */}
          <Card className="border-border shadow-sm">
            <CardContent className="p-8">
              {/* Line spans from center of first node to center of last node */}
              {(() => {
                const allNodes = [
                  { exists: true, isDeparture: true },
                  ...sortedEvents.map((ev) => ({ exists: true, isDeparture: false })),
                  { exists: !!batch.returnDate, isDeparture: false },
                ].filter(n => n.exists);

                const nodeCount = allNodes.length;
                if (nodeCount < 2) return null;

                // Each node = 64px, each gap = 80px (gap-20)
                const totalWidth = nodeCount * 64 + (nodeCount - 1) * 80;
                // Line: from right edge of first button to left edge of last button
                const leftOffset = 64; // right edge of first button
                const rightOffset = 64; // left edge of last button

                return (
                  <div className="relative flex items-center justify-center overflow-x-auto gap-20">
                    {/* Precise connector line */}
                    <div
                      className="absolute pointer-events-none rounded-full"
                      style={{
                        left: `calc(50% - ${totalWidth / 2}px + ${leftOffset}px)`,
                        right: `calc(50% - ${totalWidth / 2}px + ${rightOffset}px)`,
                        top: "32px",
                        height: "2px",
                        background: "oklch(0.546 0.215 262.9 / 0.4)",
                        zIndex: 0,
                      }}
                    />

                    {/* Berangkat */}
                    <div className="relative z-10 flex flex-col items-center gap-2 shrink-0">
                      <button onClick={() => toggleEventStatus("departure")}
                        className={cn("w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-200", isDepartureDone ? "bg-primary text-white shadow-lg shadow-primary/30" : "bg-muted text-muted-foreground hover:bg-muted/80")}>
                        <Plane className="w-8 h-8" />
                      </button>
                      <div className="text-center">
                        <p className="font-bold text-sm uppercase text-foreground">Berangkat</p>
                        <p className="text-sm text-foreground/60 font-medium mt-0.5 tabular">{format(new Date(batch.departureDate), "dd MMM")}</p>
                      </div>
                    </div>

                    {/* Middle events */}
                    {sortedEvents.map((ev) => (
                      <div key={ev.originalIndex} className="relative z-10 flex flex-col items-center gap-2 shrink-0">
                        <button onClick={() => toggleEventStatus(ev.originalIndex)}
                          className={cn("w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-200", ev.isCompleted ? "bg-primary text-white shadow-lg shadow-primary/30" : "bg-muted text-muted-foreground hover:bg-muted/80")}>
                          {ev.isCompleted ? <CheckSquare className="w-8 h-8" /> : <Square className="w-8 h-8" />}
                        </button>
                        <div className="text-center max-w-[100px]">
                          <p className="font-bold text-sm uppercase text-foreground leading-tight">{ev.type}</p>
                          <p className="text-sm text-foreground/60 font-medium mt-0.5 tabular">{format(new Date(ev.date), "dd MMM")}</p>
                        </div>
                      </div>
                    ))}

                    {/* Pulang */}
                    {batch.returnDate && (
                      <div className="relative z-10 flex flex-col items-center gap-2 shrink-0">
                        <button onClick={() => toggleEventStatus("return")}
                          className={cn("w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-200", isReturnDone ? "bg-primary text-white shadow-lg shadow-primary/30" : "bg-muted text-muted-foreground hover:bg-muted/80")}>
                          <Home className="w-8 h-8" />
                        </button>
                        <div className="text-center">
                          <p className="font-bold text-sm uppercase text-foreground">Pulang</p>
                          <p className="text-sm text-foreground/60 font-medium mt-0.5 tabular">{format(new Date(batch.returnDate), "dd MMM")}</p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </CardContent>
          </Card>

          {/* Activity List */}
          <Card className="border-border shadow-sm">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-muted-foreground uppercase tracking-wider">Daftar Aktivitas</h4>
                <p className="text-xs text-muted-foreground mt-1">
                  Tiap orang punya jadwal berangkat &amp; pulang sendiri. Batch dianggap selesai setelah semua orang berangkat dan sudah sampai membawa HP.
                </p>
              </div>
              <Button variant="outline" size="sm" className="shrink-0 font-bold" onClick={() => openPaxReturnDialog()}>
                <Plus className="w-4 h-4" />
                Tambah Orang
              </Button>
            </div>
            <div className="overflow-auto">
              <table className="w-full">
                <thead className="border-b-2 border-foreground/10">
                  <tr>
                    <th className="px-6 py-3.5 text-left text-sm font-bold text-foreground/60 uppercase tracking-wider">Status</th>
                    <th className="px-4 py-3.5 text-left text-sm font-bold text-foreground/60 uppercase tracking-wider">Aktivitas</th>
                    <th className="px-4 py-3.5 text-left text-sm font-bold text-foreground/60 uppercase tracking-wider">Orang</th>
                    <th className="px-4 py-3.5 text-left text-sm font-bold text-foreground/60 uppercase tracking-wider">Tanggal</th>
                    <th className="px-4 py-3.5 text-left text-sm font-bold text-foreground/60 uppercase tracking-wider">Kota / Rute</th>
                    <th className="px-6 py-3.5 text-right text-sm font-bold text-foreground/60 uppercase tracking-wider">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {FIXED_ACTIVITIES.map((act) => {
                    const isBerangkat = act.id === "berangkat";
                    const isPulang = act.id === "pulang";
                    const optionalEv = isBerangkat || isPulang ? null : getOptionalActivity(act.id);
                    const hasDate = isBerangkat ? true : isPulang ? !!batch.returnDate : !!optionalEv?.date;
                    const dateVal = isBerangkat ? batch.departureDate : isPulang ? batch.returnDate : optionalEv?.date;
                    const isCompleted = isBerangkat ? isDepartureDone : isPulang ? isReturnDone : optionalEv?.isCompleted || false;
                    const isDone = isCompleted;

                    // Kalau sudah ada jadwal kepulangan per orang, baris "Pulang"
                    // menampilkan rentang tanggaliba seluruh orang.
                    const paxDates = isPulang
                      ? paxReturnEvents.map((e) => e.date).filter(Boolean).sort()
                      : [];
                    const paxSummary = paxDates.length > 0
                      ? { first: paxDates[0], last: paxDates[paxDates.length - 1], count: paxReturnEvents.length }
                      : null;

                    const handleOpenEdit = () => {
                      if (isBerangkat) {
                        setNewActivityType("Berangkat");
                        setNewActivityDate(batch.departureDate);
                        setIsEditingActivity(true);
                        setEditingActivityIdx("departure");
                      } else if (isPulang) {
                        setNewActivityType("Pulang");
                        setNewActivityDate(batch.returnDate || "");
                        setIsEditingActivity(true);
                        setEditingActivityIdx("return");
                      } else {
                        setNewActivityType(act.id);
                        setNewActivityDate(optionalEv?.date || "");
                        setIsEditingActivity(true);
                        if (optionalEv) {
                          setEditingActivityIdx(batch.optionalEvents!.indexOf(optionalEv));
                        } else {
                          setEditingActivityIdx(-1);
                        }
                      }
                      setIsAddActivityOpen(true);
                    };

                    const handleToggle = () => {
                      if (isBerangkat) {
                        toggleEventStatus("departure");
                      } else if (isPulang) {
                        toggleEventStatus("return");
                      } else if (optionalEv) {
                        const idx = batch.optionalEvents!.indexOf(optionalEv);
                        toggleEventStatus(idx);
                      }
                    };

                    const handleEditBtn = () => {
                      if (isBerangkat || isPulang) {
                        handleOpenEdit();
                      } else {
                        if (optionalEv) {
                          const idx = batch.optionalEvents!.indexOf(optionalEv);
                          setNewActivityType(act.id);
                          setNewActivityDate(optionalEv.date);
                          setIsEditingActivity(true);
                          setEditingActivityIdx(idx);
                        } else {
                          setNewActivityType(act.id);
                          setNewActivityDate("");
                          setIsEditingActivity(true);
                          setEditingActivityIdx(-1);
                        }
                        setIsAddActivityOpen(true);
                      }
                    };

                    return (
                      <tr key={act.id} className="transition-colors hover:bg-black/5">
                        <td className="px-6 py-4">
                          <button onClick={handleToggle}>
                            {isDone ? <CheckSquare className="w-5 h-5 text-primary" /> : <Square className="w-5 h-5 text-muted-foreground" />}
                          </button>
                        </td>
                        <td className="px-4 py-4">
                          <span className="font-semibold text-foreground">{act.label}</span>
                        </td>
                        <td className="px-4 py-4">
                          <span className="text-sm text-foreground/60">Seluruh batch</span>
                        </td>
                        <td className="px-4 py-4 cursor-pointer" onDoubleClick={handleOpenEdit}>
                          {paxSummary ? (
                            <div>
                              <span className="text-base font-medium text-foreground/70 tabular">
                                {format(new Date(paxSummary.first), "dd MMM yyyy")}
                                {paxSummary.first !== paxSummary.last && ` — ${format(new Date(paxSummary.last), "dd MMM yyyy")}`}
                              </span>
                              <span className="block text-xs text-muted-foreground mt-0.5">
                                {paxSummary.count} orang punya jadwal sendiri
                              </span>
                            </div>
                          ) : hasDate ? (
                            <span className="text-base font-medium text-foreground/70 tabular">{format(new Date(dateVal!), "dd MMMM yyyy")}</span>
                          ) : (
                            <span className="text-base font-medium text-amber-600">Belum diatur</span>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <span className="text-sm text-foreground/80">
                            {[batch.city, batch.country].filter(Boolean).join(", ") || "-"}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {!isBerangkat && !isPulang && (
                              <button onClick={handleEditBtn} className="p-2 rounded-lg text-muted-foreground hover:bg-black/10 hover:text-primary transition-colors">
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <span className={cn("inline-flex items-center px-2.5 py-0.5 rounded-md text-sm font-bold uppercase tracking-wider", act.wajib ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700")}>
                              {act.wajib ? "Wajib" : "Opsional"}
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {/* Jadwal tiap orang: 2 baris wajib — berangkat & pulang */}
                  {paxReturnEvents.map((ev) => {
                    const deadline = deadlineOfEvent(ev);
                    const parts = (ev.notes || "").split("→").map((s) => s.trim());
                    const fromCity = parts[0] || "";
                    const toCity = parts.length > 1 ? parts.slice(1).join("→") : "";
                    // Tanggal berangkat orang ini: pakai tanggal yang tersimpan
                    // di event, kalau tidak ada ikut tanggal berangkat batch.
                    const departDate = ev.departureDate || batch?.departureDate || "";
                    const rows = [
                      {
                        key: "berangkat" as const,
                        label: "Berangkat",
                        date: departDate ? format(new Date(departDate), "dd MMMM yyyy") : "",
                        place: fromCity || ev.notes || "",
                        done: !!ev.isDeparted,
                        hint: deadline
                          ? `Sudah beli & kirim HP (batas kirim HP ${format(deadline, "dd MMMM yyyy")})`
                          : "Sudah beli & kirim HP",
                      },
                      {
                        key: "pulang" as const,
                        label: "Pulang",
                        date: ev.date ? format(new Date(ev.date), "dd MMMM yyyy") : "",
                        place: toCity || (fromCity ? "" : ev.notes || ""),
                        done: !!ev.isCompleted,
                        hint: "Sudah sampai membawa HP",
                      },
                    ];
                    return rows.map((r) => (
                      <tr key={`${ev.originalIndex}-${r.key}`} className="transition-colors hover:bg-black/5">
                        <td className="px-6 py-4">
                          <button onClick={() => togglePaxEvent(ev.originalIndex, r.key)} title={r.hint}>
                            {r.done ? <CheckSquare className="w-5 h-5 text-primary" /> : <Square className="w-5 h-5 text-muted-foreground" />}
                          </button>
                        </td>
                        <td className="px-4 py-4">
                          <span className="font-semibold text-foreground">{r.label}</span>
                        </td>
                        <td className="px-4 py-4">
                          <span className="font-semibold text-foreground">{ev.travelerName || "-"}</span>
                        </td>
                        <td className="px-4 py-4">
                          {r.date ? (
                            <span className="text-base font-medium text-foreground/70 tabular">{r.date}</span>
                          ) : (
                            <span className="text-base font-medium text-amber-600">Belum diatur</span>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <span className="text-sm text-foreground/80">{r.place || "-"}</span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => openPaxReturnDialog(ev)} title="Ubah jadwal" className="p-2 rounded-lg text-muted-foreground hover:bg-black/10 hover:text-primary transition-colors">
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={() => removePaxReturn(ev.originalIndex)} title="Hapus jadwal" className="p-2 rounded-lg text-muted-foreground hover:bg-black/10 hover:text-destructive transition-colors">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-sm font-bold uppercase tracking-wider bg-emerald-100 text-emerald-700">Wajib</span>
                          </div>
                        </td>
                      </tr>
                    ));
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </TabsContent>

      {/* BIAYA */}
      <TabsContent value="biaya">
        <CostTab
          batchId={resolvedId ?? 0}
          batchData={batchDetail}
          createCost={createCost}
          updateCost={updateCost}
          deleteCost={deleteCost}
          isOfficer={isOfficer}
        />
      </TabsContent>      {/* DOKUMEN PENDUKUNG */}
      <TabsContent value="sales">
        <div className="space-y-4 animate-in fade-in">
          <h3 className="text-base font-bold text-foreground">Dokumen Pendukung</h3>

          {/* Folder Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(["surat_pajak", "struk_nota"] as const).map((cat) => {
              const catDocs = documents.filter(d => d.category === cat);
              const catLabel = cat === "surat_pajak" ? "Surat Pajak" : "Struk / Nota Beli";
              const isOpen = expandedFolder === cat;
              return (
                <Card
                  key={cat}
                  className={cn(
                    "border-border shadow-sm cursor-pointer transition-all",
                    isOpen ? "ring-2 ring-primary" : "hover:shadow-md"
                  )}
                  onClick={() => setExpandedFolder(isOpen ? null : cat)}
                >
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", isOpen ? "bg-primary text-white" : "bg-primary-soft text-primary")}>
                          {cat === "surat_pajak" ? <Receipt className="w-5 h-5" /> : <ShoppingBag className="w-5 h-5" />}
                        </div>
                        <div>
                          <p className="text-base font-bold text-foreground">{catLabel}</p>
                          <p className="text-sm text-muted-foreground">{catDocs.length} file</p>
                        </div>
                      </div>
                      <ChevronDown className={cn("w-5 h-5 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                    </div>

                    {/* Expanded content */}
                    {isOpen && (
                      <div className="mt-4" onClick={(e) => e.stopPropagation()}>
                        {/* Upload button inside folder */}
                        <label className="flex items-center justify-center gap-2 w-full py-3 rounded-xl border-2 border-dashed border-border text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary transition-all cursor-pointer mb-4">
                          <Upload className="w-4 h-4" />
                          Upload File
                          <input
                            type="file"
                            accept="image/*,.pdf"
                            multiple
                            className="hidden"
                            onChange={handleUploadDocuments}
                            disabled={uploadDocument.isPending}
                          />
                        </label>

                        {/* Uploading indicator */}
                        {uploadDocument.isPending && (
                          <div className="flex items-center gap-2 p-3 rounded-xl bg-primary-soft border border-primary/20 mb-3">
                            <Loader2 className="w-4 h-4 animate-spin text-primary" />
                            <span className="text-sm font-medium text-primary">Mengupload...</span>
                          </div>
                        )}

                        {catDocs.length === 0 ? (
                          <div className="text-center py-6 text-sm text-muted-foreground">
                            Belum ada dokumen
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {catDocs.map((doc) => (
                              <div key={doc.id} className="group relative bg-muted rounded-xl overflow-hidden aspect-square cursor-pointer"
                                onClick={() => setPreviewDoc(doc)}>
                                {isPdf(doc) ? (
                                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
                                    <FileText className="w-8 h-8 text-destructive" />
                                    <span className="text-[10px] font-semibold text-muted-foreground">PDF</span>
                                  </div>
                                ) : isImage(doc) ? (
                                  <img src={doc.fileUrl} alt={doc.fileName} className="w-full h-full object-cover"
                                    onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                                ) : (
                                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
                                    <FileText className="w-8 h-8 text-muted-foreground" />
                                  </div>
                                )}
                                {/* Overlay */}
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100">
                                  <button className="p-2 rounded-full bg-white/90 text-primary hover:bg-white">
                                    <Eye className="w-4 h-4" />
                                  </button>
                                </div>
                                {/* Delete button */}
                                <button
                                  onClick={(e) => { e.stopPropagation(); deleteDocument.mutate({ batchId: resolvedId ?? 0, docId: doc.id }); }}
                                  className="absolute top-1 right-1 p-1 rounded-md bg-black/40 text-white opacity-0 group-hover:opacity-100 hover:bg-black/60 transition-all"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                                {/* Filename */}
                                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-1.5">
                                  <p className="text-[10px] text-white truncate">{doc.fileName}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </TabsContent>
    </Tabs>
    </div>

    {/* ===== DIALOGS ===== */}

      {/* Document Preview Dialog */}
      <Dialog open={!!previewDoc} onOpenChange={() => setPreviewDoc(null)}>
        <DialogContent className="rounded-2xl p-0 max-w-4xl max-h-[90vh] overflow-hidden border-none shadow-2xl bg-black/95">
          <div className="flex items-center justify-between p-4 bg-black/60">
            <div className="flex-1 min-w-0 mr-4">
              <p className="text-base font-semibold text-white truncate">{previewDoc?.fileName}</p>
              <p className="text-sm text-white/60">{previewDoc && formatFileSize(previewDoc.fileSize)}</p>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={previewDoc?.fileUrl}
                download={previewDoc?.fileName}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-lg text-white hover:bg-white/20 transition-colors"
              >
                <Download className="w-5 h-5" />
              </a>
              <button
                onClick={() => setPreviewDoc(null)}
                className="p-2 rounded-lg text-white hover:bg-white/20 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div className="flex items-center justify-center overflow-auto max-h-[calc(90vh-80px)]">
            {previewDoc && isPdf(previewDoc) ? (
              <iframe
                src={previewDoc.fileUrl}
                className="w-full h-[70vh]"
                title={previewDoc.fileName}
              />
            ) : previewDoc && isImage(previewDoc) ? (
              <img
                src={previewDoc.fileUrl}
                alt={previewDoc.fileName}
                className="max-w-full max-h-[70vh] object-contain"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-4 p-12">
                <FileText className="w-16 h-16 text-white/40" />
                <p className="text-white/60">Preview tidak tersedia untuk file ini</p>
                <a href={previewDoc?.fileUrl} download={previewDoc?.fileName} className="px-4 py-2 rounded-xl bg-primary text-white font-semibold">
                  Download
                </a>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isConfirmActivityOpen} onOpenChange={setIsConfirmActivityOpen}>

         <DialogContent className="rounded-[2.5rem] p-0 max-w-md overflow-hidden border-none shadow-2xl bg-white">

            <div className="bg-primary px-8 py-6 text-white relative">

               <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-bl-[80px]" />

               <DialogHeader>

                  <DialogTitle className="text-base font-extrabold text-white uppercase tracking-tight">Konfirmasi Aktivitas</DialogTitle>

                  <DialogDescription className="text-primary-foreground/70 font-medium mt-1">Apakah aktivitas ini sudah selesai?</DialogDescription>

               </DialogHeader>

            </div>

            <div className="p-8 space-y-6">

               <div className="text-center">

                  <div className="w-20 h-20 rounded-full bg-primary-soft mx-auto flex items-center justify-center mb-4">

                     <CheckCircle className="w-10 h-10 text-primary" />

                  </div>

                  <h3 className="text-base font-semibold uppercase">{activityToConfirm?.label}</h3>

                  <p className="text-muted-foreground font-medium mt-2">Klik "YA, SUDAH" untuk menandai selesai</p>

               </div>

               <div className="flex gap-4">

                  <Button variant="outline" className="flex-1 h-14 rounded-2xl font-semibold text-base" onClick={() => setIsConfirmActivityOpen(false)}>

                     Batal

                  </Button>

                  <Button className="flex-1 h-14 rounded-2xl font-semibold text-base bg-primary hover:bg-primary/90" onClick={handleConfirmActivity}>

                     YA, SUDAH

                  </Button>

               </div>

            </div>

         </DialogContent>

      </Dialog>

      {/* Jadwal kepulangan per orang */}
      <Dialog open={isPaxReturnOpen} onOpenChange={(val) => { setIsPaxReturnOpen(val); if (!val) { setPaxReturnEditingIdx(null); } }}>

         <DialogContent className="rounded-[2.5rem] p-0 max-w-lg overflow-hidden border-none shadow-2xl bg-white">

            <div className="bg-primary px-8 py-6 text-white relative">

               <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-bl-[80px]" />

               <DialogHeader>

                  <DialogTitle className="text-base font-extrabold text-white uppercase tracking-tight leading-tight">
                     Jadwal Orang
                  </DialogTitle>

                  <DialogDescription className="text-primary-foreground/70 font-medium mt-1">
                     Tanggal berangkat, tiba &amp; kota/rute untuk satu orang
                  </DialogDescription>

               </DialogHeader>

            </div>

            <div className="p-8 space-y-6">

               <div className="space-y-2">
                  <Label className="font-semibold text-[13px] uppercase text-foreground tracking-wider">Orang</Label>
                  <Select value={paxReturnForm.companionId} onValueChange={(v) => setPaxReturnForm(f => ({ ...f, companionId: v }))}>
                     <SelectTrigger className="h-14 border-none bg-muted font-semibold rounded-2xl px-6 text-base shadow-inner">
                        <SelectValue placeholder="Pilih orang..." />
                     </SelectTrigger>
                     <SelectContent>
                        {paxOptions.map((o) => (
                          <SelectItem key={o.id || "jastiper"} value={o.id} className="font-semibold">
                             {o.label}
                          </SelectItem>
                        ))}
                     </SelectContent>
                  </Select>
               </div>

               <div className="space-y-2">
                  <Label className="font-semibold text-[13px] uppercase text-foreground tracking-wider">Tanggal Tiba</Label>
                  <Input
                     type="date"
                     className="h-14 border-none bg-muted font-semibold rounded-2xl px-6 text-base shadow-inner"
                     value={paxReturnForm.date}
                     onChange={(e) => setPaxReturnForm(f => ({ ...f, date: e.target.value }))}
                  />
                  {hpDeadlineOf(paxReturnForm.date) && (
                     <p className="text-xs text-muted-foreground">
                       Tanggal berangkat otomatis: {format(hpDeadlineOf(paxReturnForm.date)!, "dd MMMM yyyy")} ({HP_LEAD_DAYS} hari sebelum tiba)
                     </p>
                  )}
               </div>

               <div className="space-y-2">
                  <Label className="font-semibold text-[13px] uppercase text-foreground tracking-wider">Kota / Rute</Label>
                  <Input
                     className="h-14 border-none bg-muted font-semibold rounded-2xl px-6 text-base shadow-inner"
                     placeholder="mis. Guangzhou → Jakarta"
                     value={paxReturnForm.notes}
                     onChange={(e) => setPaxReturnForm(f => ({ ...f, notes: e.target.value }))}
                  />
                  <p className="text-xs text-muted-foreground">
                     Catatan kota asal &amp; tujuan, karena tiap orang bisa beda rute.
                  </p>
               </div>

               <div className="space-y-2">
                  <Label className="font-semibold text-[13px] uppercase text-foreground tracking-wider">Tanggal Berangkat</Label>
                  <Input
                     type="date"
                     className="h-14 border-none bg-muted font-semibold rounded-2xl px-6 text-base shadow-inner"
                     value={paxReturnForm.departureDate}
                     onChange={(e) => setPaxReturnForm(f => ({ ...f, departureDate: e.target.value }))}
                  />
                  <p className="text-xs text-muted-foreground">
                    {paxReturnForm.departureDate
                      ? "Tanggal berangkat orang ini."
                      : "Kosongkan untuk ikut tanggal berangkat batch."}
                  </p>
               </div>

               <div className="space-y-2">
                  <Label className="font-semibold text-[13px] uppercase text-foreground tracking-wider">Batas Kirim HP</Label>
                  <Input
                     type="date"
                     className="h-14 border-none bg-muted font-semibold rounded-2xl px-6 text-base shadow-inner"
                     value={paxReturnForm.hpDeadline}
                     onChange={(e) => setPaxReturnForm(f => ({ ...f, hpDeadline: e.target.value }))}
                  />
                  <p className="text-xs text-muted-foreground">
                    {paxReturnForm.hpDeadline
                      ? "Batas beli & kirim HP yang kamu tentukan."
                      : hpDeadlineOf(paxReturnForm.date)
                        ? `Kosongkan untuk otomatis: ${format(hpDeadlineOf(paxReturnForm.date)!, "dd MMMM yyyy")} (${HP_LEAD_DAYS} hari sebelum tiba).`
                        : `Kosongkan untuk otomatis: ${HP_LEAD_DAYS} hari sebelum tanggal tiba.`}
                  </p>
               </div>

               <div className="flex gap-4">

                  <Button variant="outline" className="flex-1 h-14 rounded-2xl font-semibold text-base" onClick={() => setIsPaxReturnOpen(false)}>
                     Batal
                  </Button>

                  <Button
                     className="flex-1 h-14 rounded-2xl font-semibold text-base bg-primary hover:bg-primary/90"
                     disabled={!paxReturnForm.date && !paxReturnForm.hpDeadline}
                     onClick={savePaxReturn}
                  >
                     Simpan
                  </Button>

               </div>

            </div>

         </DialogContent>

      </Dialog>

      {/* Add Activity Dialog with Grid */}

      <Dialog open={isAddActivityOpen} onOpenChange={(val) => { setIsAddActivityOpen(val); if(!val) { setIsEditingActivity(false); setEditingActivityIdx(null); setNewActivityType(""); setCustomActivityType(""); } }}>
         <DialogContent className="rounded-[2.5rem] p-0 max-w-lg overflow-hidden border-none shadow-2xl bg-white">

            <div className="bg-primary px-8 py-6 text-white relative">

               <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-bl-[80px]" />

               <DialogHeader>

                  <DialogTitle className="text-base font-extrabold text-white uppercase tracking-tight leading-tight">
                     Atur Tanggal Aktivitas
                  </DialogTitle>

                  <DialogDescription className="text-primary-foreground/70 font-medium mt-1">
                     {editingActivityIdx === "departure" ? "Ubah tanggal keberangkatan" :
                      editingActivityIdx === "return" ? "Ubah tanggal kepulangan" :
                      "Atur tanggal aktivitas perjalanan"}
                  </DialogDescription>

               </DialogHeader>

            </div>

            <div className="p-8 space-y-6">

               {/* Activity Name */}
               <div className="flex items-center gap-3 p-4 rounded-2xl bg-muted">
                  <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center shrink-0">
                    {newActivityType === "berangkat" || newActivityType === "Berangkat" ? <Plane className="w-6 h-6 text-white" /> :
                     newActivityType === "pulang" || newActivityType === "Pulang" ? <Home className="w-6 h-6 text-white" /> :
                     newActivityType === "transfer_uang" ? <Banknote className="w-6 h-6 text-white" /> :
                     newActivityType === "pembelian_unit" ? <ShoppingBag className="w-6 h-6 text-white" /> :
                     newActivityType === "pelunasan_biaya" ? <CreditCard className="w-6 h-6 text-white" /> :
                     <CheckSquare className="w-6 h-6 text-white" />}
                  </div>
                  <div>
                     <p className="font-bold text-lg text-foreground">
                        {FIXED_ACTIVITIES.find(a => a.id === newActivityType || a.label === newActivityType)?.label || newActivityType}
                     </p>
                     <p className="text-sm text-muted-foreground">
                        {FIXED_ACTIVITIES.find(a => a.id === newActivityType || a.label === newActivityType)?.wajib ? "Wajib" : "Opsional"}
                     </p>
                  </div>
               </div>

               {/* Date Picker */}
               <div className="space-y-2">
                  <Label className="font-semibold text-[13px] uppercase text-foreground tracking-wider">Tanggal Aktivitas</Label>
                  <Input
                    type="date"
                    className="h-14 border-none bg-muted font-semibold rounded-2xl px-6 text-base shadow-inner"
                    value={newActivityDate}
                    min={editingActivityIdx === "return" ? batch.departureDate : undefined}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (editingActivityIdx === "return" && val < batch.departureDate) return;
                      setNewActivityDate(val);
                    }}
                  />
                  {editingActivityIdx === "return" && (
                    <p className="text-xs text-muted-foreground">
                      Tanggal minimal: {format(new Date(batch.departureDate), "dd MMMM yyyy")}
                    </p>
                  )}
               </div>

               {/* Action Buttons */}
               <div className="flex gap-4 pt-2">
                  <Button variant="outline" className="flex-1 h-14 rounded-2xl font-semibold text-base" onClick={() => {
                    setIsAddActivityOpen(false);
                    setNewActivityType("");
                    setCustomActivityType("");
                    setIsEditingActivity(false);
                    setEditingActivityIdx(null);
                  }}>
                     Batal
                  </Button>

                  <Button

                    className="flex-1 h-14 rounded-2xl font-semibold text-base bg-primary hover:bg-primary/90"

                    onClick={handleAddActivity}

                    disabled={!newActivityType || (newActivityType === "Lainnya" && !customActivityType)}

                  >

                     {isEditingActivity ? <Edit className="w-5 h-5 mr-2" /> : <Plus className="w-5 h-5 mr-2" />} {isEditingActivity ? "Simpan" : "Tambah"}

                  </Button>

               </div>

            </div>

         </DialogContent>

      </Dialog>

      {/* Add Sale Dialog */}

      {/* Dialog Catat/Edit Penjualan */}

      <Dialog open={isAddingSale || isEditSaleOpen} onOpenChange={(open) => { if(!open) { setIsAddingSale(false); setIsEditSaleOpen(false); setEditingSaleId(null); } }}>

         <DialogContent className="rounded-[2.5rem] p-0 max-w-xl overflow-hidden border-none shadow-2xl bg-white">

            <div className={cn("px-8 py-6 text-white relative", isEditSaleOpen ? "bg-primary" : "bg-foreground")}>

               <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-bl-[80px]" />

               <DialogHeader>

                  <DialogTitle className="text-base font-extrabold text-white uppercase tracking-tight leading-tight">{isEditSaleOpen ? "Edit Data Penjualan" : "Catat Penjualan Unit"}</DialogTitle>

                  <DialogDescription className={cn("text-sm font-medium mt-1", isEditSaleOpen ? "text-primary-foreground/70" : "text-muted-foreground")}>Pilih unit yang terjual dan tentukan seller</DialogDescription>

               </DialogHeader>

            </div>

            <div className="p-8 space-y-6 max-h-[75vh] overflow-y-auto custom-scrollbar">

               {/* Unit Selection */}

               <div className="space-y-3">

                  <Label className="font-semibold text-[13px] uppercase text-foreground tracking-wider">Pilih Unit</Label>

                  <Select 

                    value={saleForm.costItemId} 

                    onValueChange={v => setSaleForm({...saleForm, costItemId: v})}

                    disabled={isEditSaleOpen}

                  >

                     <SelectTrigger className="h-14 border-none bg-muted font-semibold rounded-2xl text-base px-6 shadow-inner">

                        <SelectValue placeholder="PILIH UNIT..." />

                     </SelectTrigger>

                     <SelectContent className="rounded-2xl shadow-xl">

                        {availableUnits.map(u => (

                          <SelectItem key={u.id} value={String(u.id)} className="font-medium py-3 text-base uppercase">

                            {u.itemName} {u.imei ? `(IMEI: ${u.imei})` : ""}

                          </SelectItem>

                        ))}

                        {isEditSaleOpen && (

                          <SelectItem value={saleForm.costItemId} className="font-medium py-3 text-base uppercase">

                            {costs.find(c => String(c.id) === saleForm.costItemId)?.itemName} {costs.find(c => String(c.id) === saleForm.costItemId)?.imei ? `(IMEI: ${costs.find(c => String(c.id) === saleForm.costItemId)?.imei})` : ""} (Unit Saat Ini)

                          </SelectItem>

                        )}

                        {availableUnits.length === 0 && !isEditSaleOpen && (

                          <div className="p-4 text-center text-muted-foreground font-medium text-base">Semua unit sudah terjual!</div>

                        )}

                     </SelectContent>

                  </Select>

               </div>

               {/* Seller Selection */}

               <div className="space-y-3">

                  <div className="flex items-center justify-between px-1">

                    <Label className="font-semibold text-[13px] uppercase text-foreground tracking-wider">Seller / Pembeli</Label>

                    {!isAddingNewSeller ? (

                      <button onClick={() => setIsAddingNewSeller(true)} className="text-[12px] font-semibold text-primary uppercase hover:underline">+ Seller Baru</button>

                    ) : (

                      <button onClick={() => setIsAddingNewSeller(false)} className="text-[12px] font-semibold text-destructive uppercase hover:underline">Batal</button>

                    )}

                  </div>

                  {isAddingNewSeller ? (

                    <div className="flex gap-2 animate-in slide-in-from-top-2">

                      <Input 

                        placeholder="Nama seller baru..." 

                        className="h-14 border-none bg-muted font-semibold rounded-2xl px-6 text-base shadow-inner flex-1"

                        value={newSellerName}

                        onChange={e => setNewSellerName(e.target.value)}

                      />

                      <Button onClick={handleCreateSeller} className="h-14 w-14 rounded-2xl bg-primary hover:bg-primary/90 shadow-lg p-0">

                        <Check className="w-6 h-6 text-white" />

                      </Button>

                    </div>

                  ) : (

                    <Select value={saleForm.sellerId} onValueChange={v => setSaleForm({...saleForm, sellerId: v})}>

                       <SelectTrigger className="h-14 border-none bg-muted font-semibold rounded-2xl text-base px-6 shadow-inner">

                          <SelectValue placeholder="PILIH SELLER..." />

                       </SelectTrigger>

                       <SelectContent className="rounded-2xl shadow-xl">

                          {sellers.map(s => (

                            <SelectItem key={s.id} value={String(s.id)} className="font-medium py-3 text-base uppercase">

                              {s.name}

                            </SelectItem>

                          ))}

                       </SelectContent>

                    </Select>

                  )}

               </div>

               {/* Price & Payment Grid */}

               <div className="grid grid-cols-1 gap-6">

                  <div className="space-y-3">

                    <Label className="font-semibold text-[13px] uppercase text-foreground tracking-wider">Harga Jual (Rp)</Label>

                    <div className="relative">

                       <span className="absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-muted-foreground">Rp</span>

                       <Input

                         type="text"

                         className="h-14 border-none bg-muted font-semibold rounded-2xl text-base pl-10 text-foreground shadow-inner"

                         value={formatNumber(saleForm.sellingPrice)}

                         onChange={e => setSaleForm({...saleForm, sellingPrice: parseNumber(e.target.value)})}

                       />

                    </div>

                  </div>

                  <div className="p-6 rounded-[2rem] bg-muted text-foreground space-y-4 shadow-inner">

                    <div className="flex items-center justify-between">

                       <span className="text-[13px] font-semibold uppercase text-muted-foreground tracking-widest">Status Bayar</span>

                       <div className="flex bg-white p-1 rounded-xl border border-border">

                          <button type="button" onClick={() => setSaleForm({...saleForm, paymentStatus: "lunas"})} className={cn("px-5 py-2 rounded-lg text-[12px] font-semibold uppercase transition-all", saleForm.paymentStatus === "lunas" ? "bg-success text-white shadow-lg" : "text-muted-foreground")}>Lunas</button>

                          <button type="button" onClick={() => setSaleForm({...saleForm, paymentStatus: "dp"})} className={cn("px-5 py-2 rounded-lg text-[12px] font-semibold uppercase transition-all", saleForm.paymentStatus === "dp" ? "bg-warning text-white shadow-lg" : "text-muted-foreground")}>DP</button>

                       </div>

                    </div>

                    {saleForm.paymentStatus === "dp" && (

                      <div className="space-y-3 animate-in fade-in duration-300">

                         <div className="relative">

                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-muted-foreground">Rp</span>

                            <Input type="text" className="h-12 border-none bg-white font-semibold rounded-xl text-base pl-12 text-foreground shadow-inner" placeholder="Jumlah DP..." value={formatNumber(saleForm.paidAmount)} onChange={e => setSaleForm({...saleForm, paidAmount: parseNumber(e.target.value)})} />

                         </div>

                         <div className="flex justify-between items-center px-1">

                            <span className="text-[12px] font-semibold text-muted-foreground uppercase">Sisa Tagihan:</span>

                            <span className="text-base font-semibold text-warning">{formatCurrency((parseInt(saleForm.sellingPrice || "0")) - (parseInt(saleForm.paidAmount || "0")))}</span>

                         </div>

                      </div>

                    )}

                  </div>

               </div>

               {/* Sale Date */}

               <div className="space-y-3">

                  <Label className="font-semibold text-[13px] uppercase text-foreground tracking-wider">Tanggal Penjualan</Label>

                  <Input

                    type="date"

                    className="h-14 border-none bg-muted font-semibold rounded-2xl px-6 text-base shadow-inner"

                    value={saleForm.saleDate}

                    onChange={e => setSaleForm({...saleForm, saleDate: e.target.value})}

                  />

               </div>

            </div>

            <div className="p-8 pt-0">

               <Button

                 className={cn(

                   "w-full h-18 rounded-[2rem] font-semibold text-base shadow-2xl uppercase transition-all",

                   isEditSaleOpen ? "bg-primary hover:bg-primary/90 text-white" : "bg-foreground hover:bg-foreground/80 text-white"

                 )}

                 onClick={isEditSaleOpen ? handleEditSale : handleAddSale}

                 disabled={createSale.isPending || updateSale.isPending || (!isEditSaleOpen && (!saleForm.costItemId || !saleForm.sellerId))}

               >

                  {createSale.isPending || updateSale.isPending ? <Loader2 className="w-6 h-6 animate-spin" /> : isEditSaleOpen ? "PERBARUI DATA" : "SIMPAN PENJUALAN"}

               </Button>

            </div>

         </DialogContent>

      </Dialog>

      {/* Jadikan Selesai Dialog */}
      <Dialog open={isFinishBatchOpen} onOpenChange={(v) => { setIsFinishBatchOpen(v); if(v) { setFinishErrorBiaya(""); setFinishErrorAktivitas(""); setFinishErrorUnit(""); } }}>
         <DialogContent className="rounded-[2.5rem] p-0 max-w-md overflow-hidden border-none shadow-2xl bg-white">
            <div className="bg-primary px-8 py-6 text-white relative">
               <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-bl-[80px]" />
               <DialogHeader>
                  <DialogTitle className="text-base font-extrabold text-white uppercase tracking-tight">Selesaikan Batch</DialogTitle>
                  <DialogDescription className="text-primary-foreground/70 font-medium mt-1">Pastikan semua syarat terpenuhi sebelum menyelesaikan</DialogDescription>
               </DialogHeader>
            </div>
            <div className="p-8 space-y-4">
               {/* Info note */}
               <div className="bg-primary-soft rounded-xl p-4">
                  <p className="text-sm font-medium text-primary">
                     Batch akan ditandai SELESAI. Pastikan: (1) semua slot unit terisi, (2) semua biaya lunas, (3) semua aktivitas di timeline dicentang selesai, (4) semua orang sudah berangkat dan sudah sampai membawa HP.
                  </p>
               </div>

               {/* Error: Unit belum terisi penuh */}
               {finishErrorUnit && (
                  <div className="bg-destructive-soft border border-destructive/20 rounded-xl p-3">
                     <p className="text-base font-bold text-destructive">Unit Belum Lengkap</p>
                     <p className="text-sm font-semibold text-destructive/80 mt-1">{finishErrorUnit}. Tambah unit di tab Unit.</p>
                  </div>
               )}

               {/* Error: Biaya belum lunas */}
               {finishErrorBiaya && (
                  <div className="bg-destructive-soft border border-destructive/20 rounded-xl p-3">
                     <p className="text-base font-bold text-destructive">Biaya Belum Lunas</p>
                     <p className="text-sm font-semibold text-destructive/80 mt-1">{finishErrorBiaya}. Selesaikan di tab Biaya.</p>
                  </div>
               )}

               {/* Error: Aktivitas belum selesai */}
               {finishErrorAktivitas && (
                  <div className="bg-destructive-soft border border-destructive/20 rounded-xl p-3">
                     <p className="text-base font-bold text-destructive">Aktivitas Belum Selesai</p>
                     <p className="text-sm font-semibold text-destructive/80 mt-1">{finishErrorAktivitas}. Centang selesai di timeline.</p>
                  </div>
               )}

               <div className="flex gap-3 pt-2">
                  <Button variant="outline" className="flex-1 h-12 rounded-2xl font-semibold text-base" onClick={() => setIsFinishBatchOpen(false)}>
                     Batal
                  </Button>
                  <Button
                    className="flex-1 h-12 rounded-2xl font-semibold text-base bg-primary hover:bg-primary/90"
                    onClick={handleFinishBatch}
                  >
                     Konfirmasi
                  </Button>
               </div>
            </div>
         </DialogContent>
      </Dialog>

      {/* Hapus Batch Dialog */}
      <AlertDialog open={isDeleteBatchOpen} onOpenChange={setIsDeleteBatchOpen}>
         <AlertDialogContent className="rounded-[2.5rem] max-w-md border-none shadow-2xl">
            <AlertDialogHeader>
               <div className="flex items-center gap-3 mb-2">
                  <div className="w-10 h-10 rounded-full bg-destructive-soft flex items-center justify-center shrink-0">
                     <AlertCircle className="w-5 h-5 text-destructive" />
                  </div>
                  <AlertDialogTitle className="text-lg font-bold">Hapus Batch?</AlertDialogTitle>
               </div>
               <AlertDialogDescription className="text-base">
                  Batch "{batch?.batch_name}" akan dihapus permanen beserta semua data unit, biaya, dan penjualan. Tindakan ini tidak bisa dibatalkan.
               </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="mt-4 gap-2">
               <AlertDialogCancel className="rounded-xl h-11 font-semibold">Batal</AlertDialogCancel>
               <AlertDialogAction
                 className="rounded-xl h-11 font-semibold bg-destructive hover:bg-destructive/90"
                 onClick={() => {
                    if (batch) deleteBatch.mutate(batch.id);
                    setIsDeleteBatchOpen(false);
                 }}
               >
                  Ya, Hapus
               </AlertDialogAction>
            </AlertDialogFooter>
         </AlertDialogContent>
      </AlertDialog>

      <BatchFormDialog
        open={isEditBatchOpen}
        onOpenChange={(val) => {
          setIsEditBatchOpen(val);
        }}
        editBatch={batch}
      />

    </div>

  );

}

