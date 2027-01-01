import { Router, type IRouter } from "express";
import { db, jastiperProfilesTable, jastiperBatchesTable, jastiperCompanionsTable, batchCompanionsTable, costItemsTable } from "@workspace/db";
import { eq, and, or, ilike } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { renumberBatchCodes } from "../lib/batch-codes";
import { ensureStore } from "../lib/master-stores";
import { z } from "zod";

const router: IRouter = Router();

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const MODEL = "google/gemini-2.5-flash-lite";

// ─── Tipe ────────────────────────────────────────────────────────────────────

export interface ParsedUnit {
  tipe: string | null;
  imei: string | null;
  color: string | null;
  priceRmb: number | null;
  extraCost: number | null;
  totalModal: number | null;
  sellingPrice: number | null;
}

export interface ParsedOrder {
  mode: "pax" | "unit";
  name: string | null;
  username: string | null;
  whatsapp: string | null;
  source: string | null;
  method: string | null;
  country: string | null;
  city: string | null;
  departureDate: string | null; // YYYY-MM-DD
  returnDate: string | null;    // YYYY-MM-DD
  paxNames: string[];
  quota: number | null;
  exchangeRate: number | null;
  feeTotal: number | null;
  feePaid: number | null;
  dusPerUnit: number | null;
  dusTotal: number | null;
  ongkirLuar: number | null;
  ongkirIndo: number | null;
  pajak: number | null;
  batchRef: string | null;
  units: ParsedUnit[];
}

function emptyOrder(mode: "pax" | "unit"): ParsedOrder {
  return {
    mode,
    name: null,
    username: null,
    whatsapp: null,
    source: null,
    method: null,
    country: null,
    city: null,
    departureDate: null,
    returnDate: null,
    paxNames: [],
    quota: null,
    exchangeRate: null,
    feeTotal: null,
    feePaid: null,
    dusPerUnit: null,
    dusTotal: null,
    ongkirLuar: null,
    ongkirIndo: null,
    pajak: null,
    batchRef: null,
    units: [],
  };
}

// ─── Parser deterministik (label: value) ────────────────────────────────────

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", mei: "05", jun: "06",
  jul: "07", agu: "08", ags: "08", sep: "09", oct: "10", okt: "10",
  nov: "11", des: "12",
};

/** "Rp 2.100.000" -> 2100000 ; "-" -> null */
function parseMoney(text: string): number | null {
  if (!text) return null;
  if (/^\s*-\s*$/.test(text)) return null;
  const m = text.replace(/\./g, "").replace(/,/g, "").match(/(\d+)/);
  if (!m) return null;
  const value = parseInt(m[1], 10);
  return Number.isFinite(value) ? value : null;
}

/** "2810 (1 RMB = Rp 2.810)" -> 2810 */
function parseRate(text: string): number | null {
  const m = text.replace(/\./g, "").match(/(\d+)/);
  if (!m) return null;
  const value = parseInt(m[1], 10);
  return Number.isFinite(value) ? value : null;
}

/** "10-20 Jan 2027" -> { departure: "2027-01-10", return: "2027-01-20" } */
function parseTrip(text: string): { departure: string | null; return: string | null } {
  const range = text.match(/(\d{1,2})\s*[-–]\s*(\d{1,2})\s+([A-Za-z]{3,9})\.?\s*(\d{4})/);
  if (range) {
    const month = MONTHS[range[3].slice(0, 3).toLowerCase()];
    if (month) {
      return {
        departure: `${range[4]}-${month}-${range[1].padStart(2, "0")}`,
        return: `${range[4]}-${month}-${range[2].padStart(2, "0")}`,
      };
    }
  }

  // "10 Januari - 15 Januari 2027" / "10 Januari 2027 - 15 Januari 2027"
  const spread = text.match(
    /(\d{1,2})\s+([A-Za-z]{3,9})\.?(?:\s*(\d{4}))?\s*[-–]\s*(\d{1,2})\s+([A-Za-z]{3,9})\.?(?:\s*(\d{4}))?/,
  );
  if (spread) {
    const month1 = MONTHS[spread[2].slice(0, 3).toLowerCase()];
    const month2 = MONTHS[spread[5].slice(0, 3).toLowerCase()];
    const year = spread[3] || spread[6];
    if (month1 && month2 && year) {
      return {
        departure: `${year}-${month1}-${spread[1].padStart(2, "0")}`,
        return: `${year}-${month2}-${spread[4].padStart(2, "0")}`,
      };
    }
  }

  const single = text.match(/(\d{1,2})\s+([A-Za-z]{3,9})\.?\s*(\d{4})/);
  if (single) {
    const month = MONTHS[single[2].slice(0, 3).toLowerCase()];
    if (month) {
      return { departure: `${single[3]}-${month}-${single[1].padStart(2, "0")}`, return: null };
    }
  }
  return { departure: null, return: null };
}

/**
 * Kata kunci yang menandai akhir sebuah nilai.
 * Dipakai untuk memotong nama/kota yang teksnya masih menempel label berikutnya
 * ("CC Xiaoqian china lokasi fuzhou" -> "CC Xiaoqian").
 */
const COUNTRY_WORDS = [
  "china", "cina", "jepang", "japan", "malaysia", "korea", "taiwan", "indonesia", "singapura",
];

const NAME_STOP = new Set([
  ...COUNTRY_WORDS,
  "lokasi", "kota", "distrik", "negara", "tujuan", "tanggal", "trip", "berangkat", "pulang",
  "kuota", "kapasitas", "unit", "pax", "orang", "metode", "pembelian", "beli", "online", "offline",
  "store", "fee", "jastip", "dp", "dus", "ongkir", "pajak", "rmb", "kurs", "sumber", "toko",
  "username", "instagram", "wa", "whatsapp", "batch", "dari", "untuk", "yang", "adalah",
  "dengan", "dan", "di", "ke", "sudah", "data",
  // metode pengiriman & isi barang sering menempel setelah nama
  "kirim", "kirimhp", "hp", "handphone", "pengiriman", "barang", "cek", "resi", "rencana",
  "info", "catatan", "sampai", "tiba",
]);

const CITY_STOP = new Set([
  ...COUNTRY_WORDS,
  "tanggal", "trip", "berangkat", "pulang", "kuota", "kapasitas", "unit", "pax", "orang",
  "metode", "pembelian", "fee", "jastip", "dp", "dus", "ongkir", "pajak", "rmb", "kurs",
  "sumber", "toko", "username", "instagram", "wa", "whatsapp", "batch", "nama",
  "kirim", "kirimhp", "hp", "handphone", "pengiriman", "barang", "cek", "rencana",
]);

/** Buang sisa label yang menempel: potong di kata kunci pertama yang ketemu. */
function cutAtStopWords(value: string, stop: Set<string>): string {
  const cleaned = value.replace(/^[^A-Za-z0-9]+/, "").trim();
  const out: string[] = [];
  for (const word of cleaned.split(/\s+/)) {
    if (!word) continue;
    const key = word.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (stop.has(key)) break;
    out.push(word.replace(/[^\w'.-]+$/, ""));
  }
  return out.join(" ").replace(/[\s,;:.-]+$/, "").trim();
}

/** Kota juga boleh disusul tanggal ("Fuzhou 10-20 Jan 2027") — buang ekornya. */
function cutCity(value: string): string {
  return cutAtStopWords(value, CITY_STOP).replace(/\s+\d.*$/, "").trim();
}

/** Isi paren yang bukan nama orang (bukan "Instagram", "default", dll). */
const PAX_NOISE = /^(instagram|default|bisa disesuaikan|dsb|opsional|-|none|null)$/i;

/** "1 orang (TEMAN 1, BUDI)" -> ["TEMAN 1", "BUDI"] */
function parsePaxNames(text: string): string[] {
  // Ambil paren dari baris yang menyebut pax/orang supaya "(Instagram)" tidak ikut terbaca.
  const line = text.split(/\r?\n/).find(l => /\bpax\b|\borang\b/i.test(l)) || text;
  const inner = line.match(/\(([^)]*)\)/);
  if (!inner) return [];
  return inner[1]
    .split(/[,;]/)
    .map(s => s.trim())
    .filter(Boolean)
    .filter(s => !PAX_NOISE.test(s));
}

/** Buang keterangan dalam kurung ("Instagram", "default / bisa disesuaikan"). */
function stripParenthetical(value: string): string {
  return value.replace(/\([^)]*\)/g, "").trim();
}

function normalizeCountry(value: string): string | null {
  const v = value.toLowerCase();
  if (v.includes("china") || v.includes("cina") || v.includes("chn")) return "China";
  if (v.includes("jepang") || v.includes("japan") || v.includes("jpn")) return "Jepang";
  if (v.includes("malaysia") || v.includes("mys")) return "Malaysia";
  return value.trim() || null;
}

function normalizeMethod(value: string): string | null {
  const v = value.toLowerCase();
  if (v.includes("offline")) return "Offline Store";
  if (v.includes("online")) return "Online Store";
  if (v.includes("kirim")) return "Kirim HP";
  return value.trim() || null;
}

/**
 * Pecah teks blok FORM ORDER jadi pasangan label -> nilai.
 * Label dinormalisasi (lowercase, tanpa tanda baca) supaya variations aman.
 */
function labeledValues(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const label = line.slice(0, idx).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const value = line.slice(idx + 1).trim();
    if (!label || !value) continue;
    if (!map.has(label)) map.set(label, value);
  }
  return map;
}

function pick(map: Map<string, string>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = map.get(key);
    if (value) return value;
  }
  return null;
}

/**
 * Isi field yang masih kosong dari teks bebas (chat), bukan dari label "nama: value".
 * Contoh: "tambahkan data namanya CC Xiaoqian china lokasi fuzhou tanggal 10 januari - 15 januari 2027"
 * -> nama CC Xiaoqian, negara China, kota Fuzhou, trip 2027-01-10 s/d 2027-01-15.
 */
function freeTextFields(text: string, order: ParsedOrder): void {
  if (!order.name) {
    const m = text.match(/\b(?:nama\s+jastiper|namanya|nama|jastiper)\b\s*(?:adalah|adalahnya|:|=|-)?\s*([^\n]*)/i);
    if (m) {
      const value = cutAtStopWords(m[1], NAME_STOP);
      if (value.length >= 2) order.name = value;
    }
  }
  // "CC Xiaoqian mau ke China" -> nama "CC Xiaoqian"
  if (!order.name) {
    const m = text.match(/^\s*((?:[A-Za-z][\w'.-]*[\s,]+){1,3}?)(?:mau|ingin|biasanya|akan)\s+ke\s+/im);
    if (m) {
      const value = cutAtStopWords(m[1], NAME_STOP);
      if (value.length >= 2) order.name = value;
    }
  }
  // "CC Xiaoqian china fuzhou ..." -> nama "CC Xiaoqian" (kata kapital tepat sebelum negara)
  if (!order.name) {
    const alt = COUNTRY_WORDS.join("|");
    const m = text.match(new RegExp(`((?:[A-Z][\\w'.-]*)(?:\\s+[A-Z][\\w'.-]*)?)\\s+(?:${alt})\\b`));
    if (m) {
      const words = m[1].split(/\s+/).filter(Boolean);
      if (words.length > 0 && words.every(w => /^[A-Z]/.test(w))) order.name = m[1].trim();
    }
  }

  if (!order.country) {
    const m = text.match(/\b(china|cina|jepang|japan|malaysia|korea|taiwan|indonesia|singapura)\b/i);
    if (m) order.country = normalizeCountry(m[1]);
  }

  if (!order.city) {
    const m = text.match(/\b(?:lokasi|kota|distrik)\b\s*(?:adalah|:|=)?\s*([^\n]*)/i);
    if (m) {
      const value = cutCity(m[1]);
      if (value.length >= 2) order.city = value;
    }
  }

  if (!order.departureDate || !order.returnDate) {
    const trip = parseTrip(text);
    if (!order.departureDate && trip.departure) order.departureDate = trip.departure;
    if (!order.returnDate && trip.return) order.returnDate = trip.return;
  }

  if (!order.method) {
    if (/\boffline\b/i.test(text)) order.method = "Offline Store";
    else if (/\bonline\b/i.test(text)) order.method = "Online Store";
    else if (/kirim\s*hp/i.test(text)) order.method = "Kirim HP";
  }

  if (order.quota == null) {
    const m = text.match(/\b(?:kuota|kapasitas|batas)\s*[:=]?\s*(\d+)/i);
    if (m) order.quota = parseInt(m[1], 10);
    else {
      const unit = text.match(/\b(\d+)\s*unit\b/i);
      if (unit) order.quota = parseInt(unit[1], 10);
    }
  }

  if (order.paxNames.length === 0) {
    order.paxNames = parsePaxNames(text);
  }

  if (order.feeTotal == null) {
    const m = text.match(/fee(?:\s*jastip|\s*jastiper)?\s*[:=]?\s*(?:rp)?\s*([\d.]{3,})/i);
    if (m) order.feeTotal = parseMoney(m[1]);
  }

  if (order.exchangeRate == null) {
    const m = text.match(/kurs(?:\s*rmb)?\s*[:=]?\s*(?:rp)?\s*([\d.]{2,})/i);
    if (m) order.exchangeRate = parseRate(m[1]);
    else {
      const per = text.match(/1\s*rmb\s*=\s*rp\s*([\d.]{2,})/i);
      if (per) order.exchangeRate = parseRate(per[1]);
    }
  }

  if (order.dusPerUnit == null) {
    const m = text.match(/dus\s*[:=]?\s*(?:rp)?\s*([\d.]{3,})\s*(?:\/|per)\s*unit/i);
    if (m) order.dusPerUnit = parseMoney(m[1]);
    if (order.dusPerUnit != null && order.quota != null && order.dusTotal == null) {
      order.dusTotal = order.dusPerUnit * order.quota;
    }
  }
}

/** Parse blok FORM ORDER berlabel (dipakai user saat order unit). */
export function parseOrderText(text: string, mode: "pax" | "unit"): ParsedOrder {
  const order = emptyOrder(mode);
  const map = labeledValues(text);

  const name = pick(map, "nama jastiper", "nama", "jastiper");
  if (name) order.name = cutAtStopWords(stripParenthetical(name), NAME_STOP) || null;

  const username = pick(map, "username", "instagram", "ig");
  if (username) order.username = stripParenthetical(username).trim() || null;

  const whatsapp = pick(map, "whatsapp", "wa", "telp", "telepon");
  if (whatsapp) order.whatsapp = /^\s*-\s*$/.test(whatsapp) ? null : whatsapp.replace(/[^\d+]/g, "") || null;

  const source = pick(map, "sumber pembelian", "sumber", "toko", "store");
  if (source) order.source = stripParenthetical(source).trim() || null;

  const method = pick(map, "metode pembelian", "metode", "metode pengiriman");
  if (method) order.method = normalizeMethod(method);

  const country = pick(map, "negara kota", "negara", "negara tujuan");
  if (country) order.country = normalizeCountry(stripParenthetical(country));

  const city = pick(map, "distrik kota", "distrik", "kota", "kota tujuan");
  if (city) order.city = cutCity(stripParenthetical(city)) || null;

  const trip = pick(map, "tanggal trip", "tanggal", "trip");
  if (trip) {
    const parsed = parseTrip(trip);
    order.departureDate = parsed.departure;
    order.returnDate = parsed.return;
  }

  const pax = pick(map, "pax", "jumlah pax");
  if (pax) order.paxNames = parsePaxNames(pax);

  const quota = pick(map, "kuota kapasitas", "kuota", "kapasitas");
  if (quota) {
    const m = quota.replace(/\./g, "").match(/(\d+)/);
    if (m) order.quota = parseInt(m[1], 10);
  }

  const rate = pick(map, "kurs rmb", "kurs", "exchange rate");
  if (rate) order.exchangeRate = parseRate(rate);

  const fee = pick(map, "fee jastip", "fee jastiper", "fee");
  if (fee) {
    const all = [...fee.matchAll(/([\d.]{3,})/g)].map(m => parseMoney(m[1]));
    order.feeTotal = all.length > 0 ? all[0] : null;
  }
  const dp = pick(map, "dp fee", "dp");
  if (dp) order.feePaid = parseMoney(dp);

  const dus = pick(map, "dus", "dus hp");
  if (dus) {
    const perUnitMatch = dus.match(/([\d.]{3,})\s*(?:\/|per)\s*unit/i);
    const totalMatch = dus.match(/=\s*(?:rp\s*)?([\d.]{3,})/i);
    if (perUnitMatch) order.dusPerUnit = parseMoney(perUnitMatch[1]);
    if (totalMatch) order.dusTotal = parseMoney(totalMatch[1]);
    else if (order.dusPerUnit != null && order.quota != null) order.dusTotal = order.dusPerUnit * order.quota;
  }

  const ongkirLuar = pick(map, "ongkir luar", "ongkir cina", "ongkir luar negeri");
  if (ongkirLuar) order.ongkirLuar = parseMoney(ongkirLuar);

  const ongkirIndo = pick(map, "ongkir indo", "ongkir dalam negeri");
  if (ongkirIndo) order.ongkirIndo = parseMoney(ongkirIndo);

  const pajak = pick(map, "pajak orang 1", "pajak orang", "pajak");
  if (pajak) order.pajak = parseMoney(pajak);

  const batchRef = pick(map, "batch", "batch code", "kode batch");
  if (batchRef) order.batchRef = stripParenthetical(batchRef).trim() || null;

  // Fallback tanpa LLM: teks bebas -> "Budi mau ke China", "namanya CC Xiaoqian china lokasi fuzhou".
  freeTextFields(text, order);

  return order;
}

// ─── Fallback LLM untuk data item HP ───────────────────────────────────────

function unitPrompt(text: string): string {
  return `Kamu parser data order jastiper dari teks user.

Teks user:
"""
${text}
"""

Ambil data item HP. Balas HANYA JSON valid (tanpa markdown, tanpa penjelasan) dengan bentuk:
{"units":[{"tipe":"string|null","imei":"string|null","color":"string|null","priceRmb":number|null,"extraCost":number|null,"totalModal":number|null,"sellingPrice":number|null}]}

Aturan:
- tipe: nama model HP persis seperti tertulis (contoh "iPhone 13 Basic 256Gb")
- imei: nomor IMEI (15-17 digit) kalau ada
- color: warna kalau tertulis di tipe atau terpisah
- priceRmb: harga beli dalam RMB (angka saja, tanpa pemisah ribuan)
- extraCost: biaya tambahan per unit dalam rupiah (angka saja)
- totalModal: total modal per unit dalam rupiah (angka saja)
- sellingPrice: harga jual per unit dalam rupiah (angka saja)
Kalau tidak ada isinya, null.`;
}

/**
 * Error yang menandai layanan AI tidak bisa dihubungi (kunci kosong, timeout,
 * atau OpenRouter menolak). Dipisah dari error lain supaya route bisa
 * membalas pesan yang jelas, bukan "data kurang" yang menyesatkan.
 */
class AiUnavailableError extends Error {}

/**
 * Panggil OpenRouter dengan batas waktu. Tanpa timeout, koneksi yang menggantung
 * membuat request menggantung 10+ detik lalu mengembalikan hasil kosong.
 */
async function callOpenRouter(prompt: string, maxTokens = 1200): Promise<string> {
  if (!OPENROUTER_API_KEY) {
    throw new AiUnavailableError("OPENROUTER_API_KEY belum diatur di server");
  }

  let res: Response;
  try {
    res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "http://localhost:3000",
        "X-Title": "Jastiper Tracker",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "user", content: prompt }],
        max_tokens: maxTokens,
        temperature: 0.1,
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (err) {
    console.error("[AI] gagal menghubungi OpenRouter:", err);
    throw new AiUnavailableError(
      `Tidak bisa menghubungi layanan AI: ${(err as Error).message || "timeout"}`,
    );
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error(`[AI] OpenRouter menolak request (${res.status}): ${detail.slice(0, 300)}`);
    throw new AiUnavailableError(`Layanan AI menolak request (HTTP ${res.status})`);
  }

  const data = (await res.json()) as any;
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new AiUnavailableError("Layanan AI tidak mengembalikan jawaban");
  }
  return content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
}

async function llmExtractUnits(text: string): Promise<ParsedUnit[]> {
  const content = await callOpenRouter(unitPrompt(text));
  try {
    const parsed = JSON.parse(content);
    const units: any[] = Array.isArray(parsed.units) ? parsed.units : [];
    return units.map(u => ({
      tipe: u.tipe ?? null,
      imei: u.imei ?? null,
      color: u.color ?? null,
      priceRmb: typeof u.priceRmb === "number" ? u.priceRmb : null,
      extraCost: typeof u.extraCost === "number" ? u.extraCost : null,
      totalModal: typeof u.totalModal === "number" ? u.totalModal : null,
      sellingPrice: typeof u.sellingPrice === "number" ? u.sellingPrice : null,
    }));
  } catch (err) {
    console.error("[AI] balasan unit bukan JSON valid:", err);
    return [];
  }
}

/**
 * Fallback LLM untuk mode PAX: teks chat bebas ("Adit mau ke China") tidak punya
 * label, jadi parser deterministik tidak bisa apa-apa. LLM mengisi field yang
 * masih kosong; hasil parser label tetap menang karena lebih tepercaya.
 */
async function llmExtractOrder(text: string): Promise<Partial<ParsedOrder>> {
  const prompt = `Kamu parsing data order jastiper dari teks percakapan user.

Teks user:
"""
${text}
"""

Balas HANYA JSON valid (tanpa markdown) dengan kunci:
{"nama":string|null,"username":string|null,"whatsapp":string|null,"source":string|null,"method":string|null,"country":string|null,"city":string|null,"departureDate":"YYYY-MM-DD"|null,"returnDate":"YYYY-MM-DD"|null,"paxNames":[string],"quota":number|null,"exchangeRate":number|null,"feeTotal":number|null,"feePaid":number|null,"dusPerUnit":number|null,"dusTotal":number|null,"ongkirLuar":number|null,"ongkirIndo":number|null,"pajak":number|null}

Aturan:
- "nama" = NAMA ORANG jastiper, bukan nama negara. Ambil persis setelah kata "nama"/"namanya"/"nama jastiper". Contoh: "namanya CC Xiaoqian china lokasi fuzhou" -> nama = "CC Xiaoqian" (jangan ikutkan "china", jangan ikutkan kata lokasi/kota/tanggal)
- tanggal harus format YYYY-MM-DD; kalau teks hanya menyebut bulan/tahun tanpa tanggal, null
- angka tanpa pemisah ribuan, dalam rupiah kecuali exchangeRate (nilai tukar 1 RMB)
- method: "Online Store" / "Offline Store" / "Kirim HP"
- country: "China" / "Jepang" / "Malaysia"
- paxNames: nama orang yang ikut (bukan jastiper utama), ambil dari kurung setelah "pax"/"orang"
Kalau tidak ada isinya, null.`;
  const content = await callOpenRouter(prompt);
  try {
    const raw = JSON.parse(content);
    const num = (v: any) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    const name = raw.name ? cutAtStopWords(String(raw.name), NAME_STOP) : null;
    return {
      name: name || null,
      username: raw.username ?? null,
      whatsapp: raw.whatsapp ?? null,
      source: raw.source ?? null,
      method: raw.method ? normalizeMethod(String(raw.method)) : null,
      country: raw.country ? normalizeCountry(String(raw.country)) : null,
      city: raw.city ?? null,
      departureDate: raw.departureDate ?? null,
      returnDate: raw.returnDate ?? null,
      paxNames: Array.isArray(raw.paxNames) ? raw.paxNames.map(String) : [],
      quota: num(raw.quota),
      exchangeRate: num(raw.exchangeRate),
      feeTotal: num(raw.feeTotal),
      feePaid: num(raw.feePaid),
      dusPerUnit: num(raw.dusPerUnit),
      dusTotal: num(raw.dusTotal),
      ongkirLuar: num(raw.ongkirLuar),
      ongkirIndo: num(raw.ongkirIndo),
      pajak: num(raw.pajak),
    };
  } catch (err) {
    console.error("[AI] balasan order bukan JSON valid:", err);
    return {};
  }
}

// ─── Penyimpanan ────────────────────────────────────────────────────────────
async function nextJastiperCode(): Promise<string> {
  const rows = await db.select({ code: jastiperProfilesTable.jastiperCode }).from(jastiperProfilesTable);
  const numbers = rows.map(r => parseInt(r.code.split("-")[1], 10)).filter(n => !Number.isNaN(n));
  const next = (numbers.length > 0 ? Math.max(...numbers) : 0) + 1;
  return `JST-${String(next).padStart(3, "0")}`;
}

/** Nama batch "CHN#001" sesuai format form batch. */
async function nextBatchName(country: string | null): Promise<string> {
  let prefix = (country || "CHN").substring(0, 3).toUpperCase();
  if (country === "China") prefix = "CHN";
  else if (country === "Jepang") prefix = "JPN";
  else if (country === "Malaysia") prefix = "MYS";
  const rows = await db.select({ name: jastiperBatchesTable.batchName }).from(jastiperBatchesTable);
  const count = rows.filter(r => (r.name || "").startsWith(prefix)).length;
  return `${prefix}#${String(count + 1).padStart(3, "0")}`;
}

function formatRupiah(value: number): string {
  return `Rp ${value.toLocaleString("id-ID")}`;
}

function buildNotes(order: ParsedOrder): string {
  const lines: string[] = [];
  lines.push(`Metode: ${order.method || "-"}`);
  lines.push(`Sumber Pembelian: ${order.source || "-"}`);
  lines.push(`Kuota Kapasitas: ${order.quota != null ? `${order.quota} unit` : "-"}`);
  lines.push(
    order.paxNames.length > 0
      ? `PAX: ${order.paxNames.length} orang (${order.paxNames.join(", ")}).`
      : "PAX: belum ada data.",
  );
  if (order.departureDate) {
    lines.push(`Tanggal / Trip: ${order.departureDate}${order.returnDate ? ` s/d ${order.returnDate}` : ""}.`);
  }
  if (order.exchangeRate != null) {
    lines.push(`Mata Uang/Kurs: RMB @ Rp ${order.exchangeRate.toLocaleString("id-ID")}`);
  }
  if (order.feeTotal != null) {
    const perUnit = order.quota ? Math.round(order.feeTotal / order.quota) : null;
    const dpText = order.feePaid != null
      ? ` DP Fee: ${formatRupiah(order.feePaid)}${order.feePaid === 0 ? " (belum dibayar)" : ""}.`
      : "";
    lines.push(
      `Fee Jastip: ${formatRupiah(order.feeTotal)}${perUnit ? ` / ${order.quota} unit (${formatRupiah(perUnit)} / unit)` : ""}.${dpText}`,
    );
  }
  const dusParts: string[] = [];
  if (order.dusPerUnit != null) dusParts.push(`${formatRupiah(order.dusPerUnit)} / unit`);
  if (order.dusTotal != null) dusParts.push(`total ${formatRupiah(order.dusTotal)}`);
  lines.push(
    `Dus: ${dusParts.length > 0 ? `${dusParts.join(", ")}` : "belum ada"}. ` +
    `Ongkir Luar: ${order.ongkirLuar != null ? formatRupiah(order.ongkirLuar) : "belum ada"}. ` +
    `Ongkir Indo: ${order.ongkirIndo != null ? formatRupiah(order.ongkirIndo) : "belum ada"}. ` +
    `Pajak Orang 1: ${order.pajak != null ? formatRupiah(order.pajak) : "belum ada"}.`,
  );
  if (order.units.length === 0) {
    lines.push(
      `Data item HP (tipe, IMEI, harga RMB, biaya tambahan, total modal, dan harga jual) untuk ${order.quota ?? "?"} unit menyusul.`,
    );
  }
  return lines.join("\n");
}

const ParseBody = z.object({
  text: z.string().min(1),
  mode: z.enum(["pax", "unit"]).default("pax"),
  batchRef: z.string().optional(),
  unitText: z.string().optional(),
});

const SaveBody = z.object({
  mode: z.enum(["pax", "unit"]),
  order: z.any(),
});

// POST /api/ai/order/parse — ubah teks jadi data order terstruktur
router.post("/ai/order/parse", requireAuth, async (req, res): Promise<void> => {
  const parsed = ParseBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  const text = parsed.data.text;
  const mode = parsed.data.mode;
  const order = parseOrderText(text, mode);

  // Kode batch dari teks bebas: "SHLCH1-041" (kode) atau "CHN#026" (nama batch)
  if (parsed.data.batchRef) {
    order.batchRef = parsed.data.batchRef.trim();
  } else if (!order.batchRef) {
    const m = text.match(/([A-Z]{2,6}\d-\d{3})|([A-Z]{2,3}#\d{3})/);
    if (m) order.batchRef = m[1] || m[2] || null;
  }

  try {
    if (mode === "unit" && order.units.length === 0) {
      const llmUnits = await llmExtractUnits(parsed.data.unitText || text);
      if (llmUnits.length > 0) order.units = llmUnits;
    }
  } catch (err) {
    if (err instanceof AiUnavailableError) {
      res.status(502).json({
        error: "Layanan AI sedang tidak bisa dihubungi. Cek koneksi server lalu coba lagi.",
        aiUnavailable: true,
      });
      return;
    }
    throw err;
  }

  const missing: string[] = [];
  if (mode === "pax") {
    // Parser label jadi sumber utama; LLM hanya mengisi yang masih kosong.
    const labelMissing = (): string[] => {
      const list: string[] = [];
      if (!order.name) list.push("nama jastiper");
      if (!order.country) list.push("negara tujuan");
      if (!order.city) list.push("kota tujuan");
      if (!order.departureDate) list.push("tanggal berangkat");
      if (!order.returnDate) list.push("tanggal pulang");
      if (!order.method) list.push("metode pembelian");
      if (order.quota == null) list.push("kuota kapasitas");
      return list;
    };

    if (labelMissing().length > 0) {
      let llm: Partial<ParsedOrder>;
      try {
        llm = await llmExtractOrder(text);
      } catch (err) {
        if (err instanceof AiUnavailableError) {
          res.status(502).json({
            error: "Layanan AI sedang tidak bisa dihubungi. Cek koneksi server lalu coba lagi.",
            aiUnavailable: true,
          });
          return;
        }
        throw err;
      }
      for (const [key, value] of Object.entries(llm)) {
        if (key === "paxNames") continue;
        const current = (order as any)[key];
        const isEmpty = current == null || current === "";
        const incoming = value as any;
        const incomingFilled = incoming != null && incoming !== "";
        if (isEmpty && incomingFilled) (order as any)[key] = incoming;
      }
      if (order.paxNames.length === 0 && llm.paxNames && llm.paxNames.length > 0) {
        order.paxNames = llm.paxNames;
      }
    }

    missing.push(...labelMissing());
  } else {
    if (!order.batchRef) missing.push("kode/nama batch tujuan");
    if (order.units.length === 0) missing.push("data item HP");
  }

  res.json({ order, missing, ready: missing.length === 0 });
});

// POST /api/ai/order/save — simpan order ke sistem
router.post("/ai/order/save", requireAuth, async (req, res): Promise<void> => {
  const parsed = SaveBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  const order = parsed.data.order as ParsedOrder;
  const mode = parsed.data.mode;

  try {
    const result = mode === "pax"
      ? await savePaxOrder(order, req)
      : await saveUnitOrder(order);
    res.json(result);
  } catch (err) {
    console.error("[AI] save order failed:", err);
    res.status(500).json({ error: (err as Error).message || "Gagal menyimpan order" });
  }
});

/** Cari jastiper yang sudah ada (cocok nama / username), kalau tidak ada dibuat baru. */
async function resolveProfile(order: ParsedOrder): Promise<{ profile: any; created: boolean }> {
  const name = (order.name || "").trim();
  if (name) {
    const conditions = [ilike(jastiperProfilesTable.name, name)];
    if (order.username) conditions.push(ilike(jastiperProfilesTable.instagram, order.username));
    const existing = await db
      .select()
      .from(jastiperProfilesTable)
      .where(or(...conditions))
      .limit(1);
    if (existing.length > 0) {
      const profile = existing[0];
      const patch: Record<string, any> = {};
      if (!profile.whatsapp && order.whatsapp) patch.whatsapp = order.whatsapp;
      if (!profile.instagram && order.username) patch.instagram = order.username;
      if (Object.keys(patch).length > 0) {
        const [updated] = await db
          .update(jastiperProfilesTable)
          .set(patch)
          .where(eq(jastiperProfilesTable.id, profile.id))
          .returning();
        return { profile: updated ?? profile, created: false };
      }
      return { profile, created: false };
    }
  }

  const [created] = await db
    .insert(jastiperProfilesTable)
    .values({
      jastiperCode: await nextJastiperCode(),
      name,
      whatsapp: order.whatsapp,
      instagram: order.username,
      threadsUsername: null,
    })
    .returning();
  return { profile: created, created: true };
}

async function savePaxOrder(order: ParsedOrder, req: any) {
  if (!order.name) throw new Error("Nama jastiper belum ada");
  if (!order.departureDate || !order.returnDate) throw new Error("Tanggal trip belum lengkap");

  const { profile, created: profileCreated } = await resolveProfile(order);

  // Kawan (nama PAX selain jastiper utama) -> companion milik jastiper ini
  const companionIds: number[] = [];
  for (const paxName of order.paxNames) {
    const clean = paxName.trim();
    if (!clean || clean.toLowerCase() === (order.name || "").toLowerCase()) continue;
    const existing = await db
      .select()
      .from(jastiperCompanionsTable)
      .where(and(eq(jastiperCompanionsTable.profileId, profile.id), ilike(jastiperCompanionsTable.name, clean)))
      .limit(1);
    let companionId: number;
    if (existing.length > 0) {
      companionId = existing[0].id;
    } else {
      const [createdCompanion] = await db
        .insert(jastiperCompanionsTable)
        .values({ profileId: profile.id, name: clean })
        .returning();
      companionId = createdCompanion.id;
    }
    if (!companionIds.includes(companionId)) companionIds.push(companionId);
  }

  const batchName = await nextBatchName(order.country);
  const storeType = order.method === "Offline Store" ? "Offline" : "Online";
  const storeName = order.source ? `${order.source} (${storeType})` : null;

  const [batch] = await db
    .insert(jastiperBatchesTable)
    .values({
      profileId: profile.id,
      batchName,
      batchOrder: 1,
      country: order.country,
      city: order.city,
      storeName,
      departureDate: order.departureDate,
      returnDate: order.returnDate,
      totalUnit: order.quota ?? 0,
      procurementMethod: order.method,
      status: "deal",
      notes: buildNotes(order),
      createdBy: req?.user?.email ?? null,
      updatedBy: null,
      optionalEvents: [
        { type: "berangkat", date: order.departureDate, isCompleted: false },
        { type: "kepulangan", date: order.returnDate, isCompleted: false },
      ],
    })
    .returning();

  if (companionIds.length > 0) {
    await db.insert(batchCompanionsTable).values(companionIds.map(companionId => ({ batchId: batch.id, companionId })));
  }

  // Biaya batch (item unit HP belum ada)
  const createdCosts: any[] = [];
  if (order.feeTotal != null && order.feeTotal > 0) {
    const paid = order.feePaid ?? 0;
    const [fee] = await db
      .insert(costItemsTable)
      .values({
        batchId: batch.id,
        category: "fee_jastip",
        itemName: "Fee Jastip",
        amount: order.feeTotal,
        quantity: 1,
        paidAmount: paid,
        isPaid: paid >= order.feeTotal,
        paidDate: paid >= order.feeTotal ? new Date().toISOString().split("T")[0] : null,
        currency: "IDR",
        exchangeRate: "1",
      })
      .returning();
    createdCosts.push(fee);
  }
  if (order.dusTotal != null && order.dusTotal > 0) {
    const [dus] = await db
      .insert(costItemsTable)
      .values({
        batchId: batch.id,
        category: "dus",
        itemName: "Dus HP",
        amount: order.dusTotal,
        quantity: 1,
        paidAmount: 0,
        isPaid: false,
        currency: "IDR",
        exchangeRate: "1",
      })
      .returning();
    createdCosts.push(dus);
  }
  if (order.ongkirIndo != null && order.ongkirIndo > 0) {
    const [ongkir] = await db
      .insert(costItemsTable)
      .values({
        batchId: batch.id,
        category: "ongkir_indo",
        itemName: "Ongkir Indo",
        amount: order.ongkirIndo,
        quantity: 1,
        paidAmount: 0,
        isPaid: false,
        currency: "IDR",
        exchangeRate: "1",
      })
      .returning();
    createdCosts.push(ongkir);
  }
  if (order.ongkirLuar != null && order.ongkirLuar > 0) {
    const qty = order.quota ?? 1;
    const perUnit = Math.round(order.ongkirLuar / qty);
    const [ongkir] = await db
      .insert(costItemsTable)
      .values({
        batchId: batch.id,
        category: "ongkir_cina",
        itemName: "Ongkir Luar Negeri",
        amount: perUnit,
        quantity: qty,
        paidAmount: 0,
        isPaid: false,
        currency: "RMB",
        exchangeRate: String(order.exchangeRate ?? 1),
        originalAmount: perUnit,
        country: order.country || "China",
      })
      .returning();
    createdCosts.push(ongkir);
  }

  if (order.source) {
    await ensureStore(order.source, order.method === "Offline Store" ? "offline" : "online", order.country ?? null);
  }

  await renumberBatchCodes();
  const [savedBatch] = await db.select().from(jastiperBatchesTable).where(eq(jastiperBatchesTable.id, batch.id));

  return {
    ok: true,
    kind: "pax" as const,
    profile: { id: profile.id, name: profile.name, code: profile.jastiperCode, created: profileCreated },
    batch: { id: savedBatch.id, batchCode: savedBatch.batchCode, batchName: savedBatch.batchName },
    companions: companionIds.length,
    costs: createdCosts.map(c => ({ id: c.id, category: c.category, amount: c.amount })),
    units: 0,
  };
}

/** Cari batch: lewat kode batch, nama batch, atau nama jastiper. */
async function resolveBatch(ref: string | null): Promise<any | null> {
  if (!ref) return null;
  const clean = ref.trim();
  const base = db
    .select({ batch: jastiperBatchesTable, profile: jastiperProfilesTable })
    .from(jastiperBatchesTable)
    .leftJoin(jastiperProfilesTable, eq(jastiperProfilesTable.id, jastiperBatchesTable.profileId));

  const byCode = await base.where(eq(jastiperBatchesTable.batchCode, clean)).limit(1);
  if (byCode.length > 0) return byCode[0];

  const byName = await base.where(ilike(jastiperBatchesTable.batchName, clean)).limit(1);
  if (byName.length > 0) return byName[0];

  const byJastiper = await base.where(ilike(jastiperProfilesTable.name, clean)).limit(1);
  if (byJastiper.length > 0) return byJastiper[0];

  return null;
}

async function saveUnitOrder(order: ParsedOrder) {
  const found = await resolveBatch(order.batchRef);
  if (!found) throw new Error(`Batch "${order.batchRef}" tidak ditemukan`);
  const batch = found.batch;
  const profile = found.profile;

  if (order.units.length === 0) throw new Error("Tidak ada data item HP untuk disimpan");

  const createdUnits: any[] = [];
  for (const unit of order.units) {
    const tipe = (unit.tipe || "").trim();
    if (!tipe) continue;
    const color = (unit.color || "").trim() || null;
    const itemName = color && !tipe.toLowerCase().includes(color.toLowerCase())
      ? `${tipe} ${color}`
      : tipe;
    const rate = order.exchangeRate ?? 1;
    const totalModal = unit.totalModal != null
      ? unit.totalModal
      : unit.priceRmb != null
        ? Math.round(unit.priceRmb * rate) + (unit.extraCost ?? 0)
        : (unit.extraCost ?? 0);
    const [row] = await db
      .insert(costItemsTable)
      .values({
        batchId: batch.id,
        category: "unit",
        itemName,
        amount: totalModal,
        quantity: 1,
        paidAmount: 0,
        isPaid: false,
        currency: "IDR",
        exchangeRate: String(rate),
        originalAmount: unit.priceRmb ?? null,
        imei: unit.imei,
        color,
        series: tipe,
        storeSource: order.source,
        country: order.country,
        note: unit.sellingPrice != null ? `Harga jual: ${formatRupiah(unit.sellingPrice)}` : null,
      })
      .returning();
    createdUnits.push(row);
  }

  if (createdUnits.length === 0) throw new Error("Data item HP tidak valid");

  // Item dus lama ikut dibagi ke unit baru ini.
  const dusItems = await db
    .select()
    .from(costItemsTable)
    .where(and(eq(costItemsTable.batchId, batch.id), eq(costItemsTable.category, "dus")));
  const newUnitIds = createdUnits.map(u => u.id);
  for (const dus of dusItems) {
    const merged = [...new Set([...(dus.unitIds || []), ...newUnitIds])];
    await db.update(costItemsTable).set({ unitIds: merged }).where(eq(costItemsTable.id, dus.id));
  }

  return {
    ok: true,
    kind: "unit" as const,
    batch: { id: batch.id, batchCode: batch.batchCode, batchName: batch.batchName },
    jastiper: profile ? { id: profile.id, name: profile.name, code: profile.jastiperCode } : null,
    units: createdUnits.map(u => ({ id: u.id, itemName: u.itemName, imei: u.imei, amount: u.amount })),
    costs: [],
  };
}

export default router;
