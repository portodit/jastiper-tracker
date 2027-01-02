import React, { useState, useMemo, useRef, useEffect } from "react";

import { useLocation, Link } from "wouter";

import { format, startOfMonth, addMonths, endOfMonth, eachDayOfInterval, isSameMonth, isToday, startOfWeek, endOfWeek, addDays, subDays, isSameDay, addWeeks, subWeeks, subMonths, startOfDay, isBefore, isAfter } from "date-fns";

import { id as localeId } from "date-fns/locale";

const HP_LEAD_DAYS = 10;

import {

  Users,

  UserCheck,

  Package,

  TrendingUp,

  ChevronLeft,

  ChevronRight,

  Plus,

  Calendar,

  Clock,

  Plane,

  MapPin,

  ArrowRight,

  Truck,

  CheckCircle2,

  AlertCircle,

  History,

  ArrowUpDown,

  Target as TargetIcon,

  Loader2,

  Check,

  X,

  Sparkles,

  Send,

  MessageSquare,

  Bot,

  User as UserIcon,

  ChevronDown,

  Search,

  Filter,

} from "lucide-react";

import { Button } from "@/components/ui/button";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { Badge } from "@/components/ui/badge";

import { Input } from "@/components/ui/input";

import { Textarea } from "@/components/ui/textarea";

import {

  Dialog,

  DialogContent,

  DialogHeader,

  DialogTitle,

} from "@/components/ui/dialog";

import {

  useProfiles,

  useBatches,

  useUpdateBatch,

  useTarget,

  useUpdateTarget,

  useParseAiOrder,

  useSaveAiOrder,
  useAiInsight,

  useBatch,

  api,

  type JastiperProfile,

  type JastiperBatch,

} from "@/hooks/use-api";

import { useToast } from "@/hooks/use-toast";

import { useIsOfficer } from "@/hooks/use-auth";

import { cn, batchSeq } from "@/lib/utils";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { BatchFormDialog } from "@/components/batch-form-dialog";



// ─── Target Pill Component ───────────────────────────────────────────────────

function TargetPill({ month, viewMode, selectedDate }: { month: string, viewMode: string, selectedDate: Date }) {

  const { toast } = useToast();

  const { data: targetData, isLoading } = useTarget(month);

  const { data: batchesData } = useBatches();

  const updateTarget = useUpdateTarget();

  

  const [isEditing, setIsEditing] = useState(false);

  const [monthly, setMonthly] = useState("");

  const [weekly, setWeekly] = useState("");

  const batchesToCount = (batchesData?.batches || []).filter(b => {

    const compareDate = new Date(b.returnDate);

    if (viewMode === "weekly") {

       // Minggu yang sedang dilihat (bukan minggu hari ini) supaya kuota
       // ikut navigasi kalender.
       const wStart = startOfWeek(selectedDate, { weekStartsOn: 1 });

       const wEnd = endOfWeek(selectedDate, { weekStartsOn: 1 });

       return compareDate >= wStart && compareDate <= wEnd;

    } else {

       return isSameMonth(compareDate, new Date(`${month}-01`));

    }

  });



  const totalDeal = batchesToCount.reduce((acc, b) => acc + ((b as any).totalUnit || 0), 0);

  const target = viewMode === "weekly" ? (targetData?.weeklyTarget || 8) : (targetData?.monthlyTarget || 30);

  const progress = Math.min((totalDeal / target) * 100, 100);



  const handleSave = () => {

    updateTarget.mutate(

      { month, data: { monthlyTarget: parseInt(monthly), weeklyTarget: parseInt(weekly) } },

      {

        onSuccess: () => {

          toast({ title: "Target diperbarui" });

          setIsEditing(false);

        }

      }

    );

  };



  if (isLoading) return <div className="h-20 w-48 bg-slate-50 animate-pulse rounded-2xl" />;



  if (isEditing) {

    return (

      <Card className="border-none shadow-xl bg-white rounded-2xl ring-1 ring-slate-100 overflow-hidden">

        <div className="p-5 flex items-center gap-4">

          <div className="space-y-3">

            <div className="flex items-center gap-3">

              <span className="text-sm font-black uppercase text-slate-500 w-20">Bulanan</span>

              <Input type="number" className="h-10 w-20 text-base font-black bg-slate-50 border-slate-200" value={monthly} onChange={e => setMonthly(e.target.value)} />

            </div>

            <div className="flex items-center gap-3">

              <span className="text-sm font-black uppercase text-slate-500 w-20">Mingguan</span>

              <Input type="number" className="h-10 w-20 text-base font-black bg-slate-50 border-slate-200" value={weekly} onChange={e => setWeekly(e.target.value)} />

            </div>

          </div>

          <div className="flex flex-col gap-2">

            <Button size="icon" className="h-10 w-10 rounded-xl" onClick={handleSave} disabled={updateTarget.isPending}>

              {updateTarget.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}

            </Button>

            <Button size="icon" variant="ghost" className="h-10 w-10 rounded-xl text-slate-500 hover:text-slate-600" onClick={() => setIsEditing(false)}>

              <X className="w-4 h-4" />

            </Button>

          </div>

        </div>

      </Card>

    );

  }



  return (

    <Card

      className="border-none shadow-soft bg-white rounded-2xl ring-1 ring-slate-100 overflow-hidden cursor-pointer hover:shadow-md transition-all group"

      onClick={() => {

        setMonthly(String(targetData?.monthlyTarget || 30));

        setWeekly(String(targetData?.weeklyTarget || 8));

        setIsEditing(true);

      }}

    >

      <div className="p-5 flex items-center gap-4">

        <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">

          <TargetIcon className="w-6 h-6" />

        </div>

        <div>

          <div className="flex items-baseline gap-2">

            <span className="text-3xl font-black text-black tabular-nums">{totalDeal}</span>

            <span className="text-base font-bold text-slate-500">/ {target}</span>

            <span className="text-sm font-black text-slate-500 uppercase ml-2 tracking-wider">KUOTA</span>

          </div>

          <div className="w-32 h-2 rounded-full bg-slate-100 mt-2 overflow-hidden">

            <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${progress}%` }} />

          </div>

          <p className="text-sm font-bold text-slate-500 mt-2 uppercase tracking-tight">

            {viewMode === "weekly" ? "Target Mingguan" : "Target Bulanan"}: <span className="text-primary font-black">{target} KUOTA</span>

          </p>

        </div>

      </div>

    </Card>

  );

}



// ─── Chat Room Component ──────────────────────────────────────────────────

/** Input edit data hasil parse AI. Module-level supaya tidak ke-remount (fokus aman). */
function EditField({ label, value, onChange, placeholder, type = "text" }: {
  label: string; value: any; onChange: (v: string) => void; placeholder?: string; type?: string;
}) {
  return (
    <div className="space-y-1">
      <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider">{label}</label>
      <input
        type={type}
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-black outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
      />
    </div>
  );
}

/** Panel "Edit Data": user melengkapi hasil parse AI sebelum disimpan. */
function OrderEditPanel({ order, onChange }: { order: any; onChange: (o: any) => void }) {
  const set = (patch: any) => onChange({ ...order, ...patch });
  const setUnit = (idx: number, patch: any) =>
    set({ units: (order.units || []).map((u: any, i: number) => (i === idx ? { ...u, ...patch } : u)) });
  const num = (v: string) => {
    const n = Number(String(v).replace(/[^\d.-]/g, ""));
    return Number.isFinite(n) && n !== 0 ? n : null;
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <EditField label="Jastiper" value={order.name} onChange={(v) => set({ name: v })} placeholder="Nama jastiper" />
        <EditField label="Kota" value={order.city} onChange={(v) => set({ city: v })} placeholder="Contoh: Nantong" />
        <EditField label="Negara" value={order.country} onChange={(v) => set({ country: v })} placeholder="Contoh: China" />
        <EditField label="Metode" value={order.method} onChange={(v) => set({ method: v })} placeholder="Contoh: Online Store" />
        <EditField label="Berangkat" value={order.departureDate} onChange={(v) => set({ departureDate: v })} placeholder="2027-01-26" />
        <EditField label="Pulang" value={order.returnDate} onChange={(v) => set({ returnDate: v })} placeholder="2027-02-06" />
        <EditField label="Sumber Pembelian" value={order.source} onChange={(v) => set({ source: v })} placeholder="Contoh: AIHUISHOU" />
        <EditField label="Kuota (unit)" value={order.quota} onChange={(v) => set({ quota: num(v) })} placeholder="2" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <EditField label="Fee Jastip (Rp)" value={order.feeTotal} onChange={(v) => set({ feeTotal: num(v) })} placeholder="0" />
        <EditField label="DP Fee (Rp)" value={order.feePaid} onChange={(v) => set({ feePaid: num(v) })} placeholder="0" />
        <EditField label="Dus (Rp)" value={order.dusTotal} onChange={(v) => set({ dusTotal: num(v) })} placeholder="0" />
        <EditField label="Ongkir Luar/unit" value={order.ongkirLuar} onChange={(v) => set({ ongkirLuar: num(v) })} placeholder="0" />
        <EditField label="Ongkir Indo (Rp)" value={order.ongkirIndo} onChange={(v) => set({ ongkirIndo: num(v) })} placeholder="0" />
        <EditField label="Pajak (Rp)" value={order.pajak} onChange={(v) => set({ pajak: num(v) })} placeholder="0" />
        <EditField label={`Kurs 1 ${order.currency || "MYR"} = Rp`} value={order.exchangeRate} onChange={(v) => set({ exchangeRate: num(v) })} placeholder="0" />
        <EditField label="Mata Uang" value={order.currency} onChange={(v) => set({ currency: v })} placeholder="MYR" />
      </div>

      {(order.units || []).length > 0 && (
        <div className="space-y-2">
          <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Unit HP ({(order.units || []).length})</p>
          {(order.units || []).map((u: any, i: number) => (
            <div key={i} className="p-3 rounded-2xl border border-slate-200 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <EditField label={`Tipe #${i + 1}`} value={u.tipe} onChange={(v) => setUnit(i, { tipe: v })} placeholder="iPhone 13 256GB" />
                <EditField label="Warna" value={u.color} onChange={(v) => setUnit(i, { color: v })} placeholder="Biru" />
                <EditField label="Modal (Rp)" value={u.priceRupiah ?? u.totalModal} onChange={(v) => setUnit(i, { priceRupiah: num(v) })} placeholder="0" />
                <EditField label="IMEI" value={u.imei} onChange={(v) => setUnit(i, { imei: v })} placeholder="menyusul" />
              </div>
              <EditField label="Pembawa" value={u.ownerName} onChange={(v) => setUnit(i, { ownerName: v })} placeholder="Nama teman jastiper" />
            </div>
          ))}
        </div>
      )}

      <p className="text-[11px] font-bold text-slate-500">
        Nama unit dicocokkan ke master seri iPhone (mis. "iPhone 13 Basic 256Gb Blue") supaya harga jual proyeksi
        dan estimasi profit ikut benar.
      </p>
    </div>
  );
}

interface Message {

  id: string;

  role: "user" | "bot";

  content: string;

  parsedData?: any;

  link?: { label: string; href: string };

}



function ChatRoom() {

  const { toast } = useToast();

  const isOfficer = useIsOfficer();

  const [isExpanded, setIsExpanded] = useState(false);

  const [text, setText] = useState("");

  const [messages, setMessages] = useState<Message[]>([
    { id: "1", role: "bot", content: "Halo! Saya asisten Jastiper AI. Tempel FORM ORDER (format yang biasa dipakai) atau tulis chat biasa, mis. 'Adit mau ke China, kota Nantong'. Saya cek sendiri jastiper ini sudah ada atau belum, lalu menentukan: batch baru, atau tambah unit ke batch lama." }
  ]);

  const [paxDraft, setPaxDraft] = useState("");

  const [order, setOrder] = useState<any>(null);

  const [missing, setMissing] = useState<string[]>([]);

  const [intent, setIntent] = useState<"new-batch" | "add-units">("new-batch");

  const [matchedProfile, setMatchedProfile] = useState<any>(null);

  const [matchedBatch, setMatchedBatch] = useState<any>(null);

  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const [isEditing, setIsEditing] = useState(false);

  const [selectedBatchId, setSelectedBatchId] = useState<string>("auto");

  const parseOrder = useParseAiOrder();

  const saveOrder = useSaveAiOrder();

  const insight = useAiInsight();

  const [lastPeriod, setLastPeriod] = useState<{ year: number; month: number } | null>(null);

  const { data: batchesData } = useBatches();

  const { data: profilesData } = useProfiles();

  const scrollRef = useRef<HTMLDivElement>(null);

  const batches = batchesData?.batches || [];

  const profiles = profilesData?.profiles || [];

  const profileName = (profileId: number) => profiles.find(p => p.id === profileId)?.name || "-";

  const selectedBatch = batches.find(b => String(b.id) === selectedBatchId);

  const rp = (v: any) => `Rp ${Number(v || 0).toLocaleString("id-ID")}`;

  useEffect(() => {

    if (scrollRef.current) {

      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;

    }

  }, [messages, isExpanded]);

  const pushBot = (content: string, link?: Message["link"]) => setMessages(prev => [...prev, { id: Date.now().toString(), role: "bot", content, link }]);

  const batchLink = (batch: any): Message["link"] | undefined => {
    const code = batch?.batchCode;
    if (!code) return undefined;
    const seq = batchSeq(code);
    if (!seq) return undefined;
    return { label: `Buka batch ${batch.batchName || code} (${code})`, href: `/batch/${seq}` };
  };

  const handleSend = () => {

    const current = text.trim();

    if (!current || parseOrder.isPending || insight.isPending) return;

    setMessages(prev => [...prev, { id: Date.now().toString(), role: "user", content: current }]);

    setText("");

    // FORM ORDER utuh = parse sendiri, bukan digabung dengan pesan sebelumnya.
    const isForm = /form\s*order|pembawa|unit\s*yang\s*dibawa/i.test(current);

    const draft = isForm ? current : (paxDraft ? `${paxDraft}\n${current}` : current);

    setPaxDraft(draft);

    // Pertanyaan ringkasan (total HP, rekap, berapa unit) dijawab endpoint insight,
    // bukan parser order. Kalau tidak cocok, falls back ke parsing order seperti biasa.
    insight.mutate(
      { text: current, defaultPeriod: lastPeriod },
      {
        onSuccess: (res: any) => {
          if (res?.intent === "insight" && res.text) {
            if (res.periodRef) setLastPeriod(res.periodRef);
            pushBot(res.text, { label: "Buka tabel monitoring", href: "/" });
            return;
          }
          runOrderParse(draft);
        },
        onError: () => runOrderParse(draft),
      },
    );

  };

  const runOrderParse = (draft: string) => {

    parseOrder.mutate(
      {
        text: draft,
        batchRef: selectedBatch?.batchCode || selectedBatch?.batchName || undefined,
      },
      {
        onSuccess: (data: any) => {
          setOrder(data.order);
          setMissing(data.missing || []);
          setIntent(data.intent || "new-batch");
          setMatchedProfile(data.matchedProfile || null);
          setMatchedBatch(data.matchedBatch || null);
          if (data.ready) {
            setIsEditing(false);
            setIsConfirmOpen(true);
          } else {
            const kurang = (data.missing || []).join(", ");
            pushBot(
              `Sudah dapat: ${describeOrder(data.order)}. Masih kurang: ${kurang}. Lengkapi ya.`,
              data.matchedBatch ? batchLink(data.matchedBatch) : undefined,
            );
          }
        },
        onError: (err: any) => {
          const message = err?.error || "Gagal memproses AI";
          pushBot(`⚠️ ${message}`);
          toast({ title: message, variant: "destructive" });
        },
      },
    );

  };

  const handleSave = () => {

    if (!order) return;

    saveOrder.mutate(
      { order },
      {
        onSuccess: (res: any) => {
          setIsConfirmOpen(false);
          if (res.intent === "add-units") {
            pushBot(
              `Berhasil! ${res.units?.length || 0} unit HP masuk ke ${res.batch?.batchName} (${res.batch?.batchCode}).`,
              batchLink(res.batch),
            );
          } else {
            pushBot(
              `Berhasil! Batch ${res.batch?.batchName} (${res.batch?.batchCode}) dibuat untuk ${res.profile?.name}` +
              `${res.profile?.created ? " (profil baru)" : " (profil sudah ada)"}` +
              `. ${res.units?.length || 0} unit HP + ${res.costs?.length || 0} item biaya masuk.` +
              `${res.pending?.length ? " Catatan: " + res.pending.join("; ") + "." : ""}`,
              batchLink(res.batch),
            );
          }
          setOrder(null);
          setMissing([]);
          setPaxDraft("");
          setSelectedBatchId("auto");
        },
        onError: (err: any) => {
          toast({ title: err?.error || "Gagal menyimpan data", variant: "destructive" });
        },
      },
    );

  };

  if (!isExpanded) {

    return (

      <div className="fixed bottom-4 right-4 sm:bottom-8 sm:right-8 z-40 group" onClick={() => setIsExpanded(true)}>

        <div className="hidden sm:block absolute -top-12 right-0 bg-white px-4 py-2 rounded-xl shadow-xl border border-indigo-100 opacity-0 group-hover:opacity-100 transition-all transform translate-y-2 group-hover:translate-y-0 whitespace-nowrap">

           <p className="text-[10px] font-black text-indigo-600 uppercase tracking-widest">Klik untuk Chat AI</p>

        </div>

        <Button className="w-12 h-12 sm:w-16 sm:h-16 rounded-full shadow-2xl shadow-primary/40 flex items-center justify-center animate-in zoom-in-50 duration-300">

           <Sparkles className="w-6 h-6 sm:w-7 sm:h-7" />

        </Button>

      </div>

    );

  }

  return (

    <Card className="fixed inset-x-3 bottom-3 z-40 flex flex-col overflow-hidden border-none bg-white shadow-2xl ring-1 ring-slate-200 w-auto h-[75dvh] max-h-[calc(100dvh-1.5rem)] rounded-[1.75rem] pb-[env(safe-area-inset-bottom)] animate-in slide-in-from-bottom-5 duration-300 sm:inset-x-auto sm:bottom-8 sm:right-8 sm:w-[440px] sm:h-[600px] sm:max-h-[600px] sm:rounded-[2.5rem]">

      <div className="bg-indigo-600 px-4 sm:px-6 py-4 border-b border-indigo-700 flex items-center justify-between shadow-lg shrink-0">

        <div className="flex items-center gap-3">

          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white"><Bot className="w-4 h-4" /></div>

          <span className="text-sm font-black uppercase tracking-widest text-white italic">Asisten Jastiper</span>

        </div>

        <div className="flex items-center gap-2 relative z-10">

           <Badge className="hidden sm:inline-flex bg-indigo-400/30 text-white border-none text-[10px] font-black uppercase tracking-tighter">Online</Badge>

           <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-white hover:bg-white/10" onClick={() => setIsExpanded(false)}><X className="w-4 h-4" /></Button>

        </div>

      </div>

      <div className="px-4 sm:px-5 pt-4 pb-2 bg-white border-b border-slate-100 space-y-2 shrink-0">

        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Tambah ke batch lama (opsional)</p>

        <Select value={selectedBatchId} onValueChange={setSelectedBatchId}>
          <SelectTrigger className="h-9 rounded-xl text-xs font-bold border-slate-200">
            <SelectValue placeholder="Deteksi otomatis dari teks..." />
          </SelectTrigger>
          <SelectContent className="max-h-56">
            <SelectItem value="auto" className="text-xs">Deteksi otomatis dari teks</SelectItem>
            {batches.map(b => (
              <SelectItem key={b.id} value={String(b.id)} className="text-xs">
                {b.batchCode || b.batchName} — {profileName(b.profileId)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

      </div>

      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar bg-slate-50/30">

        {messages.map((m) => (

          <div key={m.id} className={cn("flex items-start gap-3", m.role === "user" ? "flex-row-reverse" : "flex-row")}>

            <div className={cn("w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-sm", m.role === "user" ? "bg-primary text-white" : "bg-white border text-indigo-500")}>{m.role === "user" ? <UserIcon className="w-4 h-4" /> : <Bot className="w-4 h-4" />}</div>

            <div className={cn("max-w-[85%] p-4 rounded-2xl text-sm font-medium leading-relaxed shadow-sm whitespace-pre-line", m.role === "user" ? "bg-primary text-white rounded-tr-none" : "bg-white text-slate-700 rounded-tl-none border")}>{m.content}

              {m.link && (

                <Link href={m.link.href} className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-1.5 text-xs font-black text-indigo-700 hover:bg-indigo-100 transition-colors">

                  <ExternalLink className="w-3.5 h-3.5" />

                  {m.link.label}

                </Link>

              )}

            </div>

          </div>

        ))}

        {parseOrder.isPending && <div className="flex items-center gap-2 text-indigo-400"><Loader2 className="w-4 h-4 animate-spin" /><span className="text-[10px] font-black uppercase tracking-widest">AI sedang berpikir...</span></div>}

      </div>

      <div className="p-3 sm:p-4 bg-white border-t border-slate-100 flex gap-3 items-end shrink-0">

        <Textarea
          placeholder="Tempel FORM ORDER, atau tulis: Adit mau ke China, kota Nantong..."
          className="flex-1 resize-none bg-slate-50 border-none rounded-2xl text-sm font-medium focus:ring-primary/10 transition-all p-4 h-14 min-h-0"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
        />

        <Button className="h-14 w-14 rounded-2xl shadow-xl shadow-primary/20 shrink-0 p-0" disabled={!text.trim() || parseOrder.isPending} onClick={handleSend}><Send className="w-5 h-5" /></Button>

      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>

        <DialogContent className="rounded-[1.75rem] sm:rounded-[2.5rem] p-5 sm:p-8 max-w-lg max-h-[85vh] overflow-y-auto">

          <DialogHeader><DialogTitle className="text-2xl font-black text-black">Konfirmasi Data AI</DialogTitle></DialogHeader>

          {order && (

            <div className="space-y-4 mt-2">

              <div className={cn(
                "p-3 rounded-2xl border text-[11px] font-bold",
                intent === "add-units"
                  ? "bg-blue-50 border-blue-200 text-blue-800"
                  : matchedProfile
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-amber-50 border-amber-200 text-amber-800",
              )}>
                {intent === "add-units" ? (
                  <>Unit akan ditambahkan ke batch <b>{matchedBatch?.batchCode || order.batchRef}</b> — {matchedBatch?.batchName}.</>
                ) : matchedProfile ? (
                  <>Jastiper <b>{order.name}</b> sudah ada ({matchedProfile.code}, {matchedProfile.batches} batch) — dibuat batch baru.</>
                ) : (
                  <>Jastiper <b>{order.name || "-"}</b> belum ada — profil & batch baru dibuat.</>
                )}
              </div>

              {isEditing ? (
                <OrderEditPanel order={order} onChange={setOrder} />
              ) : (
                <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-slate-50 border"><p className="text-[10px] font-black text-slate-500 uppercase">Jastiper</p><p className="font-black text-black">{order.name || "-"}</p></div>
                <div className="p-3 rounded-2xl bg-slate-50 border"><p className="text-[10px] font-black text-slate-500 uppercase">Tujuan</p><p className="font-black text-black">{order.city || "-"}<span className="text-xs font-bold text-slate-500"> · {order.country || "-"}</span></p></div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-slate-50 border"><p className="text-[10px] font-black text-slate-500 uppercase">Berangkat</p><p className="font-black text-black">{order.departureDate || "-"}</p></div>
                <div className="p-3 rounded-2xl bg-slate-50 border"><p className="text-[10px] font-black text-slate-500 uppercase">Pulang</p><p className="font-black text-black">{order.returnDate || "-"}</p></div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-slate-50 border"><p className="text-[10px] font-black text-slate-500 uppercase">Metode</p><p className="font-black text-black text-xs uppercase">{order.method || "-"}</p></div>
                <div className="p-3 rounded-2xl bg-slate-50 border"><p className="text-[10px] font-black text-slate-500 uppercase">Kuota / PAX</p><p className="font-black text-black text-xs uppercase">{order.quota || 0} unit · {order.paxNames?.length || 0} pax</p></div>
              </div>

              {(order.source || order.feeTotal != null || order.dusTotal != null || order.ongkirLuar != null || order.ongkirIndo != null || order.pajak != null || order.exchangeRate != null || order.paxNames?.length > 0) && (
              <div className="p-3 rounded-2xl bg-slate-50 border text-xs font-bold text-slate-600 space-y-1">
                {order.source && <p>Sumber: {order.source}</p>}
                {order.feeTotal != null && <p>Fee Jastip: {rp(order.feeTotal)}{order.feePerPerson != null ? ` (${rp(order.feePerPerson)}/orang)` : ""} {order.feePaid ? `(DP ${rp(order.feePaid)})` : "(tanpa DP)"}</p>}
                {order.dusTotal != null && <p>Dus: {rp(order.dusTotal)}</p>}
                {order.ongkirLuar != null && <p>Ongkir Luar: {rp(order.ongkirLuar)} / unit</p>}
                {order.ongkirIndo != null && <p>Ongkir Indo: {rp(order.ongkirIndo)}</p>}
                {order.pajak != null && <p>Pajak: {rp(order.pajak)}</p>}
                {order.exchangeRate != null && <p>Kurs {order.currency || "MYR"}: Rp {Number(order.exchangeRate).toLocaleString("id-ID")}</p>}
                {order.paxNames?.length > 0 && <p>Kawan: {order.paxNames.join(", ")}</p>}
              </div>
              )}

              {(order.units || []).length > 0 ? (
                <div className="space-y-2">
                  <p className="text-[10px] font-black text-slate-500 uppercase">Unit HP ({(order.units || []).length})</p>
                  {(order.units || []).map((u: any, i: number) => (
                    <div key={i} className="p-3 rounded-2xl border border-slate-200 text-xs">
                      <p className="font-black text-black">#{i + 1} {u.tipe || "-"} {u.color ? `· ${u.color}` : ""}</p>
                      <p className="text-slate-500 mt-0.5">IMEI {u.imei || "menyusul"} · Modal {rp(u.priceRupiah || u.totalModal || 0)}{u.sellingPrice ? ` · Jual ${rp(u.sellingPrice)}` : ""}</p>
                      {u.ownerName && <p className="text-slate-500">Pembawa: {u.ownerName}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                  Data item HP belum ada di teks ini. Batch tetap dibuat, unit bisa menyusul lewat chat AI.
                </div>
              )}
                </>
              )}

              <div className="sticky bottom-0 -mx-5 sm:-mx-8 px-5 sm:px-8 pt-3 pb-1 bg-white border-t border-slate-100 space-y-3">

                {isOfficer && (
                  <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                    Data sudah terbaca, tapi menyimpan ke sistem hanya bisa dilakukan admin. Salin datanya ke admin.
                  </div>
                )}

                <Button variant="outline" className="w-full h-12 rounded-2xl font-black text-sm" onClick={() => setIsEditing(!isEditing)}>
                  {isEditing ? "Selesai Edit" : "Edit Data"}
                </Button>

                <Button className="w-full h-14 rounded-2xl font-black text-base shadow-xl" disabled={saveOrder.isPending || isOfficer} onClick={handleSave}>
                  {saveOrder.isPending ? "Menyimpan..." : "Proses & Masukkan ke Sistem"}
                </Button>

              </div>

            </div>

          )}

        </DialogContent>

      </Dialog>

    </Card>

  );

}

/** Ringkasan order untuk pesan bot. */
function describeOrder(order: any): string {

  const parts: string[] = [];

  if (order?.name) parts.push(order.name);
  if (order?.city || order?.country) parts.push([order?.city, order?.country].filter(Boolean).join(", "));
  if (order?.departureDate) parts.push(`berangkat ${order.departureDate}`);
  if (order?.returnDate) parts.push(`pulang ${order.returnDate}`);
  if (order?.method) parts.push(order.method);
  if (order?.quota != null) parts.push(`${order.quota} unit`);

  return parts.length > 0 ? parts.join(" · ") : "belum ada data";

}



// ─── Formatting & Helper ──────────────────────────────────────────────────────────────

function CountryFlag({ country, className }: { country?: string | null; className?: string }) {

  if (!country) return <Plane className={cn("w-5 h-5", className)} />;

  const c = country.toLowerCase();

  if (c.includes("china") || c.includes("chongqing") || c.includes("guangzhou") || c.includes("shenzhen")) {

    return <img src="/flags/chinese-flag.png" alt="China" className={cn("w-10 h-7 object-cover rounded-sm", className)} />;

  }

  if (c.includes("japan") || c.includes("tokyo") || c.includes("osaka")) {

    return <img src="/flags/japan.png" alt="Japan" className={cn("w-10 h-7 object-cover rounded-sm", className)} />;

  }

  return <Plane className={cn("w-5 h-5", className)} />;

}



function CalendarDay({ day, isCurrentMonth, onClick, activities, viewMode, selectedDay, maskName, isActivityDone }: {

  maskName: (n: string) => string;

  day: Date;

  isCurrentMonth: boolean;

  onClick: () => void;

  activities: any[];

  viewMode: string;

  selectedDay: Date | null;

  isActivityDone: (a: any) => boolean;

}) {

  const isSelected = selectedDay && isSameDay(day, selectedDay);

  // Kalender bulanan hanya menampilkan hari bulan itu; hari bulan lain jadi sel kosong.
  if (viewMode === "monthly" && !isCurrentMonth) {
    return <div className="min-h-[62px] sm:min-h-[100px] rounded-lg sm:rounded-xl bg-slate-50/60 border border-slate-100" />;
  }

  return (

    <div onClick={onClick} className={cn("min-h-[62px] sm:min-h-[100px] p-1 sm:p-3 border rounded-lg sm:rounded-xl transition-all cursor-pointer hover:bg-blue-50/50 group relative", isToday(day) ? "bg-blue-50 border-blue-200 ring-1 ring-blue-200" : "bg-white border-slate-200", !isCurrentMonth && "opacity-40", viewMode === "weekly" && "min-h-[120px]", isSelected && "bg-blue-100 border-blue-400 ring-2 ring-blue-300")}>

      <div className={cn("text-sm sm:text-base font-black mb-1 sm:mb-2 flex items-center justify-between", isToday(day) ? "text-blue-600" : "text-black")}>

        <span>{format(day, "d")}</span>

        {isToday(day) && <div className="w-2 h-2 rounded-full bg-blue-600" />}

        {isSelected && <div className="w-2 h-2 rounded-full bg-blue-500" />}

      </div>

      <div className="space-y-1">

        {activities.length > 2 ? (

          <Badge variant="secondary" className="w-full bg-slate-100 text-slate-700 border-slate-200 font-bold text-[10px] py-1 mb-1">{activities.length}+ AKTIVITAS</Badge>

        ) : activities.map((activity, idx) => {

          const done = isActivityDone(activity);
          let config = { color: "bg-slate-100 text-slate-700 border-slate-200", label: activity.label };

          if (activity.activityType === "berangkat") config = { color: done ? "bg-slate-300 text-slate-700 line-through" : "bg-blue-600 text-white", label: "Brkt" };
          else if (activity.activityType === "pulang") config = { color: done ? "bg-slate-300 text-slate-700 line-through" : "bg-emerald-500 text-white", label: "Plng" };
          else if (activity.activityType === "pulang_pax") config = { color: done ? "bg-slate-300 text-slate-700 line-through" : "bg-emerald-600 text-white", label: "Plng" };
          else if (activity.activityType === "beli_hp_pax") config = { color: done ? "bg-slate-300 text-slate-700 line-through" : "bg-amber-600 text-white", label: "Kirim" };
          else if (activity.activityType === "pembelian_unit") config = { color: done ? "bg-slate-300 text-slate-700 line-through" : "bg-amber-500 text-white", label: "Beli" };
          else if (activity.activityType === "transfer_uang") config = { color: done ? "bg-slate-300 text-slate-700 line-through" : "bg-purple-500 text-white", label: "TfU" };
          else if (activity.activityType === "pelunasan_biaya") config = { color: done ? "bg-slate-300 text-slate-700 line-through" : "bg-rose-500 text-white", label: "Lns" };

          const cellPerson = activity.travelerName ? maskName(activity.travelerName) : maskName(activity.profile?.name || "Jastiper");

          return (<div key={idx} className={cn("px-1 sm:px-2 py-1 rounded-lg text-[10px] font-semibold border truncate transition-transform active:scale-95", config.color)}><span className="sm:hidden">{config.label}</span><span className="hidden sm:inline">{config.label}: {cellPerson}</span></div>);

        })}

      </div>

    </div>

  );

}



function ActivityItem({ activity, onToggleDone, maskName }: { activity: any; onToggleDone: (activity: any) => void; maskName: (n: string) => string; }) {

  const [, setLocation] = useLocation();

  const [clickCount, setClickCount] = useState(0);

  const [showConfirm, setShowConfirm] = useState(false);

  const clickTimerRef = useRef<NodeJS.Timeout | null>(null);

  const isDone = activity.activityType === "berangkat" ? activity.batch.status !== "deal" : activity.activityType === "pulang" ? (activity.batch.status === "selesai" || activity.batch.status === "sampai") : activity.isCompleted;

  const typeLabel = activity.label || activity.activityType.replace(/_/g, " ").replace(/\b\w/g, l => l.toUpperCase());

  const displayLocation = (activity.activityType === "pulang_pax" || activity.activityType === "beli_hp_pax")
    ? (activity.route || activity.batch.city || activity.batch.country || "Pulang")
    : activity.batch.city && activity.batch.country
      ? `${activity.batch.city}, ${activity.batch.country}`
      : activity.batch.country || "Trip";
  const personName = activity.travelerName ? maskName(activity.travelerName) : maskName(activity.profile?.name || "Jastiper");
  const unitCount = activity.batch.unitCount || 0;

  const handleClick = () => {

    if (isDone) { setLocation(`/batch/${batchSeq(activity.batch.batchCode)}`); return; }

    if (clickTimerRef.current) { clearTimeout(clickTimerRef.current); setClickCount(0); }

    const newCount = clickCount + 1; setClickCount(newCount);

    if (newCount === 2) { setShowConfirm(true); setClickCount(0); }

    else { clickTimerRef.current = setTimeout(() => { setClickCount(0); }, 400); }

  };

  return (

    <>

      <div onClick={handleClick} className={cn("flex items-center gap-4 p-5 rounded-2xl border transition-all cursor-pointer group shadow-sm", isDone ? "bg-emerald-50 border-emerald-200" : "bg-white border-slate-200 hover:border-blue-400")}>

        <div className={cn("w-16 h-11 rounded-lg flex items-center justify-center shrink-0 border overflow-hidden", isDone ? "bg-white border-emerald-200" : "bg-white border-slate-200")}>
          <CountryFlag country={activity.batch.country || activity.batch.batchName} className="w-10 h-7 object-cover rounded-sm" />
        </div>

        <div className="flex-1 min-w-0">

          <div className="flex items-center justify-between mb-2">

            <h4 className={cn("font-black text-xl truncate transition-colors leading-tight text-black", !isDone && "group-hover:text-blue-600")}>{typeLabel} {displayLocation}</h4>

            {isDone && <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />}

          </div>

          <div className="flex items-center gap-3">

            <span className={cn("font-black text-base", isDone ? "text-black/60" : "text-black")}>{personName}</span>

            <span className="text-black/40">•</span>

            <span className={cn("font-bold text-sm", isDone ? "text-black/60" : "text-black/70")}>{format(activity.activityDate, "dd MMM yyyy")}</span>

          </div>

          <div className="flex items-center gap-2 mt-2">
            <div className={cn("whitespace-nowrap inline-flex items-center rounded-md border px-2.5 py-0.5 transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 hover-elevate border-transparent shadow-xs border-none font-black text-[10px] uppercase tracking-tight", isDone ? "bg-slate-100 text-slate-600" : "bg-blue-100 text-blue-700")}>{displayLocation}</div>
            <div className={cn("whitespace-nowrap inline-flex items-center rounded-md border px-2.5 py-0.5 transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 hover-elevate border-transparent shadow-xs border-none font-black text-[10px] uppercase tracking-tight", isDone ? "bg-slate-100 text-slate-600" : "bg-orange-100 text-orange-700")}>{unitCount} UNIT</div>
          </div>

          {(activity.activityType === "beli_hp_pax" || activity.activityType === "pulang_pax") && (
            <p className="mt-1.5 text-[10px] font-semibold text-black/40">
              {activity.activityType === "beli_hp_pax"
                ? "Batas beli & kirim HP (tanggal berangkat orang ini)"
                : "Jadwal tiba orang ini"}
            </p>
          )}

        </div>

        <button className={cn("inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 hover-elevate active-elevate-2 border border-transparent h-10 w-10 rounded-full shrink-0", isDone ? "text-emerald-400 hover:text-emerald-700" : "text-slate-300 hover:text-blue-500")} onClick={(e) => { e.stopPropagation(); setLocation(`/batch/${activity.batch.id}`); }}>
          <ArrowRight className="w-5 h-5" />
        </button>

      </div>

      <Dialog open={showConfirm} onOpenChange={setShowConfirm}>

        <DialogContent className="rounded-3xl p-8 max-w-md">

          <DialogHeader><DialogTitle className="text-2xl font-black text-black text-center">Konfirmasi Aktivitas</DialogTitle></DialogHeader>

          <div className="text-center py-6 space-y-4">

            <p className="text-lg font-medium text-black">Apakah aktivitas ini sudah dicek/diproses?</p>

            <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100">

              <p className="font-black text-lg text-black">{typeLabel} {displayLocation}</p>

              <p className="font-bold text-base text-black/70">{activity.travelerName ? maskName(activity.travelerName) : maskName(activity.profile?.name || "Jastiper")}</p>

            </div>

          </div>

          <div className="flex gap-3">

            <Button variant="outline" className="flex-1 h-12 rounded-2xl font-black text-base" onClick={() => setShowConfirm(false)}>Belum</Button>

            <Button className="flex-1 h-12 rounded-2xl font-black text-base" onClick={() => { setShowConfirm(false); onToggleDone(activity); }}>Ya, Sudah</Button>

          </div>

        </DialogContent>

      </Dialog>

    </>

  );

}



// ─── Main Dashboard ─────────────────────────────────────────────────────────

export default function Dashboard() {

  const [currentDate, setCurrentDate] = useState(new Date());

  const [viewMode, setViewMode] = useState<"weekly" | "monthly">("monthly");

  const [selectedDay, setSelectedDay] = useState<Date | null>(null);

  const [isBatchFormOpen, setIsBatchFormOpen] = useState(false);

  const [isSensorMode, setIsSensorMode] = useState(false);

  const [sortConfig, setSortConfig] = useState<{ key: string, direction: "asc" | "desc" } | null>({ key: "default", direction: "asc" });

  const [countryFilter, setCountryFilter] = useState<string>("all");
  const [unitStatusFilter, setUnitStatusFilter] = useState<"all" | "lengkap" | "belum">("all");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [activityFilter, setActivityFilter] = useState<"all" | "berangkat" | "pulang" | "pulang_pax" | "beli_hp_pax" | "pembelian_unit" | "transfer_uang" | "pelunasan_biaya">("all");
  const [currentPage, setCurrentPage] = useState(1);

  const [itemsPerPage, setItemsPerPage] = useState(10);

  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [showCompleted, setShowCompleted] = useState<"ongoing" | "completed" | "all">("ongoing");

  const [showCompletedClickCount, setShowCompletedClickCount] = useState(0);
  const showCompletedTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handleShowCompletedClick = () => {
    if (showCompletedTimerRef.current) {
      clearTimeout(showCompletedTimerRef.current);
      setShowCompletedClickCount((c) => c + 1);
      if (showCompletedClickCount + 1 >= 2) {
        // Double click — show all
        setShowCompleted("all");
        setShowCompletedClickCount(0);
        return;
      }
      showCompletedTimerRef.current = null;
    }
    if (showCompleted === "ongoing") {
      setShowCompleted("completed");
    } else if (showCompleted === "completed") {
      setShowCompleted("ongoing");
    } else {
      setShowCompleted("ongoing");
    }
    showCompletedTimerRef.current = setTimeout(() => {
      setShowCompletedClickCount(0);
      showCompletedTimerRef.current = null;
    }, 400);
  };

  const [weeklyUnits, setWeeklyUnits] = useState<{name: string, qty: number, details: {jastiper: string, batch: string, qty: number}[]}[]>([]);

  const [isLoadingWeekly, setIsLoadingWeekly] = useState(false);

  const [summarySort, setSummarySort] = useState<"qty-asc" | "qty-desc">("qty-desc");

  const [expandedRow, setExpandedRow] = useState<string | null>(null);



  const { data: profilesData } = useProfiles();

  const { data: batchesData } = useBatches();

  const updateBatch = useUpdateBatch();

  const { toast } = useToast();

  const profiles = profilesData?.profiles || [];

  const batches = batchesData?.batches || [];



  const monthStart = startOfMonth(currentDate);

  const monthEnd = endOfMonth(currentDate);

  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });

  const weekEnd = endOfWeek(currentDate, { weekStartsOn: 1 });

  // Batch yang "milik" periode yang sedang dilihat (pulang di bulan/minggu ini).
  // Satu aturan dipakai juga oleh kartu statistik & pill kuota supaya angkanya
  // konsisten: saat user pilih bulan lain, semua kartu ikut bulan itu.
  const periodBatches = useMemo(() => batches.filter((b: any) => {
    const compareDate = new Date(b.returnDate);
    return viewMode === "weekly"
      ? (compareDate >= weekStart && compareDate <= weekEnd)
      : isSameMonth(compareDate, currentDate);
  }), [batches, viewMode, currentDate, weekStart, weekEnd]);

  const periodMitraCount = useMemo(
    () => new Set(periodBatches.map((b: any) => b.profileId)).size,
    [periodBatches]
  );

  const periodPaxCount = useMemo(
    () => periodBatches.reduce((sum: number, b: any) => sum + Number(b.pax || 0), 0),
    [periodBatches]
  );



  const maskName = (name: string) => {

    if (!isSensorMode) return name;

    return name ? name.charAt(0) + "*".repeat(Math.max(0, name.length - 1)).substring(0, 5) : "";

  };



    const allJastipers = useMemo(() => {
    const result: any[] = [];
    profiles.forEach(p => {
      const pBatches = batches.filter(b => b.profileId === p.id);
      pBatches.forEach((batch, idx) => {
        const daysUntilIndo = Math.ceil((new Date(batch.returnDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
        result.push({ 
          profile: p, 
          batch, 
          totalUnits: (batch as any).unitCount || 0, 
          city: batch.city, 
          country: batch.country, 
          daysUntilIndo: Math.max(0, daysUntilIndo),
          isCompleted: batch.status === "selesai" || batch.status === "tutup"
        });
      });
    });
    return result;
  }, [profiles, batches]);



  const activeBatchesCount = periodBatches.filter(b => {

    const now = new Date();

    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    const departure = new Date(b.departureDate).toISOString().slice(0, 10);

    const returns = new Date(b.returnDate).toISOString().slice(0, 10);

    return departure <= today && returns >= today;

  }).length;



  const fetchWeeklySummary = async (overrideMode?: "weekly" | "monthly") => {

    setIsLoadingWeekly(true);

    const targetMode = overrideMode || viewMode;

    try {

      const batchesForSummary = batches.filter(b => {

        const compareDate = new Date(b.returnDate);

        return targetMode === "weekly" ? (compareDate >= weekStart && compareDate <= weekEnd) : isSameMonth(compareDate, currentDate);

      });

      if (batchesForSummary.length === 0) { setWeeklyUnits([]); setIsSummaryOpen(true); return; }

      const results = await Promise.allSettled(batchesForSummary.map(b => api.getBatch(b.id)));

      const aggregation: Record<string, { qty: number, details: {jastiper: string, batch: string, qty: number}[] }> = {};

      const cleanName = (n: string) => n.replace(/\\(.*?RMB\\)/gi, '').replace(/\\s+/g, ' ').trim().toUpperCase();

      results.forEach(res => {

        if (res.status === "fulfilled" && res.value) {

          const detail = res.value;

          const jastiperName = detail.profile?.name || "Unknown";

          const batchName = detail.batch?.batchName || "Trip";

          if (detail.costs) {

            detail.costs.forEach(cost => {

              if (cost.category === "Modal Unit (Stok)") {

                const key = cleanName(cost.itemName);

                const qty = Number(cost.quantity) || 1;

                if (!aggregation[key]) aggregation[key] = { qty: 0, details: [] };

                aggregation[key].qty += qty;

                aggregation[key].details.push({ jastiper: jastiperName, batch: batchName, qty });

              }

            });

          }

        }

      });

      setWeeklyUnits(Object.entries(aggregation).map(([name, data]) => ({ name, qty: data.qty, details: data.details })));

      setIsSummaryOpen(true);

    } catch (err) {

      toast({ title: "Gagal memuat rekap unit", description: err instanceof Error ? err.message : String(err), variant: "destructive" });

    } finally {

      setIsLoadingWeekly(false);

    }

  };



  const getActivitiesForDate = (date: Date) => {
    const activities: any[] = [];
    batches.forEach((batch) => {
      const dep = new Date(batch.departureDate), ret = new Date(batch.returnDate), profile = profiles.find(p => p.id === batch.profileId);

      const showBerangkat = activityFilter === "all" || activityFilter === "berangkat";
      const showPulang = activityFilter === "all" || activityFilter === "pulang";
      const showBeliHp = activityFilter === "all" || activityFilter === "beli_hp_pax";
      const showPembelian = activityFilter === "all" || activityFilter === "pembelian_unit";
      const showTransfer = activityFilter === "all" || activityFilter === "transfer_uang";
      const showPelunasan = activityFilter === "all" || activityFilter === "pelunasan_biaya";

      const hasPaxSchedule = (batch.optionalEvents || []).some((ev: any) => ev.type === "pulang_pax" && ev.date);

      if (showBerangkat && isSameDay(dep, date)) activities.push({ batch, profile, activityDate: dep, activityType: "berangkat", label: "Berangkat" });
      if (showPulang && !hasPaxSchedule && isSameDay(ret, date)) activities.push({ batch, profile, activityDate: ret, activityType: "pulang", label: "Pulang ke Indo" });

      (batch.optionalEvents || []).forEach((ev: any, evIdx: number) => {
        if (ev.type === "pulang_pax") {
          if (ev.date) {
            const evDate = new Date(ev.date);
            if (isSameDay(evDate, date) && showPulang) activities.push({ batch, profile, activityDate: evDate, activityType: "pulang_pax", label: "Pulang", isCompleted: ev.isCompleted, _originalDate: ev.date, _eventIndex: evIdx, travelerName: ev.travelerName, companionId: ev.companionId, route: ev.notes });
          }
          const deadline = ev.hpDeadline || (ev.date ? format(subDays(new Date(ev.date), HP_LEAD_DAYS), "yyyy-MM-dd") : "");
          if (deadline && !ev.isCompleted) {
            const [dy, dm, dd] = deadline.split("-").map(Number);
            const dlDate = new Date(dy, dm - 1, dd);
            if (isSameDay(dlDate, date) && showBeliHp) activities.push({ batch, profile, activityDate: dlDate, activityType: "beli_hp_pax", label: "Kirim HP", isCompleted: false, _originalDate: ev.date, _eventIndex: evIdx, travelerName: ev.travelerName, companionId: ev.companionId, route: ev.notes });
          }
          return;
        }
        if (!ev.date) return;
        const evDate = new Date(ev.date);
        if (!isSameDay(evDate, date)) return;
        if ((ev.type === "transfer_uang" || ev.type === "pembelian_unit" || ev.type === "pelunasan_biaya")) {
          if (ev.type === "transfer_uang" && showTransfer) activities.push({ batch, profile, activityDate: evDate, activityType: "transfer_uang", label: "Transfer Uang", isCompleted: ev.isCompleted, _originalDate: ev.date, _eventIndex: evIdx });
          if (ev.type === "pembelian_unit" && showPembelian) activities.push({ batch, profile, activityDate: evDate, activityType: "pembelian_unit", label: "Pembelian Unit", isCompleted: ev.isCompleted, _originalDate: ev.date, _eventIndex: evIdx });
          if (ev.type === "pelunasan_biaya" && showPelunasan) activities.push({ batch, profile, activityDate: evDate, activityType: "pelunasan_biaya", label: "Pelunasan Biaya", isCompleted: ev.isCompleted, _originalDate: ev.date, _eventIndex: evIdx });
        }
      });
    });
    return activities;
  };



  const isActivityDone = (a: any) =>
    a.activityType === "berangkat" ? a.batch.status !== "deal"
    : a.activityType === "pulang" ? (a.batch.status === "selesai" || a.batch.status === "sampai")
    : a.isCompleted;

  const handleToggleDone = async (activity: any) => {

    if (activity.activityType === "berangkat" || activity.activityType === "pulang") {
      const currentStatus = activity.batch.status;
      let newStatus = currentStatus === "deal" ? "berangkat" : currentStatus === "berangkat" ? "sampai" : "selesai";
      try {
        await updateBatch.mutateAsync({ id: activity.batch.id, data: { status: newStatus as any } });
        toast({ title: "Status Diperbarui" });
      } catch { toast({ title: "Gagal", variant: "destructive" }); }
    } else {
      // optional event: toggle isCompleted
      const currentEvents = activity.batch.optionalEvents || [];
      const idx = typeof activity._eventIndex === "number"
        ? activity._eventIndex
        : currentEvents.findIndex((e: any) => e.date === activity._originalDate && e.type === activity.activityType);
      if (idx === -1) { toast({ title: "Event tidak ditemukan", variant: "destructive" }); return; }
      const updatedEvents = [...currentEvents];
      updatedEvents[idx] = { ...updatedEvents[idx], isCompleted: !updatedEvents[idx].isCompleted };
      try {
        await updateBatch.mutateAsync({ id: activity.batch.id, data: { optionalEvents: updatedEvents } });
        toast({ title: "Aktivitas ditandai selesai" });
      } catch { toast({ title: "Gagal", variant: "destructive" }); }
    }

  };



  const getFilteredJastipers = () => {

    let result = allJastipers.filter(item => showCompleted === "all" ? true : showCompleted === "completed" ? item.isCompleted : !item.isCompleted);

    if (viewMode === "monthly" && selectedDay) {

      const batchIds = new Set(getActivitiesForDate(selectedDay).map(a => a.batch.id));

      result = result.filter(item => batchIds.has(item.batch.id));

    } else if (viewMode === "weekly") {

      const weekBatches = new Set(eachDayOfInterval({ start: weekStart, end: weekEnd }).flatMap(d => getActivitiesForDate(d)).map(a => a.batch.id));

      result = result.filter(item => weekBatches.has(item.batch.id));

    }

    if (countryFilter !== "all") result = result.filter(i => i.country === countryFilter);

    if (unitStatusFilter !== "all") {
      result = result.filter(i => {
        const lengkap = i.totalUnits >= ((i.batch as any).totalUnit || 0);
        return unitStatusFilter === "lengkap" ? lengkap : !lengkap;
      });
    }

    const q = searchTerm.trim().toLowerCase();
    if (q) {
      result = result.filter(i => {
        const targets = [
          i.profile?.name,
          i.batch?.batchCode,
          i.batch?.batchName,
          i.batch?.city,
          i.batch?.country,
          i.batch?.storeName,
        ];
        return targets.some(t => String(t || "").toLowerCase().includes(q));
      });
    }

    if (sortConfig) {

      result = [...result].sort((a, b) => {

        let aVal, bVal;

        if (sortConfig.key === "default") {
          const aComplete = a.totalUnits >= (a.batch.totalUnit || 0);
          const bComplete = b.totalUnits >= (b.batch.totalUnit || 0);
          if (aComplete !== bComplete) return aComplete ? 1 : -1;
          const aEv = (a.batch.optionalEvents || []).find((e: any) => e.type === "kirim_hp" || e.type === "pengiriman");
          const bEv = (b.batch.optionalEvents || []).find((e: any) => e.type === "kirim_hp" || e.type === "pengiriman");
          const aTime = aEv ? new Date(aEv.date).getTime() : Infinity;
          const bTime = bEv ? new Date(bEv.date).getTime() : Infinity;
          return aTime - bTime;
        } else if (sortConfig.key === "optionalEvents") {
          const aEv = (a.batch.optionalEvents || []).find((e: any) => e.type === "kirim_hp" || e.type === "pengiriman");
          const bEv = (b.batch.optionalEvents || []).find((e: any) => e.type === "kirim_hp" || e.type === "pengiriman");
          aVal = aEv ? new Date(aEv.date).getTime() : 0;
          bVal = bEv ? new Date(bEv.date).getTime() : 0;
        } else if (sortConfig.key === "status") {
          aVal = a.totalUnits >= (a.batch.totalUnit || 0) ? 1 : 0;
          bVal = b.totalUnits >= (b.batch.totalUnit || 0) ? 1 : 0;
        } else {
          aVal = a.daysUntilIndo;
          bVal = b.daysUntilIndo;
        }

        return sortConfig.direction === "asc" ? (aVal > bVal ? 1 : -1) : (aVal < bVal ? 1 : -1);

      });

    }

    return result;

  };



  const toggleSort = (key: string) => setSortConfig(sortConfig?.key === key ? (sortConfig.direction === "asc" ? { key, direction: "desc" } : null) : { key, direction: "asc" });



  const getDateRangeLabel = () => {

    if (viewMode === "monthly" && selectedDay) return format(selectedDay, "dd MMM yyyy");

    if (viewMode === "weekly") return `${format(weekStart, "dd MMM")} - ${format(weekEnd, "dd MMM yyyy")}`;

    return format(currentDate, "MMMM yyyy", { locale: localeId });

  };



  const paginatedJastipers = getFilteredJastipers().slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const totalPages = Math.ceil(getFilteredJastipers().length / itemsPerPage);

  const matchesActivityFilter = (a: any) =>
    activityFilter === "all"
      ? true
      : activityFilter === "pulang"
        ? (a.activityType === "pulang" || a.activityType === "pulang_pax")
        : a.activityType === activityFilter;

  const currentActivities = (viewMode === "monthly" && selectedDay)
    ? getActivitiesForDate(selectedDay).filter(a => matchesActivityFilter(a) && !isActivityDone(a))
    : eachDayOfInterval({ start: viewMode === "weekly" ? weekStart : monthStart, end: viewMode === "weekly" ? weekEnd : monthEnd })
        .flatMap(d => getActivitiesForDate(d))
        .filter(a => matchesActivityFilter(a) && !isActivityDone(a));



  let calendarDays = eachDayOfInterval({ start: startOfWeek(viewMode === "monthly" ? monthStart : weekStart, { weekStartsOn: 1 }), end: endOfWeek(viewMode === "monthly" ? monthEnd : weekEnd, { weekStartsOn: 1 }) });



  return (

    <div className="space-y-8 pb-20">

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">

        <div><h1 className="text-2xl sm:text-display text-ink">DASHBOARD</h1><p className="text-body text-gray-500 mt-2">Sistem Monitoring Jastiper</p></div>

        <Button className="rounded-2xl font-black text-sm uppercase tracking-wider h-14 px-10 shadow-lg" onClick={() => setIsBatchFormOpen(true)}><Plus className="w-5 h-5 mr-2" /> Batch Baru</Button>

      </div>



      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">

        <div className="xl:col-span-8 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">

          {[

            { label: "Aktif", value: activeBatchesCount, icon: Plane, color: "text-blue-600", bg: "bg-blue-50" },

            { label: "Dikirim", value: periodBatches.filter((b: any) => b.status === "kirim").length, icon: Truck, color: "text-orange-600", bg: "bg-orange-50" },

            { label: "Selesai", value: periodBatches.filter((b: any) => b.status === "selesai").length, icon: CheckCircle2, color: "text-emerald-700", bg: "bg-emerald-50" },

            { label: "Mitra", value: periodMitraCount, icon: Users, color: "text-primary", bg: "bg-primary/5" },

            { label: "Pax", value: periodPaxCount, icon: UserCheck, color: "text-violet-600", bg: "bg-violet-50" },

          ].map((stat, i) => (

            <Card key={i} className="border-none shadow-soft overflow-hidden group bg-white ring-1 ring-slate-100">

              <CardContent className="p-5 flex items-center gap-4">

                <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center shrink-0", stat.bg)}><stat.icon className={cn("w-6 h-6", stat.color)} /></div>

                <div><p className="text-sm font-black text-slate-500 uppercase tracking-wider leading-none">{stat.label}</p><p className="text-3xl font-black text-black mt-2 leading-none tabular-nums">{stat.value}</p></div>

              </CardContent>

            </Card>

          ))}

        </div>

        <div className="xl:col-span-4"><TargetPill month={format(currentDate, "yyyy-MM")} viewMode={viewMode} selectedDate={currentDate} /></div>

      </div>



      <div className="space-y-6">

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 w-full">

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border shadow-inner w-fit">
              {["monthly", "weekly"].map((v) => (<button key={v} onClick={() => setViewMode(v as any)} className={cn("px-8 py-3 rounded-xl text-sm font-black uppercase tracking-wider transition-all", viewMode === v ? "bg-blue-600 text-white shadow-md" : "text-slate-600 hover:text-slate-800")}>{v === "monthly" ? "Bulanan" : "Mingguan"}</button>))}
            </div>

            <div className="flex flex-wrap items-center gap-2 bg-slate-100/50 p-1.5 rounded-2xl border border-slate-200 shadow-inner">
              {[
                { id: "all", label: "Semua", color: "text-black", hover: "hover:bg-white", always: true },
                { id: "berangkat", label: "Berangkat", color: "text-blue-600", hover: "hover:bg-blue-50", always: true },
                { id: "pulang", label: "Pulang", color: "text-emerald-700", hover: "hover:bg-emerald-50", always: true },
                { id: "beli_hp_pax", label: "Kirim HP", color: "text-amber-600", hover: "hover:bg-amber-50", check: batches.some(b => (b.optionalEvents || []).some(e => e.type === "pulang_pax" && (e.hpDeadline || e.date))) },
                { id: "pembelian_unit", label: "Pembelian Unit", color: "text-amber-600", hover: "hover:bg-amber-50", check: batches.some(b => (b.optionalEvents || []).some(e => e.type === "pembelian_unit" && e.date)) },
                { id: "transfer_uang", label: "Transfer Uang", color: "text-purple-600", hover: "hover:bg-purple-50", check: batches.some(b => (b.optionalEvents || []).some(e => e.type === "transfer_uang" && e.date)) },
                { id: "pelunasan_biaya", label: "Pelunasan Biaya", color: "text-rose-600", hover: "hover:bg-rose-50", check: batches.some(b => (b.optionalEvents || []).some(e => e.type === "pelunasan_biaya" && e.date)) }
              ].filter(f => (f as any).always || (f as any).check).map((f: any) => (
                <button
                  key={f.id}
                  onClick={() => setActivityFilter(f.id as any)}
                  className={cn(
                    "inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all min-h-8 px-3 rounded-xl font-black text-[10px] uppercase tracking-wider",
                    activityFilter === f.id
                      ? "bg-white text-black shadow-sm border border-slate-200"
                      : cn("border border-transparent", f.color, f.hover)
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

        </div>



        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          <div className="lg:col-span-7 space-y-5">

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">

              <h2 className="text-xl sm:text-title flex items-center gap-3 text-ink"><div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg"><Calendar className="w-5 h-5" /></div>{viewMode === "monthly" ? "Kalender Bulanan" : "Kalender Mingguan"}</h2>

              <div className="flex items-center gap-2 relative z-10">

                <Button variant="outline" size="icon" className="h-10 w-10 rounded-xl" onClick={() => setCurrentDate(viewMode === "monthly" ? subMonths(currentDate, 1) : subWeeks(currentDate, 1))}><ChevronLeft className="w-4 h-4" /></Button>

                <div className="bg-slate-50 px-3 sm:px-5 py-2 rounded-xl border border-slate-100 min-w-[140px] sm:min-w-[160px] text-center font-black uppercase tracking-wider text-slate-600 text-xs sm:text-sm">{format(currentDate, "MMMM yyyy", { locale: localeId })}</div>

                <Button variant="outline" size="icon" className="h-10 w-10 rounded-xl" onClick={() => setCurrentDate(viewMode === "monthly" ? addMonths(currentDate, 1) : addWeeks(currentDate, 1))}><ChevronRight className="w-4 h-4" /></Button>

              </div>

            </div>

            <Card className="border-none shadow-soft bg-white rounded-[2.5rem] overflow-hidden ring-1 ring-slate-100"><CardContent className="p-2 sm:p-6"><div className="grid grid-cols-7 gap-1 sm:gap-3">{["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((day) => <div key={day} className="text-center text-[10px] sm:text-sm font-black text-black uppercase tracking-widest pb-1 sm:pb-4">{day}</div>)}{calendarDays.map((day) => <CalendarDay key={day.toISOString()} day={day} activities={viewMode === "monthly" && !isSameMonth(day, currentDate) ? [] : getActivitiesForDate(day)} onClick={() => { setSelectedDay(selectedDay && isSameDay(day, selectedDay) ? null : day); }} isCurrentMonth={isSameMonth(day, currentDate)} viewMode={viewMode} selectedDay={selectedDay} maskName={maskName} isActivityDone={isActivityDone} />)}</div></CardContent></Card>

          </div>

          <div className="lg:col-span-5 space-y-5">

            <div className="flex flex-wrap items-center justify-between gap-2 px-1"><h2 className="text-xl sm:text-title flex items-center gap-3 text-ink"><div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg"><Clock className="w-5 h-5" /></div>Aktivitas</h2><Badge variant="secondary" className="font-semibold text-label uppercase tracking-wider rounded-xl bg-blue-50 text-blue-600 px-4 py-2">{currentActivities.length} Misi</Badge></div>

            <div className="bg-slate-50 px-4 py-2 rounded-xl border border-slate-100"><span className="text-sm font-black uppercase tracking-wider text-slate-800">{getDateRangeLabel()}</span></div>

            <div className="space-y-3 max-h-[500px] overflow-y-auto custom-scrollbar">{currentActivities.length > 0 ? currentActivities.map((activity, i) => <ActivityItem key={i} activity={activity} onToggleDone={handleToggleDone} maskName={maskName} />) : <div className="py-20 text-center border-2 border-dashed rounded-[3rem] border-slate-200 bg-slate-50"><AlertCircle className="w-12 h-12 text-slate-300 mx-auto mb-4" /><p className="font-black text-slate-500 uppercase tracking-widest text-sm px-10">Tidak ada misi</p></div>}</div>

          </div>

        </div>

      </div>



      <div className="space-y-4 pt-10 border-t-2 border-dashed border-slate-200">

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">

          <h2 className="text-subtitle font-semibold text-ink px-1 flex items-center gap-2"><Users className="w-5 h-5" /> {showCompleted === "all" ? "Monitoring Semua Batch" : showCompleted === "completed" ? "History Batch Selesai" : "Monitoring Jastiper Aktif"}</h2>

          <div className="flex flex-wrap items-center gap-3">

            <button onClick={handleShowCompletedClick} className={cn("inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 hover-elevate active-elevate-2 border [border-color:var(--button-outline)] active:shadow-none min-h-8 rounded-full px-4 font-bold uppercase text-[11px] tracking-wider transition-all shadow-md bg-white border-slate-300 text-slate-900", showCompleted === "completed" && "bg-emerald-600 text-white border-emerald-500 shadow-emerald-200", showCompleted === "all" && "bg-violet-600 text-white border-violet-500 shadow-violet-200")}>{showCompleted === "ongoing" ? "Tampil: AKTIF" : showCompleted === "completed" ? "Tampil: SELESAI" : "Tampil: SEMUA"}</button>
            <button onClick={() => setIsSensorMode(!isSensorMode)} className={cn("inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 hover-elevate active-elevate-2 border [border-color:var(--button-outline)] active:shadow-none min-h-8 rounded-full px-4 font-bold uppercase text-[11px] tracking-wider transition-all shadow-md bg-white border-slate-300 text-slate-900", isSensorMode && "bg-red-600 text-white border-red-500 shadow-red-200")}>{isSensorMode ? "Sensor: AKTIF" : "Sensor: NON-AKTIF"}</button>


            <div className="relative z-10">

              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />

              <input
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                placeholder="Cari nama / kode batch / kota..."
                className="h-9 w-[200px] rounded-xl bg-white border border-slate-200 pl-9 pr-3 text-xs font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-medium focus:outline-none focus:ring-1 focus:ring-primary/30"
              />

            </div>

            <div className="flex items-center gap-2 relative z-10">

              <span className="text-[10px] font-black uppercase text-slate-500">Filter:</span>

              <Select value={countryFilter} onValueChange={(v) => { setCountryFilter(v); setCurrentPage(1); }}><SelectTrigger className="flex items-center justify-between whitespace-nowrap border px-3 py-1.5 shadow-sm ring-offset-background data-[placeholder]:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1 w-[130px] h-9 rounded-xl bg-white border-slate-200 font-bold text-xs uppercase text-slate-900"><SelectValue placeholder="Semua Negara" /></SelectTrigger><SelectContent className="rounded-xl border-none shadow-2xl"><SelectItem value="all" className="font-bold text-[10px] uppercase">Semua Negara</SelectItem><SelectItem value="China" className="font-bold text-[10px] uppercase">China</SelectItem><SelectItem value="Jepang" className="font-bold text-[10px] uppercase">Jepang</SelectItem><SelectItem value="Malaysia" className="font-bold text-[10px] uppercase">Malaysia</SelectItem></SelectContent></Select>

              <Select value={unitStatusFilter} onValueChange={(v) => { setUnitStatusFilter(v as any); setCurrentPage(1); }}><SelectTrigger className="flex items-center justify-between whitespace-nowrap border px-3 py-1.5 shadow-sm ring-offset-background data-[placeholder]:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1 w-[150px] h-9 rounded-xl bg-white border-slate-200 font-bold text-xs uppercase text-slate-900"><SelectValue placeholder="Semua Unit" /></SelectTrigger><SelectContent className="rounded-xl border-none shadow-2xl"><SelectItem value="all" className="font-bold text-[10px] uppercase">Semua Unit</SelectItem><SelectItem value="belum" className="font-bold text-[10px] uppercase">Unit Belum Lengkap</SelectItem><SelectItem value="lengkap" className="font-bold text-[10px] uppercase">Unit Lengkap</SelectItem></SelectContent></Select>

            </div>

            <div className="flex items-center gap-2 relative z-10">

              <span className="text-[10px] font-black uppercase text-slate-500">Tampil:</span>

              <Select value={String(itemsPerPage)} onValueChange={(val) => { setItemsPerPage(Number(val)); setCurrentPage(1); }}><SelectTrigger className="flex items-center justify-between whitespace-nowrap border px-3 py-1.5 shadow-sm ring-offset-background data-[placeholder]:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1 w-[72px] h-9 rounded-xl bg-white border-slate-200 font-bold text-xs uppercase text-slate-900"><SelectValue placeholder="10" /></SelectTrigger><SelectContent className="rounded-xl border-none shadow-2xl"><SelectItem value="5" className="font-bold text-[10px] uppercase">5</SelectItem><SelectItem value="10" className="font-bold text-[10px] uppercase">10</SelectItem><SelectItem value="25" className="font-bold text-[10px] uppercase">25</SelectItem><SelectItem value="50" className="font-bold text-[10px] uppercase">50</SelectItem><SelectItem value="100" className="font-bold text-[10px] uppercase">100</SelectItem></SelectContent></Select>

            </div>

          </div>

        </div>

        <div className="border text-card-foreground shadow border-none shadow-soft bg-white rounded-2xl overflow-hidden ring-1 ring-slate-100">
          <div className="p-0">
             <div className="overflow-x-auto">
                <table className="w-full text-left border-separate border-spacing-0">
                   <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                         <th className="px-4 py-3 text-xs font-black text-black uppercase tracking-wider border-b border-r border-slate-200">Jastiper</th>
                         <th className="px-4 py-3 text-xs font-black text-black uppercase tracking-wider border-b border-r border-slate-200">Batch / Trip</th>
                         <th className="px-4 py-3 text-xs font-black text-black uppercase tracking-wider border-b border-r border-slate-200">Negara & Kota</th>
                         <th className="px-4 py-3 text-xs font-black text-black uppercase tracking-wider text-center border-b border-r border-slate-200 cursor-pointer hover:text-blue-600 transition-colors" onClick={() => toggleSort("optionalEvents")}><div className="flex items-center justify-center gap-2">Tgl Pulang <ArrowUpDown className="w-4 h-4" /></div></th>
                         <th className="px-4 py-3 text-xs font-black text-black uppercase tracking-wider text-center border-b border-r border-slate-200">Unit</th>
                         <th className="px-4 py-3 text-xs font-black text-black uppercase tracking-wider text-right cursor-pointer hover:text-blue-600 transition-colors border-b border-r border-slate-200" onClick={() => toggleSort("daysUntilIndo")}><div className="flex items-center justify-end gap-2">Sampai Indo <ArrowUpDown className="w-4 h-4" /></div></th>
                         <th className="px-4 py-3 text-xs font-black text-black uppercase tracking-wider text-center cursor-pointer hover:text-blue-600 transition-colors border-b border-r border-slate-200" onClick={() => toggleSort("status")}><div className="flex items-center justify-center gap-2">Status Unit <ArrowUpDown className="w-4 h-4" /></div></th>
                         <th className="px-4 py-3 text-xs font-black text-black uppercase tracking-wider text-right border-b border-slate-200">Aksi</th>
                      </tr>
                   </thead>
                   <tbody className="divide-y divide-slate-100">
                      {paginatedJastipers.map((item: any, i) => {
                        const sendHPEvent = (item.batch.optionalEvents || []).find((e: any) => e.type === "kirim_hp" || e.type === "pengiriman");
                        const sendHPDate = sendHPEvent ? new Date(sendHPEvent.date) : null;
                        const isSendHPPassed = sendHPDate && isBefore(sendHPDate, startOfDay(new Date()));
                        const daysToHP = sendHPDate ? Math.ceil((sendHPDate.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)) : null;
                        const itemDisplayLocation = item.city && item.country ? `${item.city}, ${item.country}` : item.country || "—";
                        const itemStoreName = (item.batch as any).storeName ? ` @ ${(item.batch as any).storeName}` : "";

                        return (
                          <tr key={i} className="hover:bg-blue-50 transition-colors cursor-pointer group" onClick={() => window.location.href = `/batch/${batchSeq(item.batch.batchCode)}`}>
                             <td className="px-4 py-3 border-b border-r border-slate-100"><div className="flex items-center gap-2.5"><div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-black font-black text-xs">{item.profile.name.substring(0,2).toUpperCase()}</div><div><span className="font-bold text-sm text-black">{maskName(item.profile.name)}</span></div></div></td>
                             <td className="px-4 py-3 border-b border-r border-slate-100"><span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider bg-muted text-muted-foreground">{item.batch.batchCode}</span></td>
                             <td className="px-4 py-3 border-b border-r border-slate-100"><div className="flex items-center gap-3"><CountryFlag country={item.country} className="w-6 h-4" /><span className="text-xs font-semibold text-black uppercase tracking-tight">{itemDisplayLocation}</span></div></td>
                             <td className="px-4 py-3 text-center border-b border-r border-slate-100">
                                <div className="flex flex-col items-center gap-0.5">
                                  <span className="font-bold text-sm text-slate-900 uppercase tracking-tighter leading-none">{format(new Date(item.batch.returnDate), "dd MMM yyyy")}</span>
                                  <span className="text-[10px] font-semibold uppercase text-slate-500">Tgl Pulang</span>
                                </div>
                             </td>
                             <td className="px-4 py-3 text-center border-b border-r border-slate-100"><Badge className="bg-slate-100 text-black border-none font-semibold text-[11px] px-2 py-0.5">{item.totalUnits} / {(item.batch as any).totalUnit || 0} UNIT</Badge></td>
                             <td className="px-4 py-3 text-right border-b border-r border-slate-100"><div className="flex flex-col items-end gap-1"><span className="font-black text-sm text-slate-900 uppercase tracking-tighter leading-none">{format(new Date(item.batch.returnDate), "dd MMM yyyy")}</span><Badge className={cn("font-semibold text-[10px] uppercase border-none px-2 py-0.5", item.daysUntilIndo <= 2 ? "bg-orange-500 text-white shadow-sm" : "bg-slate-100 text-slate-600 border border-slate-200")}>{item.daysUntilIndo} HARI LAGI</Badge></div></td>
                             <td className="px-4 py-3 text-center border-b border-r border-slate-100">{item.totalUnits >= ((item.batch as any).totalUnit || 0) ? (<Badge className="bg-emerald-100 text-emerald-700 border-none font-semibold text-[11px] px-2 py-0.5 uppercase tracking-tight">LENGKAP</Badge>) : (<Badge className="bg-red-50 text-red-600 border border-red-100 font-semibold text-[11px] px-2 py-0.5 uppercase tracking-tight">BELUM LENGKAP</Badge>)}</td>
                             <td className="px-4 py-3 text-right border-b border-slate-100" onClick={(e) => e.stopPropagation()}><Link className="inline-flex" href={`/batch/${batchSeq(item.batch.batchCode)}`}><Button variant="ghost" size="icon" className="rounded-lg h-8 w-8 text-slate-300 hover:text-blue-500 transition-all"><ExternalLink className="w-4 h-4" /></Button></Link></td>
                          </tr>
                        );
                      })}
                   </tbody>
                </table>
             </div>
             <div className="bg-slate-50/50 px-4 py-3 border-t border-slate-100 flex items-center justify-between">
                <p className="text-xs font-black text-slate-500 uppercase tracking-widest">Halaman {currentPage} dari {totalPages || 1}</p>
                <div className="flex items-center gap-2 relative z-10">
                  <button className="inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 hover-elevate active-elevate-2 border [border-color:var(--button-outline)] shadow-xs active:shadow-none min-h-8 px-3 h-10 rounded-xl font-black text-[10px] uppercase tracking-wider border-slate-200" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}>Sebelumnya</button>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: totalPages || 1 }, (_, i) => i + 1).map(page => (
                      <button key={page} className={cn("inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 hover-elevate active-elevate-2 min-h-8 px-3 h-10 w-10 rounded-xl font-black text-xs", currentPage === page ? "bg-primary text-primary-foreground border border-primary-border shadow-lg" : "border [border-color:var(--button-outline)] shadow-xs active:shadow-none border-slate-200 text-slate-500")} onClick={() => setCurrentPage(page)}>{page}</button>
                    ))}
                  </div>
                  <button className="inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 hover-elevate active-elevate-2 border [border-color:var(--button-outline)] shadow-xs active:shadow-none min-h-8 px-3 h-10 rounded-xl font-black text-[10px] uppercase tracking-wider border-slate-200" onClick={() => setCurrentPage(p => Math.min(totalPages || 1, p + 1))} disabled={currentPage === totalPages || totalPages === 0}>Selanjutnya</button>
                </div>
             </div>
          </div>
        </div>

      </div>



      <Dialog open={isSummaryOpen} onOpenChange={setIsSummaryOpen}>

        <DialogContent className="rounded-[2rem] p-0 max-w-2xl bg-white border-none shadow-2xl overflow-hidden">

          <div className="bg-slate-900 px-8 py-8 text-white">

            <div className="flex items-center justify-between mb-2">

              <div className="flex items-center gap-3">

                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center"><Package className="w-5 h-5 text-white" /></div>

                <h2 className="text-xl sm:text-title text-ink">Rekap Unit Jastiper</h2>

              </div>

              <Button variant="ghost" size="icon" className="text-white/40 hover:text-white hover:bg-white/10 rounded-full" onClick={() => setIsSummaryOpen(false)}><X className="w-5 h-5" /></Button>

            </div>

            <p className="text-xs font-bold text-white/50 uppercase tracking-widest">{getDateRangeLabel()}</p>

          </div>

          <div className="p-8 space-y-6">

            <div className="flex items-center justify-between">

               <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border w-fit">

                  {["monthly", "weekly"].map((v) => (<button key={v} onClick={() => { setViewMode(v as any); fetchWeeklySummary(v as any); }} className={cn("px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all", viewMode === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-800")}>{v === "monthly" ? "Bulanan" : "Mingguan"}</button>))}

               </div>

               <div className="flex items-center gap-2 relative z-10">

                  <span className="text-[10px] font-black text-slate-500 uppercase">Urut:</span>

                  <Button variant="outline" size="sm" className="h-8 rounded-lg text-[10px] font-black uppercase border-slate-200" onClick={() => setSummarySort(s => s === "qty-desc" ? "qty-asc" : "qty-desc")}>Jumlah {summarySort === "qty-desc" ? "↓" : "↑"}</Button>

               </div>

            </div>

            <div className="border rounded-2xl overflow-hidden border-slate-100 bg-slate-50/30">

              <table className="w-full text-left border-collapse">

                <thead><tr className="bg-slate-50/80 border-b border-slate-100"><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-wider">No</th><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-wider">Model iPhone</th><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-wider">Sumber</th><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-wider text-right">Total</th></tr></thead>

                <tbody className="divide-y divide-slate-100 bg-white">

                  {weeklyUnits.length > 0 ? ([...weeklyUnits].sort((a,b) => summarySort === "qty-desc" ? b.qty - a.qty : a.qty - b.qty).map((u, i) => {

                    const isExpanded = expandedRow === u.name;

                    return (

                      <React.Fragment key={i}>

                        <tr className={cn("hover:bg-slate-50/50 transition-all cursor-pointer group", isExpanded && "bg-slate-50/80")} onClick={() => setExpandedRow(isExpanded ? null : u.name)}>

                          <td className="px-6 py-5 text-xs font-bold text-slate-500 w-12">{i + 1}</td>

                          <td className="px-6 py-5"><div className="flex items-center gap-3"><ChevronDown className={cn("w-4 h-4 text-slate-300 transition-transform duration-300", isExpanded && "rotate-180 text-blue-600")} /><div><p className="text-sm font-black text-slate-900 group-hover:text-indigo-600 transition-colors uppercase tracking-tight">{u.name}</p>{u.name.length < 10 && <Badge variant="outline" className="mt-1 text-[10px] border-orange-200 text-orange-600 font-bold bg-orange-50/50 uppercase">Data Kurang Lengkap</Badge>}</div></div></td>

                          <td className="px-6 py-5"><div className="flex flex-wrap gap-1">{Array.from(new Set(u.details.map(d => d.jastiper))).map((s, idx) => (<Badge key={idx} variant="secondary" className="bg-blue-50 text-blue-700 border-none text-[10px] font-black px-2 py-0.5">{s}</Badge>))}</div></td>

                          <td className="px-6 py-5 text-right"><span className={cn("inline-flex items-center px-4 py-2 rounded-xl text-xs font-black transition-all shadow-sm", isExpanded ? "bg-blue-600 text-white shadow-blue-100" : "bg-slate-100 text-slate-900")}>{u.qty}</span></td>

                        </tr>

                        {isExpanded && (<tr className="bg-slate-50/30"><td colSpan={4} className="p-0"><div className="px-12 py-6 space-y-4 animate-in slide-in-from-top-2 duration-300"><p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-2">Rincian Per Batch</p><div className="grid grid-cols-1 gap-2">{u.details.map((d, idx) => (<div key={idx} className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-100 shadow-sm"><div className="flex flex-col"><span className="text-xs font-black text-slate-900 uppercase tracking-tight">{d.batch}</span><span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{d.jastiper}</span></div><Badge className="bg-indigo-50 text-indigo-700 border-none font-black px-4 py-1.5 rounded-lg text-xs">{d.qty} UNIT</Badge></div>))}</div></div></td></tr>)}

                      </React.Fragment>

                    );

                  })) : (<tr><td colSpan={4} className="px-6 py-12 text-center"><AlertCircle className="w-8 h-8 text-slate-200 mx-auto mb-3" /><p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Tidak ada data unit</p></td></tr>)}

                </tbody>

                {weeklyUnits.length > 0 && (<tfoot><tr className="bg-slate-50/80"><td colSpan={3} className="px-6 py-5 text-xs font-black text-slate-900 uppercase">Total Keseluruhan</td><td className="px-6 py-5 text-right"><span className="text-xl font-black text-indigo-600">{weeklyUnits.reduce((a, b) => a + b.qty, 0)} UNIT</span></td></tr></tfoot>)}

              </table>

            </div>

            <Button className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs uppercase tracking-[0.2em] shadow-lg shadow-slate-200" onClick={() => setIsSummaryOpen(false)}>Selesai Review</Button>

          </div>

        </DialogContent>

      </Dialog>

      <ChatRoom />

      <BatchFormDialog open={isBatchFormOpen} onOpenChange={setIsBatchFormOpen} />

    </div>

  );

}



function ExternalLink(props: any) {

  return (

    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>

      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />

      <polyline points="15 3 21 3 21 9" /><line x1="10" x2="21" y1="14" y2="3" />

    </svg>

  );

}

