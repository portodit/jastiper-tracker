import { z } from "zod";

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export type LoginInput = z.infer<typeof LoginSchema>;

// ─── Jastiper Profile ────────────────────────────────────────────────────────

export const JastiperProfileSchema = z.object({
  id: z.number(),
  jastiperCode: z.string(),
  name: z.string(),
  whatsapp: z.string().nullable(),
  instagram: z.string().nullable(),
  createdAt: z.string(),
});

export type JastiperProfile = z.infer<typeof JastiperProfileSchema>;

// ─── Batch ────────────────────────────────────────────────────────────────────

export const BatchSchema = z.object({
  id: z.number(),
  profileId: z.number(),
  batchName: z.string(),
  batchOrder: z.number(),
  batchCode: z.string(),
  country: z.string().nullable(),
  city: z.string().nullable(),
  departureDate: z.string(),
  returnDate: z.string(),
  totalDays: z.number().nullable(),
  totalUnit: z.number(),
  procurementMethod: z.string().nullable(),
  status: z.string(),
  notes: z.string().nullable(),
  createdAt: z.string(),
});

export type Batch = z.infer<typeof BatchSchema>;

// ─── Telegram Bot Session States ─────────────────────────────────────────────

export type BotState =
  | { stage: "idle" }
  | { stage: "awaiting_login_email" }
  | { stage: "awaiting_login_password"; email: string; attempts?: number }
  | { stage: "authenticated"; userId: number; email: string; token: string }
  | { stage: "awaiting_batch_data"; jastiperType: "baru" | "lama"; token: string; userId: number; profiles: JastiperProfile[] }
  // New flow states
  | { stage: "jb_nama"      ; jastiperName: string; token: string; userId: number }
  | { stage: "jb_batch"    ; jastiperName: string; token: string; userId: number }
  | { stage: "jl_cari"      ; token: string; userId: number; profiles: JastiperProfile[] }
  | { stage: "jl_batch"     ; profileId: number; jastiperName: string; batchCode?: string; token: string; userId: number }
  // Biaya flow states
  | { stage: "biaya_cari"; token: string; email?: string; userId?: number }
  | { stage: "biaya_unit_input"; batchSeq: number; batchDbId: number; batchCode: string; token: string; email?: string; userId?: number }
  | { stage: "biaya_lain_input"; batchSeq: number; batchDbId: number; batchCode: string; token: string; email?: string; userId?: number; biayaLainCategory: string | null; biayaLainData: Record<string, any> | null }
  | { stage: "pajak_tipe"; batchSeq: number; batchDbId: number; batchCode: string; token: string; negara: string; quota: number; units: Array<{ id: number; model: string | null; imei: string | null }>; unitDetails: Array<{ itemName: string | null; imei: string | null; store: string | null; costId?: number }>; email?: string; userId?: number; unitCostIds?: number[] }
  | { stage: "pajak_unit"; batchSeq: number; batchDbId: number; batchCode: string; token: string; pajakTipe: "bagi_rata" | "per_unit"; negara: string; quota: number; units: Array<{ id: number; model: string | null; imei: string | null }>; unitDetails: Array<{ itemName: string | null; imei: string | null; store: string | null; costId?: number }>; email?: string; userId?: number; unitNums: number[]; unitCostIds?: number[] };

export interface UserSession {
  state: BotState;
  chatId: number;
}

// ─── Parsed Batch Input ──────────────────────────────────────────────────────

export const ParsedBatchInputSchema = z.object({
  isNewJastiper: z.boolean(),
  // New jastiper fields
  nama: z.string().optional(),
  no_wa: z.string().optional(),
  usn_ig: z.string().optional(),
  // Existing jastiper lookup
  jastiperId: z.number().optional(),
  // Shared fields
  negara: z.string().optional(),
  kota: z.string().optional(),
  distrik: z.string().optional(),
  metode: z.enum(["KIRIM HP", "OFFLINE", "ONLINE"]).optional(),
  kuota: z.number().optional(),
  tanggal_berangkat: z.string().optional(),
  tanggal_kepulangan: z.string().optional(),
});

export type ParsedBatchInput = z.infer<typeof ParsedBatchInputSchema>;
