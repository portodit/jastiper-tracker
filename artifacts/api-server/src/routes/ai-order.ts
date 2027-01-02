import { Router, type IRouter } from "express";
import {
  db,
  jastiperProfilesTable,
  jastiperBatchesTable,
  jastiperCompanionsTable,
  batchCompanionsTable,
  costItemsTable,
  iphoneModelsTable,
  iphoneColorVariantsTable,
  iphoneColorsTable,
  masterStoresTable,
} from "@workspace/db";
import { eq, and, or, ilike } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { renumberBatchCodes } from "../lib/batch-codes";
import { ensureStore } from "../lib/master-stores";
import { z } from "zod";

const router: IRouter = Router();

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const MODEL = "google/gemini-2.5-flash-lite";

// ─── Tipe ────────────────────────────────────────────────────────────────────

export type OrderIntent = "new-batch" | "add-units";

export interface ParsedUnit {
  tipe: string | null;
  imei: string | null;
  color: string | null;
  priceForeign: number | null;
  priceRupiah: number | null;
  totalModal: number | null;
  sellingPrice: number | null;
  ownerName: string | null;
  extraFee: number | null;
  extraDus: number | null;
  extraOngkir: number | null;
  extraPajak: number | null;
}

/** Satu blok "PEMBAWA n: NAMA" — pemilik unit di blok tersebut. */
export interface ParsedCarrier {
  name: string;
  fee: number | null;
  feePerUnit: number | null;
  unitCount: number | null;
}

/** Jadwal per orang: orang yang sama bisa punya tanggal pulang berbeda. */
export interface PaxTrip {
  name: string;
  departureDate: string | null;
  returnDate: string | null;
}

export interface ParsedOrder {
  intent: OrderIntent;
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
  currency: string | null;
  exchangeRate: number | null;
  feeTotal: number | null;
  feePerPerson: number | null;
  feePerUnit: number | null;
  feePaid: number | null;
  dusPerUnit: number | null;
  dusTotal: number | null;
  ongkirLuar: number | null;       // rupiah per unit
  ongkirLuarTotal: number | null;   // rupiah total
  ongkirLuarForeign: number | null; // nominal asing total (mis. 25 MYR)
  ongkirIndo: number | null;
  pajak: number | null;
  batchRef: string | null;
  carriers: ParsedCarrier[];
  units: ParsedUnit[];
  paxTrips: PaxTrip[];
}

function emptyOrder(): ParsedOrder {
  return {
    intent: "new-batch",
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
    currency: null,
    exchangeRate: null,
    feeTotal: null,
    feePerPerson: null,
    feePerUnit: null,
    feePaid: null,
    dusPerUnit: null,
    dusTotal: null,
    ongkirLuar: null,
    ongkirLuarTotal: null,
    ongkirLuarForeign: null,
    ongkirIndo: null,
    pajak: null,
    batchRef: null,
    carriers: [],
    units: [],
    paxTrips: [],
  };
}

// ─── Angka & mata uang ───────────────────────────────────────────────────────

const CURRENCY_ALIASES: Record<string, string> = {
  myr: "MYR", rm: "MYR", rmb: "RMB", cny: "RMB", usd: "USD", jpy: "JPY", yen: "YEN",
  sgd: "SGD", eur: "EUR", thb: "THB", vnd: "VND", krw: "KRW", hkd: "HKD", twd: "TWD", idr: "IDR",
};

const COUNTRY_CURRENCY: Record<string, string> = {
  Malaysia: "MYR",
  China: "RMB",
  Jepang: "JPY",
  Indonesia: "IDR",
  Singapura: "SGD",
  Korea: "KRW",
  Taiwan: "TWD",
};

/** "Rp 2.200.000" / "2.200.000" -> 2200000 ; "-" / "Menyusul" -> null */
function parseRupiah(text: string | null | undefined): number | null {
  if (!text) return null;
  if (/^\s*[-–—]\s*$/.test(text)) return null;
  const cleaned = text.replace(/rp\s*/gi, " ").replace(/\./g, "").replace(",", ".");
  const m = cleaned.match(/(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const value = Math.round(parseFloat(m[1]));
  return Number.isFinite(value) ? value : null;
}

/** Nilai tukar: "4.473,86" -> 4473.86 ; "2.810" -> 2810 */
function parseRate(text: string | null | undefined): number | null {
  if (!text) return null;
  const cleaned = text.replace(/rp\s*/gi, " ").replace(/\./g, "").replace(",", ".");
  const m = cleaned.match(/(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const value = Math.round(parseFloat(m[1]) * 100) / 100;
  return Number.isFinite(value) ? value : null;
}

/** Semua nominal rupiah di satu baris, urut kemunculan. */
function rupiahNumbers(text: string): number[] {
  const out: number[] = [];
  const re = /rp\s*([\d.,]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const value = parseRupiah(m[1]);
    if (value != null) out.push(value);
  }
  return out;
}

/** Nominal asing: "25 MYR" / "32rmb" -> { amount, currency } */
function foreignAmount(text: string): { amount: number; currency: string } | null {
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*(myr|rm|rmb|cny|usd|jpy|yen|sgd|eur|thb|vnd|krw|hkd|twd)\b/i);
  if (!m) return null;
  const amount = parseRupiah(m[1]);
  const currency = CURRENCY_ALIASES[m[2].toLowerCase()];
  if (amount == null || !currency) return null;
  return { amount, currency };
}

/** Angka rupiah yang letaknya sebelum keyword (mis. "Rp 2.200.000 / orang"). */
function rupiahBefore(text: string, keyword: RegExp): number | null {
  const m = keyword.exec(text);
  if (!m) return null;
  const head = text.slice(0, m.index);
  const list = rupiahNumbers(head);
  return list.length > 0 ? list[list.length - 1] : null;
}

/** Angka rupiah yang letaknya sesudah keyword (mis. "Total 2 pax = Rp 4.400.000"). */
function rupiahAfter(text: string, keyword: RegExp): number | null {
  const m = keyword.exec(text);
  if (!m) return null;
  const tail = text.slice(m.index + m[0].length);
  const list = rupiahNumbers(tail);
  return list.length > 0 ? list[0] : null;
}

/** Nilai "Menyusul"/"-"/"" dianggap belum ada. */
function isPending(value: string | null | undefined): boolean {
  if (!value) return true;
  const v = value.trim().toLowerCase();
  return v === "" || v === "-" || v === "–" || v === "menyusul" || v === "n/a" || v === "null";
}

// ─── Tanggal, nama, kota ─────────────────────────────────────────────────────

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", mei: "05", jun: "06",
  jul: "07", agu: "08", ags: "08", sep: "09", oct: "10", okt: "10",
  nov: "11", des: "12",
};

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

  // Satu baris berisi dua tanggal: "Berangkat 9 Jan 2027 | Pulang 14 Jan 2027".
  // Kata kunci sebelum tanggal menentukan mana yang berangkat dan mana yang pulang.
  let departure: string | null = null;
  let ret: string | null = null;
  const dateRe = /(\d{1,2})\s+([A-Za-z]{3,9})\.?(?:\s*(\d{4}))?/g;
  let m: RegExpExecArray | null;
  while ((m = dateRe.exec(text)) !== null) {
    const month = MONTHS[m[2].slice(0, 3).toLowerCase()];
    if (!month) continue;
    const year = m[3] ? parseInt(m[3], 10) : null;
    if (!year) continue;
    const iso = `${year}-${month}-${m[1].padStart(2, "0")}`;
    const word = lastTripWord(text.slice(0, m.index));
    if (word === "berangkat" || word === "depart") departure = departure ?? iso;
    else if (word) ret = ret ?? iso;
    else departure = departure ?? iso;
  }
  if (departure || ret) return { departure, return: ret };

  const single = text.match(/(\d{1,2})\s+([A-Za-z]{3,9})\.?\s*(\d{4})/);
  if (single) {
    const month = MONTHS[single[2].slice(0, 3).toLowerCase()];
    if (month) {
      return { departure: `${single[3]}-${month}-${single[1].padStart(2, "0")}`, return: null };
    }
  }
  return { departure: null, return: null };
}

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

const PAX_NOISE = /^(instagram|default|bisa disesuaikan|dsb|opsional|-|none|null)$/i;

/** "2 orang (DEWI REZEKI, SUAIBATUL ASLAMYAH)" -> ["DEWI REZEKI", "SUAIBATUL ASLAMYAH"] */
function parsePaxNames(text: string): string[] {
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

// ─── Jadwal per orang ────────────────────────────────────────────────────────

/** Kata kunci yang menentukan arti tanggal (berangkat atau pulang). */
const TRIP_WORDS = ["berangkat", "pulang", "balik", "kembali", "return", "depart"];

function lastTripWord(before: string): string | null {
  return lastTripWordAt(before)?.word ?? null;
}

/** Kata kunci trip terakhir + posisinya di teks (dipakai untuk tahu sisa teks setelahnya). */
function lastTripWordAt(before: string): { word: string; at: number } | null {
  const lower = before.toLowerCase();
  let best: { word: string; at: number } | null = null;
  for (const word of TRIP_WORDS) {
    const at = lower.lastIndexOf(word);
    if (at === -1) continue;
    if (!best || at > best.at) best = { word, at };
  }
  return best;
}

/**
 * Kandidat nama orang: kalau namanya ada di daftar PAX atau pemilik batch,
 * atau ditulis kapital penuh (mis. "ZUNIATI RISKA"). Kata umum seperti
 * "bareng" atau "semua" tidak dianggap nama.
 */
function isPaxNameCandidate(candidate: string, paxNames: string[], ownerName: string | null): boolean {
  const c = candidate.trim();
  if (!c || c.length < 2) return false;
  if (PAX_NOISE.test(c)) return false;
  if (canonicalPaxName(c, paxNames, ownerName)) return true;
  return /^[A-Z][A-Z .'&-]{2,}$/.test(c);
}

/** "9 Jan 2027" / "15 Januari 2027" -> "2027-01-09" */
function parseOneDate(text: string, fallbackYear: number | null): string | null {
  const m = text.match(/(\d{1,2})\s+([A-Za-z]{3,9})\.?(?:\s*(\d{4}))?/);
  if (!m) return null;
  const month = MONTHS[m[2].slice(0, 3).toLowerCase()];
  if (!month) return null;
  const year = m[3] ? parseInt(m[3], 10) : fallbackYear;
  if (!year) return null;
  return `${year}-${month}-${m[1].padStart(2, "0")}`;
}

/** "Julea" -> "JULEA PUTRI" (pakai nama PAX yang lengkap). */
function canonicalPaxName(candidate: string, paxNames: string[], ownerName: string | null): string | null {
  const c = candidate.trim().toUpperCase();
  if (!c) return null;
  if (ownerName && ownerName.trim().toUpperCase() === c) return ownerName;
  for (const p of paxNames) {
    const pu = p.trim().toUpperCase();
    if (!pu) continue;
    if (pu === c) return p;
    if (pu.split(/\s+/)[0] === c.split(/\s+/)[0]) return p;
    if (pu.startsWith(c + " ") || c.startsWith(pu + " ")) return p;
  }
  return null;
}

function splitNameList(value: string): string[] {
  return value
    .split(/[,;]|\s&\s|\band\b/i)
    .map(s => s.replace(/\([^)]*\)/g, "").trim())
    .filter(s => s.length >= 2 && !PAX_NOISE.test(s))
    .filter(s => !/\b(pax|orang|unit|asumsi|estimasi|bareng|bersama|semua|group|golang|dkk|dll|jadwal|tanggal)\b/i.test(s));
}

/**
 * Tanggal pulang/berangkat per orang.
 *
 * Contoh yang harus kena:
 *   "Pulang: 14 Jan 2027 (Julea, Rusita, Amalia) & 15 Jan 2027 (Zuniati Riska)"
 *   "Pajak Orang 4 : - (ZUNIATI RISKA — pulang 15 Jan 2027)"
 *   "Pulang Julea & Rusita 14 Jan 2027"          (nama ditulis sebelum tanggal)
 *   "Julea: berangkat 9 Jan, pulang 14 Jan"      (nama + jadwal per baris)
 */
export function parsePaxTrips(
  text: string,
  paxNames: string[],
  ownerName: string | null,
  fallbackYear: number | null,
): PaxTrip[] {
  const trips = new Map<string, PaxTrip>();
  const extraNames: string[] = [];

  const ensure = (name: string): PaxTrip => {
    const key = name.trim().toUpperCase();
    let trip = trips.get(key);
    if (!trip) {
      trip = { name: name.trim(), departureDate: null, returnDate: null };
      trips.set(key, trip);
    }
    return trip;
  };

  for (const line of text.split(/\r?\n/)) {
    const dateRe = /(\d{1,2})\s+([A-Za-z]{3,9})\.?(?:\s*(\d{4}))?/g;
    let match: RegExpExecArray | null;
    while ((match = dateRe.exec(line)) !== null) {
      const month = MONTHS[match[2].slice(0, 3).toLowerCase()];
      if (!month) continue;
      const year = match[3] ? parseInt(match[3], 10) : fallbackYear;
      if (!year) continue;
      const iso = `${year}-${month}-${match[1].padStart(2, "0")}`;

      // Kurung yang memuat tanggal ini (mis. "(ZUNIATI RISKA — pulang 15 Jan 2027)").
      const closeIdx = line.indexOf(")", match.index);
      const openIdx = line.lastIndexOf("(", match.index);
      const enclosing = openIdx !== -1 && closeIdx !== -1 && !line.slice(openIdx, match.index).includes(")");

      const prefix = line.slice(0, match.index);
      let names: string[] = [];
      const keywordMatch = lastTripWordAt(prefix);
      let keyword = keywordMatch?.word ?? null;

      if (enclosing) {
        const inner = line.slice(openIdx + 1, closeIdx);
        const word = lastTripWord(inner);
        if (word) keyword = word;
        // Nama orang ada di depan kata "pulang"/"berangkat" di dalam kurung.
        const namePart = inner.split(/[—–-]|berangkat|pulang|balik|kembali/i)[0];
        names = splitNameList(namePart);
      } else {
        const after = line.slice(match.index + match[0].length);
        const group = after.match(/\(([^)]*)\)/);
        if (group && !/\d{1,2}\s+[A-Za-z]{3}/.test(group[1])) names = splitNameList(group[1]);
      }

      // Nama ditulis sebelum tanggal, mis. "Pulang Julea & Rusita 14 Jan 2027".
      if (names.length === 0 && keywordMatch) {
        const tail = prefix.slice(keywordMatch.at + keywordMatch.word.length);
        names = splitNameList(tail).filter((n) => isPaxNameCandidate(n, paxNames, ownerName));
      }
      // Nama ditulis di awal baris, mis. "Julea: berangkat 9 Jan".
      if (names.length === 0) {
        const sep = Math.max(prefix.lastIndexOf(":"), prefix.lastIndexOf(";"), prefix.lastIndexOf("|"));
        if (sep !== -1) {
          const left = prefix.slice(0, sep);
          const leftName = splitNameList(left.replace(/.*\b(berangkat|pulang|balik|kembali|return|depart)\b\s*/i, "")).pop();
          if (leftName && isPaxNameCandidate(leftName, paxNames, ownerName)) names = [leftName];
        }
      }

      if (!keyword) continue;
      if (names.length === 0) continue;

      for (const raw of names) {
        const canonical = canonicalPaxName(raw, paxNames, ownerName);
        const name = canonical ?? raw.trim();
        if (!canonical) extraNames.push(name);
        const trip = ensure(name);
        if (keyword === "berangkat" || keyword === "depart") trip.departureDate = trip.departureDate ?? iso;
        else trip.returnDate = trip.returnDate ?? iso;
      }
    }
  }

  // Nama yang cuma muncul di jadwal (tidak ada di daftar PAX) tetap ikut.
  for (const name of extraNames) {
    if (!/^[A-Z][A-Z .'&-]{2,}$/.test(name)) continue;
    if (!paxNames.some(p => p.trim().toUpperCase() === name.toUpperCase())) paxNames.push(name);
  }

  return [...trips.values()];
}

function normalizeCountry(value: string | null): string | null {
  if (!value) return null;
  const v = value.toLowerCase();
  if (v.includes("china") || v.includes("cina") || v.includes("chn")) return "China";
  if (v.includes("jepang") || v.includes("japan") || v.includes("jpn")) return "Jepang";
  if (v.includes("malaysia") || v.includes("mys")) return "Malaysia";
  return value.trim() || null;
}

function normalizeMethod(value: string | null): string | null {
  if (!value) return null;
  const v = value.toLowerCase();
  if (v.includes("offline") && v.includes("online")) return "Offline + Online Store";
  if (v.includes("offline")) return "Offline Store";
  if (v.includes("online")) return "Online Store";
  if (v.includes("kirim")) return "Kirim HP";
  return value.trim() || null;
}

// ─── Label: value ────────────────────────────────────────────────────────────

/**
 * Normalisasi label: huruf kecil, isi kurung dibuang, dan token mata uang di
 * akhir dipisah ("Kurs MYR" -> label "kurs" + mata uang "MYR").
 */
function normalizeLabel(raw: string): { label: string; currency: string | null } {
  let words = raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let currency: string | null = null;
  const last = words[words.length - 1];
  if (words.length > 1 && last && CURRENCY_ALIASES[last]) {
    currency = CURRENCY_ALIASES[last];
    words = words.slice(0, -1);
  }
  return { label: words.join(" "), currency };
}

function labeledValues(text: string): { values: Map<string, string>; currencies: Map<string, string> } {
  const values = new Map<string, string>();
  const currencies = new Map<string, string>();
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const { label, currency } = normalizeLabel(line.slice(0, idx));
    const value = line.slice(idx + 1).trim();
    if (!label || !value) continue;
    if (!values.has(label)) values.set(label, value);
    if (currency && !currencies.has(label)) currencies.set(label, currency);
  }
  return { values, currencies };
}

function pick(map: Map<string, string>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = map.get(key);
    if (value) return value;
  }
  return null;
}

// ─── Blok FORM ORDER: pembawa & unit ─────────────────────────────────────────

/** "--- PEMBAWA 1: DEWI REZEKI (Fee ...) ---" / "=== UNIT YANG DIBAWA LITA (PEMILIK) ===" */
const CARRIER_HEADER = /^\s*[-=_*]{2,}\s*(.+?)\s*[-=_*]{2,}\s*$/;
const CARRIER_PREFIX = /^(?:PEMBAWA|CARRIER|PEMILIK)\s*(\d+)?\s*[:\-]?\s*(.*)$/i;
const CARRIER_BAWA = /^UNIT\s+YANG\s+DIBAWA\s+(.*)$/i;
/** Awal baris unit: "#1. iPhone 13 128GB (Starlight)" */
const UNIT_START = /^\s*#?\s*(\d+)\s*[.)]\s+(.+)$/;

function parseCarrierHeader(raw: string): { name: string; rest: string } | null {
  const m = CARRIER_HEADER.exec(raw);
  if (!m) return null;
  const inner = m[1].trim();

  const bawa = CARRIER_BAWA.exec(inner);
  if (bawa) {
    const rest = bawa[1].trim();
    return { name: stripParenthetical(rest).trim(), rest };
  }
  const pembawa = CARRIER_PREFIX.exec(inner);
  if (pembawa) {
    const rest = pembawa[2].trim();
    return { name: stripParenthetical(rest).trim(), rest };
  }
  return null;
}

/** Fee per pembawa dari kurung judul: "(Fee Rp 2.200.000 / 2 unit = Rp 1.100.000 / unit)". */
function parseCarrierFee(rest: string): { fee: number | null; feePerUnit: number | null; unitCount: number | null } {
  const fee = rupiahBefore(rest, /\/\s*\d+\s*unit/i) ?? rupiahBefore(rest, /\/\s*orang/i);
  const feePerUnit = rupiahAfter(rest, /=\s*rp/i);
  const countMatch = rest.match(/(\d+)\s*unit/i);
  return {
    fee,
    feePerUnit,
    unitCount: countMatch ? parseInt(countMatch[1], 10) : null,
  };
}

/** "Fee Rp 1.100.000 | Dus Rp 50.000 | Ongkir MY Rp 27.962 | Pajak Menyusul" */
function parseExtraCosts(value: string): { fee: number | null; dus: number | null; ongkir: number | null; pajak: number | null } {
  const out = { fee: null as number | null, dus: null as number | null, ongkir: null as number | null, pajak: null as number | null };
  for (const segment of value.split("|")) {
    const kind = segment.trim().split(/[\s:]/)[0].toLowerCase();
    const rest = segment.slice(segment.trim().split(/[\s:]/)[0].length);
    if (kind === "fee") out.fee = parseRupiah(rest);
    else if (kind === "dus") out.dus = parseRupiah(rest);
    else if (kind === "ongkir") out.ongkir = parseRupiah(rest);
    else if (kind === "pajak") out.pajak = parseRupiah(rest);
  }
  return out;
}

function emptyUnit(): ParsedUnit {
  return {
    tipe: null,
    imei: null,
    color: null,
    priceForeign: null,
    priceRupiah: null,
    totalModal: null,
    sellingPrice: null,
    ownerName: null,
    extraFee: null,
    extraDus: null,
    extraOngkir: null,
    extraPajak: null,
  };
}

/**
 * Baca blok unit HP: baris judul "#1. iPhone 13 128GB (Starlight)" lalu
 * baris-baris detail (IMEI, Harga Unit, Modal, Biaya Tamb, Total Modal, Harga Jual).
 */
function parseUnitBlock(title: string, lines: string[], ownerName: string | null): ParsedUnit | null {
  const unit = emptyUnit();
  unit.ownerName = ownerName;

  // Buang penanda di judul: penomoran "(#1)" dan kode bergaya "[9C]".
  // Tanpa ini warna di dalam kurung tidak terbaca -> nama unit tidak match master.
  let rest = title.trim().replace(/\s*\(#\d+\)\s*$/i, "").replace(/\[[^\]]{1,8}\]/g, "").trim();
  const colorMatch = rest.match(/\(([^)]+)\)\s*$/);
  if (colorMatch) {
    unit.color = colorMatch[1].trim();
    unit.tipe = rest.slice(0, colorMatch.index).trim();
  } else {
    unit.tipe = rest;
  }

  for (const line of lines) {
    const m = line.match(/^\s*[-*]?\s*([^:]{2,40}?)\s*:\s*(.+)$/);
    if (!m) continue;
    const label = normalizeLabel(m[1]).label;
    const value = m[2].trim();

    if (label === "imei") {
      unit.imei = isPending(value) ? null : value.replace(/[^\d]/g, "") || null;
    } else if (label === "harga unit" || label === "harga beli") {
      const foreign = foreignAmount(value);
      if (foreign) unit.priceForeign = foreign.amount;
      else unit.priceRupiah = parseRupiah(value);
    } else if (label === "modal" || label === "harga modal") {
      if (/\brp\b/i.test(value)) unit.priceRupiah = parseRupiah(value);
      else {
        const foreign = foreignAmount(value);
        if (foreign) unit.priceForeign = foreign.amount;
      }
    } else if (label === "biaya tamb" || label === "biaya tambahan") {
      const extra = parseExtraCosts(value);
      unit.extraFee = extra.fee;
      unit.extraDus = extra.dus;
      unit.extraOngkir = extra.ongkir;
      unit.extraPajak = extra.pajak;
    } else if (label === "total modal") {
      unit.totalModal = parseRupiah(value);
    } else if (label === "harga jual") {
      unit.sellingPrice = parseRupiah(value);
    }
  }

  return unit.tipe ? unit : null;
}

/**
 * Pecah teks jadi blok pembawa + unit. Unit yang tidak punya blok pembawa
 * (form lama) tetap diambil dengan owner null.
 */
function parseFormBlocks(text: string): { carriers: ParsedCarrier[]; units: ParsedUnit[] } {
  const carriers: ParsedCarrier[] = [];
  const units: ParsedUnit[] = [];

  let currentCarrier: ParsedCarrier | null = null;
  let unitTitle: string | null = null;
  let unitLines: string[] = [];
  let unitOwner: string | null = null;

  const flushUnit = () => {
    if (unitTitle == null) return;
    const unit = parseUnitBlock(unitTitle, unitLines, unitOwner);
    if (unit) units.push(unit);
    unitTitle = null;
    unitLines = [];
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const header = parseCarrierHeader(line);
    if (header) {
      flushUnit();
      const fee = parseCarrierFee(header.rest);
      currentCarrier = {
        name: header.name,
        fee: fee.fee,
        feePerUnit: fee.feePerUnit,
        unitCount: fee.unitCount,
      };
      carriers.push(currentCarrier);
      continue;
    }

    const unitMatch = UNIT_START.exec(line);
    if (unitMatch) {
      flushUnit();
      unitTitle = unitMatch[2].trim();
      unitOwner = currentCarrier?.name ?? null;
      continue;
    }

    if (unitTitle != null) unitLines.push(line);
  }
  flushUnit();

  return { carriers, units };
}

// ─── Nilai per baris label ───────────────────────────────────────────────────

function parseFeeValue(value: string): { perPerson: number | null; total: number | null; perUnit: number | null } {
  return {
    perPerson: rupiahBefore(value, /\/\s*orang/i) ?? rupiahBefore(value, /per\s*orang/i),
    total: rupiahAfter(value, /total\s+\d+\s*(?:pax|orang)/i),
    perUnit: rupiahBefore(value, /\/\s*unit/i),
  };
}

function parseDusValue(value: string): { perUnit: number | null; total: number | null } {
  return {
    perUnit: rupiahBefore(value, /\/\s*unit/i),
    total: rupiahAfter(value, /total\s+\d+\s*unit\s*=/i),
  };
}

function parseOngkirValue(
  value: string,
  currency: string | null,
  rate: number | null,
  quota: number | null,
): { perUnit: number | null; total: number | null; foreign: number | null; currency: string | null; unitCount: number | null } {
  const foreign = foreignAmount(value);
  const numbers = rupiahNumbers(value);

  let perUnit = rupiahAfter(value, /=\s*rp/i);
  if (perUnit == null && numbers.length >= 2) perUnit = numbers[1];
  let total = numbers.find(n => n !== perUnit) ?? numbers[0] ?? null;

  const countMatch = value.match(/(\d+)\s*unit/i);
  const unitCount = countMatch ? parseInt(countMatch[1], 10) : quota;

  if (perUnit == null && total != null && unitCount) perUnit = Math.round(total / unitCount);
  if (perUnit == null && foreign && unitCount && rate) {
    perUnit = Math.round((foreign.amount / unitCount) * rate);
  }

  return {
    perUnit,
    total,
    foreign: foreign?.amount ?? null,
    currency: foreign?.currency ?? currency,
    unitCount,
  };
}

function parseOngkirIndoValue(value: string, quota: number | null): { total: number | null; unitCount: number | null } {
  const m = value.match(/rp\s*([\d.,]+)\s*\/\s*(\d+)\s*unit/i);
  if (m) return { total: parseRupiah(m[1]), unitCount: parseInt(m[2], 10) };
  const total = rupiahAfter(value, /total\s+\d+\s*unit\s*=/i);
  if (total != null) return { total, unitCount: quota };
  const numbers = rupiahNumbers(value);
  return { total: numbers[0] ?? null, unitCount: quota };
}

// ─── Parser utama ────────────────────────────────────────────────────────────

/** Parse satu blok FORM ORDER (label: value + blok pembawa + blok unit). */
export function parseOrderText(text: string): ParsedOrder {
  const order = emptyOrder();
  const { values: map, currencies } = labeledValues(text);

  const name = pick(map, "nama jastiper", "nama");
  if (name && !isPending(name)) order.name = cutAtStopWords(stripParenthetical(name), NAME_STOP) || null;

  const username = pick(map, "username", "instagram", "ig");
  if (username && !isPending(username)) order.username = stripParenthetical(username).trim() || null;

  const whatsapp = pick(map, "whatsapp", "wa", "telp", "telepon");
  if (whatsapp && !isPending(whatsapp)) order.whatsapp = whatsapp.replace(/[^\d+]/g, "") || null;

  const source = pick(map, "sumber pembelian", "sumber", "toko", "store");
  if (source && !isPending(source)) order.source = stripParenthetical(source).trim() || null;

  const method = pick(map, "metode pembelian", "metode", "metode pengiriman");
  if (method && !isPending(method)) order.method = normalizeMethod(method);

  const country = pick(map, "negara kota", "negara", "negara tujuan");
  if (country && !isPending(country)) order.country = normalizeCountry(stripParenthetical(country));

  const city = pick(map, "distrik kota", "distrik", "kota", "kota tujuan");
  if (city && !isPending(city)) order.city = cutCity(stripParenthetical(city)) || null;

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

  const rate = pick(map, "kurs", "kurs rmb", "kurs myr", "exchange rate");
  if (rate) {
    order.exchangeRate = parseRate(rate);
    const hint = currencies.get("kurs");
    if (hint) order.currency = hint;
  }

  const fee = pick(map, "fee jastip", "fee jastiper", "fee");
  if (fee && !isPending(fee)) {
    const parsed = parseFeeValue(fee);
    order.feePerPerson = parsed.perPerson;
    order.feePerUnit = parsed.perUnit;
    // Total eksplisit saja dulu; kalau tidak ada, diturunkan setelah daftar PAX lengkap.
    order.feeTotal = parsed.total;
  }

  const dp = pick(map, "dp fee", "dp");
  if (dp && !isPending(dp)) order.feePaid = parseRupiah(dp);

  const dus = pick(map, "dus", "dus hp");
  if (dus && !isPending(dus)) {
    const parsed = parseDusValue(dus);
    order.dusPerUnit = parsed.perUnit;
    order.dusTotal = parsed.total
      ?? (parsed.perUnit != null && order.quota != null ? parsed.perUnit * order.quota : parsed.perUnit);
  }

  const ongkirLuar = pick(map, "ongkir luar", "ongkir luar negeri", "ongkir cina", "ongkir luar my", "ongkir luar rmb");
  if (ongkirLuar && !isPending(ongkirLuar)) {
    const parsed = parseOngkirValue(ongkirLuar, order.currency, order.exchangeRate, order.quota);
    order.ongkirLuar = parsed.perUnit;
    order.ongkirLuarTotal = parsed.total;
    order.ongkirLuarForeign = parsed.foreign;
    if (parsed.currency && !order.currency) order.currency = parsed.currency;
  }

  const ongkirIndo = pick(map, "ongkir indo", "ongkir dalam negeri");
  if (ongkirIndo && !isPending(ongkirIndo)) {
    order.ongkirIndo = parseOngkirIndoValue(ongkirIndo, order.quota).total;
  }

  // Pajak: nilainya bisa "- (NAMA — pulang 14 Jan 2027)" -> belum ada nominal,
  // jangan salah baca "14" sebagai Rp 14.
  const pajak = pick(map, "pajak orang 1", "pajak orang", "pajak");
  if (pajak) {
    const nominal = stripParenthetical(pajak).trim();
    if (!isPending(nominal)) order.pajak = parseRupiah(nominal);
  }

  const batchRef = pick(map, "batch", "batch code", "kode batch");
  if (batchRef && !isPending(batchRef)) order.batchRef = stripParenthetical(batchRef).trim() || null;

  // Blok pembawa & unit
  const blocks = parseFormBlocks(text);
  order.carriers = blocks.carriers;
  order.units = blocks.units;

  // Nama pembawa = nama orang yang ikut (bukan jastiper utama)
  for (const carrier of blocks.carriers) {
    if (!carrier.name) continue;
    if (order.name && carrier.name.toLowerCase() === order.name.toLowerCase()) continue;
    if (!order.paxNames.some(n => n.toLowerCase() === carrier.name.toLowerCase())) {
      order.paxNames.push(carrier.name);
    }
  }

  // Total fee jastip: fee per orang × jumlah PAX (bukan jumlah unit).
  if (order.feeTotal == null) {
    const paxCount = order.paxNames.length;
    if (order.feePerPerson != null && paxCount > 0) order.feeTotal = order.feePerPerson * paxCount;
    else if (order.feePerUnit != null && order.quota != null) order.feeTotal = order.feePerUnit * order.quota;
  }

  if (order.country && !order.currency) order.currency = COUNTRY_CURRENCY[order.country] ?? null;

  // Fallback tanpa LLM: teks bebas -> "Budi mau ke China"
  freeTextFields(text, order);

  // Jadwal per orang: tanggal pulang bisa beda-beda antar orang.
  order.paxTrips = parsePaxTrips(text, order.paxNames, order.name, guessYear(text, order));
  // Tanggal pulang batch = tanggal pulang paling akhir yang ada.
  const latest = order.paxTrips
    .map(t => t.returnDate)
    .filter((d): d is string => !!d)
    .sort()
    .pop();
  if (latest && (!order.returnDate || latest > order.returnDate)) order.returnDate = latest;
  // Berangkat/pulang bareng: yang tidak disebut ikut tanggal batch.
  for (const trip of order.paxTrips) {
    if (!trip.departureDate && order.departureDate) trip.departureDate = order.departureDate;
    if (!trip.returnDate && order.returnDate) trip.returnDate = order.returnDate;
  }
  // Orang yang jadwalnya tidak disebut sama sekali tetap ikut tanggal batch.
  for (const p of order.paxNames) {
    if (!p) continue;
    const known = order.paxTrips.some(t => t.name.trim().toUpperCase() === p.trim().toUpperCase());
    if (known) continue;
    order.paxTrips.push({
      name: p.trim(),
      departureDate: order.departureDate ?? null,
      returnDate: order.returnDate ?? null,
    });
  }

  return order;
}

/** Tahun default untuk tanggal yang tidak menyebut tahun (mis. "9 Jan"). */
function guessYear(text: string, order: ParsedOrder): number | null {
  const fromOrder = order.departureDate || order.returnDate;
  if (fromOrder) return parseInt(fromOrder.slice(0, 4), 10);
  const m = text.match(/\b(\d{1,2})\s+[A-Za-z]{3,9}\.?\s*(\d{4})/);
  if (m) return parseInt(m[2], 10);
  return new Date().getFullYear();
}

/**
 * Isi field yang masih kosong dari teks bebas (chat), bukan dari label "nama: value".
 * Contoh: "tambahkan data namanya CC Xiaoqian china lokasi fuzhou tanggal 10 januari - 15 januari 2027"
 */
function freeTextFields(text: string, order: ParsedOrder): void {
  if (!order.name) {
    const m = text.match(/\b(?:nama\s+jastiper|namanya|nama|jastiper)\b\s*(?:adalah|adalahnya|:|=|-)?\s*([^\n]*)/i);
    if (m) {
      const value = cutAtStopWords(m[1], NAME_STOP);
      if (value.length >= 2) order.name = value;
    }
  }
  if (!order.name) {
    const m = text.match(/^\s*((?:[A-Za-z][\w'.-]*[\s,]+){1,3}?)(?:mau|ingin|biasanya|akan)\s+ke\s+/im);
    if (m) {
      const value = cutAtStopWords(m[1], NAME_STOP);
      if (value.length >= 2) order.name = value;
    }
  }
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
    if (m) order.feeTotal = parseRupiah(m[1]);
  }

  if (order.exchangeRate == null) {
    const m = text.match(/kurs(?:\s*rmb)?\s*[:=]?\s*(?:rp)?\s*([\d.]{2,})/i);
    if (m) order.exchangeRate = parseRate(m[1]);
    else {
      const per = text.match(/1\s*(?:rmb|rm|myr|usd|jpy)\s*=\s*rp\s*([\d.]{2,})/i);
      if (per) order.exchangeRate = parseRate(per[1]);
    }
  }

  if (order.dusPerUnit == null) {
    const m = text.match(/dus\s*[:=]?\s*(?:rp)?\s*([\d.]{3,})\s*(?:\/|per)\s*unit/i);
    if (m) order.dusPerUnit = parseRupiah(m[1]);
    if (order.dusPerUnit != null && order.quota != null && order.dusTotal == null) {
      order.dusTotal = order.dusPerUnit * order.quota;
    }
  }
}

// ─── Fallback LLM untuk data item HP ───────────────────────────────────────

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

function unitPrompt(text: string): string {
  return `Kamu parser data order jastiper dari teks user.

Teks user:
"""
${text}
"""

Ambil data item HP. Balas HANYA JSON valid (tanpa markdown, tanpa penjelasan) dengan bentuk:
{"units":[{"tipe":"string|null","imei":"string|null","color":"string|null","priceForeign":number|null,"priceRupiah":number|null,"totalModal":number|null,"sellingPrice":number|null,"ownerName":"string|null"}]}

Aturan:
- tipe: nama model HP persis seperti tertulis (contoh "iPhone 13 128GB")
- color: warna HP (dari kurung atau dari teks, mis. "Starlight"); null kalau tidak ada
- imei: nomor IMEI (15-17 digit) kalau ada; "Menyusul" berarti null
- priceForeign: harga beli dalam mata uang asing, angka saja (mis. 1000 untuk "1.000 MYR")
- priceRupiah: harga beli dalam rupiah, angka saja (mis. 4473860 untuk "Rp 4.473.860")
- totalModal: total modal per unit dalam rupiah, angka saja
- sellingPrice: harga jual per unit dalam rupiah, angka saja
- ownerName: nama orang pembawa unit itu (dari blok "PEMBAWA 1: NAMA" atau "UNIT YANG DIBAWA NAMA"), null kalau tidak ada
Kalau tidak ada isinya, null. Kalau memang tidak ada item HP sama sekali, kembalikan {"units":[]}.`;
}

async function llmExtractUnits(text: string): Promise<ParsedUnit[]> {
  const content = await callOpenRouter(unitPrompt(text));
  try {
    const parsed = JSON.parse(content);
    const units: any[] = Array.isArray(parsed.units) ? parsed.units : [];
    const num = (v: any) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    return units.map(u => ({
      tipe: u.tipe ?? null,
      imei: u.imei ?? null,
      color: u.color ?? null,
      priceForeign: num(u.priceForeign),
      priceRupiah: num(u.priceRupiah),
      totalModal: num(u.totalModal),
      sellingPrice: num(u.sellingPrice),
      ownerName: u.ownerName ?? null,
      extraFee: null,
      extraDus: null,
      extraOngkir: null,
      extraPajak: null,
    }));
  } catch (err) {
    console.error("[AI] balasan unit bukan JSON valid:", err);
    return [];
  }
}

/**
 * Fallback LLM untuk order chat bebas ("Adit mau ke China") yang tidak punya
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
{"nama":string|null,"username":string|null,"whatsapp":string|null,"source":string|null,"method":string|null,"country":string|null,"city":string|null,"departureDate":"YYYY-MM-DD"|null,"returnDate":"YYYY-MM-DD"|null,"paxNames":[string],"quota":number|null,"exchangeRate":number|null,"feeTotal":number|null,"feePaid":number|null,"dusTotal":number|null,"ongkirLuar":number|null,"ongkirIndo":number|null,"pajak":number|null}

Aturan:
- "nama" = NAMA ORANG jastiper, bukan nama negara. Ambil persis setelah kata "nama"/"namanya"/"nama jastiper". Contoh: "namanya CC Xiaoqian china lokasi fuzhou" -> nama = "CC Xiaoqian" (jangan ikutkan "china", jangan ikutkan kata lokasi/kota/tanggal)
- tanggal harus format YYYY-MM-DD; kalau teks hanya menyebut bulan/tahun tanpa tanggal, null
- angka tanpa pemisah ribuan, dalam rupiah kecuali exchangeRate (nilai tukar 1 mata uang asing)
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

/** Angka bulat ala form frontend: 1234 -> "1.234". */
function formatNumberId(value: number): string {
  return new Intl.NumberFormat("id-ID").format(Math.round(value));
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Status batch dari tanggal trip: lewat = selesai, sedang = berangkat, nanti = deal. */
function statusForTrip(departure: string, ret: string): "deal" | "berangkat" | "selesai" {
  const now = today();
  if (ret < now) return "selesai";
  if (departure <= now && now <= ret) return "berangkat";
  return "deal";
}

function buildNotes(order: ParsedOrder, storeName: string | null): string {
  const lines: string[] = [];
  lines.push(`Metode: ${order.method || "-"}`);
  lines.push(`Sumber Pembelian: ${order.source || "-"}${storeName && storeName !== order.source ? ` (${storeName})` : ""}`);
  lines.push(`Negara / Kota: ${order.country || "-"} / ${order.city || "-"}`);
  lines.push(
    order.departureDate
      ? `Tanggal / Trip: ${order.departureDate}${order.returnDate ? ` s/d ${order.returnDate}` : ""}.`
      : "Tanggal / Trip: belum ada.",
  );
  lines.push(
    order.paxNames.length > 0
      ? `PAX: ${order.paxNames.length} orang (${order.paxNames.join(", ")}).`
      : "PAX: belum ada data.",
  );
  const jadwalPulang = (order.paxTrips ?? []).filter(t => t.returnDate);
  if (jadwalPulang.length > 0) {
    lines.push(
      `Jadwal Pulang per orang: ${jadwalPulang
        .map(t => `${t.name} ${t.returnDate}`)
        .join(", ")}.`,
    );
  }
  lines.push(`Kuota Kapasitas: ${order.quota != null ? `${order.quota} unit` : "-"}`);
  if (order.exchangeRate != null) {
    lines.push(`Mata Uang/Kurs: ${order.currency || "MYR"} @ Rp ${order.exchangeRate.toLocaleString("id-ID")}`);
  }
  if (order.feeTotal != null) {
    const perPerson = order.feePerPerson != null ? ` (${formatRupiah(order.feePerPerson)} / orang)` : "";
    const dp = order.feePaid != null ? ` DP: ${formatRupiah(order.feePaid)}.` : "";
    lines.push(`Fee Jastip: ${formatRupiah(order.feeTotal)}${perPerson}.${dp}`);
  }
  const dusParts: string[] = [];
  if (order.dusPerUnit != null) dusParts.push(`${formatRupiah(order.dusPerUnit)} / unit`);
  if (order.dusTotal != null) dusParts.push(`total ${formatRupiah(order.dusTotal)}`);
  lines.push(
    `Dus: ${dusParts.length > 0 ? dusParts.join(", ") : "belum ada"}. ` +
    `Ongkir Luar: ${order.ongkirLuar != null ? `${formatRupiah(order.ongkirLuar)} / unit` : "belum ada"}. ` +
    `Ongkir Indo: ${order.ongkirIndo != null ? formatRupiah(order.ongkirIndo) : "belum ada"}. ` +
    `Pajak Orang 1: ${order.pajak != null ? formatRupiah(order.pajak) : "belum ada"}.`,
  );
  if (order.units.length > 0) {
    lines.push("Unit HP:");
    order.units.forEach((u, i) => {
      const parts = [`#${i + 1} ${u.tipe || "-"}`];
      if (u.ownerName) parts.push(u.ownerName);
      if (u.imei) parts.push(`IMEI ${u.imei}`);
      if (u.priceRupiah != null) parts.push(`modal ${formatRupiah(u.priceRupiah)}`);
      else if (u.priceForeign != null) parts.push(`harga ${u.priceForeign} ${order.currency || ""}`);
      if (u.totalModal != null) parts.push(`total modal ${formatRupiah(u.totalModal)}`);
      if (u.sellingPrice != null) parts.push(`harga jual ${formatRupiah(u.sellingPrice)}`);
      lines.push(parts.join(" · "));
    });
  } else {
    lines.push(
      `Data item HP (tipe, IMEI, harga asing, biaya tambahan, total modal, dan harga jual) untuk ${order.quota ?? "?"} unit menyusul.`,
    );
  }
  return lines.join("\n");
}

// ─── Master: varian iPhone & store ──────────────────────────────────────────

interface VariantRow {
  id: number;
  fullName: string;
  colorName: string | null;
  series: string | null;
  variant: string | null;
  storage: string | null;
}

/** Alias warna marketing ke warna master ("Putih" = "Starlight" di iPhone 13/14). */
const COLOR_ALIASES: Record<string, string[]> = {
  putih: ["White", "Starlight"],
  white: ["White", "Starlight"],
  hitam: ["Black", "Midnight"],
  black: ["Black", "Midnight"],
  midnight: ["Midnight", "Black"],
  biru: ["Blue"],
  blue: ["Blue"],
  hijau: ["Green"],
  ijo: ["Green"],
  green: ["Green"],
  merah: ["Red"],
  red: ["Red"],
  pink: ["Pink"],
  ungu: ["Purple"],
  purple: ["Purple"],
  abu: ["Gray", "Graphite"],
  graphite: ["Graphite", "Gray"],
  silver: ["Silver"],
  gold: ["Gold"],
  starlight: ["Starlight"],
  "deep purple": ["Deep Purple"],
  "natural titanium": ["Natural Titanium"],
  "blue titanium": ["Blue Titanium"],
  "white titanium": ["White Titanium"],
  "black titanium": ["Black Titanium"],
  // Mandarin (form order daribuyer China sering pakai warna Mandarin)
  蓝色: ["Blue"],
  蓝: ["Blue"],
  紫色: ["Purple"],
  紫: ["Purple"],
  黑色: ["Black"],
  黑: ["Black"],
  白色: ["White"],
  白: ["White"],
  红色: ["Red"],
  红: ["Red"],
  绿色: ["Green"],
  绿: ["Green"],
  粉色: ["Pink"],
  粉: ["Pink"],
  金色: ["Gold"],
  金: ["Gold"],
  银色: ["Silver"],
  银: ["Silver"],
  午夜色: ["Midnight"],
  星色: ["Starlight"],
  深蓝色: ["Pacific Blue", "Blue"],
  "alpine green": ["Alpine Green"],
  "sierra blue": ["Sierra Blue"],
  "product red": ["Product Red"],
  "pacific blue": ["Pacific Blue"],
};

async function loadVariants(): Promise<VariantRow[]> {
  return db
    .select({
      id: iphoneColorVariantsTable.id,
      fullName: iphoneColorVariantsTable.fullName,
      colorName: iphoneColorsTable.name,
      series: iphoneModelsTable.series,
      variant: iphoneModelsTable.variant,
      storage: iphoneModelsTable.storage,
    })
    .from(iphoneColorVariantsTable)
    .leftJoin(iphoneColorsTable, eq(iphoneColorsTable.id, iphoneColorVariantsTable.colorId))
    .leftJoin(iphoneModelsTable, eq(iphoneModelsTable.id, iphoneColorVariantsTable.modelId));
}

/**
 * Kandidat nama warna dari teks: bisa "Biru / 蓝色" (satu warna, dua bahasa)
 * atau warna yang ikut disebut di dalam tipe. Alias marketing & Mandarin
 * dipetakan ke warna master lewat COLOR_ALIASES.
 */
function colorCandidates(color: string | null, tipe: string | null): string[] {
  const out: string[] = [];
  const push = (s: string) => {
    const k = s.trim().toLowerCase();
    if (k && !out.includes(k)) out.push(k);
  };
  for (const part of (color || "").split(/[\/,、]|\bor\b|\bdan\b|\bou\b/)) push(part);
  const tl = (tipe || "").toLowerCase();
  for (const key of Object.keys(COLOR_ALIASES)) {
    if (tl.includes(key)) push(key);
  }
  return out;
}

/**
 * Cocokkan "iPhone 13 128GB (Starlight)" ke varian master.
 * Warna harus cocok -> `colorKnown` true, nama item pakai full_name master.
 * Warna tidak diketahui tapi seri+storage+varian cocok -> tetap dikembalikan
 * supaya harga proyeksi (yang bergantung model+storage) ketemu; `colorKnown`
 * false supaya nama item tidak mengklaim warna yang belum pasti.
 */
function matchVariant(
  rows: VariantRow[],
  tipe: string | null,
  color: string | null,
): { row: VariantRow; colorKnown: boolean } | null {
  const t = (tipe || "").toLowerCase();
  const seriesMatch = t.match(/iphone\s*(\d+)\s*(pro\s*max|pro|max|plus|mini)?/);
  if (!seriesMatch) return null;
  const series = `iphone ${seriesMatch[1]}`;
  const explicitVariant = seriesMatch[2] ? seriesMatch[2].replace(/\s+/g, " ").trim() : null;
  const storageMatch = t.match(/(\d+)\s*gb/);
  const storage = storageMatch ? `${storageMatch[1]}gb` : null;

  let candidates = rows.filter(r => (r.series || "").toLowerCase() === series);
  if (candidates.length === 0) return null;
  if (storage) {
    const byStorage = candidates.filter(r => (r.storage || "").toLowerCase() === storage);
    if (byStorage.length > 0) candidates = byStorage;
  }
  if (explicitVariant) {
    const byVariant = candidates.filter(r => (r.variant || "").toLowerCase() === explicitVariant);
    if (byVariant.length === 0) return null;
    candidates = byVariant;
  } else {
    const basic = candidates.filter(r => (r.variant || "").toLowerCase() === "basic");
    if (basic.length > 0) candidates = basic;
  }
  if (candidates.length === 0) return null;

  for (const c of colorCandidates(color, tipe)) {
    const aliases = COLOR_ALIASES[c] ?? [c];
    for (const alias of aliases) {
      const hit = candidates.find(r => (r.colorName || "").toLowerCase() === alias.toLowerCase());
      if (hit) return { row: hit, colorKnown: true };
    }
  }
  return { row: candidates[0], colorKnown: false };
}

/**
 * Sumber pembelian bisa ditulis ringkas ("LLJ MARKETING") sementara master
 * memakai nama lengkap ("LLJ MARKETING SDN BHD"). Pakai master yang cocok
 * kalau ada, jangan buat duplikat.
 */
async function resolveStore(source: string | null, method: string | null, country: string | null): Promise<{ name: string; created: boolean } | null> {
  if (!source) return null;
  const type = method === "Online Store" ? "online" : "offline";
  const needle = source.trim().toLowerCase();

  const rows = await db.select().from(masterStoresTable).where(eq(masterStoresTable.type, type));
  const hit = rows.find(r => {
    const name = r.name.trim().toLowerCase();
    return name === needle || name.startsWith(`${needle} `);
  });
  if (hit) return { name: hit.name, created: false };

  const created = await ensureStore(source, type, country ?? null);
  return created ? { name: created.store.name, created: created.created } : null;
}

// ─── Profile, batch, companion ───────────────────────────────────────────────

/**
 * Dua nama dianggap orang yang sama kalau nama depan (token pertama) sama,
 * atau salah satunya memuat yang lain ("JULEA PUTRI" ~ "JULEA").
 * Nama belakang umum ("PUTRI", "SARI") tidak boleh dipakai sebagai bukti.
 */
function namesRelated(a: string | null, b: string | null): boolean {
  const na = (a || "").trim().toLowerCase();
  const nb = (b || "").trim().toLowerCase();
  if (!na || !nb) return true;
  if (na === nb) return true;
  if (na.includes(nb) || nb.includes(na)) return true;
  return na.split(/\s+/)[0] === nb.split(/\s+/)[0];
}

/** Cari jastiper yang sudah ada (cocok nama / WhatsApp), kalau tidak ada dibuat baru. */
async function resolveProfile(order: ParsedOrder): Promise<{ profile: any; created: boolean }> {
  const name = (order.name || "").trim();
  if (name) {
    // Nama dari form adalah identitas utama — cari ini lebih dulu.
    let profile: any = null;
    const byName = await db
      .select()
      .from(jastiperProfilesTable)
      .where(ilike(jastiperProfilesTable.name, name))
      .limit(1);
    if (byName.length > 0) profile = byName[0];

    // WA / Instagram hanya dipakai kalau profil yang cocok memang orang yang
    // sama._handle Instagram sering milik orang lain (mis. akun operator),
    // jadi tidak boleh dipakai memaksa batch pindah ke profil itu.
    if (!profile && order.whatsapp) {
      const byWa = await db
        .select()
        .from(jastiperProfilesTable)
        .where(ilike(jastiperProfilesTable.whatsapp, order.whatsapp))
        .limit(1);
      if (byWa.length > 0 && namesRelated(byWa[0].name, name)) profile = byWa[0];
    }
    if (!profile && order.username) {
      const byIg = await db
        .select()
        .from(jastiperProfilesTable)
        .where(ilike(jastiperProfilesTable.instagram, order.username))
        .limit(1);
      if (byIg.length > 0 && namesRelated(byIg[0].name, name)) profile = byIg[0];
    }

    if (profile) {
      const patch: Record<string, any> = {};
      if (!profile.whatsapp && order.whatsapp) patch.whatsapp = order.whatsapp;
      if (!profile.instagram && order.username) patch.instagram = order.username;
      if (!profile.threadsUsername && order.username) patch.threadsUsername = order.username;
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

  // Handle Instagram yang sudah dipakai profil lain tidak ditimpa supaya
  // dua jastiper tidak memakai satu handle yang sama.
  let instagram: string | null = order.username ?? null;
  if (instagram) {
    const taken = await db
      .select()
      .from(jastiperProfilesTable)
      .where(ilike(jastiperProfilesTable.instagram, instagram))
      .limit(1);
    if (taken.length > 0) instagram = null;
  }

  const [created] = await db
    .insert(jastiperProfilesTable)
    .values({
      jastiperCode: await nextJastiperCode(),
      name,
      whatsapp: order.whatsapp,
      instagram,
      threadsUsername: instagram,
    })
    .returning();
  return { profile: created, created: true };
}

/** Cari batch: lewat kode batch, nama batch, atau nama jastiper. */
async function resolveBatch(ref: string | null): Promise<{ batch: any; profile: any } | null> {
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

/** Jastiper dengan nama yang sama — untuk memberitahu user "sudah ada atau belum". */
async function findProfileByName(name: string | null): Promise<{ id: number; name: string; code: string; batches: number } | null> {
  if (!name) return null;
  const rows = await db
    .select({ id: jastiperProfilesTable.id, name: jastiperProfilesTable.name, code: jastiperProfilesTable.jastiperCode })
    .from(jastiperProfilesTable)
    .where(ilike(jastiperProfilesTable.name, name.trim()))
    .limit(1);
  if (rows.length === 0) return null;
  const batches = await db
    .select({ id: jastiperBatchesTable.id })
    .from(jastiperBatchesTable)
    .where(eq(jastiperBatchesTable.profileId, rows[0].id));
  return { id: rows[0].id, name: rows[0].name, code: rows[0].code, batches: batches.length };
}

async function findOrCreateCompanion(profileId: number, name: string): Promise<number> {
  const existing = await db
    .select()
    .from(jastiperCompanionsTable)
    .where(and(eq(jastiperCompanionsTable.profileId, profileId), ilike(jastiperCompanionsTable.name, name)))
    .limit(1);
  if (existing.length > 0) return existing[0].id;
  const [created] = await db
    .insert(jastiperCompanionsTable)
    .values({ profileId, name })
    .returning();
  return created.id;
}

// ─── Simpan: batch baru ──────────────────────────────────────────────────────

/**
 * Event "pulang_pax" untuk tiap orang yang punya tanggal pulang sendiri.
 * Orang tanpa companionId berarti jastiper pemilik batch.
 *
 * Tanggal berangkat per orang ikut disimpan (tidak selalu sama dengan
 * tanggal batch) dan batas beli/kirim HP = tanggal tiba - HP_LEAD_DAYS.
 */
const HP_LEAD_DAYS = 10;

function buildPaxReturnEvents(
  order: ParsedOrder,
  profileName: string | null,
  companionByName: Map<string, number>,
): any[] {
  const lookup = new Map<string, number>();
  for (const [name, id] of companionByName) lookup.set(name.trim().toUpperCase(), id);

  const events: any[] = [];
  for (const trip of order.paxTrips ?? []) {
    if (!trip.returnDate) continue;
    const name = (trip.name || "").trim();
    if (!name) continue;
    const isOwner = name.toLowerCase() === (profileName || "").trim().toLowerCase();
    const companionId = isOwner ? null : lookup.get(name.toUpperCase()) ?? null;
    if (!isOwner && companionId == null) continue;
    const arrival = new Date(trip.returnDate);
    arrival.setDate(arrival.getDate() - HP_LEAD_DAYS);
    events.push({
      type: "pulang_pax",
      date: trip.returnDate,
      departureDate: trip.departureDate ?? order.departureDate ?? null,
      hpDeadline: arrival.toISOString().slice(0, 10),
      notes: "",
      companionId,
      travelerName: isOwner ? (profileName || name) : name,
      isCompleted: false,
      isDeparted: false,
    });
  }
  return events;
}

export async function saveNewBatchOrder(order: ParsedOrder, req: any) {
  if (!order.name) throw new Error("Nama jastiper belum ada");
  if (!order.departureDate || !order.returnDate) throw new Error("Tanggal trip belum lengkap");

  const { profile, created: profileCreated } = await resolveProfile(order);

  // Kawan: pembawa unit + nama PAX yang bukan jastiper itu sendiri
  const companionByName = new Map<string, number>();
  const names = new Set<string>();
  for (const carrier of order.carriers) if (carrier.name) names.add(carrier.name.trim());
  for (const pax of order.paxNames) if (pax) names.add(pax.trim());
  for (const raw of names) {
    if (!raw) continue;
    if (raw.toLowerCase() === (profile.name || "").toLowerCase()) continue;
    companionByName.set(raw, await findOrCreateCompanion(profile.id, raw));
  }

  const store = await resolveStore(order.source, order.method, order.country);
  const storeType = order.method === "Online Store" ? "Online" : "Offline";
  const storeName = store ? `${store.name} (${storeType})` : null;

  // Jadwal kepulangan per orang (tanggal pulang bisa beda-beda).
  const paxEvents = buildPaxReturnEvents(order, profile.name, companionByName);

  const [batch] = await db
    .insert(jastiperBatchesTable)
    .values({
      profileId: profile.id,
      batchName: await nextBatchName(order.country),
      batchOrder: 1,
      country: order.country,
      city: order.city,
      storeName,
      departureDate: order.departureDate,
      returnDate: order.returnDate,
      totalUnit: order.quota ?? order.units.length,
      procurementMethod: order.method,
      status: statusForTrip(order.departureDate, order.returnDate),
      notes: buildNotes(order, store?.name ?? null),
      createdBy: req?.user?.email ?? null,
      updatedBy: null,
      optionalEvents: [
        { type: "berangkat", date: order.departureDate, isCompleted: false },
        { type: "kepulangan", date: order.returnDate, isCompleted: false },
        ...paxEvents,
      ],
    })
    .returning();

  if (companionByName.size > 0) {
    await db
      .insert(batchCompanionsTable)
      .values([...companionByName.values()].map(companionId => ({ batchId: batch.id, companionId })));
  }

  const variants = await loadVariants();
  const rate = order.exchangeRate ?? 1;
  const created: { row: any; unit: ParsedUnit }[] = [];

  for (const unit of order.units) {
    const tipe = (unit.tipe || "").trim();
    if (!tipe) continue;
    const match = matchVariant(variants, tipe, unit.color);
    const variant = match?.row ?? null;
    const color = match?.colorKnown ? (variant?.colorName ?? null) : (unit.color ?? variant?.colorName ?? null);
    // Warna belum pasti -> jangan pakai full_name master (nama warna bisa
    // keliru), pakai label model saja supaya harga proyeksi tetap ketemu.
    const modelLabel = variant ? `${variant.series} ${variant.variant} ${variant.storage}` : tipe;
    const itemName = variant
      ? (match?.colorKnown ? variant.fullName : modelLabel)
      : color ? `${tipe} ${color}` : tipe;
    const amount =
      unit.priceRupiah
      ?? (unit.priceForeign != null ? Math.round(unit.priceForeign * rate) : null)
      ?? unit.totalModal
      ?? 0;
    const owner = unit.ownerName ? companionByName.get(unit.ownerName) ?? null : null;
    const noteParts: string[] = [];
    if (unit.sellingPrice != null) noteParts.push(`Harga jual: ${formatRupiah(unit.sellingPrice)}`);

    const [row] = await db
      .insert(costItemsTable)
      .values({
        batchId: batch.id,
        category: "unit",
        itemName,
        amount,
        quantity: 1,
        paidAmount: amount,
        isPaid: true,
        paidDate: today(),
        currency: order.currency || "IDR",
        exchangeRate: String(rate),
        originalAmount: unit.priceForeign ?? null,
        imei: unit.imei,
        color,
        series: modelLabel,
        storeSource: store?.name ?? order.source ?? null,
        country: order.country,
        note: noteParts.length > 0 ? noteParts.join(" | ") : null,
        iphoneId: variant?.id ?? null,
        companionId: owner,
      })
      .returning();
    created.push({ row, unit });
  }

  const unitRows = created.map(c => c.row);
  const allUnitIds = unitRows.map(u => u.id);
  const createdCosts: any[] = [];

  // Fee jastip: SATU item untuk seluruh batch. Fee dibagi rata ke semua unit,
  // jadi memecah per pembawa merusak perhitungan modal per unit.
  const carrierFeeSum = order.carriers
    .filter(c => c.fee != null && c.fee > 0)
    .reduce((sum, c) => sum + (c.fee as number), 0);
  const paxCount = order.paxNames.length || order.carriers.length || 1;
  const feeCandidates = [
    order.feeTotal,
    carrierFeeSum > 0 ? carrierFeeSum : null,
    order.feePerPerson != null ? order.feePerPerson * paxCount : null,
    order.feePerUnit != null ? order.feePerUnit * (allUnitIds.length || order.quota || 1) : null,
  ].filter((v): v is number => v != null && v > 0);
  // Total eksplisit menang: kalau user Edit Data di form AI, angka yang dia
  // ketik harus dipakai, bukan terbesar dari semua tebakan.
  const feeTotal = order.feeTotal != null && order.feeTotal > 0
    ? order.feeTotal
    : (feeCandidates.length > 0 ? Math.max(...feeCandidates) : 0);
  if (feeTotal > 0) {
    const dp = order.feePaid != null ? order.feePaid : feeTotal;
    const [row] = await db
      .insert(costItemsTable)
      .values({
        batchId: batch.id,
        category: "fee_jastip",
        itemName: "Fee Jastip",
        amount: feeTotal,
        quantity: 1,
        paidAmount: dp,
        isPaid: dp >= feeTotal,
        paidDate: dp >= feeTotal ? today() : null,
        currency: "IDR",
        exchangeRate: "1",
        unitIds: allUnitIds,
      })
      .returning();
    createdCosts.push(row);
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
        paidAmount: order.dusTotal,
        isPaid: true,
        paidDate: today(),
        currency: "IDR",
        exchangeRate: "1",
        unitIds: allUnitIds,
      })
      .returning();
    createdCosts.push(dus);
  }

  if (order.ongkirLuar != null && order.ongkirLuar > 0) {
    // Sama seperti form "Tambah Biaya Lainnya": nominal asing (total batch)
    // disimpan penuh, amount = nominal x kurs, quantity 1, dibagi rata per unit.
    const unitQty = allUnitIds.length || order.quota || 1;
    const country = order.country ?? "China";
    const currency = order.currency || "RMB";
    let nominal = order.ongkirLuarForeign;
    if (nominal != null && rate > 0) {
      const asTotal = Math.round(nominal * rate);
      const asPerUnit = Math.round(nominal * rate * unitQty);
      const stated = order.ongkirLuarTotal;
      if (stated != null && stated > 0 && Math.abs(asPerUnit - stated) < Math.abs(asTotal - stated)) {
        nominal = Math.round(nominal * unitQty);
      }
    }
    const rupiahTotal = order.ongkirLuarTotal ?? Math.round(order.ongkirLuar * unitQty);
    const amount = nominal != null && rate > 1 ? Math.round(nominal * rate) : rupiahTotal;
    if (amount > 0) {
      const itemName = nominal != null
        ? `Ongkir Luar Negeri - ${country} (${currency} ${formatNumberId(nominal)})`
        : `Ongkir Luar Negeri - ${country}`;
      const [ongkir] = await db
        .insert(costItemsTable)
        .values({
          batchId: batch.id,
          category: "ongkir_cina",
          itemName,
          amount,
          quantity: 1,
          paidAmount: amount,
          isPaid: true,
          paidDate: today(),
          currency,
          exchangeRate: String(rate),
          originalAmount: nominal ?? null,
          country,
          unitIds: allUnitIds,
        })
        .returning();
      createdCosts.push(ongkir);
    }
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
        paidAmount: order.ongkirIndo,
        isPaid: true,
        paidDate: today(),
        currency: "IDR",
        exchangeRate: "1",
        unitIds: allUnitIds,
      })
      .returning();
    createdCosts.push(ongkir);
  }

  const pajakUnits = created.filter(c => c.unit.extraPajak != null);
  if (order.pajak != null && order.pajak > 0) {
    const unitAmounts: Record<number, number> = {};
    for (const c of pajakUnits) unitAmounts[c.row.id] = c.unit.extraPajak as number;
    const custom = Object.keys(unitAmounts).length > 0;
    // Form backend: kalau pajak per unit, item-nya berisi satu "Pajak Orang N"
    // untuk setiap unit yang kena pajak dan totalnya = jumlah pajak per unit.
    const taxedUnitIds = Object.keys(unitAmounts).map(Number);
    const amount = custom
      ? Object.values(unitAmounts).reduce((s, v) => s + v, 0)
      : order.pajak;
    const itemName = taxedUnitIds.map((_, idx) => `Pajak Orang ${idx + 1}`).join(", ")
      || (allUnitIds.length > 0
        ? allUnitIds.map((_, idx) => `Pajak Orang ${idx + 1}`).join(", ")
        : "Pajak Orang 1");
    const [pajak] = await db
      .insert(costItemsTable)
      .values({
        batchId: batch.id,
        category: "pajak",
        itemName,
        amount,
        quantity: 1,
        paidAmount: 0,
        isPaid: false,
        currency: "IDR",
        exchangeRate: "1",
        unitId: custom ? (taxedUnitIds[0] ?? null) : (allUnitIds[0] ?? null),
        unitIds: custom ? taxedUnitIds : allUnitIds,
        unitAmounts: custom ? unitAmounts : null,
      })
      .returning();
    createdCosts.push(pajak);
  }

  await renumberBatchCodes();
  const [savedBatch] = await db.select().from(jastiperBatchesTable).where(eq(jastiperBatchesTable.id, batch.id));

  const totalModal = [...unitRows, ...createdCosts].reduce((sum, c) => sum + (c.amount || 0), 0);
  const pending: string[] = [];
  if (order.pajak == null) pending.push("Pajak Orang 1/2 masih menyusul");
  if (order.units.some(u => !u.imei)) pending.push("IMEI unit masih menyusul");

  return {
    ok: true,
    intent: "new-batch" as const,
    profile: { id: profile.id, name: profile.name, code: profile.jastiperCode, created: profileCreated },
    batch: { id: savedBatch.id, batchCode: savedBatch.batchCode, batchName: savedBatch.batchName, status: savedBatch.status },
    store: storeName,
    companions: [...companionByName.entries()].map(([name, id]) => ({ id, name })),
    units: unitRows.map(u => ({ id: u.id, itemName: u.itemName, imei: u.imei, amount: u.amount, companionId: u.companionId })),
    costs: createdCosts.map(c => ({ id: c.id, category: c.category, itemName: c.itemName, amount: c.amount })),
    totalModal,
    pending,
  };
}

// ─── Simpan: tambah unit ke batch yang sudah ada ─────────────────────────────

async function saveUnitsToBatch(order: ParsedOrder) {
  const found = await resolveBatch(order.batchRef);
  if (!found) throw new Error(`Batch "${order.batchRef}" tidak ditemukan`);
  const batch = found.batch;
  const profile = found.profile;

  if (order.units.length === 0) throw new Error("Tidak ada data item HP untuk disimpan");

  const companionByName = new Map<string, number>();
  const names = new Set<string>();
  for (const unit of order.units) if (unit.ownerName) names.add(unit.ownerName.trim());
  for (const pax of order.paxNames) if (pax) names.add(pax.trim());
  for (const raw of names) {
    if (!raw) continue;
    if (profile && raw.toLowerCase() === (profile.name || "").toLowerCase()) continue;
    companionByName.set(raw, await findOrCreateCompanion(profile.id, raw));
  }

  const variants = await loadVariants();
  const rate = order.exchangeRate ?? 1;
  const createdUnits: any[] = [];
  for (const unit of order.units) {
    const tipe = (unit.tipe || "").trim();
    if (!tipe) continue;
    const match = matchVariant(variants, tipe, unit.color);
    const variant = match?.row ?? null;
    const color = match?.colorKnown ? (variant?.colorName ?? null) : (unit.color ?? variant?.colorName ?? null);
    // Warna belum pasti -> jangan pakai full_name master (nama warna bisa
    // keliru), pakai label model saja supaya harga proyeksi tetap ketemu.
    const modelLabel = variant ? `${variant.series} ${variant.variant} ${variant.storage}` : tipe;
    const itemName = variant
      ? (match?.colorKnown ? variant.fullName : modelLabel)
      : color ? `${tipe} ${color}` : tipe;
    const amount =
      unit.priceRupiah
      ?? (unit.priceForeign != null ? Math.round(unit.priceForeign * rate) : null)
      ?? unit.totalModal
      ?? 0;
    const owner = unit.ownerName ? companionByName.get(unit.ownerName) ?? null : null;
    const noteParts: string[] = [];
    if (unit.sellingPrice != null) noteParts.push(`Harga jual: ${formatRupiah(unit.sellingPrice)}`);

    const [row] = await db
      .insert(costItemsTable)
      .values({
        batchId: batch.id,
        category: "unit",
        itemName,
        amount,
        quantity: 1,
        paidAmount: amount,
        isPaid: true,
        paidDate: today(),
        currency: order.currency || "IDR",
        exchangeRate: String(rate),
        originalAmount: unit.priceForeign ?? null,
        imei: unit.imei,
        color,
        series: modelLabel,
        storeSource: order.source ?? null,
        country: order.country,
        note: noteParts.length > 0 ? noteParts.join(" | ") : null,
        iphoneId: variant?.id ?? null,
        companionId: owner,
      })
      .returning();
    createdUnits.push(row);
  }

  if (createdUnits.length === 0) throw new Error("Data item HP tidak valid");

  // Item biaya lama yang belum punya unit (mis. fee & dus) ikut menerima unit baru.
  const newUnitIds = createdUnits.map(u => u.id);
  const shared = await db
    .select()
    .from(costItemsTable)
    .where(
      and(
        eq(costItemsTable.batchId, batch.id),
        or(eq(costItemsTable.category, "fee_jastip"), eq(costItemsTable.category, "dus")),
      ),
    );
  for (const item of shared) {
    if (item.category === "fee_jastip") {
      // Fee jastip dibagi rata ke semua unit, jadi unit baru ikut masuk.
      const merged = [...new Set([...(item.unitIds ?? []), ...newUnitIds])];
      await db
        .update(costItemsTable)
        .set({ unitIds: merged })
        .where(eq(costItemsTable.id, item.id));
      continue;
    }
    if (item.unitIds && item.unitIds.length > 0) continue;
    await db
      .update(costItemsTable)
      .set({ unitIds: newUnitIds })
      .where(eq(costItemsTable.id, item.id));
  }

  return {
    ok: true,
    intent: "add-units" as const,
    batch: { id: batch.id, batchCode: batch.batchCode, batchName: batch.batchName },
    jastiper: profile ? { id: profile.id, name: profile.name, code: profile.jastiperCode } : null,
    units: createdUnits.map(u => ({ id: u.id, itemName: u.itemName, imei: u.imei, amount: u.amount, companionId: u.companionId })),
    costs: [],
  };
}

// ─── Route ───────────────────────────────────────────────────────────────────

const ParseBody = z.object({
  text: z.string().min(1),
  batchRef: z.string().optional(),
  mode: z.enum(["pax", "unit"]).optional(),
});

const SaveBody = z.object({
  order: z.any(),
  mode: z.enum(["pax", "unit"]).optional(),
});

/** Petunjuk bahwa teks memuat data unit HP (dipakai untuk memanggil LLM). */
const UNIT_HINT = /imei|harga\s*unit|total\s*modal|harga\s*jual|modal\s+(?:rmb|myr|rm|jpy|usd)|#\s*\d+\./i;

// POST /api/ai/order/parse — ubah teks jadi data order terstruktur
router.post("/ai/order/parse", requireAuth, async (req, res): Promise<void> => {
  const parsed = ParseBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  const text = parsed.data.text;
  const order = parseOrderText(text);

  if (parsed.data.batchRef) {
    order.batchRef = parsed.data.batchRef.trim();
  } else if (!order.batchRef) {
    const m = text.match(/([A-Z]{2,6}\d-\d{3})|([A-Z]{2,3}#\d{3})/);
    if (m) order.batchRef = m[1] || m[2] || null;
  }

  // Batch tujuan? Kalau ada, order ini berarti "tambah unit ke batch itu".
  const matchedBatch = order.batchRef ? await resolveBatch(order.batchRef) : null;
  order.intent = matchedBatch ? "add-units" : "new-batch";

  try {
    // Unit dari LLM hanya kalau teks memang memuat data unit.
    if (order.units.length === 0 && UNIT_HINT.test(text)) {
      const llmUnits = await llmExtractUnits(text);
      if (llmUnits.length > 0) order.units = llmUnits;
    }

    // Field header yang masih kosong diisi LLM (khusus order batch baru).
    if (order.intent === "new-batch") {
      const headerMissing = (): string[] => {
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

      if (headerMissing().length > 0) {
        const llm = await llmExtractOrder(text);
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
  if (order.intent === "add-units") {
    if (!matchedBatch) missing.push("kode/nama batch tujuan");
    if (order.units.length === 0) missing.push("data item HP");
  } else {
    if (!order.name) missing.push("nama jastiper");
    if (!order.country) missing.push("negara tujuan");
    if (!order.city) missing.push("kota tujuan");
    if (!order.departureDate) missing.push("tanggal berangkat");
    if (!order.returnDate) missing.push("tanggal pulang");
    if (!order.method) missing.push("metode pembelian");
    if (order.quota == null) missing.push("kuota kapasitas");
  }

  const matchedProfile = await findProfileByName(order.name);

  res.json({
    order,
    missing,
    ready: missing.length === 0,
    intent: order.intent,
    matchedProfile,
    matchedBatch: matchedBatch
      ? { id: matchedBatch.batch.id, batchCode: matchedBatch.batch.batchCode, batchName: matchedBatch.batch.batchName }
      : null,
  });
});

// POST /api/ai/order/save — simpan order ke sistem
router.post("/ai/order/save", requireAuth, async (req, res): Promise<void> => {
  const parsed = SaveBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }
  const order = parsed.data.order as ParsedOrder;
  const intent = order.intent ?? (parsed.data.mode === "unit" ? "add-units" : "new-batch");

  try {
    const result = intent === "add-units" ? await saveUnitsToBatch(order) : await saveNewBatchOrder(order, req);
    res.json(result);
  } catch (err) {
    console.error("[AI] save order failed:", err);
    res.status(500).json({ error: (err as Error).message || "Gagal menyimpan order" });
  }
});

export default router;
