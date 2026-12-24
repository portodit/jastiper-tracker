// Helper & tipe untuk modul Daily Task.

export interface TaskRow {
  id: number;
  taskDate: string;
  stage: number;
  stageTitle: string;
  title: string;
  detail: string;
  steps: string[];
  status: "todo" | "done" | "skipped";
  resultNote: string;
  completedAt: string | null;
}

export interface StageDef {
  stage: number;
  title: string;
  subtitle: string;
  doneWhen: string;
}

export interface StageRecap extends StageDef {
  /** Jumlah sub-task di dalam tahap ini. */
  total: number;
  /** Jumlah sub-task yang sudah selesai. */
  done: number;
  skipped: number;
  percent: number;
  /** true kalau semua sub-task di tahap ini selesai → tahap utama dihitung selesai. */
  completed: boolean;
}

/**
 * Rekap harian. `total`/`done`/`pending`/`skipped` menghitung TUGAS UTAMA
 * (5 tahap), bukan sub-task. Detail per tahap ada di `stages`.
 */
export interface RecapData {
  date: string;
  total: number;
  done: number;
  pending: number;
  skipped: number;
  percent: number;
  stages: StageRecap[];
  results: Array<{
    id: number;
    stage: number;
    stageTitle: string;
    title: string;
    status: "done" | "skipped";
    resultNote: string;
    completedAt: string | null;
  }>;
}

/** Status per tanggal di kalender — semua dihitung per TUGAS UTAMA (tahap). */
export interface DayStat {
  date: string;
  /** Jumlah tugas utama yang ada di tanggal ini. */
  total: number;
  /** Jumlah tugas utama yang selesai semua sub-tasknya. */
  done: number;
  /** Jumlah tugas utama yang dikerjakan sebagian. */
  partial: number;
  /** Jumlah tugas utama yang seluruh sub-tasknya dilewati. */
  skipped: number;
}

export type DayStatus = "none" | "done" | "progress" | "skipped" | "empty";

export const STAGE_FALLBACK: StageDef[] = [
  { stage: 1, title: "Pencarian Jastiper", subtitle: "Publikasikan informasi, hubungi calon, catat negara tujuan", doneWhen: "Calon tercatat dalam daftar jastiper" },
  { stage: 2, title: "Verifikasi dan Kesepakatan", subtitle: "Cek identitas, tiket, kontak keluarga, dan kesepakatan", doneWhen: "Kesepakatan tertulis" },
  { stage: 3, title: "Pemesanan dan Pemantauan", subtitle: "Tentukan unit, transfer dana, simpan bukti, pantau posisi", doneWhen: "Jastiper telah tiba di Indonesia" },
  { stage: 4, title: "Penerimaan dan Pemeriksaan", subtitle: "Cek fisik, IMEI, baterai, registrasi, lalu lunasi imbalan", doneWhen: "Unit tercatat sebagai stok" },
  { stage: 5, title: "Penjualan", subtitle: "Tawarkan ke pelanggan, terbitkan faktur, kirim unit", doneWhen: "Pembayaran lunas" },
  { stage: 6, title: "Penutupan Transaksi", subtitle: "Hitung modal, biaya, dan margin setiap unit", doneWhen: "Laba tercatat" },
];

export const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export function getToken(): string | null {
  try {
    return localStorage.getItem("jt_token");
  } catch {
    return null;
  }
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
      ...(options?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let message = `Gagal memuat data (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      /* pesan default */
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export function todayStr(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function toKey(date: Date): string {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function parseKey(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

export function fmtDateLong(value: string): string {
  return parseKey(value).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function fmtDayLabel(value: string): string {
  return parseKey(value).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Sel grid kalender: 6 baris x 7 kolom, Senin sebagai kolom pertama. */
export function monthGrid(cursor: Date): Array<string | null> {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<string | null> = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) =>
      toKey(new Date(year, month, i + 1)),
    ),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function dayStatus(stat: DayStat | undefined): DayStatus {
  if (!stat || stat.total === 0) return "none";
  if (stat.done === stat.total) return "done";
  if (stat.done > 0 || stat.partial > 0) return "progress";
  if (stat.skipped > 0) return "skipped";
  return "empty";
}
