import { format, parseISO } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

/**
 * Laporan PDF satu batch.
 * Layout disusun sendiri (bukan hasil tangkapan layar) supaya NOMINAL, lengkap,
 * dan typografinya rapi: header, identitas, kartu ringkasan, daftar modal per
 * unit (meniru tab "Modal Unit"), rincian biaya per unit + batch, timeline,
 * dan blok tanda tangan.
 */

const PAGE = { w: 210, h: 297, m: 14 };
const CONTENT_W = PAGE.w - PAGE.m * 2;
const FOOTER_Y = 286;

const INK: [number, number, number] = [15, 23, 42];
const BODY: [number, number, number] = [51, 65, 85];
const LINE: [number, number, number] = [226, 232, 240];
const SOFT: [number, number, number] = [248, 250, 252];
const BRAND: [number, number, number] = [37, 99, 235];
const GREEN: [number, number, number] = [22, 163, 74];
const RED: [number, number, number] = [220, 38, 38];
const AMBER: [number, number, number] = [217, 119, 6];

const CATEGORY_LABELS: Record<string, string> = {
  ongkir_cina: "Ongkir Luar Negeri",
  ongkir_indo: "Ongkir Indonesia",
  fee_jastip: "Fee Jastiper",
  pajak: "Pajak & Bea Cukai",
  servis: "Servis",
  dus: "Dus / Kemasan",
};

const EVENT_LABELS: Record<string, string> = {
  berangkat: "Berangkat ke negara tujuan",
  kepulangan: "Pulang ke Indonesia",
  pulang: "Pulang ke Indonesia",
  transfer_uang: "Transfer uang",
  pembelian_unit: "Pembelian unit",
  pelunasan_biaya: "Pelunasan biaya",
  hp_diterima: "HP diterima",
  pesan_hp: "Pesan HP",
  sampai_indonesia: "Sampai di Indonesia",
  lainnya: "Lainnya",
};

export interface BatchReportPdfOptions {
  batch: any;
  profile: any;
  summary: any;
  costs: any[];
  sales: any[];
  companions: { id: number; name: string }[];
  storeEntries: { kind: string; name: string }[];
  projectedPriceOf: (itemName: string, iphoneId?: number | null) => number | null;
  formatCurrency: (amount: number) => string;
  fileName: string;
}

const normalize = (value: string) => (value || "").replace(/ /g, " ");

interface BreakdownLine {
  label: string;
  name: string;
  amount: number;
  paid: number;
}

interface ModalUnit {
  costId: number;
  itemName: string;
  imei: string | null;
  note: string | null;
  ownerName: string;
  unitCost: number;
  unitPaid: number;
  totalModal: number;
  terbayar: number;
  sisa: number;
  projectedPrice: number | null;
  profit: number | null;
  currency: string | null;
  originalAmount: number | null;
  exchangeRate: number | null;
  lines: BreakdownLine[];
}

/**
 * Menghitung modal per unit dengan pembagian biaya bersama yang sama persis
 * dengan tab "Modal Unit" di aplikasi (ongkir/fee dibagi rata ke semua unit,
 * pajak pakai unitAmounts bila ada, servis & dus dibagi ke unit yang terkait).
 */
function computeModalPerUnit(
  costs: any[],
  ownerOf: (cost: any) => string,
  projectedPriceOf: (itemName: string, iphoneId?: number | null) => number | null,
): ModalUnit[] {
  const unitCosts = costs.filter((c) => c.category === "unit");
  const unitCount = unitCosts.reduce((s, c) => s + (Number(c.quantity) || 1), 0);
  if (unitCount === 0) return [];

  const byCategory = (cat: string) => costs.filter((c) => c.category === cat);
  const ongkirCinaItems = byCategory("ongkir_cina");
  const ongkirIndoItems = byCategory("ongkir_indo");
  const feeJastipItems = byCategory("fee_jastip");
  const pajakItems = byCategory("pajak");
  const servisItems = byCategory("servis");
  const dusItems = byCategory("dus");

  const totalOngkirCina = ongkirCinaItems.reduce((s, c) => s + Number(c.amount || 0) * (Number(c.quantity) || 1), 0);
  const totalOngkirIndo = ongkirIndoItems.reduce((s, c) => s + Number(c.amount || 0), 0);
  const totalFeeJastip = feeJastipItems.reduce((s, c) => s + Number(c.amount || 0), 0);

  const paidRatio = (items: any[], total: number) =>
    total > 0 ? items.reduce((s, c) => s + Number(c.paidAmount || 0), 0) / total : 0;

  const perUnitOngkirCina = totalOngkirCina / unitCount;
  const perUnitOngkirIndo = totalOngkirIndo / unitCount;
  const perUnitFeeJastip = totalFeeJastip / unitCount;

  const ongkirCinaPaid = perUnitOngkirCina * paidRatio(ongkirCinaItems, totalOngkirCina);
  const ongkirIndoPaid = perUnitOngkirIndo * paidRatio(ongkirIndoItems, totalOngkirIndo);
  const feeJastipPaid = perUnitFeeJastip * paidRatio(feeJastipItems, totalFeeJastip);

  const unitIndex = new Map<number, number>();
  unitCosts.forEach((c, idx) => unitIndex.set(c.id, idx + 1));

  const seriesOf = (c: any) => c.unitSeries || c.series || c.itemName;

  return unitCosts.map((c) => {
    const costId = c.id;
    const unitCost = Number(c.amount || 0) * (Number(c.quantity) || 1);
    const unitPaid = Number(c.paidAmount || 0);

    const linkedPajak = pajakItems.filter(
      (p) =>
        p.unitId === costId ||
        (Array.isArray(p.unitIds) && p.unitIds.includes(costId)) ||
        (p.unitAmounts && Object.keys(p.unitAmounts).length > 0 && !!p.unitAmounts[String(costId)]),
    );
    const pajakLines: BreakdownLine[] = linkedPajak.map((p) => {
      const ids = p.unitIds && p.unitIds.length > 0 ? p.unitIds : p.unitId ? [p.unitId] : [];
      const count = ids.length || 1;
      const hasCustom = p.unitAmounts && Object.keys(p.unitAmounts).length > 0;
      const amount = hasCustom ? Number(p.unitAmounts[String(costId)] || 0) : Number(p.amount || 0) / count;
      const paid = hasCustom ? Number(p.unitAmounts[String(costId)] || 0) : Number(p.paidAmount || 0) / count;
      return { label: "Pajak & Bea", name: p.itemName || "Pajak & Bea", amount, paid };
    });

    const linkedServis = servisItems.filter(
      (sv) => sv.unitId === costId || (Array.isArray(sv.unitIds) && sv.unitIds.includes(costId)),
    );
    const servisLines: BreakdownLine[] = linkedServis.map((sv) => {
      const ids = sv.unitIds && sv.unitIds.length > 0 ? sv.unitIds : sv.unitId ? [sv.unitId] : [];
      const count = ids.length || 1;
      return {
        label: "Servis",
        name: sv.itemName || "Servis",
        amount: Number(sv.amount || 0) / count,
        paid: Number(sv.paidAmount || 0) / count,
      };
    });

    const linkedDus = dusItems.filter(
      (d) =>
        (Array.isArray(d.unitIds) && d.unitIds.includes(costId)) ||
        (d.series && unitCosts.some((u) => seriesOf(u) === d.series)),
    );
    const dusLines: BreakdownLine[] = linkedDus.map((d) => {
      const ids = d.unitIds && d.unitIds.length > 0 ? d.unitIds : [costId];
      const count = ids.length;
      return {
        label: "Dus / Kemasan",
        name: d.itemName || "Dus HP",
        amount: Number(d.amount || 0) / count,
        paid: Number(d.paidAmount || 0) / count,
      };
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

    const lines: BreakdownLine[] = [
      {
        label: "Biaya Unit",
        name: `${c.itemName} (#${unitIndex.get(c.id)})`,
        amount: unitCost,
        paid: unitPaid,
      },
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
    lines.push(...pajakLines, ...servisLines, ...dusLines);

    const projectedPrice = projectedPriceOf(c.itemName, c.iphoneId ?? null);

    return {
      costId,
      itemName: `${c.itemName} (#${unitIndex.get(c.id)})`,
      imei: c.unitImei || c.imei || null,
      note: (c as any).note || null,
      ownerName: ownerOf(c),
      unitCost,
      unitPaid,
      totalModal,
      terbayar,
      sisa: totalModal - terbayar,
      projectedPrice,
      profit: projectedPrice != null ? projectedPrice - totalModal : null,
      currency: c.currency || null,
      originalAmount: c.originalAmount != null ? Number(c.originalAmount) : null,
      exchangeRate: c.exchangeRate != null ? Number(c.exchangeRate) : null,
      lines,
    };
  });
}

export function downloadBatchReportPdf(options: BatchReportPdfOptions) {
  const { batch, profile, summary, costs, companions, storeEntries, projectedPriceOf } = options;
  const doc = new jsPDF({ unit: "mm", format: "a4" });

  const money = (amount: number) => normalize(options.formatCurrency(Number(amount) || 0));
  const num = (amount: number) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Number(amount) || 0);
  const plain = (value: string) => normalize(String(value ?? "")).replace(/[^\x20-\x7E]/g, "").trim();

  const ownerName = (companionId: number | null | undefined) =>
    companions.find((c) => c.id === companionId)?.name || profile.name;

  let y = 0;

  // Posisi bawah tabel terakhir (autoTable baru selesai men-set finalY setelah render)
  const tableFinalY = (fallback: number) => {
    const last = (doc as any).lastAutoTable;
    return typeof last?.finalY === "number" ? last.finalY : fallback;
  };

  const drawPageHeader = () => {
    doc.setFillColor(...BRAND);
    doc.rect(0, 0, PAGE.w, 4, "F");

    doc.setTextColor(...BRAND);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text("TRACKER JASTIPER", PAGE.m, 13, { charSpace: 1.4 });

    doc.setTextColor(...INK);
    doc.setFontSize(18);
    doc.text("Laporan Pengadaan Unit", PAGE.m, 22);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...BODY);
    const sub = [profile.name, batch.batchName].filter(Boolean).join("  ·  ");
    doc.text(sub, PAGE.m, 28.5);

    const status = plain((batch.status || "").toUpperCase());
    const pillW = Math.max(26, doc.getTextWidth(status) * 0.19 + 12);
    doc.setFillColor(...(status === "SELESAI" ? GREEN : BRAND));
    doc.roundedRect(PAGE.w - PAGE.m - pillW, 14, pillW, 8, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text(status, PAGE.w - PAGE.m - pillW / 2, 19.4, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setTextColor(...INK);
    doc.setFontSize(8.5);
    doc.text(plain(batch.batchCode || ""), PAGE.w - PAGE.m, 28, { align: "right" });

    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.4);
    doc.line(PAGE.m, 33, PAGE.w - PAGE.m, 33);

    y = 40;
  };

  const drawContinuationHeader = () => {
    doc.setFillColor(...BRAND);
    doc.rect(0, 0, PAGE.w, 4, "F");
    doc.setTextColor(...BODY);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text("TRACKER JASTIPER  ·  LAPORAN PENGADAAN UNIT", PAGE.m, 13, { charSpace: 1.2 });
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...INK);
    doc.setFontSize(8);
    doc.text(plain(batch.batchCode || ""), PAGE.w - PAGE.m, 13, { align: "right" });
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.4);
    doc.line(PAGE.m, 17, PAGE.w - PAGE.m, 17);
    y = 24;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > FOOTER_Y - 6) {
      doc.addPage();
      drawContinuationHeader();
    }
  };

  const sectionTitle = (title: string, subtitle?: string) => {
    ensureSpace(16);
    doc.setTextColor(...INK);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text(title, PAGE.m, y);
    if (subtitle) {
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...BODY);
      doc.setFontSize(8);
      doc.text(subtitle, PAGE.m, y + 4.6);
    }
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.3);
    doc.line(PAGE.m, y + (subtitle ? 7.5 : 3.5), PAGE.w - PAGE.m, y + (subtitle ? 7.5 : 3.5));
    y += (subtitle ? 12.5 : 8.5);
  };

  drawPageHeader();

  // ---------- IDENTITAS BATCH ----------
  const fmtDate = (value?: string | null) => {
    if (!value) return "-";
    try {
      return format(parseISO(value), "dd MMM yyyy", { locale: localeId });
    } catch {
      return String(value);
    }
  };

  const unitCount = summary.totalUnits ?? 0;
  const contact = [profile.whatsapp, profile.instagram ? "@" + profile.instagram : ""]
    .filter(Boolean)
    .join("  ·  ") || "-";
  const metode = [batch.procurementMethod, storeEntries.map((s) => s.name).join(", ")]
    .filter(Boolean)
    .join("  ·  ") || "-";
  const tujuan = [batch.country, batch.city].filter(Boolean).join(" · ") || "-";
  const kawan = companions.map((c) => c.name).join(", ") || "-";

  const infoCells: Array<[string, string, string, string]> = [
    ["Jastiper", profile.name || "-", "Periode", `${fmtDate(batch.departureDate)} - ${fmtDate(batch.returnDate)}`],
    ["Kode Batch", batch.batchCode || "-", "Tujuan", tujuan],
    ["Kontak", contact, "Metode Pengadaan", metode],
    ["Kapasitas / Aktual", `${batch.totalUnit} unit / ${unitCount} unit`, "Kawan Jastiper", kawan],
  ];

  const colX = [PAGE.m, PAGE.m + CONTENT_W / 2 + 4];
  const colW = [CONTENT_W / 2 - 6, CONTENT_W / 2 - 6];
  infoCells.forEach((row, idx) => {
    const ry = y + idx * 10.5;
    [row[0], row[1]].forEach((_, half) => {
      const label = half === 0 ? row[0] : row[2];
      const value = half === 0 ? row[1] : row[3];
      doc.setTextColor(...INK);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.text(plain(label).toUpperCase(), colX[half], ry, { charSpace: 0.6 });
      doc.setTextColor(...INK);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text(plain(value), colX[half], ry + 4.4, { maxWidth: colW[half] });
    });
  });
  y += infoCells.length * 10.5 + 4;

  // ---------- RINGKASAN KEUANGAN ----------
  const profit = Number(summary.totalProfit || 0);
  const shortage = Number(summary.totalKekurangan || 0);
  const kpis: Array<{ label: string; value: string; color: [number, number, number] }> = [
    { label: "Total Modal", value: money(summary.totalModal), color: INK },
    { label: "Sudah Terbayar", value: money(summary.totalModalLunas), color: GREEN },
    { label: "Sisa / DP", value: money(shortage), color: shortage > 0 ? AMBER : GREEN },
    {
      label: summary.profitIsProjected ? "Estimasi Profit" : "Profit Realisasi",
      value: money(profit),
      color: profit >= 0 ? GREEN : RED,
    },
  ];

  const gap = 4;
  const cardW = (CONTENT_W - gap * 3) / 4;
  kpis.forEach((kpi, idx) => {
    const x = PAGE.m + idx * (cardW + gap);
    doc.setFillColor(...SOFT);
    doc.rect(x, y, cardW, 19, "F");
    doc.setFillColor(...kpi.color);
    doc.rect(x, y, cardW, 1.4, "F");
    doc.setTextColor(...INK);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.8);
    doc.text(plain(kpi.label).toUpperCase(), x + 3, y + 7, { charSpace: 0.5 });
    doc.setTextColor(...kpi.color);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(kpi.value, x + 3, y + 14.5);
  });
  y += 19 + 8;

  // ---------- MODAL UNIT (meniru tab "Modal Unit" di aplikasi) ----------
  const modalUnits = computeModalPerUnit(costs, (c) => ownerName(c.companionId), projectedPriceOf);

  const ownerGroups: Array<{ owner: string; units: ModalUnit[] }> = [];
  for (const u of modalUnits) {
    const found = ownerGroups.find((g) => g.owner === u.ownerName);
    if (found) found.units.push(u);
    else ownerGroups.push({ owner: u.ownerName, units: [u] });
  }
  const multiOwner = ownerGroups.length > 1;

  sectionTitle(
    "Modal Unit",
    `${modalUnits.length} unit${summary.totalSold ? `  ·  ${summary.totalSold} unit terjual` : ""}`,
  );

  const unitBody: any[] = [];
  ownerGroups.forEach((group) => {
    if (multiOwner) {
      unitBody.push([
        {
          content: `PEMILIK: ${plain(group.owner)}  ·  ${group.units.length} UNIT`,
          colSpan: 5,
          styles: {
            fillColor: SOFT,
            textColor: INK,
            fontSize: 8,
            fontStyle: "bold",
            cellPadding: { top: 1.4, bottom: 1.4, left: 2, right: 2 },
          },
        },
      ]);
    }

    group.units.forEach((u) => {
      const unitCell = {
        content: [
          u.imei ? `${plain(u.itemName)}\nIMEI: ${plain(u.imei)}` : plain(u.itemName),
          u.note ? `Catatan: ${plain(u.note)}` : null,
        ]
          .filter(Boolean)
          .join("\n"),
        styles: {
          fontSize: 8.5,
          textColor: INK,
          fontStyle: "bold" as const,
          cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 },
        },
      };
      const profitCell = {
        content:
          u.profit != null
            ? `${money(u.profit)}\njual ${money(u.projectedPrice ?? 0)}`
            : "-",
        styles: {
          fontSize: 8.5,
          fontStyle: "bold" as const,
          textColor: u.profit == null ? BODY : u.profit >= 0 ? GREEN : RED,
          halign: "right" as const,
          cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 },
        },
      };
      unitBody.push([
        unitCell,
        { content: money(u.totalModal), styles: { fontSize: 8.5, fontStyle: "bold", textColor: INK, halign: "right", cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 } } },
        { content: money(u.terbayar), styles: { fontSize: 8.5, textColor: GREEN, halign: "right", cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 } } },
        { content: money(u.sisa), styles: { fontSize: 8.5, textColor: u.sisa > 0 ? RED : GREEN, halign: "right", cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 } } },
        profitCell,
      ]);
    });

    if (multiOwner) {
      const sum = (fn: (u: ModalUnit) => number) => group.units.reduce((s, u) => s + fn(u), 0);
      unitBody.push([
        { content: `Subtotal ${plain(group.owner)} (${group.units.length} Unit)`, colSpan: 1, styles: { fillColor: SOFT, fontSize: 8, fontStyle: "bold", textColor: INK, cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 } } },
        { content: money(sum((u) => u.totalModal)), styles: { fillColor: SOFT, fontSize: 8.5, fontStyle: "bold", textColor: INK, halign: "right", cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 } } },
        { content: money(sum((u) => u.terbayar)), styles: { fillColor: SOFT, fontSize: 8.5, fontStyle: "bold", textColor: GREEN, halign: "right", cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 } } },
        { content: money(sum((u) => u.sisa)), styles: { fillColor: SOFT, fontSize: 8.5, fontStyle: "bold", textColor: sum((u) => u.sisa) > 0 ? RED : GREEN, halign: "right", cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 } } },
        { content: money(sum((u) => u.profit ?? 0)), styles: { fillColor: SOFT, fontSize: 8.5, fontStyle: "bold", textColor: sum((u) => u.profit ?? 0) >= 0 ? GREEN : RED, halign: "right", cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 } } },
      ]);
    }
  });

  const totalModalAll = modalUnits.reduce((s, u) => s + u.totalModal, 0);
  const totalPaidAll = modalUnits.reduce((s, u) => s + u.terbayar, 0);
  const totalSisaAll = modalUnits.reduce((s, u) => s + u.sisa, 0);
  const totalProfitAll = modalUnits.reduce((s, u) => s + (u.profit ?? 0), 0);
  unitBody.push([
    { content: `${multiOwner ? "Total Keseluruhan" : "Total"} (${modalUnits.length} Unit)`, styles: { fillColor: [219, 234, 254], fontSize: 8.5, fontStyle: "bold", textColor: INK, cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 } } },
    { content: money(totalModalAll), styles: { fillColor: [219, 234, 254], fontSize: 8.5, fontStyle: "bold", textColor: INK, halign: "right", cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 } } },
    { content: money(totalPaidAll), styles: { fillColor: [219, 234, 254], fontSize: 8.5, fontStyle: "bold", textColor: GREEN, halign: "right", cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 } } },
    { content: money(totalSisaAll), styles: { fillColor: [219, 234, 254], fontSize: 8.5, fontStyle: "bold", textColor: totalSisaAll > 0 ? RED : GREEN, halign: "right", cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 } } },
    { content: money(totalProfitAll), styles: { fillColor: [219, 234, 254], fontSize: 8.5, fontStyle: "bold", textColor: totalProfitAll >= 0 ? GREEN : RED, halign: "right", cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 } } },
  ]);

  autoTable(doc, {
    startY: y,
    head: [["UNIT", "TOTAL MODAL", "TERBAYAR", "SISA", "PROYEKSI KEUNTUNGAN"]],
    body: unitBody,
    theme: "plain",
    margin: { left: PAGE.m, right: PAGE.m },
    headStyles: { fillColor: INK, textColor: 255, fontSize: 7.5, fontStyle: "bold", halign: "left", cellPadding: { top: 2, bottom: 2, left: 2, right: 2 } },
    styles: { fontSize: 8.5, textColor: BODY, overflow: "linebreak" },
    columnStyles: {
      0: { cellWidth: 62 },
      1: { cellWidth: 32, halign: "right" },
      2: { cellWidth: 30, halign: "right" },
      3: { cellWidth: 26, halign: "right" },
      4: { cellWidth: 32, halign: "right" },
    },
  });

  y = tableFinalY(y) + 6;

  // Catatan kecil biar angka unit vs batch tidak membingungkan
  doc.setTextColor(...BODY);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7.5);
  doc.text(
    "Total modal per unit sudah termasuk alokasi ongkir, pajak, fee jastiper, dus, dan servis. Harga jual memakai harga proyeksi.",
    PAGE.m,
    y,
  );
  y += 10;

  // ---------- RINCIAN BIAYA PER UNIT ----------
  if (modalUnits.length > 0) {
    sectionTitle("Rincian Biaya per Unit", "Rincian modal tiap unit beserta status pembayaran");

    const perUnitBody: any[] = [];
    modalUnits.forEach((u) => {
      perUnitBody.push([
        {
          content: `${plain(u.itemName)}${u.imei ? `  ·  IMEI ${plain(u.imei)}` : ""}  ·  ${plain(u.ownerName)}`,
          colSpan: 5,
          styles: {
            fillColor: SOFT,
            textColor: INK,
            fontSize: 8,
            fontStyle: "bold",
            cellPadding: { top: 1.4, bottom: 1.4, left: 2, right: 2 },
          },
        },
      ]);
      u.lines.forEach((line) => {
        const detail =
          line.label === "Biaya Unit" && u.currency && u.currency !== "IDR"
            ? `${plain(line.name)}\n${plain(u.currency)} ${num(u.originalAmount ?? 0)} @ kurs ${num(u.exchangeRate ?? 0)}`
            : plain(line.name);
        const sisa = line.amount - line.paid;
        perUnitBody.push([
          { content: plain(line.label), styles: { fontSize: 8.5, textColor: BODY } },
          { content: detail, styles: { fontSize: 8.5, textColor: INK } },
          { content: money(line.amount), styles: { fontSize: 8.5, textColor: INK, halign: "right" } },
          { content: money(line.paid), styles: { fontSize: 8.5, textColor: GREEN, halign: "right" } },
          { content: sisa > 0 ? `Sisa ${money(sisa)}` : "Lunas", styles: { fontSize: 8, textColor: sisa > 0 ? AMBER : GREEN, halign: "right" } },
        ]);
      });
    });

    autoTable(doc, {
      startY: y,
      head: [["BIAYA", "RINCIAN", "NOMINAL", "TERBAYAR", "SISA"]],
      body: perUnitBody,
      theme: "plain",
      margin: { left: PAGE.m, right: PAGE.m },
      headStyles: { fillColor: INK, textColor: 255, fontSize: 7.5, fontStyle: "bold", cellPadding: { top: 2, bottom: 2, left: 2, right: 2 } },
      styles: { fontSize: 8.5, textColor: BODY, overflow: "linebreak", cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 } },
      columnStyles: {
        0: { cellWidth: 32 },
        1: { cellWidth: 66 },
        2: { cellWidth: 28 },
        3: { cellWidth: 28 },
        4: { cellWidth: 28 },
      },
    });

    y = tableFinalY(y) + 8;
  }

  // ---------- RINCIAN BIAYA (level batch) ----------
  const otherCosts = costs.filter((c) => c.category !== "unit");
  if (otherCosts.length > 0) {
    sectionTitle("Rincian Biaya Batch", "Ongkir, pajak, fee jastiper, dus, dan servis (total batch)");

    const otherBody: any[] = otherCosts.map((c) => {
      const total = c.category === "ongkir_cina" ? Number(c.amount || 0) * (Number(c.quantity) || 1) : Number(c.amount || 0);
      const paid = Number(c.paidAmount || 0);
      const notes = [c.storeSource, c.country].filter(Boolean).join("  ·  ");
      return [
        { content: plain(CATEGORY_LABELS[c.category] || c.category), styles: { fontSize: 8.5, textColor: BODY } },
        { content: plain(c.itemName) + (notes ? `\n${plain(notes)}` : ""), styles: { fontSize: 8.5, textColor: INK } },
        { content: money(total), styles: { fontSize: 8.5, textColor: INK, halign: "right" } },
        { content: money(paid), styles: { fontSize: 8.5, textColor: GREEN, halign: "right" } },
        { content: money(total - paid), styles: { fontSize: 8.5, textColor: total - paid > 0 ? AMBER : GREEN, halign: "right" } },
      ];
    });

    const otherTotal = otherCosts.reduce((s, c) => s + (c.category === "ongkir_cina" ? Number(c.amount || 0) * (Number(c.quantity) || 1) : Number(c.amount || 0)), 0);
    const otherPaid = otherCosts.reduce((s, c) => s + Number(c.paidAmount || 0), 0);

    otherBody.push([
      { content: "Total Biaya Lain", colSpan: 2, styles: { fillColor: SOFT, fontSize: 8, fontStyle: "bold", textColor: INK } },
      { content: money(otherTotal), styles: { fillColor: SOFT, fontSize: 8.5, fontStyle: "bold", textColor: INK, halign: "right" } },
      { content: money(otherPaid), styles: { fillColor: SOFT, fontSize: 8.5, fontStyle: "bold", textColor: GREEN, halign: "right" } },
      { content: money(otherTotal - otherPaid), styles: { fillColor: SOFT, fontSize: 8.5, fontStyle: "bold", textColor: otherTotal - otherPaid > 0 ? AMBER : GREEN, halign: "right" } },
    ]);

    autoTable(doc, {
      startY: y,
      head: [["KATEGORI", "RINCIAN", "NOMINAL", "TERBAYAR", "SISA"]],
      body: otherBody,
      theme: "plain",
      margin: { left: PAGE.m, right: PAGE.m },
      headStyles: { fillColor: INK, textColor: 255, fontSize: 7.5, fontStyle: "bold", cellPadding: { top: 2, bottom: 2, left: 2, right: 2 } },
      styles: { fontSize: 8.5, textColor: BODY, overflow: "linebreak", cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 } },
      columnStyles: {
        0: { cellWidth: 32 },
        1: { cellWidth: 66 },
        2: { cellWidth: 28 },
        3: { cellWidth: 28 },
        4: { cellWidth: 28 },
      },
    });

    y = tableFinalY(y) + 8;
  }

  // ---------- TIMELINE ----------
  const events = [...(batch.optionalEvents || [])]
    .map((ev: any) => ({ ...ev, type: String(ev.type || "").toLowerCase() }))
    .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());

  if (events.length > 0) {
    sectionTitle("Riwayat Aktivitas");

    const eventBody = events.map((ev: any) => {
      const batchDone = batch.status === "selesai" || batch.status === "sampai";
      const done =
        ev.isCompleted === true ||
        (batchDone && (ev.type === "berangkat" || ev.type === "kepulangan" || ev.type === "pulang"));
      return [
        { content: plain(EVENT_LABELS[ev.type] || ev.type), styles: { fontSize: 8.5, textColor: INK } },
        { content: fmtDate(ev.date), styles: { fontSize: 8.5, textColor: BODY } },
        {
          content: done ? "Selesai" : "Belum dijalankan",
          styles: { fontSize: 8.5, textColor: done ? GREEN : BODY },
        },
      ];
    });

    autoTable(doc, {
      startY: y,
      head: [["AKTIVITAS", "TANGGAL", "STATUS"]],
      body: eventBody,
      theme: "plain",
      margin: { left: PAGE.m, right: PAGE.m },
      headStyles: { fillColor: INK, textColor: 255, fontSize: 7.5, fontStyle: "bold", cellPadding: { top: 2, bottom: 2, left: 2, right: 2 } },
      styles: { fontSize: 8.5, textColor: BODY, cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 } },
      columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 44 }, 2: { cellWidth: 58 } },
    });

    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // ---------- TANDA TANGAN ----------
  ensureSpace(36);
  const printedAt = format(new Date(), "dd MMMM yyyy, HH:mm", { locale: localeId });
  const boxW = (CONTENT_W - 16) / 2;
  // Blok tanda tangan menempel di bagian bawah halaman terakhir
  const sigY = Math.max(y, FOOTER_Y - 36);

  doc.setTextColor(...BODY);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7.5);
  doc.text(`Dicetak pada ${printedAt}`, PAGE.w - PAGE.m, sigY - 4, { align: "right" });

  [0, 1].forEach((i) => {
    const x = PAGE.m + i * (boxW + 16);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.4);
    doc.line(x, sigY + 16, x + boxW, sigY + 16);
    doc.setTextColor(...INK);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text(i === 0 ? plain(profile.name || "Jastiper") : "Admin Tracker Jastiper", x, sigY + 21);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...BODY);
    doc.setFontSize(7.5);
    doc.text(i === 0 ? "Jastiper" : "Pemilik Laptop / Admin", x, sigY + 25);
  });

  // ---------- FOOTER SEMUA HALAMAN ----------
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.3);
    doc.line(PAGE.m, FOOTER_Y, PAGE.w - PAGE.m, FOOTER_Y);
    doc.setTextColor(...BODY);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text(`${plain(batch.batchCode || "")}  ·  ${plain(profile.name || "")}`, PAGE.m, FOOTER_Y + 5);
    doc.text(`Halaman ${page} dari ${pages}`, PAGE.w - PAGE.m, FOOTER_Y + 5, { align: "right" });
  }

  doc.save(options.fileName);
}
