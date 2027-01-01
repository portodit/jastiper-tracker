import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readZip, writeZip, type ZipEntry } from "./zip";

/**
 * Generator invoice China (fapiao / 电子发票 普通发票).
 *
 * Prinsipnya: template .docx dipakai apa adanya. Yang diubah HANYA isi node
 * <w:t> yang sudah ada di dalam template — tag, atribut (termasuk
 * xml:space), rPr, ukuran font, warna, tabel, merge, dan gambar tetap utuh.
 * Karena tidak ada run baru yang dibuat, font asli tidak pernah berubah.
 */

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Folder aplikasi = <root>/artifacts/api-server. Dicari dari posisi file
 * supaya tetap benar baik saat berjalan dari bundle (dist) maupun dari
 * source (src/lib).
 */
function findAppRoot(): string {
  let dir = __dirname;
  for (let i = 0; i < 6; i++) {
    if (path.basename(dir) === "api-server") {
      // <root>/artifacts/api-server -> <root>
      return path.resolve(dir, "..", "..");
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(__dirname, "..", "..", "..");
}

/**
 * Folder privat (tidak dilayani sebagai file statis). Template fapiao tidak
 * boleh berada di /uploads karena folder itu dipublish publik.
 */
export const PRIVATE_DIR = path.resolve(findAppRoot(), "private");

/** Template fapiao disimpan di folder privat, bukan di dalam repository. */
export const TEMPLATE_PATH = path.join(PRIVATE_DIR, "fapiao", "template-china.docx");

export function templateExists(): boolean {
  return fs.existsSync(TEMPLATE_PATH);
}

/**
 * Indeks node <w:t> di template (urutan kemunculan di word/document.xml).
 * Dihitung dari template fapiao-china.docx — jangan diubah sembarangan.
 */
const NODE = {
  invoiceNo: 5,
  dateYearMonth: 14,
  dateMonthRest: 15,
  dateDay: 17,
  buyerName: 28,
  spec: 53,
  specRest: [54, 55],
  qty: 61,
  unitPrice: [65, 66],
  amount: [71, 72, 73],
  capitalAmount: 78,
  total: [83, 84],
  remark: 87,
} as const;

/** Node berisi teks petunjuk ("(disini ...)", "(Ganti ...)") yang harus dibuang. */
const CLEAR_NODES = [
  6, 7, 8, // di samping nomor invoice
  19, 20, 21, 22, 23, 24, 25, // di samping tanggal
  29, 30, 31, 32, 33, // di samping nama penerima
  56, 57, 58, 59, 60, // di samping spesifikasi
  67, 68, 69, // di samping harga satuan
  74, // di samping jumlah
  79, // di samping jumlah huruf besar
  85, // di samping jumlah kecil
  88, 89, 90, 91, // di samping备注
];

export interface FapiaoInput {
  invoiceNo: string;
  date: string; // YYYY-MM-DD
  buyerName: string;
  spec: string;
  unitPriceCny: number;
  imei?: string | null;
  remark?: string | null;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Ganti isi node <w:t> pada indeks tertentu.
 * Tag pembuka (beserti's atribut) dan tag penutup tidak disentuh.
 */
export function gantiNode(xml: string, targets: Record<number, string>): string {
  const openTags = ["<w:t>", "<w:t "];
  const positions: Array<{ start: number; textStart: number; textEnd: number }> = [];

  let pos = 0;
  while (true) {
    let found: { start: number; tag: string } | null = null;
    for (const tag of openTags) {
      const j = xml.indexOf(tag, pos);
      if (j !== -1 && (found === null || j < found.start)) found = { start: j, tag };
    }
    if (!found) break;
    const tagEnd = xml.indexOf(">", found.start);
    if (tagEnd === -1) break;
    const close = xml.indexOf("</w:t>", tagEnd);
    if (close === -1) break;
    positions.push({ start: found.start, textStart: tagEnd + 1, textEnd: close });
    pos = close + 6;
  }

  // Bangun ulang dari belakang supaya indeks tidak bergeser.
  let out = xml;
  for (let i = positions.length - 1; i >= 0; i--) {
    const p = positions[i];
    if (!(i in targets)) continue;
    out = out.slice(0, p.textStart) + escapeXml(targets[i]) + out.slice(p.textEnd);
  }
  return out;
}

/**
 * Bagi angka ke beberapa node: node pertama dapat 1 karakter, node terakhir
 * memakai sisanya. Cara ini meniru cara Word memecah digit saat diketik,
 * sehingga tampilan di sel tabel tetap sama.
 */
function bagiAngka(teks: string, jumlahNode: number): string[] {
  const hasil: string[] = [];
  let sisa = teks;
  for (let i = 0; i < jumlahNode; i++) {
    if (i === jumlahNode - 1) {
      hasil.push(sisa);
      sisa = "";
    } else if (sisa.length > jumlahNode - i - 1) {
      hasil.push(sisa.slice(0, 1));
      sisa = sisa.slice(1);
    } else {
      hasil.push("");
    }
  }
  return hasil;
}

const DIGIT_CN = "零壹贰叁肆伍陆柒捌玖";
const UNIT_DIGIT = ["", "拾", "佰", "仟"];
const UNIT_GROUP = ["", "万", "亿", "兆"];

function sectionToChinese(section: number): string {
  const str = String(section);
  let out = "";
  let zeroPending = false;
  for (let i = 0; i < str.length; i++) {
    const d = Number(str[i]);
    const unit = UNIT_DIGIT[str.length - i - 1];
    if (d === 0) {
      zeroPending = true;
      continue;
    }
    if (zeroPending && out) out += DIGIT_CN[0];
    zeroPending = false;
    out += DIGIT_CN[d] + unit;
  }
  return out;
}

/** Ubah nominal (yuan) menjadi tulisan besar Tionghoa, mis. 1539 -> 壹仟伍佰叁拾玖圆整. */
export function toChineseCapital(amount: number): string {
  if (!Number.isFinite(amount)) return "";
  const negative = amount < 0;
  const sen = Math.round(Math.abs(amount) * 100);
  const bulat = Math.floor(sen / 100);
  const jiao = Math.floor((sen % 100) / 10);
  const fen = sen % 10;

  let teks = "";
  if (bulat === 0) {
    teks = DIGIT_CN[0];
  } else {
    const groups: number[] = [];
    let n = bulat;
    while (n > 0) {
      groups.unshift(n % 10000);
      n = Math.floor(n / 10000);
    }
    let needZero = false;
    for (let g = 0; g < groups.length; g++) {
      const val = groups[g];
      const groupUnit = UNIT_GROUP[groups.length - 1 - g];
      if (val === 0) {
        needZero = true;
        continue;
      }
      if (needZero && teks) teks += DIGIT_CN[0];
      needZero = false;
      teks += sectionToChinese(val) + groupUnit;
    }
  }

  teks += "圆";
  if (jiao === 0 && fen === 0) {
    teks += "整";
  } else {
    if (jiao > 0) teks += DIGIT_CN[jiao] + "角";
    else if (fen > 0) teks += DIGIT_CN[0];
    if (fen > 0) teks += DIGIT_CN[fen] + "分";
  }

  return (negative ? "负" : "") + teks;
}

function formatTanggal(date: string): { yearMonth: string; monthRest: string; day: string } {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(date.trim());
  if (!m) throw new Error("Tanggal harus berformat YYYY-MM-DD");
  const year = m[1];
  const month = String(Number(m[2]));
  const day = String(Number(m[3])).padStart(2, "0");
  return {
    yearMonth: `${year}年${month.slice(0, 1)}`,
    monthRest: month.slice(1),
    day,
  };
}

export function buildTargets(input: FapiaoInput): Record<number, string> {
  const tanggal = formatTanggal(input.date);
  const harga = Math.round(input.unitPriceCny * 100) / 100;
  // Bulat ditampilkan tanpa desimal (contoh fapiao aslinya), pecahan 2 digit.
  const hargaTeks = Number.isInteger(harga) ? String(harga) : harga.toFixed(2);
  const total = harga; // 1 unit per invoice

  const targets: Record<number, string> = {};
  targets[NODE.invoiceNo] = input.invoiceNo.trim();
  targets[NODE.dateYearMonth] = tanggal.yearMonth;
  targets[NODE.dateMonthRest] = tanggal.monthRest;
  targets[NODE.dateDay] = tanggal.day;
  targets[NODE.buyerName] = input.buyerName.trim();
  targets[NODE.spec] = input.spec.trim();
  for (const idx of NODE.specRest) targets[idx] = "";
  targets[NODE.qty] = "1";

  const unitPriceParts = bagiAngka(hargaTeks, NODE.unitPrice.length);
  NODE.unitPrice.forEach((idx, i) => (targets[idx] = unitPriceParts[i]));

  const amountParts = bagiAngka(hargaTeks, NODE.amount.length);
  NODE.amount.forEach((idx, i) => (targets[idx] = amountParts[i]));

  targets[NODE.capitalAmount] = toChineseCapital(total);

  const totalParts = bagiAngka(hargaTeks, NODE.total.length);
  NODE.total.forEach((idx, i) => (targets[idx] = totalParts[i]));

  const remarkParts = [input.invoiceNo.trim()];
  if (input.imei && input.imei.trim()) remarkParts.push(`IMEI: ${input.imei.trim()}`);
  if (input.remark && input.remark.trim()) remarkParts.push(input.remark.trim());
  targets[NODE.remark] = remarkParts.join("  ");

  for (const idx of CLEAR_NODES) targets[idx] = "";

  return targets;
}

/** Buat file .docx invoice china dari template. */
export function generateFapiao(input: FapiaoInput): Buffer {
  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error("Template invoice china belum diunggah. Unggah dulu lewat halaman Invoice China.");
  }

  const entries = readZip(fs.readFileSync(TEMPLATE_PATH));
  const targets = buildTargets(input);

  const updated: ZipEntry[] = entries.map((entry) => {
    if (entry.name !== "word/document.xml") return entry;
    const xml = entry.data.toString("utf8");
    return { name: entry.name, data: Buffer.from(gantiNode(xml, targets), "utf8") };
  });

  return writeZip(updated);
}
