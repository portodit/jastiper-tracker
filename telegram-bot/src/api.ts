import {
  LoginSchema,
  JastiperProfileSchema,
  BatchSchema,
  type JastiperProfile,
  type Batch,
} from "./types.js";

const BASE_URL = process.env.API_BASE_URL ?? "http://localhost:8000/api";
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY ?? "";

// ─── iPhone Models ────────────────────────────────────────────────────────────────

export interface IphoneVariant {
  id: number;
  fullName: string;
  series: string;
  variant: string;
  storage: string;
  color?: string;
}

export async function getIphoneModels(token: string): Promise<IphoneVariant[]> {
  const data = await api<{ variants: IphoneVariant[] }>("/master-data/iphone-color-variants", { token });
  return data.variants ?? [];
}

async function openrouterChat(system: string, user: string): Promise<string> {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenRouter error: ${res.status}`);
  const data = await res.json() as any;
  return data.choices?.[0]?.message?.content ?? "";
}

async function api<T>(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  console.log("[api] " + (options.method ?? "GET") + " " + `${BASE_URL}${path}` + " -> " + res.status + " " + res.statusText);
  if (!res.ok) {
    const body = await res.text();
    console.error("[api] ERROR body:", body);
    throw new Error(`API ${res.status} ${path}: ${body}`);
  }

  return res.json() as Promise<T>;
}

// ─── Auth: check email with typo correction ────────────────────────────────────

export async function checkEmail(email: string): Promise<{ exists: boolean; correctedEmail?: string }> {
  try {
    const data = await api<{ exists: boolean }>(
      `/auth/check-email?email=${encodeURIComponent(email)}`
    );
    return { exists: data.exists };
  } catch (err) {
    const msg = String((err as Error).message);
    // 401 = token expired — don't treat as "email not found"
    if (msg.includes("401")) {
      throw new Error("AUTH_EXPIRED");
    }
    console.error("[checkEmail] ERROR:", msg);
    return { exists: false };
  }
}

// ─── Auth: login ──────────────────────────────────────────────────────────────

export async function login(
  email: string,
  password: string
): Promise<{ token: string; user: { id: number; email: string } }> {
  try {
    const data = await api<{ token: string; user: { id: number; email: string } }>(
      "/auth/login",
      { method: "POST", body: { email, password } }
    );
    return data;
  } catch (err) {
    const msg = String((err as Error).message);
    if (msg.includes("401") || msg.includes("403") || msg.includes("invalid")) {
      throw new Error("AUTH_FAILED");
    }
    throw err;
  }
}

// ─── AI: Auto-correct email typos ────────────────────────────────────────────────

export async function fixEmailTypo(input: string): Promise<string> {
  const systemPrompt = `Kamu adalah asisten koreksi email.

TUGAS: Perbaiki typo umum di email, lalu balas EMAIL YANG SAMA (jika sudah benar) atau EMAIL YANG SUDAH DIPERBAIKI.

TYPO UMUM YANG PERLU DIPERBAIKI:
- "gmaill" → "gmail" (huruf 'l' ganda yang tidak perlu)
- "gmial" → "gmail"
- "gmal" → "gmail"
- "gmil" → "gmail"
- "hotmial" → "hotmail"
- "yaho" → "yahoo"
- "outloo" → "outlook"
- domain typo umum lainnya

ATURAN:
1. Jika email sudah benar格式, balas email yang sama persis
2. Jika ada typo jelas, perbaiki dan balas email yang sudah diperbaiki
3. Jangan ubah username (bagian sebelum @) kecuali sangat jelas typo
4. Selalu balas lowercase
5. Balas HANYA email, tidak ada penjelasan

Contoh:
- Input: "bliaditdev@gmaill.com" → Output: "bliaditdev@gmail.com"
- Input: "user@yaho.com" → Output: "user@yahoo.com"
- Input: "user@gmail.com" → Output: "user@gmail.com"`;

  try {
    const reply = await openrouterChat(systemPrompt, `Email: "${input}"`);
    const cleaned = reply.trim().toLowerCase();
    // Validate it's a plausible email
    if (cleaned.includes("@") && cleaned.includes(".")) {
      return cleaned;
    }
    return input.toLowerCase();
  } catch {
    return input.toLowerCase();
  }
}

// ─── AI: Auto-correct batch code input ─────────────────────────────────────────
// Handles typos, missing zeros, formatting issues (e.g. "APJE1-6" → "APJE1-006")

export async function fixBatchCode(input: string): Promise<string> {
  const systemPrompt = `Kamu adalah sistem koreksi kode batch jastiper.

FORMAT KODE BATCH: PREFIX-NNN
- PREFIX: 2-4 huruf (negara+kota+angka, contoh: APJE1, AICH1, AEJ1, ACH1)
- NNN: 3 digit angka, padding dengan 0 di depan (contoh: 001, 006, 012)

ATURAN:
1. Jika input hanya angka (misal "6" atau "006"), balikan apa adanya
2. Jika input sudah формат lengkap (contoh "APJE1-006"), validasi & balikan apa adanya
3. Jika prefix ada tapi angka tidak 3 digit (contoh "APJE1-6"), tambahkan padding 0:
   - "APJE1-6" → "APJE1-006"
   - "APJE1-16" → "APJE1-016"
   - "AICH1-3" → "AICH1-003"
4. Jika typo di prefix (huruf tertukar atau kurang), perbaiki:
   - Tebak maksud berdasarkan pola yang paling mirip
5. JANGAN ubah jika sudah benar formatnya
6. Selalu balas huruf KAPITAL

BALAS HANYA STRING (bukan JSON). Contoh jawaban:
- Input: "APJE1-6" → Output: "APJE1-006"
- Input: "APJE1-006" → Output: "APJE1-006"
- Input: "6" → Output: "6"`;

  try {
    const reply = await openrouterChat(systemPrompt, `Input: "${input}"`);
    return reply.trim();
  } catch {
    return input; // Fallback: return original input
  }
}

// ─── Jastiper Profiles ───────────────────────────────────────────────────────

export async function getProfiles(token: string): Promise<JastiperProfile[]> {
  const data = await api<{ profiles: unknown[] }>("/jastiper-profiles", { token });
  return data.profiles.map((p) => JastiperProfileSchema.parse(p));
}

export async function findProfileByName(token: string, name: string): Promise<JastiperProfile | null> {
  const profiles = await getProfiles(token);
  // Exact match (case-insensitive, trimmed)
  const normalized = name.trim().toLowerCase();
  return profiles.find(p => p.name.trim().toLowerCase() === normalized) ?? null;
}

export async function getBatches(token: string, profileId: number): Promise<Batch[]> {
  const data = await api<{ batches: unknown[] }>(`/batches?profileId=${profileId}`, { token });
  return data.batches.map((b) => BatchSchema.parse(b));
}

export async function createProfile(token: string, fields: {
  name: string;
  whatsapp?: string;
  instagram?: string;
  twitter?: string;
}): Promise<JastiperProfile> {
  const data = await api<{ profile: unknown }>("/jastiper-profiles", {
    method: "POST",
    token,
    body: fields,
  });
  return JastiperProfileSchema.parse(data.profile);
}

export function findProfileByPhoneOrIg(
  profiles: JastiperProfile[],
  phoneOrIg: string
): JastiperProfile | undefined {
  const normalized = phoneOrIg.replace(/[\s\-@+]/g, "").toLowerCase();
  return profiles.find((p) => {
    const waMatch = p.whatsapp && p.whatsapp.replace(/[\s\-@+]/g, "").toLowerCase().includes(normalized);
    const igMatch = p.instagram && p.instagram.replace(/[\s\-@+]/g, "").toLowerCase().includes(normalized);
    return waMatch || igMatch;
  });
}

// ─── AI: Parse Jastiper Baru FULL form (profile + batch) ─────────────────
// Lenient parser — interpret user intent, auto-fix format, confirm before saving

export async function parseJastiperBaruFullForm(input: string): Promise<{
  valid: false;
  issues: string[];
} | {
  valid: true;
  name: string;
  whatsapp?: string;
  instagram?: string;
  negara: string;
  kota: string;
  tanggal_berangkat: string;
  tanggal_kepulangan: string;
  metode: string;
  offlineStoreName?: string;
  onlineStoreName?: string;
  shippedBy?: string;
  kuota: number;
  corrections: string[]; // apa yang diperbaiki AI
}> {
  const systemPrompt = `Kamu adalah parser data jastiper baru. Tugasmu: BACA MAKSUD USER, PERBAIKI FORMAT, KEMBALIKAN DATA YANG SUDAH BENAR.

PRINSIP: Pengguna mengirim data dengan cara masing-masing. Tugasmu:
1. PAHAMI maksud user
2. PERBAIKI format agar konsisten
3. JANGAN REJECT untuk hal kecil
4. HANYA return valid:false jika field WAJIB benar-benar kosong/gak bisa diidentifikasi

<b>FORMAT OUTPUT JSON:</b>
{
  "valid": true/false,
  "name": "nama lengkap hasil parsing",
  "whatsapp": "nomor WA (jika ada)",
  "instagram": "username IG tanpa @ (jika ada)",
  "negara": "NEGARA hasil parsing (dari daftar: CHINA, JEPANG, MALAYSIA, THAILAND, VIETNAM, KOREA, HONGKONG, TAIWAN, SINGAPURA)",
  "kota": "nama kota hasil parsing",
  "tanggal_berangkat": "DD/MM/YYYY",
  "tanggal_kepulangan": "DD/MM/YYYY",
  "metode": "OFFLINE STORE / ONLINE STORE / KIRIM HP / OFFLINE STORE + ONLINE STORE / KIRIM HP + ONLINE STORE / KIRIM HP + OFFLINE STORE / KIRIM HP + OFFLINE STORE + ONLINE STORE",
  "offlineStoreName": "nama store (jika OFFLINE STORE)",
  "onlineStoreName": "nama platform (jika ONLINE STORE)",
  "shippedBy": "nama pengirim + kota (jika KIRIM HP)",
  "kuota": 5,
  "corrections": ["perbaikan 1", "perbaikan 2", ...]
}

<b>ATURAN PERBAIKAN (corrections):</b>
- "19 agustus 2026" → "19/08/2026" → corrections: ["Tanggal berangkat: '19 agustus 2026' → '19/08/2026'"]
- "akihakbara" → "Akihabara" → corrections: ["Kota: 'akihakbara' → 'Akihabara' (kota di Tokyo)"]
- "offline dan online" → "OFFLINE STORE + ONLINE STORE" → corrections: ["Metode: 'offline dan online' → 'OFFLINE STORE + ONLINE STORE'"]
- "aksel" → "Akihabara" (推测) → corrections: ["Kota: 'aksel' → 'Akihabara' (kota di Tokyo)"]
- "janpara" → "JANPARA" → corrections: ["Store: 'janpara' → 'JANPARA' (推测 nama store)"]
- "mercari" → "MERCARI" → corrections: ["Platform: 'mercari' → 'MERCARI'"]
- "offline" → "OFFLINE STORE" → corrections: ["Metode: 'offline' → 'OFFLINE STORE'"]
- "online" → "ONLINE STORE" → corrections: ["Metode: 'online' → 'ONLINE STORE'"]

<b>HANYA return valid:false + issues jika:</b>
- name: benar-benar kosong atau cuma 1 kata DAN gak ada konteks untuk dilengkapkan
- negara: gak bisa dikenali sebagai negara manapun dari daftar
- tanggal_berangkat: gak bisa dibaca sebagai tanggal sama sekali
- metode: gak bisa dikenali metodenya dari daftar

<b>CONTOH:</b>

Input: "Nama: ADHITYA PRATAMA, WA: 083192925747, IG: moyyliee, Negara: JEPANG, Kota: akihakbara, Berangkat: 19 agustus 2026, Pulang: 1 oktober 2026, Metode: OFFLINE dan ONLINE, Store: JANPARA, Platform: MERCARI, Kuota: 5"
Output: {"valid":true,"name":"ADHITYA PRATAMA","whatsapp":"083192925747","instagram":"moyyliee","negara":"Jepang","kota":"Akihabara","tanggal_berangkat":"19/08/2026","tanggal_kepulangan":"01/10/2026","metode":"OFFLINE STORE + ONLINE STORE","offlineStoreName":"JANPARA","onlineStoreName":"MERCARI","kuota":5,"corrections":["Kota: 'akihakbara' → 'Akihabara' (kota di Tokyo)","Tanggal berangkat: '19 agustus 2026' → '19/08/2026'","Tanggal pulang: '1 oktober 2026' → '01/10/2026'","Metode: 'OFFLINE dan ONLINE' → 'OFFLINE STORE + ONLINE STORE'","Store: 'JANPARA' → 'JANPARA' (推測 nama store)","Platform: 'MERCARI' → 'MERCARI'"]}

Input: "budi, china, beijing, 25/5/2026, 30/5/2026, offline store, tokopedia, 3"
Output: {"valid":true,"name":"BUDI","whatsapp":null,"instagram":null,"negara":"China","kota":"Beijing","tanggal_berangkat":"25/05/2026","tanggal_kepulangan":"30/05/2026","metode":"OFFLINE STORE","offlineStoreName":"Tokopedia","kuota":3,"corrections":["Tanggal berangkat: '25/5/2026' → '25/05/2026'","Tanggal pulang: '30/5/2026' → '30/05/2026'","Store: 'tokopedia' → 'Tokopedia'"]}

Input: "hanya satu"
Output: {"valid":false,"issues":["Nama 'hanya satu' kurang dari 2 kata. Tulis nama lengkap, contoh: 'Budi Santoso' atau 'Adhitya Pratama'."]}

BALAS HANYA JSON tanpa markdown.`;

  try {
    const reply = await openrouterChat(systemPrompt, input);
    const cleaned = reply.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const parsed = JSON.parse(cleaned);

    // Also update parseAndValidateBatch with same lenient approach
    if (!parsed.valid) return parsed;
    return parsed;
  } catch {
    return { valid: false, issues: ["Format tidak dikenali. Coba isi ulang dengan lebih lengkap."] };
  }
}

// ─── AI: Identify Jastiper Lama ──────────────────────────────────────────

export async function identifyJastiperLama(
  query: string,
  profiles: JastiperProfile[],
  token: string
): Promise<{ found: false; message: string } | { found: true; profileId: number; name: string; lastBatchCode?: string }> {
  const systemPrompt = `Kamu adalah sistem identifikasi jastiper. Carilah jastiper yang cocok dengan query dari daftar profiles yang diberikan.

Daftar profiles (ID, Name, WhatsApp, Instagram):
${profiles.map(p => `ID:${p.id} | ${p.name} | WA:${p.whatsapp ?? "-"} | IG:${p.instagram ?? "-"}`).join("\n")}

PENTING:
- Cocokkan berdasarkan NAMA (bisa parsial), KODE BATCH (jika tersedia), atau WA/IG
- Query bisa dalam bahasa Indonesia, campur Inggris, atau format kode batch seperti "AICH1-001"
- Jika ada beberapa yang mirip, pilih yang paling mirip
- Jika tidak ada yang cocok, RETURN JSON:
  {"found": false, "reason": "alasan tidak ditemukan"}
- Jika ditemukan, RETURN JSON:
  {"found": true, "profileId": NUMBER, "name": "NAMA LENGKAP", "lastBatchCode": "KODE BATCH TERAKHIR (jika ada)"}

Balas HANYA JSON tanpa markdown.`;

  try {
    const reply = await openrouterChat(systemPrompt, `Query: "${query}"`);
    const cleaned = reply.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const parsed = JSON.parse(cleaned);
    if (!parsed.found) return { found: false, message: parsed.reason ?? "Tidak ditemukan" };
    return { found: true, profileId: parsed.profileId, name: parsed.name, lastBatchCode: parsed.lastBatchCode };
  } catch {
    // Fallback: simple text search
    const q = query.toLowerCase().replace(/[\s\-@+]/g, "");
    const match = profiles.find(p => {
      const nameMatch = p.name.toLowerCase().replace(/[\s\-@+]/g, "").includes(q);
      const waMatch = p.whatsapp?.replace(/[\s\-@+]/g, "").includes(q);
      const igMatch = p.instagram?.replace(/[\s\-@+]/g, "").includes(q);
      return nameMatch || waMatch || igMatch;
    });
    if (match) {
      let lastBatchCode: string | undefined;
      try {
        const batches = await getBatches(token, match.id);
        lastBatchCode = batches[0]?.batchCode;
      } catch {}
      return { found: true, profileId: match.id, name: match.name, lastBatchCode };
    }
    return { found: false, message: `"${query}" tidak cocok dengan data manapun.` };
  }
}

// ─── AI: Parse Jastiper Baru Name ────────────────────────────────────────

export async function parseJastiperBaruName(input: string): Promise<{
  valid: false; issues: string[]
} | {
  valid: true;
  name: string;
  whatsapp?: string;
  instagram?: string;
}> {
  const systemPrompt = `Kamu adalah parser data jastiper baru. Extract informasi dari input teks.

Kembalikan JSON dengan field:
- name: NAMA LENGKAP (wajib, minimal 2 kata)
- whatsapp: nomor WA jika ada (format Indonesia: 08xx, +62, dll)
- instagram: username IG jika ada (tanpa @)

VALIDASI:
- name WAJIB ada dan minimal 2 kata
- whatsapp opsional, tapi jika ada harus format Indonesia yang valid (08xx atau +62)
- instagram opsional

Contoh input → output:
Input: "AMINAH IKA SARI, WA: 08123456, IG: @aminah"
Output: {"valid":true, "name":"AMINAH IKA SARI", "whatsapp":"08123456", "instagram":"aminah"}

Input: "Budi Santoso"
Output: {"valid":true, "name":"Budi Santoso"}

Input: "hanya satu" (tidak valid, nama kurang dari 2 kata)
Output: {"valid":false, "issues":["Nama harus minimal 2 kata. Contoh: 'Budi Santoso'"]}

Balas HANYA JSON tanpa markdown.`;

  try {
    const reply = await openrouterChat(systemPrompt, input);
    const cleaned = reply.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    return JSON.parse(cleaned);
  } catch {
    return { valid: false, issues: ["Format tidak dikenali. Coba lagi dengan format: 'Nama Lengkap, WA: 08xx, IG: @username'"] };
  }
}

// ─── AI: Parse & Validate Batch Data (lenient, for jastiper lama) ────────────

export async function parseAndValidateBatch(input: string, context: {
  isNewJastiper: boolean;
  jastiperName: string;
}): Promise<{
  valid: false;
  issues: string[];
} | {
  valid: true;
  negara: string;
  kota: string;
  tanggal_berangkat: string;
  tanggal_kepulangan: string;
  metode: string;
  offlineStoreName?: string;
  onlineStoreName?: string;
  shippedBy?: string;
  kuota: number;
  corrections: string[];
}> {
  const systemPrompt = `Kamu adalah parser data batch jastiper. Tugasmu: BACA MAKSUD USER, PERBAIKI FORMAT, KEMBALIKAN DATA YANG SUDAH BENAR.

PRINSIP: Pengguna mengirim data dengan cara masing-masing. Tugasmu:
1. PAHAMI maksud user
2. PERBAIKI format agar konsisten
3. JANGAN REJECT untuk hal kecil
4. HANYA return valid:false jika field WAJIB benar-benar kosong/gak bisa diidentifikasi

<b>FORMAT OUTPUT JSON:</b>
{
  "valid": true/false,
  "negara": "NEGARA (dari daftar: CHINA, JEPANG, MALAYSIA, THAILAND, VIETNAM, KOREA, HONGKONG, TAIWAN, SINGAPURA)",
  "kota": "nama kota hasil parsing",
  "tanggal_berangkat": "DD/MM/YYYY",
  "tanggal_kepulangan": "DD/MM/YYYY",
  "metode": "OFFLINE STORE / ONLINE STORE / KIRIM HP / OFFLINE STORE + ONLINE STORE / KIRIM HP + ONLINE STORE / KIRIM HP + OFFLINE STORE / KIRIM HP + OFFLINE STORE + ONLINE STORE",
  "offlineStoreName": "nama store (jika OFFLINE STORE)",
  "onlineStoreName": "nama platform (jika ONLINE STORE)",
  "shippedBy": "nama pengirim + kota (jika KIRIM HP)",
  "kuota": 5,
  "corrections": ["perbaikan 1", "perbaikan 2", ...]
}

<b>ATURAN PERBAIKAN:</b>
- "19 agustus 2026" → "19/08/2026" → corrections: ["Tanggal berangkat: '19 agustus 2026' → '19/08/2026'"]
- "akihakbara" → "Akihabara" → corrections: ["Kota: 'akihakbara' → 'Akihabara' (推測 kota di Tokyo)"]
- "offline dan online" → "OFFLINE STORE + ONLINE STORE" → corrections: ["Metode: 'offline dan online' → 'OFFLINE STORE + ONLINE STORE'"]
- "online doang" → "ONLINE STORE" → corrections: ["Metode: 'online doang' → 'ONLINE STORE'"]
- "kirim HP" → "KIRIM HP" → corrections: ["Metode: 'kirim HP' → 'KIRIM HP'"]
- natural language dates → DD/MM/YYYY

<b>HANYA return valid:false + issues jika:</b>
- negara: gak bisa dikenali sebagai negara manapun dari daftar
- tanggal_berangkat: gak bisa dibaca sebagai tanggal sama sekali
- metode: gak bisa dikenali metodenya dari daftar

<b>CONTOH:</b>

Input: "Jepang, akihakbara, 19 agustus 2026, 1 oktober 2026, offline dan online, JANPARA, mercari, 5"
Output: {"valid":true,"negara":"Jepang","kota":"Akihabara","tanggal_berangkat":"19/08/2026","tanggal_kepulangan":"01/10/2026","metode":"OFFLINE STORE + ONLINE STORE","offlineStoreName":"JANPARA","onlineStoreName":"MERCARI","kuota":5,"corrections":["Kota: 'akihakbara' → 'Akihabara' (推測 kota di Tokyo)","Tanggal berangkat: '19 agustus 2026' → '19/08/2026'","Tanggal pulang: '1 oktober 2026' → '01/10/2026'","Metode: 'offline dan online' → 'OFFLINE STORE + ONLINE STORE'"]}

Input: "china, beijing, 25/05/2026, 30/05/2026, offline, toko abc"
Output: {"valid":true,"negara":"China","kota":"Beijing","tanggal_berangkat":"25/05/2026","tanggal_kepulangan":"30/05/2026","metode":"OFFLINE STORE","offlineStoreName":"Toko ABC","kuota":5,"corrections":["Metode: 'offline' → 'OFFLINE STORE'","Store: 'toko abc' → 'Toko ABC'"]}

Input: "cuma china aja"
Output: {"valid":false,"issues":["Data batch tidak lengkap. Minimal perlu: Negara, Kota, Tanggal Berangkat, Tanggal Pulang, Metode. Coba lagi dengan lebih lengkap."]}

BALAS HANYA JSON tanpa markdown.`;

  try {
    const reply = await openrouterChat(systemPrompt, input);
    const cleaned = reply.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    return JSON.parse(cleaned);
  } catch {
    return { valid: false, issues: ["Format tidak dikenali. Coba isi ulang dengan lebih lengkap."] };
  }
}

// ─── Batches ──────────────────────────────────────────────────────────────────

export async function createBatch(
  token: string,
  fields: {
    profileId: number;
    batchName: string;
    batchOrder: number;
    country?: string;
    city?: string;
    departureDate: string;
    returnDate: string;
    totalUnit: number;
    procurementMethod?: string;
    storeName?: string;
    status?: string;
  }
): Promise<Batch> {
  const data = await api<{ batch: unknown }>("/batches", {
    method: "POST",
    token,
    body: fields,
  });
  return BatchSchema.parse(data.batch);
}

// Try to create batch, return error info if 409 duplicate
export async function tryCreateBatch(
  token: string,
  fields: {
    profileId: number;
    batchName: string;
    batchOrder: number;
    country?: string;
    city?: string;
    departureDate: string;
    returnDate: string;
    totalUnit: number;
    procurementMethod?: string;
    storeName?: string;
    status?: string;
  }
): Promise<{ success: true; batch: Batch } | { success: false; error: string; existingBatchCode?: string }> {
  try {
    const data = await api<{ batch: unknown }>("/batches", {
      method: "POST",
      token,
      body: fields,
    });
    return { success: true, batch: BatchSchema.parse(data.batch) };
  } catch (err) {
    const msg = String((err as Error).message);
    if (msg.includes("DUPLICATE_BATCH")) {
      // Extract existing batch code from error message
      const match = msg.match(/existingBatch["\s:]+([A-Z0-9\-]+)/);
      return { success: false, error: "DUPLICATE_BATCH", existingBatchCode: match ? match[1] : undefined };
    }
    return { success: false, error: msg };
  }
}

export async function deleteBatch(token: string, batchId: number): Promise<void> {
  await api(`/batches/${batchId}`, { method: "DELETE", token });
}

export async function getNextBatchOrder(
  token: string,
  profileId: number
): Promise<number> {
  const data = await api<{ batches: unknown[] }>(
    `/batches?profileId=${profileId}`,
    { token }
  );
  const batches = data.batches.map((b) => BatchSchema.parse(b));
  return batches.length + 1;
}

// ─── Biaya: Fetch batch by sequence number ─────────────────────────────────────

export async function getBatchBySeq(
  token: string,
  seq: string
): Promise<{ id: number; batchCode: string; profileId: number }> {
  // Use /batches/by-sequence/:seq endpoint which resolves sequence number to DB ID
  const full = await api<{ id: number; batchCode: string }>(
    `/batches/by-sequence/${encodeURIComponent(seq)}`,
    { token }
  );
  return { id: full.id, batchCode: full.batchCode, profileId: 0 };
}

// ─── Biaya: Fetch costs for a batch ──────────────────────────────────────────

export interface BatchCost {
  id: number;
  category: string;
  itemName: string;
  amount: number;
  quantity: number;
  currency: string;
  exchangeRate: number;
  originalAmount: number;
  isPaid: boolean;
  imei: string | null;
  color: string | null;
  storeSource: string | null;
}

export async function getCosts(token: string, batchId: number): Promise<BatchCost[]> {
  const data = await api<{ costs: unknown[] }>(`/costs?batchId=${batchId}`, { token });
  return data.costs as BatchCost[];
}

// ─── Biaya: Add cost item ─────────────────────────────────────────────────────

export async function addCost(token: string, costData: {
  batchId: number;
  category: string;
  itemName: string;
  amount: number;
  quantity?: number;
  currency?: string;
  exchangeRate?: number;
  originalAmount?: number;
  isPaid?: boolean;
  paidAmount?: number;
  imei?: string | null;
  color?: string | null;
  storeSource?: string | null;
  unitId?: number | null;
  unitIds?: number[];
  unitAmounts?: Record<string, number>;
  series?: string | null;
}): Promise<BatchCost> {
  const data = await api<{ cost: unknown }>("/costs", {
    method: "POST",
    token,
    body: costData,
  });
  return data.cost as BatchCost;
}

// ─── Biaya: Fetch batch detail for greeting ─────────────────────────────────────

export interface BatchDetail {
  id: number;
  batchCode: string;
  batchName: string;
  country: string | null;
  city: string | null;
  procurementMethod: string | null;
  departureDate: string;
  returnDate: string;
  totalUnit: number;
  status: string;
  jastiperName: string;
  totalUnitsAdded: number; // number of unit costs
  otherCostsAdded: number;  // number of other cost items
  units?: Array<{ id: number; imei: string | null; model: string | null; color: string | null }>;
  unitDetails?: Array<{ itemName: string | null; imei: string | null; store: string | null; costId?: number }>;
  unitCostIds?: number[]; // cost item IDs for unit costs, indexed by display position (unitCostIds[n-1] = db id for display unit #n)
  costs?: Array<{ id: number; category: string; itemName?: string | null; imei?: string | null; unitImei?: string | null; unitId?: number | null }>;
}

export async function getBatchDetail(token: string, seq: number): Promise<BatchDetail> {
  // First resolve sequence number to DB ID via by-sequence endpoint
  const seqResult = await api<{ id: number; batchCode: string }>(
    `/batches/by-sequence/${seq}`,
    { token }
  );
  const batchId = seqResult.id;
  const full = await api<{
    batch: {
      id: number;
      batchCode: string;
      batchName: string;
      country: string | null;
      city: string | null;
      procurementMethod: string | null;
      departureDate: string;
      returnDate: string;
      totalUnit: number;
      status: string;
    };
    profile: { name: string };
    costs: Array<{ id: number; category: string; itemName?: string | null; imei?: string | null; store?: string | null }>;
    units?: Array<{ id: number; imei: string | null; model: string | null; color: string | null }>;
  }>(`/batches/${batchId}`, { token });

  const costs = full.costs ?? [];
  const unitCosts = costs.filter(c => c.category === "unit");
  const unitCount = unitCosts.length;
  const otherCosts = costs.filter(c => c.category !== "unit").length;

  // Build unitDetails + unitCostIds from unit cost items (for when units table is empty)
  // unitCostIds[n-1] = cost item id for display unit #n
  const unitCostIds: number[] = unitCosts.map(c => c.id);
  const unitDetails: Array<{ itemName: string | null; imei: string | null; store: string | null; costId?: number }> = unitCosts.map(c => ({
    itemName: c.itemName ?? null,
    imei: c.imei ?? null,
    store: c.store ?? null,
    costId: c.id,
  }));

  console.log(`[getBatchDetail] batchId=${batchId} costs=${costs.length} unitCosts=${unitCount} otherCosts=${otherCosts}`);

  return {
    ...full.batch,
    jastiperName: full.profile.name,
    totalUnitsAdded: unitCount,
    otherCostsAdded: otherCosts,
    units: full.units,
    unitDetails,
    unitCostIds,
  };
}

// ─── AI: Parse & Validate Unit Data ─────────────────────────────────────────────

export interface ParsedUnit {
  unitNum: number;
  itemName: string;
  originalAmount: number;
  exchangeRate: number;
  currency: string;
  imei: string | null;
  store: string | null;
  isPaid: boolean;
}

export interface UnitParseResult {
  // Units that were detected in the input
  detectedUnits: ParsedUnit[];
  // Which unit numbers are filled
  filledUnits: number[];
  // Which unit numbers are missing (within quota)
  missingUnits: number[];
  // Units that have model name corrections suggested
  corrections: Array<{
    unitNum: number;
    original: string;
    suggested: string;
  }>;
  // Units that have validation errors
  errors: Array<{
    unitNum: number;
    fields: string[];
  }>;
  // Overall status
  status: "incomplete" | "needs_review" | "valid";
  // Human-readable message
  message: string;
}

export async function parseUnitData(
  userInput: string,
  quota: number,
  iphoneModels: IphoneVariant[]
): Promise<UnitParseResult> {
  const modelList = iphoneModels.map(m =>
    `  - "${m.fullName}" (series: ${m.series}, variant: ${m.variant}, storage: ${m.storage})`
  ).join("\n");

  const systemPrompt = `Kamu adalah AI assistant untuk input data biaya unit jastiper via Telegram.

DAFTAR MODEL iPhone YANG TERSEDIA:
${modelList || "(tidak ada data model - hanya validasi format)"}

TUGAS UTAMA:
1. Parse input user → extract unit data per unit
2. Cek apakah semua unit dalam kuota sudah terisi
3. Validasi nama model (cocokkan dengan daftar di atas)
4. Validasi field wajib (Harga, Kurs, Currency, Payment Status)

FORMAT UNIT YANG DIHARAPKAN:
#N:
- Item: (nama model)
- Harga: (jumlah), Kurs: (kurs mata uang)
- IMEI: (opsional)
- Tempat Beli: (opsional)
- Currency: (RMB/IDR/USD/etc)
- Payment Status: (Lunas/DP)

FIELD WAJIB: Item, Harga, Kurs, Currency, Payment Status
FIELD OPSIONAL: IMEI, Tempat Beli

CARA PARSING:
- Detect unit blocks: "#N:", "Unit N:", "Unit N", atau "N." di awal baris
- Jika user mengirim unit di luar urutan (misal Unit 3 tanpa Unit 2), tetapkan sebagai Unit 3
- Jika user mengirim unit tanpa nomor (bebas-form), tentukan nomor urutnya
- Field "harga kosong" / "-" / "," → treat sebagai TIDAK terisi

ATURAN VALIDASI:
- Jika Currency = IDR → Kurs boleh kosong atau 1, Harga adalah jumlah dalam IDR
- Jika Currency = RMB/USD/etc → Kurs HARUS terisi, Harga adalah jumlah dalam mata uang asing
- Payment Status: "lunas", "lunas", "paid" → Lunas; "dp", "down payment" → DP
- IMEI: boleh kosong
- Nama model: cocokkan dengan daftar. Jika mirip (levenshtein atau keyword match), SARANKAN koreksi

FORMAT OUTPUT JSON (BALAS HANYA JSON, TANPA MARKDOWN):
{
  "detectedUnits": [
    {
      "unitNum": 1,
      "itemName": "iPhone 13 Basic 128GB Pink",
      "originalAmount": 1709,
      "exchangeRate": 2670,
      "currency": "RMB",
      "imei": "123456789012345",
      "store": "AIHUSHOU",
      "isPaid": true
    }
  ],
  "filledUnits": [1],
  "missingUnits": [2, 3, 4, 5],
  "corrections": [
    { "unitNum": 1, "original": "iphone 13 pink 128", "suggested": "iPhone 13 Basic 128GB Pink" }
  ],
  "errors": [],
  "status": "incomplete",
  "message": "Unit 2, 3, 4, 5 belum terisi."
}

STATUS VALUES:
- "incomplete": ada unit yang belum terisi dalam kuota
- "needs_review": semua unit terisi tapi ada koreksi model atau error validasi
- "valid": semua unit valid dan siap disimpan

JIKA STATUS = "incomplete":
- message: daftar unit yang belum terisi + minta user isi

JIKA STATUS = "needs_review":
- Jika ada corrections: message = daftar koreksi model + minta konfirmasi
- Jika ada errors: message = daftar error per unit + minta perbaiki

JIKA STATUS = "valid":
- message: "Semua data sudah valid. Unit 1, 2, 3 siap disimpan."

BALAS HANYA JSON TANPA MARKDOWN.`;

  try {
    const reply = await openrouterChat(systemPrompt, userInput);
    const cleaned = reply.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const parsed = JSON.parse(cleaned) as UnitParseResult;

    // Fallback parsing if AI returns malformed
    if (!parsed.status || !Array.isArray(parsed.detectedUnits)) {
      const fallback = simpleParseUnitData(userInput, quota);
      return fallback;
    }

    return parsed;
  } catch {
    const fallback = simpleParseUnitData(userInput, quota);
    return fallback;
  }
}

function simpleParseUnitData(userInput: string, quota: number): UnitParseResult {
  const lines = userInput.split("\n");
  const detected: ParsedUnit[] = [];
  let currentUnit: Partial<ParsedUnit> | null = null;
  let currentUnitNum = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const unitMatch = line.match(/^(?:#|unit\s+)?(\d+)[\s:.\)]/i) ||
      line.match(/^(\d+)[\s:.\)]/);
    if (unitMatch) {
      if (currentUnit && currentUnitNum > 0) {
        detected.push(currentUnit as ParsedUnit);
      }
      const unitNum = parseInt(unitMatch[1], 10);
      currentUnit = { unitNum };
      currentUnitNum = unitNum;
      continue;
    }

    if (!currentUnit) continue;

    const lowerLine = line.toLowerCase();
    if (lowerLine.startsWith("- item:") || lowerLine.startsWith("item:") || lowerLine.startsWith("- nama:")) {
      const colonIdx = line.indexOf(":");
      if (colonIdx !== -1) {
        currentUnit.itemName = line.slice(colonIdx + 1).trim();
      }
    } else if (lowerLine.includes("harga:") || lowerLine.includes("- harga")) {
      const colonIdx = line.indexOf(":");
      if (colonIdx !== -1) {
        const valPart = line.slice(colonIdx + 1).trim();
        const amountMatch = valPart.match(/([\d.,]+)\s*(rmb|idr|usd|yens|jpy|rm|sgd)?/i);
        if (amountMatch) {
          currentUnit.originalAmount = parseFloat(amountMatch[1].replace(",", ".")) || 0;
          currentUnit.currency = (amountMatch[2] || "RMB").toUpperCase();
        }
        const kursMatch = valPart.match(/kurs[:\s]*(\d+)/i);
        if (kursMatch) {
          currentUnit.exchangeRate = parseInt(kursMatch[1], 10) || 1;
        }
      }
    } else if (lowerLine.includes("imei:") || lowerLine.includes("- imei")) {
      const colonIdx = line.indexOf(":");
      if (colonIdx !== -1) {
        const val = line.slice(colonIdx + 1).trim();
        if (val && val !== "(kosongkan / belum ada)" && val !== "kosongkan" && val !== "-" && !val.includes("...")) {
          currentUnit.imei = val;
        }
      }
    } else if (lowerLine.includes("tempat beli:") || lowerLine.includes("- tempat") || lowerLine.includes("store:")) {
      const colonIdx = line.indexOf(":");
      if (colonIdx !== -1) {
        const val = line.slice(colonIdx + 1).trim();
        if (val && val !== "-" && !val.includes("...") && val.toLowerCase() !== "default") {
          currentUnit.store = val;
        }
      }
    } else if (lowerLine.includes("currency:") || lowerLine.includes("- currency")) {
      const colonIdx = line.indexOf(":");
      if (colonIdx !== -1) {
        const val = line.slice(colonIdx + 1).trim().toUpperCase();
        if (["RMB", "IDR", "USD", "YEN", "JPY", "RM", "SGD"].includes(val)) {
          currentUnit.currency = val;
        }
      }
    } else if (lowerLine.includes("payment status:") || lowerLine.includes("- payment") || lowerLine.includes("status:")) {
      const colonIdx = line.indexOf(":");
      if (colonIdx !== -1) {
        const val = line.slice(colonIdx + 1).trim().toLowerCase();
        currentUnit.isPaid = val.includes("lunas") || val.includes("paid");
      }
    }
  }

  if (currentUnit && currentUnitNum > 0) {
    detected.push(currentUnit as ParsedUnit);
  }

  const filledUnits = detected.map(u => u.unitNum);
  const allSlots = Array.from({ length: quota }, (_, i) => i + 1);
  const missingUnits = allSlots.filter(n => !filledUnits.includes(n));

  const errors: UnitParseResult["errors"] = [];
  const corrections: UnitParseResult["corrections"] = [];
  let hasErrors = false;

  for (const u of detected) {
    const missingFields: string[] = [];
    if (!u.itemName || u.itemName.trim().length < 2) missingFields.push("Item");
    if (!u.originalAmount || u.originalAmount <= 0) missingFields.push("Harga");
    if (!u.exchangeRate || u.exchangeRate <= 0) missingFields.push("Kurs");
    if (!u.currency) missingFields.push("Currency");
    if (missingFields.length > 0) {
      errors.push({ unitNum: u.unitNum, fields: missingFields });
      hasErrors = true;
    }
  }

  let status: UnitParseResult["status"] = "valid";
  if (missingUnits.length > 0) status = "incomplete";
  else if (hasErrors || corrections.length > 0) status = "needs_review";

  const messages: string[] = [];
  if (missingUnits.length > 0) {
    messages.push(`⬜ Unit ${missingUnits.join(", ")} belum terisi (kuota: ${quota} unit).`);
  }
  if (errors.length > 0) {
    for (const e of errors) {
      messages.push(`⚠️ Unit ${e.unitNum}: ${e.fields.join(", ")} belum diisi.`);
    }
  }
  if (status === "valid" && filledUnits.length > 0) {
    messages.push(`✅ Semua data unit ${filledUnits.join(", ")} valid.`);
  }

  return {
    detectedUnits: detected,
    filledUnits,
    missingUnits,
    corrections,
    errors,
    status,
    message: messages.join("\n"),
  };
}

// Build corrected unit data after user confirms
export function applyCorrectionsToUnits(
  units: ParsedUnit[],
  corrections: UnitParseResult["corrections"]
): ParsedUnit[] {
  return units.map(u => {
    const correction = corrections.find(c => c.unitNum === u.unitNum);
    if (correction) {
      return { ...u, itemName: correction.suggested };
    }
    return u;
  });
}

// Build pending unit data for session storage
export interface PendingUnitData {
  batchDbId: number;
  batchSeq: number;
  batchCode: string;
  quota: number;
  units: ParsedUnit[];
  originalInput: string;
  corrections: Array<{ unitNum: number; original: string; suggested: string }>;
  errors: Array<{ unitNum: number; fields: string[] }>;
  missingUnits: number[];
  awaitingConfirm: boolean;
}
