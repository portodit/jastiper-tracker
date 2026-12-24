import { db, jastiperBatchesTable, jastiperProfilesTable } from "@workspace/db";
import { eq } from "drizzle-orm";

// Kode negara 2 huruf sesuai PANDUAN/01-format-kode-batch.md.
// Key dibakukan lowercase; DB bisa menyimpan nama Indonesia ("Jepang") maupun Inggris ("Japan").
export const COUNTRY_CODES: Record<string, string> = {
  china: "CH", cina: "CH",
  japan: "JP", jepang: "JP",
  indonesia: "ID", bali: "ID",
  korea: "KR",
  taiwan: "TW",
  malaysia: "MY",
  thailand: "TH",
  singapore: "SG", singapura: "SG",
  "hong kong": "HK", hongkong: "HK",
  vietnam: "VN",
  amerika: "US", "united states": "US", usa: "US",
  eropa: "EU", europe: "EU",
  dubai: "AE", uae: "AE",
};

export function countryCodeOf(country: string | null | undefined): string {
  const key = (country || "").toLowerCase().trim();
  return COUNTRY_CODES[key] || (country || "XX").substring(0, 2).toUpperCase().replace(/[^A-Z]/g, "X");
}

function wordsOf(name: string | null | undefined): string[] {
  return (name || "").trim().split(/\s+/).filter(Boolean);
}

// 2 huruf: huruf pertama kata pertama + huruf pertama kata kedua.
// Nama satu kata -> 2 huruf pertama kata tersebut ("AZELIA" -> "AZ").
export function initialsOf(profileName: string | null | undefined): string {
  const words = wordsOf(profileName);
  if (words.length === 0) return "XX";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

// 3 huruf dipakai kalau inisial 2 huruf bentrok antar jastiper.
export function longInitialsOf(profileName: string | null | undefined): string {
  const words = wordsOf(profileName);
  if (words.length === 0) return "XXX";
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  if (words.length >= 3) return (words[0][0] + words[1][0] + words[2][0]).toUpperCase();
  return (words[0][0] + words[1][0] + (words[1][1] || words[0][1] || "")).toUpperCase();
}

// Format: [INITIALS][COUNTRY][NOMOR BATCH JASTIPER]-[URUTAN GLOBAL]
export function buildBatchCode(
  initials: string,
  country: string | null | undefined,
  tripIndex: number,
  globalIndex: number,
): string {
  return `${initials}${countryCodeOf(country)}${tripIndex}-${String(globalIndex).padStart(3, "0")}`;
}

export interface BatchCodePlan {
  id: number;
  batchCode: string;
  batchOrder: number;
}

// Nomor urut mengikuti urutan pembuatan batch (id), PANDUAN/01-format-kode-batch.md:
// - tripIndex = urutan batch jastiper ini (reset per jastiper, bukan per negara)
// - globalIndex = urutan seluruh batch (semua jastiper & negara), dipakai bagian 3 digit akhir.
// Urutan global = urutan pembuatan, jadi kodenya monoton dan tidak bergeser
// ketika ada batch baru dengan tanggal berangkat lebih awal.
export async function planBatchCodes(): Promise<BatchCodePlan[]> {
  const batches = await db
    .select({
      id: jastiperBatchesTable.id,
      profileId: jastiperBatchesTable.profileId,
      country: jastiperBatchesTable.country,
    })
    .from(jastiperBatchesTable);
  const profiles = await db.select({ id: jastiperProfilesTable.id, name: jastiperProfilesTable.name }).from(jastiperProfilesTable);
  const nameByProfile = new Map(profiles.map(p => [p.id, p.name]));

  // Inisial bentrok antar jastiper -> pakai 3 huruf.
  const baseInitials = new Map<number, string>();
  const usage = new Map<string, number>();
  for (const p of profiles) {
    const init = initialsOf(p.name);
    baseInitials.set(p.id, init);
    usage.set(init, (usage.get(init) ?? 0) + 1);
  }
  const initialsByProfile = new Map<number, string>();
  for (const p of profiles) {
    const base = baseInitials.get(p.id) ?? "XX";
    initialsByProfile.set(p.id, (usage.get(base) ?? 0) > 1 ? longInitialsOf(p.name) : base);
  }

  const sorted = [...batches].sort((a, b) => a.id - b.id);

  const tripCounters = new Map<number, number>();
  return sorted.map((b, index) => {
    const tripIndex = (tripCounters.get(b.profileId) ?? 0) + 1;
    tripCounters.set(b.profileId, tripIndex);
    return {
      id: b.id,
      batchCode: buildBatchCode(
        initialsByProfile.get(b.profileId) ?? initialsOf(nameByProfile.get(b.profileId)),
        b.country,
        tripIndex,
        index + 1,
      ),
      batchOrder: tripIndex,
    };
  });
}

// Hitung ulang kode seluruh batch lalu simpan yang berubah saja.
export async function renumberBatchCodes(): Promise<Array<{ id: number; from: string | null; to: string }>> {
  const plan = await planBatchCodes();
  const changed: Array<{ id: number; from: string | null; to: string }> = [];

  for (const item of plan) {
    const [before] = await db
      .select({ batchCode: jastiperBatchesTable.batchCode, batchOrder: jastiperBatchesTable.batchOrder })
      .from(jastiperBatchesTable)
      .where(eq(jastiperBatchesTable.id, item.id));
    if (!before) continue;
    if (before.batchCode === item.batchCode && before.batchOrder === item.batchOrder) continue;

    await db
      .update(jastiperBatchesTable)
      .set({ batchCode: item.batchCode, batchOrder: item.batchOrder })
      .where(eq(jastiperBatchesTable.id, item.id));
    changed.push({ id: item.id, from: before.batchCode, to: item.batchCode });
  }

  return changed;
}
