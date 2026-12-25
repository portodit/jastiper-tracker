/**
 * Perhitungan modal per unit: biaya unit + alokasi ongkir luar negeri, ongkir
 * dalam negeri, fee jastiper, pajak, servis, dan dus.
 *
 * Aturan alokasi di sini adalah sumber kebenaran tunggal — dipakai tab
 * "Modal Unit", PDF laporan batch, dan tabel Rekap Unit.
 */

export interface UnitModalLine {
  label: string;
  name: string;
  amount: number;
  paid: number;
}

export interface UnitModal {
  costId: number;
  index: number;
  itemName: string;
  imei: string | null;
  note: string | null;
  ownerName: string;
  unitCost: number;
  unitPaid: number;
  perUnitOngkirCina: number;
  perUnitOngkirIndo: number;
  perUnitFeeJastip: number;
  pajakCost: number;
  servisCost: number;
  dusCost: number;
  totalModal: number;
  terbayar: number;
  sisa: number;
  projectedPrice: number | null;
  profit: number | null;
  currency: string | null;
  originalAmount: number | null;
  exchangeRate: number | null;
  lines: UnitModalLine[];
  breakdown: {
    unit: {
      amount: number;
      paid: number;
      name: string;
      imei: string | null;
      note: string | null;
      currency: string | null;
      originalAmount: number | null;
      exchangeRate: number | null;
    };
    ongkirCina: { amount: number; paid: number };
    ongkirIndo: { amount: number; paid: number };
    feeJastip: { amount: number; paid: number };
    pajak: { name: string; amount: number; paid: number }[];
    servis: { name: string; amount: number; paid: number }[];
    dus: { name: string; amount: number; paid: number }[];
  };
}

export interface UnitModalOptions {
  ownerOf?: (cost: any) => string;
  projectedPriceOf?: (itemName: string, iphoneId?: number | null) => number | null;
}

const num = (value: unknown): number => Number(value || 0);

export function computeUnitModal(costs: any[], options: UnitModalOptions = {}): UnitModal[] {
  const ownerOf = options.ownerOf ?? (() => "");
  const projectedPriceOf = options.projectedPriceOf ?? (() => null);

  const unitCosts = costs.filter((c) => c.category === "unit");
  const unitCount = unitCosts.reduce((s, c) => s + (num(c.quantity) || 1), 0);
  if (unitCount === 0) return [];

  const byCategory = (category: string) => costs.filter((c) => c.category === category);
  const ongkirCinaItems = byCategory("ongkir_cina");
  const ongkirIndoItems = byCategory("ongkir_indo");
  const feeJastipItems = byCategory("fee_jastip");
  const pajakItems = byCategory("pajak");
  const servisItems = byCategory("servis");
  const dusItems = byCategory("dus");

  // "unit" & "ongkir_cina" menyimpan nominal per unit (dikali quantity);
  // kategori lain sudah menyimpan nominal total.
  const totalOngkirCina = ongkirCinaItems.reduce((s, c) => s + num(c.amount) * (num(c.quantity) || 1), 0);
  const totalOngkirIndo = ongkirIndoItems.reduce((s, c) => s + num(c.amount), 0);
  const totalFeeJastip = feeJastipItems.reduce((s, c) => s + num(c.amount), 0);

  const perUnitOngkirCina = totalOngkirCina / unitCount;
  const perUnitOngkirIndo = totalOngkirIndo / unitCount;
  const perUnitFeeJastip = totalFeeJastip / unitCount;

  const paidRatio = (items: any[], total: number) =>
    total > 0 ? items.reduce((s, c) => s + num(c.paidAmount), 0) / total : 0;

  const ongkirCinaPaid = perUnitOngkirCina * paidRatio(ongkirCinaItems, totalOngkirCina);
  const ongkirIndoPaid = perUnitOngkirIndo * paidRatio(ongkirIndoItems, totalOngkirIndo);
  const feeJastipPaid = perUnitFeeJastip * paidRatio(feeJastipItems, totalFeeJastip);

  const seriesOf = (c: any) => c.unitSeries || c.series || c.itemName;
  const unitSeriesMap = new Map<number, string>();
  unitCosts.forEach((c) => unitSeriesMap.set(c.id, seriesOf(c)));

  const unitIndex = new Map<number, number>();
  unitCosts.forEach((c, idx) => unitIndex.set(c.id, idx + 1));

  return unitCosts.map((c) => {
    const costId = c.id;
    const unitCost = num(c.amount) * (num(c.quantity) || 1);
    const unitPaid = num(c.paidAmount);

    const linkedPajak = pajakItems.filter(
      (p) =>
        p.unitId === costId ||
        (Array.isArray(p.unitIds) && p.unitIds.includes(costId)) ||
        (p.unitAmounts && Object.keys(p.unitAmounts).length > 0 && !!p.unitAmounts[String(costId)]),
    );
    const pajakLines = linkedPajak.map((p) => {
      const ids = p.unitIds && p.unitIds.length > 0 ? p.unitIds : p.unitId ? [p.unitId] : [];
      const count = ids.length || 1;
      const hasCustom = p.unitAmounts && Object.keys(p.unitAmounts).length > 0;
      const amount = hasCustom ? num(p.unitAmounts[String(costId)]) : num(p.amount) / count;
      const paid = hasCustom ? num(p.unitAmounts[String(costId)]) : num(p.paidAmount) / count;
      return { name: p.itemName || "Pajak & Bea", amount, paid };
    });

    const linkedServis = servisItems.filter(
      (sv) => sv.unitId === costId || (Array.isArray(sv.unitIds) && sv.unitIds.includes(costId)),
    );
    const servisLines = linkedServis.map((sv) => {
      const ids = sv.unitIds && sv.unitIds.length > 0 ? sv.unitIds : sv.unitId ? [sv.unitId] : [];
      const count = ids.length || 1;
      return { name: sv.itemName || "Servis", amount: num(sv.amount) / count, paid: num(sv.paidAmount) / count };
    });

    const linkedDus = dusItems.filter(
      (d) =>
        (Array.isArray(d.unitIds) && d.unitIds.includes(costId)) ||
        (d.series && (unitSeriesMap.get(costId) || c.itemName) === d.series),
    );
    const dusLines = linkedDus.map((d) => {
      const unitIds = Array.isArray(d.unitIds) && d.unitIds.length > 0 ? d.unitIds : [];
      const count = unitIds.length
        ? unitIds.length
        : d.series
          ? unitCosts.filter((u) => (unitSeriesMap.get(u.id) || u.itemName) === d.series).length || 1
          : 1;
      return { name: d.itemName || "Dus HP", amount: num(d.amount) / count, paid: num(d.paidAmount) / count };
    });

    const pajakCost = pajakLines.reduce((s, l) => s + l.amount, 0);
    const pajakPaid = pajakLines.reduce((s, l) => s + l.paid, 0);
    const servisCost = servisLines.reduce((s, l) => s + l.amount, 0);
    const servisPaid = servisLines.reduce((s, l) => s + l.paid, 0);
    const dusCost = dusLines.reduce((s, l) => s + l.amount, 0);
    const dusPaid = dusLines.reduce((s, l) => s + l.paid, 0);

    const totalModal =
      unitCost + perUnitOngkirCina + perUnitOngkirIndo + perUnitFeeJastip + pajakCost + servisCost + dusCost;
    const terbayar = unitPaid + ongkirCinaPaid + ongkirIndoPaid + feeJastipPaid + pajakPaid + servisPaid + dusPaid;

    const index = unitIndex.get(costId) ?? 0;
    const projectedPrice = projectedPriceOf(c.itemName, c.iphoneId ?? null);

    const lines: UnitModalLine[] = [
      { label: "Biaya Unit", name: `${c.itemName} (#${index})`, amount: unitCost, paid: unitPaid },
    ];
    if (perUnitOngkirCina > 0) {
      lines.push({
        label: "Ongkir Luar Negeri",
        name: ongkirCinaItems.map((o) => o.itemName).filter(Boolean).join(", ") || "Ongkir Luar Negeri",
        amount: perUnitOngkirCina,
        paid: ongkirCinaPaid,
      });
    }
    if (perUnitOngkirIndo > 0) {
      lines.push({
        label: "Ongkir Indonesia",
        name: ongkirIndoItems.map((o) => o.itemName).filter(Boolean).join(", ") || "Ongkir Indo",
        amount: perUnitOngkirIndo,
        paid: ongkirIndoPaid,
      });
    }
    if (perUnitFeeJastip > 0) {
      lines.push({
        label: "Fee Jastiper",
        name: feeJastipItems.map((o) => o.itemName).filter(Boolean).join(", ") || "Fee Jastip",
        amount: perUnitFeeJastip,
        paid: feeJastipPaid,
      });
    }
    pajakLines.forEach((l) => lines.push({ label: "Pajak & Bea", name: l.name, amount: l.amount, paid: l.paid }));
    servisLines.forEach((l) => lines.push({ label: "Servis", name: l.name, amount: l.amount, paid: l.paid }));
    dusLines.forEach((l) => lines.push({ label: "Dus / Kemasan", name: l.name, amount: l.amount, paid: l.paid }));

    return {
      costId,
      index,
      itemName: `${c.itemName} (#${index})`,
      imei: c.unitImei || c.imei || null,
      note: c.note || null,
      ownerName: ownerOf(c),
      unitCost,
      unitPaid,
      perUnitOngkirCina,
      perUnitOngkirIndo,
      perUnitFeeJastip,
      pajakCost,
      servisCost,
      dusCost,
      totalModal,
      terbayar,
      sisa: totalModal - terbayar,
      projectedPrice,
      profit: projectedPrice != null ? projectedPrice - totalModal : null,
      currency: c.currency || null,
      originalAmount: c.originalAmount != null ? Number(c.originalAmount) : null,
      exchangeRate: c.exchangeRate != null ? Number(c.exchangeRate) : null,
      lines,
      breakdown: {
        unit: {
          amount: unitCost,
          paid: unitPaid,
          name: `${c.itemName} (#${index})`,
          imei: c.unitImei || c.imei || null,
          note: c.note || null,
          currency: c.currency || null,
          originalAmount: c.originalAmount != null ? Number(c.originalAmount) : null,
          exchangeRate: c.exchangeRate != null ? Number(c.exchangeRate) : null,
        },
        ongkirCina: { amount: perUnitOngkirCina, paid: ongkirCinaPaid },
        ongkirIndo: { amount: perUnitOngkirIndo, paid: ongkirIndoPaid },
        feeJastip: { amount: perUnitFeeJastip, paid: feeJastipPaid },
        pajak: pajakLines,
        servis: servisLines,
        dus: dusLines,
      },
    };
  });
}
