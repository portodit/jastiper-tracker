/**
 * Hitung pax = jumlah orang yang membawa unit di sebuah batch.
 *
 * Sumber:
 *  - pemilik unit (jastiper pemilik batch kalau companion_id kosong, selain itu owning companion)
 *  - companion yang ikut batch
 *  - kapasitas bawa: biasanya 1 pax membawa 2 unit, jadi ceil(unit/2)
 *
 * Dipakai bersama oleh /api/batches dan /api/jastiper-profiles/summary supaya
 * angka pax di daftar batch dan di ringkasan jastiper tidak berbeda.
 */
export function computeBatchPax(input: {
  totalUnit?: number | null;
  unitItems: { companionId?: number | null; quantity?: number | null }[];
  companionIds: (number | null | undefined)[];
}): number {
  const paxOwners = new Set<number>();
  for (const unit of input.unitItems) {
    paxOwners.add(Number(unit.companionId ?? 0));
  }
  for (const companionId of input.companionIds) {
    if (companionId == null) continue;
    paxOwners.add(Number(companionId));
  }

  const totalUnits = input.unitItems.reduce((s, u) => s + Number(u.quantity || 1), 0);
  const unitCapacity = Math.max(Number(input.totalUnit || 0), totalUnits);
  const paxByCapacity = unitCapacity > 0 ? Math.ceil(unitCapacity / 2) : 0;

  return Math.max(1, paxOwners.size, paxByCapacity);
}
