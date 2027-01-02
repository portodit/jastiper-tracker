import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const API_BASE = "/api";

// Generate unique session ID for AI chat
const AI_SESSION_KEY = "jastiper_ai_session";
function getAISessionId(): string {
  let sessionId = localStorage.getItem(AI_SESSION_KEY);
  if (!sessionId) {
    sessionId = `ai_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    localStorage.setItem(AI_SESSION_KEY, sessionId);
  }
  return sessionId;
}

async function fetchApi(url: string, options?: RequestInit, useAISession = false) {
  const token = localStorage.getItem("jt_token");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options?.headers,
  };

  // Add AI session header if this is an AI endpoint
  if (useAISession && (url.includes("/ai/") || url.includes("/ai/parse"))) {
    headers["x-session-id"] = getAISessionId();
  }

  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    localStorage.removeItem("jt_token");
    // Save intended URL so we can redirect back after login
    if (window.location.pathname !== "/login") {
      sessionStorage.setItem("redirectAfterLogin", window.location.pathname);
    }
    window.location.href = "/login";
    throw { status: 401, error: "Sesi telah berakhir, silakan login kembali" };
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Request failed" }));
    throw { status: res.status, ...err };
  }

  return res.json();
}

// Types
export interface JastiperProfile {
  id: number;
  jastiperCode: string;
  name: string;
  whatsapp: string | null;
  instagram: string | null;
  threadsUsername: string | null;
  createdAt: string;
}

export interface JastiperBatch {
  id: number;
  profileId: number;
  batchName: string;
  batchOrder: number;
  batchCode: string | null;
  country: string | null;
  city: string | null;
  storeName: string | null;
  departureDate: string;
  returnDate: string;
  totalDays: number;
  totalUnit: number;
  procurementMethod: string | null;
  status: "deal" | "berangkat" | "beli" | "kirim" | "sampai" | "selesai" | "tutup";
  notes: string | null;
  optionalEvents?: Array<{type: string; date: string; notes?: string; isCompleted?: boolean; companionId?: number | null; travelerName?: string; hpDeadline?: string; isDeparted?: boolean}>;
  closeReason?: string | null;
  companionIds?: number[];
  createdBy?: string | null;
  updatedBy?: string | null;
  createdAt: string;
}

export type JastiperBatchInput = Omit<
  JastiperBatch,
  "id" | "totalDays" | "createdAt" | "batchOrder" | "batchCode" | "storeName" | "procurementMethod"
> & {
  storeName?: string | null;
  procurementMethod?: string;
  sentHpSeller?: string | null;
  companionIds?: number[];
};

// Kawan jastiper: orang yang ikut traveling bersama. Milik satu jastiper saja.
export interface Companion {
  id: number;
  profileId: number;
  name: string;
  createdAt: string;
}

export interface Unit {
  id: number;
  batchId: number;
  model: string;
  region: string | null;
  imei: string | null;
  color: string | null;
  purchasePrice: number;
  servis: Servis[];
  createdAt: string;
}

export interface Servis {
  id: number;
  unitId: number;
  type: "housing" | "suntik_tagon" | "lcd";
  price: number;
}

export type Currency =
  | "IDR" | "RMB" | "YEN" | "JPY" | "RM" | "MYR" | "SGD"
  | "USD" | "EUR" | "THB" | "VND" | "KRW" | "HKD" | "TWD";

export type CostCategory = "unit" | "ongkir_cina" | "ongkir_indo" | "fee_jastip" | "pajak" | "servis" | "dus";

export interface CostItem {
  id: number;
  batchId: number;
  unitId: number | null;
  unitIds?: number[] | null; // array of unit IDs for pajak items
  unitAmounts?: Record<number, number> | null; // per-unit amounts for custom division
  individuId: number | null;
  category: string;
  itemName: string;
  amount: number;
  quantity: number;
  paidAmount: number;
  isPaid: boolean;
  paidDate: string | null;
  // Extended fields
  currency?: string;
  exchangeRate?: number | string;
  originalAmount?: number | null;
  series?: string | null;
  country?: string | null;
  note?: string | null;
  iphoneId?: number | null;
  companionId?: number | null; // pemilik unit: null = milik jastiper, isi = id kawan
  // Joined from units
  imei?: string | null;
  color?: string | null;
  unitImei?: string | null;
  unitModel?: string | null;
  unitSeries?: string | null;
}

export interface Seller {
  id: number;
  name: string;
  createdAt: string;
}

export interface Sale {
  id: number;
  unitId: number;
  sellerId: number;
  sellingPrice: number;
  paidAmount: number;
  paymentStatus: string;
  profit: number;
  seller?: Seller;
  unit?: Unit;
  itemName?: string;
  imei?: string;
  saleDate?: string;
  createdAt: string;
}

export interface IphoneModel {
  id: number;
  series: string;
  variant: string;
  storage: string;
  projectedPrice: number | null;
  createdAt: string;
}

export interface IphoneColorVariant {
  id: number;
  modelId: number | null;
  colorId: number | null;
  color: string | null;
  fullName: string;
  series: string | null;
  variant: string | null;
  storage: string | null;
}

export interface Supplier {
  id: number;
  name: string;
  location: string;
  country: string;
  notes: string | null;
  createdAt: string;
}

export interface OfflineStore {
  id: number;
  name: string;
  location: string;
  country: string;
  notes: string | null;
  createdAt: string;
}

export interface City {
  id: number;
  name: string;
  country: string;
  createdAt: string;
}

export type StoreType = "offline" | "online" | "sent_hp";

export interface MasterStore {
  id: number;
  name: string;
  type: StoreType;
  country: string | null;
  createdAt: string;
}

export interface ServiceMaster {
  id: number;
  serviceName: string;
  seriesGroup: string;
  price: number;
  createdAt: string;
}

export interface BatchDocument {
  id: number;
  batchId: number;
  category: string;
  fileName: string;
  fileType: string;
  fileUrl: string;
  fileSize: number;
  createdAt: string;
}

export interface Individu {
  id: number;
  batchId: number;
  name: string;
  createdAt: string;
}

export interface InvoiceItem {
  id: number;
  invoiceId: number;
  unitId: number | null;
  saleId: number | null;
  itemName: string;
  imei: string | null;
  color: string | null;
  storage: string | null;
  quantity: number;
  unitPrice: number;
  isAccessory: boolean;
}

export interface Invoice {
  id: number;
  invoiceNumber: string;
  profileId: number | null;
  batchId: number | null;
  sellerId: number | null;
  customerName: string;
  customerPhone: string | null;
  customerEmail: string | null;
  customerAddress: string | null;
  subtotal: number;
  discountAmount: number;
  discountCode: string | null;
  shippingCost: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  paymentMethod: string | null;
  paymentReference: string | null;
  paymentStatus: string;
  channel: string | null;
  notes: string | null;
  paymentProofUrl: string | null;
  documentationUrls: string | null;
  invoiceDate: string | null;
  dueDate: string | null;
  paidAt: string | null;
  createdAt: string;
  items?: InvoiceItem[];
}

export interface BatchDetail {
  batch: JastiperBatch;
  profile: JastiperProfile | null;
  units: Unit[];
  costs: CostItem[];
  sales: Sale[];
  individues: Individu[];
  companions: Companion[];
  summary: {
    totalModal: number;
    totalModalLunas: number;
    totalKekurangan: number;
    totalOmzet: number;
    totalProfit: number;
    projectedRevenue: number;
    realizedProfit: number;
    projectedProfit: number;
    profitIsProjected: boolean;
    totalUnits: number;
    totalSold: number;
    // Breakdown
    totalOngkirCina: number;
    totalOngkirIndo: number;
    totalFeeJastip: number;
    totalPajak: number;
    totalServis: number;
    totalDus: number;
    unitCount: number;
  };
}

export interface ProfileWithBatches {
  profile: JastiperProfile;
  batches: JastiperBatch[];
}

export interface BatchFinance {
  totalUnits: number;
  soldUnits: number;
  unsoldUnits: number;
  totalModal: number;
  totalModalLunas: number;
  totalPaid: number;
  totalKekurangan: number;
  totalOmzet: number;
  projectedRevenue: number;
  projectedUnits: number;
  unitsWithoutProjection: number;
  realizedProfit: number;
  projectedProfit: number;
  profit: number;
  profitIsProjected: boolean;
}

export interface JastiperSummary {
  profile: JastiperProfile;
  batches: (JastiperBatch & { finance: BatchFinance; pax: number; costs?: CostItem[] })[];
  salesUnitIds: number[];
  stats: {
    totalBatches: number;
    ongoingUnits: number;
    soldUnits: number;
    totalUnits: number;
    unitsWithoutCost: number;
    totalModal: number;
    totalModalLunas: number;
    totalKekurangan: number;
    totalOmzet: number;
    projectedRevenue: number;
    totalProfit: number;
    totalPax: number;
  };
}

// API Functions
export const api = {
  // Profiles
  getProfiles: () => fetchApi("/jastiper-profiles"),
  getJastiperSummaries: () => fetchApi("/jastiper-profiles/summary"),
  getProfile: (id: number) => fetchApi(`/jastiper-profiles/${id}`),
  createProfile: (data: { name: string; whatsapp?: string; instagram?: string; threadsUsername?: string }) =>
    fetchApi("/jastiper-profiles", { method: "POST", body: JSON.stringify(data) }),
  updateProfile: (id: number, data: Partial<{ name: string; whatsapp: string; instagram: string; threadsUsername: string }>) =>
    fetchApi(`/jastiper-profiles/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteProfile: (id: number) =>
    fetchApi(`/jastiper-profiles/${id}`, { method: "DELETE" }),

  // Kawan jastiper (terisolasi per jastiper)
  getCompanions: (profileId: number, q?: string) => {
    const query = new URLSearchParams({ profileId: String(profileId) });
    if (q) query.set("q", q);
    return fetchApi(`/companions?${query}`);
  },
  createCompanion: (profileId: number, name: string) =>
    fetchApi("/companions", { method: "POST", body: JSON.stringify({ profileId, name }) }),
  updateCompanion: (id: number, name: string) =>
    fetchApi(`/companions/${id}`, { method: "PATCH", body: JSON.stringify({ name }) }),
  deleteCompanion: (id: number) =>
    fetchApi(`/companions/${id}`, { method: "DELETE" }),

  // Batches
  getBatches: (params?: { profileId?: number; month?: string }) => {    const query = new URLSearchParams();
    if (params?.profileId) query.set("profileId", String(params.profileId));
    if (params?.month) query.set("month", params.month);
    return fetchApi(`/batches?${query}`);
  },
  getBatch: (id: number) => fetchApi(`/batches/${id}`),
  createBatch: (data: JastiperBatchInput) =>
    fetchApi("/batches", { method: "POST", body: JSON.stringify(data) }),
  updateBatch: (id: number, data: Partial<JastiperBatch> & { sentHpSeller?: string | null }) =>
    fetchApi(`/batches/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteBatch: (id: number) =>
    fetchApi(`/batches/${id}`, { method: "DELETE" }),

  // Units
  createUnit: (data: { batchId: number; model: string; purchasePrice: number; imei: string; color: string; region?: string }) =>
    fetchApi("/units", { method: "POST", body: JSON.stringify(data) }),
  updateUnit: (id: number, data: Partial<Unit>) =>
    fetchApi(`/units/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteUnit: (id: number) =>
    fetchApi(`/units/${id}`, { method: "DELETE" }),

  // Servis
  createServis: (data: Omit<Servis, "id">) =>
    fetchApi("/units/servis", { method: "POST", body: JSON.stringify(data) }),
  updateServis: (id: number, data: Partial<Servis>) =>
    fetchApi("/units/servis/${id}", { method: "PATCH", body: JSON.stringify(data) }),
  deleteServis: (id: number) =>
    fetchApi(`/units/servis/${id}`, { method: "DELETE" }),

  // Costs
  getCosts: (batchId: number) => fetchApi(`/costs?batchId=${batchId}`),
  createCost: (data: Omit<CostItem, "id" | "unitImei" | "unitModel" | "unitSeries"> & { unitId?: number | null }) =>
    fetchApi("/costs", { method: "POST", body: JSON.stringify(data) }),
  updateCost: (id: number, data: Partial<CostItem> & { imei?: string; color?: string }) =>
    fetchApi(`/costs/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteCost: (id: number) =>
    fetchApi(`/costs/${id}`, { method: "DELETE" }),

  // Sellers
  getSellers: () => fetchApi("/sellers"),
  createSeller: (data: { name: string }) =>
    fetchApi("/sellers", { method: "POST", body: JSON.stringify(data) }),
  deleteSeller: (id: number) =>
    fetchApi(`/sellers/${id}`, { method: "DELETE" }),

  // Sales
  createSale: (data: { unitId: number; sellerId: number; sellingPrice: number; paidAmount?: number; paymentStatus?: string; saleDate?: string }) =>
    fetchApi("/sales", { method: "POST", body: JSON.stringify(data) }),
  updateSale: (id: number, data: Partial<Sale>) =>
    fetchApi(`/sales/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteSale: (id: number) =>
    fetchApi(`/sales/${id}`, { method: "DELETE" }),

  // Individus
  getIndividus: (batchId: number) => fetchApi(`/individus?batchId=${batchId}`),
  createIndividu: (data: { batchId: number; name: string }) =>
    fetchApi("/individus", { method: "POST", body: JSON.stringify(data) }),
  updateIndividu: (id: number, data: { name: string }) =>
    fetchApi(`/individus/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteIndividu: (id: number) =>
    fetchApi(`/individus/${id}`, { method: "DELETE" }),

  // AI
  recommendLogistics: (city: string) =>
    fetchApi("/ai/recommend-logistics", { method: "POST", body: JSON.stringify({ city }) }, true),

  parseJastiper: (data: { text: string; context?: any }) =>
    fetchApi("/ai/parse", { method: "POST", body: JSON.stringify(data) }, true),

  parseAiOrder: (data: { text: string; batchRef?: string }) =>
    fetchApi("/ai/order/parse", { method: "POST", body: JSON.stringify(data) }, true),

  saveAiOrder: (data: { order: any }) =>
    fetchApi("/ai/order/save", { method: "POST", body: JSON.stringify(data) }, true),

  aiInsight: (data: { text: string; defaultPeriod?: { year: number; month: number } | null }) =>
    fetchApi("/ai/insight", { method: "POST", body: JSON.stringify(data) }, true),

  // Targets
  getTarget: (month: string) => fetchApi(`/targets/${month}`),
  updateTarget: (month: string, data: { monthlyTarget?: number; weeklyTarget?: number }) =>
    fetchApi(`/targets/${month}`, { method: "PUT", body: JSON.stringify(data) }),

  // Master Data
  getIphoneModels: () => fetchApi("/master-data/iphone-models"),
  updateIphoneModel: (id: number, data: { projectedPrice?: number | null }) =>
    fetchApi(`/master-data/iphone-models/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  getIphoneColorVariants: () => fetchApi("/master-data/iphone-color-variants"),
  getSuppliers: () => fetchApi("/master-data/suppliers"),
  createSupplier: (data: { name: string; location: string; country: string; notes?: string }) =>
    fetchApi("/master-data/suppliers", { method: "POST", body: JSON.stringify(data) }),
  updateSupplier: (id: number, data: { name: string; location: string; country: string; notes?: string }) =>
    fetchApi(`/master-data/suppliers/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteSupplier: (id: number) =>
    fetchApi(`/master-data/suppliers/${id}`, { method: "DELETE" }),
  getOfflineStores: () => fetchApi("/master-data/offline-stores"),
  createOfflineStore: (data: { name: string; location: string; country: string; notes?: string }) =>
    fetchApi("/master-data/offline-stores", { method: "POST", body: JSON.stringify(data) }),
  updateOfflineStore: (id: number, data: { name: string; location: string; country: string; notes?: string }) =>
    fetchApi(`/master-data/offline-stores/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteOfflineStore: (id: number) =>
    fetchApi(`/master-data/offline-stores/${id}`, { method: "DELETE" }),
  getCities: (country?: string) => fetchApi(`/master-data/cities${country ? `?country=${encodeURIComponent(country)}` : ""}`),
  createCity: (data: { name: string; country: string }) =>
    fetchApi("/master-data/cities", { method: "POST", body: JSON.stringify(data) }),
  deleteCity: (id: number) =>
    fetchApi(`/master-data/cities/${id}`, { method: "DELETE" }),
  getStores: (type?: StoreType) =>
    fetchApi(`/master-data/stores${type ? `?type=${encodeURIComponent(type)}` : ""}`),
  createStore: (data: { name: string; type: StoreType; country?: string }) =>
    fetchApi("/master-data/stores", { method: "POST", body: JSON.stringify(data) }),
  getMasterServices: () => fetchApi("/master-data/services"),

  // Invoices
  getInvoices: (params?: { profileId?: number; batchId?: number; status?: string }) => {
    const query = new URLSearchParams();
    if (params?.profileId) query.set("profileId", String(params.profileId));
    if (params?.batchId) query.set("batchId", String(params.batchId));
    if (params?.status) query.set("status", params.status);
    return fetchApi(`/invoices${query.toString() ? `?${query}` : ""}`);
  },
  getInvoice: (id: number) => fetchApi(`/invoices/${id}`),
  getInvoiceCustomers: () => fetchApi("/invoices/customers"),
  getSellableUnits: () => fetchApi("/costs/sellable"),
  createInvoice: (data: Record<string, unknown>) =>
    fetchApi("/invoices", { method: "POST", body: JSON.stringify(data) }),
  updateInvoice: (id: number, data: Record<string, unknown>) =>
    fetchApi(`/invoices/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteInvoice: (id: number) =>
    fetchApi(`/invoices/${id}`, { method: "DELETE" }),
  uploadInvoiceFiles: (files: File[]) => {
    const formData = new FormData();
    files.forEach((f) => formData.append("files", f));
    const token = localStorage.getItem("jt_token");
    return fetch("/api/invoices/upload", {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    }).then(async (res) => {
      if (!res.ok) throw new Error("Upload failed");
      return res.json();
    });
  },

  // Batch Documents
  getDocuments: (batchId: number) => fetchApi(`/batches/${batchId}/documents`),
  uploadDocuments: (batchId: number, files: File[], category: string) => {
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));
    formData.append("category", category);
    const token = localStorage.getItem("jt_token");
    return fetch(`${API_BASE}/batches/${batchId}/documents`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    }).then(async (res) => {
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Upload failed" }));
        throw { status: res.status, ...err };
      }
      return res.json();
    });
  },
  deleteDocument: (batchId: number, docId: number) =>
    fetchApi(`/batches/${batchId}/documents/${docId}`, { method: "DELETE" }),
};

// React Query Hooks
export function useProfiles() {
  return useQuery({
    queryKey: ["profiles"],
    queryFn: () => api.getProfiles() as Promise<{ profiles: JastiperProfile[] }>,
  });
}

export function useJastiperSummaries() {
  return useQuery({
    queryKey: ["jastiper-summaries"],
    queryFn: () => api.getJastiperSummaries() as Promise<{ summaries: JastiperSummary[] }>,
  });
}

export function useProfile(id: number) {
  return useQuery({
    queryKey: [ "profile", id ],
    queryFn: () => api.getProfile(id) as Promise<ProfileWithBatches>,
    enabled: !!id,
  });
}

export function useCreateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; whatsapp?: string; instagram?: string; threadsUsername?: string }) =>
      api.createProfile(data) as Promise<JastiperProfile>,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profiles"] });
    },
  });
}

export function useDeleteProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.deleteProfile(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profiles"] });
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<{ name: string; whatsapp: string; instagram: string; threadsUsername: string }> }) =>
      api.updateProfile(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profiles"] });
    },
  });
}

export function useBatches(params?: { profileId?: number; month?: string }) {
  return useQuery({
    queryKey: ["batches", params],
    queryFn: () => api.getBatches(params) as Promise<{ batches: JastiperBatch[] }>,
  });
}

// Kawan milik satu jastiper — query dikunci ke profileId supaya tidak lintas jastiper
export function useCompanions(profileId: number | null | undefined) {
  return useQuery({
    queryKey: ["companions", profileId ?? null],
    queryFn: () => api.getCompanions(profileId!) as Promise<{ companions: Companion[] }>,
    enabled: !!profileId,
  });
}

export function useCreateCompanion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { profileId: number; name: string }) =>
      api.createCompanion(data.profileId, data.name) as Promise<{ companion: Companion; created: boolean }>,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["companions", variables.profileId] });
    },
  });
}

export function useDeleteCompanion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.deleteCompanion(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["companions"] });
    },
  });
}

export function useBatch(id: number) {
  return useQuery({
    queryKey: ["batch", id],
    queryFn: () => api.getBatch(id) as Promise<BatchDetail>,
    enabled: !!id,
  });
}

export function useCreateBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof api.createBatch>[0]) => api.createBatch(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["batches"] });
      queryClient.invalidateQueries({ queryKey: ["profiles"] });
      queryClient.invalidateQueries({ queryKey: ["jastiper-profiles"] });
    },
  });
}

export function useUpdateBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Parameters<typeof api.updateBatch>[1] }) =>
      api.updateBatch(id, data),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["batch", id] });
      queryClient.invalidateQueries({ queryKey: ["batches"] });
    },
  });
}

export function useCreateUnit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof api.createUnit>[0]) => api.createUnit(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["batch"] });
    },
  });
}

export function useDeleteUnit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.deleteUnit(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["batch"] });
    },
  });
}

export function useCreateCost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof api.createCost>[0]) => api.createCost(data),
    onSuccess: () => {
      // Invalidate all batch queries to ensure UI refreshes
      queryClient.invalidateQueries({ queryKey: ["batch"] });
      queryClient.invalidateQueries({ queryKey: ["batches"] });
    },
  });
}

export function useUpdateCost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Parameters<typeof api.updateCost>[1] }) =>
      api.updateCost(id, data),
    onSuccess: () => {
      // Invalidate all batch queries to ensure UI refreshes
      queryClient.invalidateQueries({ queryKey: ["batch"] });
      queryClient.invalidateQueries({ queryKey: ["batches"] });
      queryClient.invalidateQueries({ queryKey: ["batch", /^\d+$/] });
    },
  });
}

export function useDeleteCost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.deleteCost(id),
    onSuccess: () => {
      // Invalidate all batch queries to ensure UI refreshes
      queryClient.invalidateQueries({ queryKey: ["batch"] });
      queryClient.invalidateQueries({ queryKey: ["batches"] });
    },
  });
}

export function useSellers() {
  return useQuery({
    queryKey: ["sellers"],
    queryFn: () => api.getSellers() as Promise<Seller[]>,
  });
}

export function useCreateSeller() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string }) => api.createSeller(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sellers"] });
    },
  });
}

export function useCreateSale() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof api.createSale>[0]) => api.createSale(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["batch"] });
    },
  });
}

export function useUpdateSale() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Parameters<typeof api.updateSale>[1] }) =>
      api.updateSale(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["batch"] });
    },
  });
}

export function useDeleteSale() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.deleteSale(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["batch"] });
    },
  });
}

export function useDeleteBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.deleteBatch(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["batches"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}
export function useIphoneModels() {
  return useQuery({
    queryKey: ["iphone-models"],
    queryFn: () => api.getIphoneModels() as Promise<{ models: IphoneModel[] }>,
  });
}

export function useUpdateIphoneModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Parameters<typeof api.updateIphoneModel>[1] }) =>
      api.updateIphoneModel(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["iphone-models"] });
    },
  });
}

export function useIphoneColorVariants() {
  return useQuery({
    queryKey: ["iphone-color-variants"],
    queryFn: () => api.getIphoneColorVariants() as Promise<{ variants: IphoneColorVariant[] }>,
  });
}

export function useSuppliers() {
  return useQuery({
    queryKey: ["suppliers"],
    queryFn: () => api.getSuppliers() as Promise<{ suppliers: Supplier[] }>,
  });
}

export function useCreateSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof api.createSupplier>[0]) => api.createSupplier(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    },
  });
}

export function useOfflineStores() {
  return useQuery({
    queryKey: ["offline-stores"],
    queryFn: () => api.getOfflineStores() as Promise<{ stores: OfflineStore[] }>,
  });
}

export function useRecommendLogistics() {
  return useMutation({
    mutationFn: (city: string) => api.recommendLogistics(city) as Promise<{ recommendedSender: string; reason: string }>,
  });
}

export function useParseJastiper() {
  return useMutation({
    mutationFn: (data: { text: string; context?: any }) => api.parseJastiper(data) as Promise<{ 
      reply: string;
      isComplete: boolean;
      parsed: {
        name: string;
        destination: string;
        departureDate: string;
        purchaseDate: string | null;
        shippingDate: string | null;
        returnDate: string | null;
        trackingNumber: string | null;
        notes: string | null;
        status: string;
        iPhoneModel: string | null;
        unitQuantity: number | null;
        procurementMethod: string | null;
      }
    }>,
  });
}

export function useParseAiOrder() {
  return useMutation({
    mutationFn: (data: { text: string; batchRef?: string }) =>
      api.parseAiOrder(data) as Promise<{
        order: any;
        missing: string[];
        ready: boolean;
        intent: "new-batch" | "add-units";
        matchedProfile: { id: number; name: string; code: string; batches: number } | null;
        matchedBatch: { id: number; batchCode: string; batchName: string } | null;
      }>,
  });
}

export function useSaveAiOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { order: any }) =>
      api.saveAiOrder(data) as Promise<any>,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jastiper-profiles"] });
      queryClient.invalidateQueries({ queryKey: ["profiles"] });
      queryClient.invalidateQueries({ queryKey: ["batches"] });
      queryClient.invalidateQueries({ queryKey: ["batch"] });
    },
  });
}

export function useAiInsight() {
  return useMutation({
    mutationFn: (data: { text: string; defaultPeriod?: { year: number; month: number } | null }) =>
      api.aiInsight(data) as Promise<{
        intent: "insight" | "none";
        period?: string;
        text?: string;
        stats?: any;
        belumLengkap?: any[];
        lengkapBelumSelesai?: any[];
        belumBeliHp?: any[];
      }>,
  });
}

export function useTarget(month: string) {
  return useQuery({
    queryKey: ["target", month],
    queryFn: () => api.getTarget(month) as Promise<{ month: string; monthlyTarget: number; weeklyTarget: number }>,
    enabled: !!month,
  });
}

export function useUpdateTarget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ month, data }: { month: string; data: { monthlyTarget?: number; weeklyTarget?: number } }) =>
      api.updateTarget(month, data),
    onSuccess: (_, { month }) => {
      queryClient.invalidateQueries({ queryKey: ["target", month] });
    },
  });
}

export function useDocuments(batchId: number) {
  return useQuery({
    queryKey: ["documents", batchId],
    queryFn: () => api.getDocuments(batchId) as Promise<{ documents: BatchDocument[] }>,
    enabled: !!batchId,
  });
}

export function useUploadDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ batchId, files, category }: { batchId: number; files: File[]; category: string }) =>
      api.uploadDocuments(batchId, files, category) as Promise<{ documents: BatchDocument[] }>,
    onSuccess: (_, { batchId }) => {
      queryClient.invalidateQueries({ queryKey: ["documents", batchId] });
    },
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ batchId, docId }: { batchId: number; docId: number }) =>
      api.deleteDocument(batchId, docId),
    onSuccess: (_, { batchId }) => {
      queryClient.invalidateQueries({ queryKey: ["documents", batchId] });
    },
  });
}

export function useMasterServices() {
  return useQuery({
    queryKey: ["master-services"],
    queryFn: () => api.getMasterServices() as Promise<{ services: ServiceMaster[] }>,
  });
}

export function useIndividus(batchId: number) {
  return useQuery({
    queryKey: ["individus", batchId],
    queryFn: () => api.getIndividus(batchId) as Promise<{ individues: Individu[] }>,
    enabled: !!batchId,
  });
}

export function useCreateIndividu() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { batchId: number; name: string }) => api.createIndividu(data),
    onSuccess: (_, { batchId }) => {
      queryClient.invalidateQueries({ queryKey: ["individus", batchId] });
      queryClient.invalidateQueries({ queryKey: ["batch", batchId] });
    },
  });
}

export function useUpdateIndividu() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: { name: string }; batchId: number }) =>
      api.updateIndividu(id, data),
    onSuccess: (_, { batchId }) => {
      queryClient.invalidateQueries({ queryKey: ["individus", batchId] });
      queryClient.invalidateQueries({ queryKey: ["batch", batchId] });
    },
  });
}

export function useDeleteIndividu() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, batchId }: { id: number; batchId: number }) =>
      api.deleteIndividu(id),
    onSuccess: (_, { batchId }) => {
      queryClient.invalidateQueries({ queryKey: ["individus", batchId] });
      queryClient.invalidateQueries({ queryKey: ["batch", batchId] });
    },
  });
}

export function useCities(country?: string) {
  return useQuery({
    queryKey: ["cities", country],
    queryFn: () => api.getCities(country) as Promise<{ cities: City[] }>,
  });
}

export function useCreateCity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; country: string }) => api.createCity(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cities"] });
    },
  });
}

export function useStores(type?: StoreType) {
  return useQuery({
    queryKey: ["stores", type ?? "all"],
    queryFn: () => api.getStores(type) as Promise<{ stores: MasterStore[] }>,
  });
}

export function useCreateStore() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; type: StoreType; country?: string }) =>
      api.createStore(data) as Promise<{ store: MasterStore }>,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stores"] });
    },
  });
}

// Invoice hooks
export function useInvoices(params?: { profileId?: number; batchId?: number; status?: string }) {
  return useQuery({
    queryKey: ["invoices", params],
    queryFn: () => api.getInvoices(params) as Promise<{ invoices: Invoice[] }>,
  });
}

export function useInvoice(id: number) {
  return useQuery({
    queryKey: ["invoice", id],
    queryFn: () => api.getInvoice(id) as Promise<{ invoice: Invoice }>,
    enabled: !!id,
  });
}

/** Nama pelanggan yang sudah pernah dipakai di invoice sebelumnya. */
export interface InvoiceCustomer {
  name: string;
  phone: string | null;
  address: string | null;
  count: number;
  lastUsed: string;
}

/** Unit yang bisa dijual di invoice (item modal unit dari tiap batch). */
export interface SellableUnit {
  id: number;
  batchId: number;
  itemName: string;
  amount: number;
  quantity: number;
  imei: string | null;
  color: string | null;
  batchName: string | null;
  batchCode: string | null;
  departureDate: string | null;
}

export function useInvoiceCustomers() {
  return useQuery({
    queryKey: ["invoices", "customers"],
    queryFn: () => api.getInvoiceCustomers() as Promise<{ customers: InvoiceCustomer[] }>,
  });
}

export function useSellableUnits() {
  return useQuery({
    queryKey: ["costs", "sellable"],
    queryFn: () => api.getSellableUnits() as Promise<{ units: SellableUnit[] }>,
  });
}

export function useCreateInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => api.createInvoice(data) as Promise<{ invoice: Invoice }>,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    },
  });
}

export function useUpdateInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Record<string, unknown> }) =>
      api.updateInvoice(id, data),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["invoice", id] });
    },
  });
}

export function useDeleteInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api.deleteInvoice(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    },
  });
}
