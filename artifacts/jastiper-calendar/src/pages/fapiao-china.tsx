import React, { useEffect, useState } from "react";

import { Download, FileText, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import { Label } from "@/components/ui/label";

import { Textarea } from "@/components/ui/textarea";

import { useToast } from "@/hooks/use-toast";

import {
  useFapiaoPreview,
  useFapiaoTemplate,
  useGenerateFapiao,
  useUploadFapiaoTemplate,
  type FapiaoChinaInput,
} from "@/hooks/use-fapiao";

const DEFAULT_FORM = {
  invoiceNo: "",
  date: new Date().toISOString().slice(0, 10),
  buyerName: "",
  spec: "Apple 苹果 iPhone 13 256G 星光色 国行 全网通",
  unitPriceCny: "",
  imei: "",
  remark: "",
};

export default function FapiaoChinaPage() {
  const { toast } = useToast();

  const [form, setForm] = useState(DEFAULT_FORM);

  const [pratinjau, setPratinjau] = useState<{ total: number; totalChinese: string } | null>(null);

  const preview = useFapiaoPreview();

  const generate = useGenerateFapiao();

  const template = useFapiaoTemplate();

  const uploadTemplate = useUploadFapiaoTemplate();

  const [templateFile, setTemplateFile] = useState<File | null>(null);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const harga = Number(form.unitPriceCny) || 0;

  // Hitung ulang tulisan huruf besar setiap harga berubah (debounce 400ms)
  useEffect(() => {
    if (!harga) {
      setPratinjau(null);
      return;
    }
    const timer = setTimeout(() => {
      preview.mutate(
        {
          invoiceNo: form.invoiceNo || "-",
          date: form.date,
          buyerName: form.buyerName || "-",
          spec: form.spec,
          unitPriceCny: harga,
        },
        { onSuccess: (data) => setPratinjau(data) },
      );
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [harga]);

  const handleUploadTemplate = () => {
    if (!templateFile) {
      toast({ title: "Pilih file .docx dulu", variant: "destructive" });
      return;
    }
    uploadTemplate.mutate(templateFile, {
      onSuccess: () => {
        toast({ title: "Template invoice china tersimpan" });
        setTemplateFile(null);
      },
      onError: (err: any) => {
        toast({ title: err?.error || "Gagal mengunggah template", variant: "destructive" });
      },
    });
  };

  const handleDownload = () => {
    if (!template.data?.installed) {
      toast({ title: "Template invoice china belum diunggah", variant: "destructive" });
      return;
    }
    if (!form.invoiceNo.trim() || !form.buyerName.trim() || !harga) {
      toast({ title: "Nomor invoice, nama penerima, dan harga wajib diisi", variant: "destructive" });
      return;
    }

    const payload: FapiaoChinaInput = {
      invoiceNo: form.invoiceNo.trim(),
      date: form.date,
      buyerName: form.buyerName.trim(),
      spec: form.spec.trim(),
      unitPriceCny: harga,
      imei: form.imei.trim() || undefined,
      remark: form.remark.trim() || undefined,
    };

    generate.mutate(payload, {
      onSuccess: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `fapiao-${payload.invoiceNo.replace(/[^\w.-]+/g, "_")}.docx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        toast({ title: "Invoice china berhasil diunduh" });
      },
      onError: (err: any) => {
        toast({ title: err?.error || "Gagal membuat invoice china", variant: "destructive" });
      },
    });
  };

  return (
    <div className="space-y-6 pb-20 max-w-4xl">

      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shrink-0">
          <FileText className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-ink">Invoice China</h1>
          <p className="text-sm text-gray-500">Buat fapiao (电子发票) dari template, tanpa mengubah format aslinya.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        <div className="lg:col-span-2 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="f-no" className="text-xs font-black uppercase tracking-wide text-gray-500">Nomor invoice (发票号码)</Label>
              <Input id="f-no" value={form.invoiceNo} onChange={set("invoiceNo")} placeholder="20270101123456789012" className="h-11 rounded-xl font-mono" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-tgl" className="text-xs font-black uppercase tracking-wide text-gray-500">Tanggal invoice</Label>
              <Input id="f-tgl" type="date" value={form.date} onChange={set("date")} className="h-11 rounded-xl" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="f-nama" className="text-xs font-black uppercase tracking-wide text-gray-500">Nama penerima (购买方名称)</Label>
              <Input id="f-nama" value={form.buyerName} onChange={set("buyerName")} placeholder="Nama jastiper / penerima" className="h-11 rounded-xl" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="f-spek" className="text-xs font-black uppercase tracking-wide text-gray-500">Spesifikasi produk (规格型号)</Label>
              <Textarea id="f-spek" value={form.spec} onChange={set("spec")} rows={2} className="rounded-xl resize-none" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-harga" className="text-xs font-black uppercase tracking-wide text-gray-500">Harga satuan (¥)</Label>
              <Input id="f-harga" type="number" inputMode="decimal" min="0" step="0.01" value={form.unitPriceCny} onChange={set("unitPriceCny")} placeholder="1539" className="h-11 rounded-xl font-mono" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-imei" className="text-xs font-black uppercase tracking-wide text-gray-500">IMEI (opsional)</Label>
              <Input id="f-imei" value={form.imei} onChange={set("imei")} placeholder="356938035643809" className="h-11 rounded-xl font-mono" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="f-catatan" className="text-xs font-black uppercase tracking-wide text-gray-500">Catatan tambahan (备注, opsional)</Label>
              <Input id="f-catatan" value={form.remark} onChange={set("remark")} placeholder="Nomor order, tipe unit, dan lain-lain" className="h-11 rounded-xl" />
            </div>
          </div>

          <Button
            className="w-full sm:w-auto h-12 rounded-2xl font-black uppercase tracking-wider px-8"
            onClick={handleDownload}
            disabled={generate.isPending || !template.data?.installed}
          >
            {generate.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
            Unduh Invoice (.docx)
          </Button>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl bg-white ring-1 ring-slate-100 shadow-soft p-5 space-y-3">
            <p className="text-xs font-black uppercase tracking-widest text-gray-500">Template (.docx)</p>
            {template.data?.installed ? (
              <p className="text-xs text-gray-600">
                Terpasang · {template.data.updatedAt ? new Date(template.data.updatedAt).toLocaleString("id-ID") : "-"}
              </p>
            ) : (
              <p className="text-xs text-gray-500">
                Belum ada template. Unggah file .docx fapiao yang asli (contoh: JDVB...SAMPLE.docx). File disimpan di folder
                privat server, tidak dipublish dan tidak masuk repository.
              </p>
            )}
            <Input
              type="file"
              accept=".docx"
              onChange={(e) => setTemplateFile(e.target.files?.[0] ?? null)}
              className="h-10 rounded-xl text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-xs file:font-bold"
            />
            <Button
              onClick={handleUploadTemplate}
              disabled={!templateFile || uploadTemplate.isPending}
              className="w-full h-10 rounded-xl font-black text-xs uppercase tracking-wider"
              variant="outline"
            >
              {uploadTemplate.isPending ? "Menyimpan..." : template.data?.installed ? "Ganti template" : "Simpan template"}
            </Button>
          </div>

          <div className="rounded-2xl bg-white ring-1 ring-slate-100 shadow-soft p-5 space-y-3">
            <p className="text-xs font-black uppercase tracking-widest text-gray-500">Pratinjau nominal</p>
            {pratinjau ? (
              <>
                <p className="text-2xl font-black text-ink tabular">¥ {pratinjau.total.toLocaleString("id-ID")}</p>
                <p className="text-base font-bold text-primary break-words">{pratinjau.totalChinese}</p>
              </>
            ) : (
              <p className="text-sm text-gray-400">Isi harga satuan untuk melihat tulisan huruf besarnya.</p>
            )}
          </div>

          <div className="rounded-2xl bg-white ring-1 ring-slate-100 shadow-soft p-5 space-y-2">
            <p className="text-xs font-black uppercase tracking-widest text-gray-500">Yang terisi otomatis</p>
            <ul className="text-xs text-gray-600 space-y-1 list-disc pl-4">
              <li>Jumlah unit: <span className="font-bold text-ink">1</span> (1 HP per invoice)</li>
              <li>Jumlah (金额) = harga satuan</li>
              <li>Total huruf besar (大写) dihitung server</li>
              <li>Catatan (备注) = nomor invoice + IMEI</li>
            </ul>
          </div>
        </div>

      </div>

    </div>
  );
}
