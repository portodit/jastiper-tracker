/**
 * Dokumen invoice A4 (tampilan) dan PDF-nya.
 *
 * Layout mengikuti acuan "Template Invoice IVALORA": kop di kiri, judul
 * INVOICE di kanan, blok pelanggan & meta invoice, tabel item (IMEI ikut
 * tampil), blok total di kanan, info pembayaran, catatan, lalu footer.
 */

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

// ─── Format ───────────────────────────────────────────────────────────────────

export function formatRupiah(amount: number): string {
  return "Rp " + new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Number(amount) || 0);
}

function formatTanggal(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
}

const CHANNEL_LABEL: Record<string, string> = {
  pos: "Offline Store via POS",
  website: "Website / Online",
  marketplace: "Marketplace",
};

const PAYMENT_LABEL: Record<string, string> = {
  transfer_bca: "Transfer BCA",
  transfer_mandiri: "Transfer Mandiri",
  transfer_bri: "Transfer BRI",
  cash: "Tunai",
  qris: "QRIS",
  cicilan: "Cicilan",
};

function paymentLabel(method?: string | null): string {
  if (!method) return "-";
  return PAYMENT_LABEL[method] ?? method.replace(/_/g, " ");
}

export interface InvoiceItemView {
  itemName: string;
  imei?: string | null;
  color?: string | null;
  storage?: string | null;
  quantity: number;
  unitPrice: number;
  isAccessory?: boolean;
}

export interface InvoiceView {
  invoiceNumber: string;
  invoiceDate?: string | null;
  createdAt?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  customerAddress?: string | null;
  subtotal: number;
  discountAmount: number;
  shippingCost: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  paymentMethod?: string | null;
  paymentReference?: string | null;
  paymentStatus?: string | null;
  channel?: string | null;
  notes?: string | null;
  batchCode?: string | null;
  items: InvoiceItemView[];
}

// ─── Dokumen A4 (tampilan di layar) ───────────────────────────────────────────

export function InvoiceDocumentA4({ invoice }: { invoice: InvoiceView }) {
  const items = invoice.items ?? [];
  const statusLabel = invoice.paymentStatus === "piutang" ? "PIUTANG" : "LUNAS";

  return (
    <div className="bg-white text-slate-900 w-full max-w-[794px] mx-auto shadow-sm print:shadow-none">
      <div className="px-10 py-9">
        {/* Kop + judul */}
        <div className="flex items-start justify-between gap-6">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 8l9-5 9 5v8l-9 5-9-5V8z" />
                  <path d="M12 3v18" />
                </svg>
              </span>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-blue-600">
                  Tracker Jastiper
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                  Penjualan Unit iPhone
                </p>
              </div>
            </div>
          </div>
          <div className="text-right">
            <p className="text-3xl font-black uppercase tracking-tight leading-none text-slate-950">
              Invoice
            </p>
            <p className="mt-1.5 text-sm font-bold tabular-nums text-slate-800">
              {invoice.invoiceNumber}
            </p>
            <p className="text-[11px] font-semibold text-gray-500">
              {formatTanggal(invoice.invoiceDate || invoice.createdAt)}
            </p>
            <span
              className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                invoice.paymentStatus === "piutang"
                  ? "bg-amber-100 text-amber-700"
                  : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {statusLabel}
            </span>
          </div>
        </div>

        <div className="mt-7 border-t border-slate-200" />

        {/* Pelanggan & meta */}
        <div className="mt-6 grid grid-cols-2 gap-8">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-500">
              Pelanggan
            </p>
            <p className="mt-1.5 text-sm font-bold text-slate-950">{invoice.customerName}</p>
            {invoice.customerPhone && (
              <p className="text-xs text-gray-600">{invoice.customerPhone}</p>
            )}
            {invoice.customerEmail && (
              <p className="text-xs text-gray-600">{invoice.customerEmail}</p>
            )}
            {invoice.customerAddress && (
              <p className="mt-1 text-xs leading-relaxed text-gray-600">{invoice.customerAddress}</p>
            )}
          </div>
          <div className="text-right">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-500">
              Detail Invoice
            </p>
            <dl className="mt-1.5 space-y-1 text-xs">
              <div className="flex justify-end gap-3">
                <dt className="text-gray-500">No. Invoice</dt>
                <dd className="w-40 font-bold tabular-nums text-slate-900">{invoice.invoiceNumber}</dd>
              </div>
              <div className="flex justify-end gap-3">
                <dt className="text-gray-500">Tanggal</dt>
                <dd className="w-40 font-semibold text-slate-900">
                  {formatTanggal(invoice.invoiceDate || invoice.createdAt)}
                </dd>
              </div>
              <div className="flex justify-end gap-3">
                <dt className="text-gray-500">Channel</dt>
                <dd className="w-40 font-semibold text-slate-900">
                  {CHANNEL_LABEL[invoice.channel ?? ""] ?? invoice.channel ?? "-"}
                </dd>
              </div>
              {invoice.batchCode && (
                <div className="flex justify-end gap-3">
                  <dt className="text-gray-500">Batch</dt>
                  <dd className="w-40 font-semibold text-slate-900">{invoice.batchCode}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>

        {/* Item */}
        <table className="mt-7 w-full text-xs">
          <thead>
            <tr className="border-y border-slate-800 bg-slate-100">
              <th className="px-2 py-2 text-left text-[10px] font-extrabold uppercase tracking-wider">
                No
              </th>
              <th className="px-2 py-2 text-left text-[10px] font-extrabold uppercase tracking-wider">
                Item
              </th>
              <th className="px-2 py-2 text-left text-[10px] font-extrabold uppercase tracking-wider">
                IMEI
              </th>
              <th className="px-2 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider">
                Qty
              </th>
              <th className="px-2 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider">
                Harga
              </th>
              <th className="px-2 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider">
                Jumlah
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={idx} className="border-b border-slate-200 align-top">
                <td className="px-2 py-2 text-gray-500">{idx + 1}</td>
                <td className="px-2 py-2">
                  <p className="font-bold text-slate-900">{item.itemName}</p>
                  {item.color && <p className="text-[10px] text-gray-500">{item.color}</p>}
                </td>
                <td className="px-2 py-2 font-mono text-[11px] text-gray-700">
                  {item.imei || "-"}
                </td>
                <td className="px-2 py-2 text-right tabular-nums">{item.quantity}</td>
                <td className="px-2 py-2 text-right tabular-nums">{formatRupiah(item.unitPrice)}</td>
                <td className="px-2 py-2 text-right font-bold tabular-nums text-slate-900">
                  {formatRupiah(item.unitPrice * item.quantity)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Total */}
        <div className="mt-5 flex justify-end">
          <dl className="w-64 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-gray-500">Subtotal</dt>
              <dd className="font-semibold tabular-nums">{formatRupiah(invoice.subtotal)}</dd>
            </div>
            {invoice.discountAmount > 0 && (
              <div className="flex justify-between">
                <dt className="text-gray-500">Diskon</dt>
                <dd className="font-semibold tabular-nums text-red-600">
                  - {formatRupiah(invoice.discountAmount)}
                </dd>
              </div>
            )}
            {invoice.shippingCost > 0 && (
              <div className="flex justify-between">
                <dt className="text-gray-500">Ongkos Kirim</dt>
                <dd className="font-semibold tabular-nums">{formatRupiah(invoice.shippingCost)}</dd>
              </div>
            )}
            <div className="flex justify-between border-t-2 border-slate-900 pt-2">
              <dt className="text-sm font-extrabold uppercase tracking-wider">Total</dt>
              <dd className="text-sm font-black tabular-nums">{formatRupiah(invoice.total)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Dibayar</dt>
              <dd className="font-semibold tabular-nums text-emerald-700">
                {formatRupiah(invoice.amountPaid)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="font-bold text-slate-900">Sisa</dt>
              <dd
                className={`font-bold tabular-nums ${
                  invoice.balanceDue > 0 ? "text-red-600" : "text-gray-500"
                }`}
              >
                {formatRupiah(invoice.balanceDue)}
              </dd>
            </div>
          </dl>
        </div>

        {/* Pembayaran & catatan */}
        <div className="mt-7 grid grid-cols-2 gap-8">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-500">
              Pembayaran
            </p>
            <p className="mt-1.5 text-xs font-bold capitalize text-slate-900">
              {paymentLabel(invoice.paymentMethod)}
            </p>
            {invoice.paymentReference && (
              <p className="font-mono text-[11px] text-gray-600">{invoice.paymentReference}</p>
            )}
          </div>
          {invoice.notes && (
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-500">
                Catatan
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{invoice.notes}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-10 border-t border-slate-200 pt-4">
          <div className="flex items-end justify-between">
            <p className="text-[11px] font-semibold text-gray-500">
              Terima kasih atas kepercayaan Anda.
            </p>
            <div className="text-center">
              <p className="text-[10px] font-semibold text-gray-500">Hormat kami,</p>
              <div className="mt-10 w-40 border-b border-slate-400" />
              <p className="mt-1 text-[10px] font-bold text-slate-800">Tracker Jastiper</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── PDF ──────────────────────────────────────────────────────────────────────

const PAGE = { w: 210, h: 297, m: 14 };

const INK: [number, number, number] = [15, 23, 42];
const BODY: [number, number, number] = [51, 65, 85];
const LINE: [number, number, number] = [226, 232, 240];
const BRAND: [number, number, number] = [37, 99, 235];
const GREEN: [number, number, number] = [22, 163, 74];
const RED: [number, number, number] = [220, 38, 38];
const AMBER: [number, number, number] = [217, 119, 6];

const plain = (value: unknown) =>
  String(value ?? "")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();

export function downloadInvoicePdf(invoice: InvoiceView, fileName?: string) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const money = (amount: number) => formatRupiah(Number(amount) || 0);
  const items = invoice.items ?? [];

  // Kop
  doc.setFillColor(...BRAND);
  doc.rect(0, 0, PAGE.w, 4, "F");

  doc.setTextColor(...BRAND);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("TRACKER JASTIPER", PAGE.m, 14, { charSpace: 1.4 });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...BODY);
  doc.text("Penjualan Unit iPhone", PAGE.m, 19);

  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("INVOICE", PAGE.w - PAGE.m, 16, { align: "right" });

  doc.setFontSize(9);
  doc.text(plain(invoice.invoiceNumber), PAGE.w - PAGE.m, 21.5, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...BODY);
  doc.text(formatTanggal(invoice.invoiceDate || invoice.createdAt), PAGE.w - PAGE.m, 26, {
    align: "right",
  });

  const status = invoice.paymentStatus === "piutang" ? "PIUTANG" : "LUNAS";
  const pillW = Math.max(24, doc.getTextWidth(status) * 0.2 + 10);
  doc.setFillColor(...(invoice.paymentStatus === "piutang" ? AMBER : GREEN));
  doc.roundedRect(PAGE.w - PAGE.m - pillW, 28.5, pillW, 7, 2, 2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text(status, PAGE.w - PAGE.m - pillW / 2, 33.2, { align: "center" });

  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.4);
  doc.line(PAGE.m, 39, PAGE.w - PAGE.m, 39);

  // Pelanggan (kiri) & meta (kanan)
  let y = 47;
  doc.setTextColor(...BODY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("PELANGGAN", PAGE.m, y);

  doc.setTextColor(...INK);
  doc.setFontSize(11);
  doc.text(plain(invoice.customerName), PAGE.m, y + 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...BODY);
  if (invoice.customerPhone) doc.text(plain(invoice.customerPhone), PAGE.m, y + 11);
  if (invoice.customerEmail) doc.text(plain(invoice.customerEmail), PAGE.m, y + 15);
  if (invoice.customerAddress) {
    const alamat = doc.splitTextToSize(plain(invoice.customerAddress), 80) as string[];
    doc.text(alamat, PAGE.m, y + 19);
  }

  const meta: [string, string][] = [
    ["No. Invoice", plain(invoice.invoiceNumber)],
    ["Tanggal", formatTanggal(invoice.invoiceDate || invoice.createdAt)],
    ["Channel", CHANNEL_LABEL[invoice.channel ?? ""] ?? (plain(invoice.channel) || "-")],
  ];
  if (invoice.batchCode) meta.push(["Batch", plain(invoice.batchCode)]);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...BODY);
  doc.text("DETAIL INVOICE", PAGE.w - PAGE.m, y, { align: "right" });

  meta.forEach((row, idx) => {
    const rowY = y + 6 + idx * 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...BODY);
    doc.text(row[0], PAGE.w - PAGE.m - 52, rowY, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...INK);
    doc.text(row[1], PAGE.w - PAGE.m, rowY, { align: "right" });
  });

  // Item
  y = Math.max(y + 26, 74);
  const body = items.map((item, idx) => [
    String(idx + 1),
    plain(item.itemName) + (item.color ? `\n${plain(item.color)}` : ""),
    plain(item.imei) || "-",
    String(item.quantity),
    money(item.unitPrice),
    money(item.unitPrice * item.quantity),
  ]);

  autoTable(doc, {
    startY: y,
    head: [["NO", "ITEM", "IMEI", "QTY", "HARGA", "JUMLAH"]],
    body,
    theme: "plain",
    margin: { left: PAGE.m, right: PAGE.m },
    headStyles: {
      fillColor: INK,
      textColor: 255,
      fontSize: 7,
      fontStyle: "bold",
      cellPadding: { top: 2, bottom: 2, left: 2, right: 2 },
    },
    styles: {
      fontSize: 8,
      textColor: BODY,
      overflow: "linebreak",
      cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 },
      lineColor: LINE,
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { cellWidth: 9, halign: "center", textColor: BODY },
      1: { cellWidth: 62 },
      2: { cellWidth: 40 },
      3: { cellWidth: 12, halign: "right" },
      4: { cellWidth: 26, halign: "right" },
      5: { cellWidth: 29, halign: "right", fontStyle: "bold", textColor: INK },
    },
  });

  const finalY = (doc as any).lastAutoTable?.finalY;
  y = (typeof finalY === "number" ? finalY : y + 20) + 6;

  // Total (kanan)
  const totals: [string, string, boolean][] = [["Subtotal", money(invoice.subtotal), false]];
  if (invoice.discountAmount > 0) {
    totals.push(["Diskon", `- ${money(invoice.discountAmount)}`, false]);
  }
  if (invoice.shippingCost > 0) {
    totals.push(["Ongkos Kirim", money(invoice.shippingCost), false]);
  }
  totals.push(["TOTAL", money(invoice.total), true]);
  totals.push(["Dibayar", money(invoice.amountPaid), false]);
  totals.push(["Sisa", money(invoice.balanceDue), false]);

  const boxW = 78;
  const boxX = PAGE.w - PAGE.m - boxW;
  totals.forEach((row, idx) => {
    const isTotal = row[2];
    const rowY = y + idx * (isTotal ? 7 : 5);
    if (isTotal) {
      doc.setDrawColor(...INK);
      doc.setLineWidth(0.5);
      doc.line(boxX, rowY - 4.5, PAGE.w - PAGE.m, rowY - 4.5);
    }
    doc.setFont("helvetica", isTotal ? "bold" : "normal");
    doc.setFontSize(isTotal ? 10 : 8);
    doc.setTextColor(...(isTotal ? INK : BODY));
    doc.text(row[0], boxX, rowY);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(
      ...(row[0] === "Dibayar" ? GREEN : row[0] === "Sisa" && invoice.balanceDue > 0 ? RED : INK),
    );
    doc.text(row[1], PAGE.w - PAGE.m, rowY, { align: "right" });
  });

  y += totals.length * 5 + 6;

  // Pembayaran & catatan
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...BODY);
  doc.text("PEMBAYARAN", PAGE.m, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...INK);
  doc.text(plain(paymentLabel(invoice.paymentMethod)), PAGE.m, y + 5);
  if (invoice.paymentReference) {
    doc.setFontSize(8);
    doc.setTextColor(...BODY);
    doc.text(plain(invoice.paymentReference), PAGE.m, y + 9.5);
  }

  if (invoice.notes) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...BODY);
    doc.text("CATATAN", PAGE.m + 60, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...INK);
    const catatan = doc.splitTextToSize(plain(invoice.notes), 70) as string[];
    doc.text(catatan, PAGE.m + 60, y + 5);
  }

  // Footer
  const footerY = PAGE.h - 22;
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.4);
  doc.line(PAGE.m, footerY, PAGE.w - PAGE.m, footerY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...BODY);
  doc.text("Terima kasih atas kepercayaan Anda.", PAGE.m, footerY + 6);

  doc.setFontSize(7);
  doc.text("Hormat kami,", PAGE.w - PAGE.m - 45, footerY + 6, { align: "center" });
  doc.setDrawColor(...BODY);
  doc.line(PAGE.w - PAGE.m - 70, footerY + 15, PAGE.w - PAGE.m - 20, footerY + 15);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...INK);
  doc.text("Tracker Jastiper", PAGE.w - PAGE.m - 45, footerY + 19, { align: "center" });

  doc.save(fileName ?? `invoice-${invoice.invoiceNumber}.pdf`);
}
