import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { format, parseISO, isValid, isBefore, startOfDay } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { useToast } from "@/hooks/use-toast";
import { StoreCombobox, normalizeStoreName } from "@/components/store-combobox";
import {
  useCreateBatch,
  useUpdateBatch,
  useProfiles,
  useBatches,
  useCreateProfile,
  useUpdateProfile,
  useRecommendLogistics,
  useCities,
  useCreateCity,
  useCompanions,
  useCreateCompanion,
  useBatch,
  type StoreType,
  type JastiperBatch
} from "@/hooks/use-api";
import { Loader2, Globe, MapPin, Calendar, Smartphone, Store, CheckCircle2, ChevronDown, Info, AlertTriangle, TrendingUp, Plus, Search, X, AtSign, Users } from "lucide-react";
import { cn, batchSeq } from "@/lib/utils";

interface BatchFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editBatch?: JastiperBatch;
}

const COUNTRIES = ["China", "Jepang", "Singapura", "Malaysia", "Thailand", "Vietnam", "Korea", "Hongkong", "Taiwan"];

// Nama store disimpan sebagai "NAMA (Offline) & NAMA (Online)".
// Satu batch boleh belanja di beberapa store, jadi semua nama dikembalikan.
function parseStoreNames(raw: string, kind: "Offline" | "Online"): string[] {
  return raw
    .split("&")
    .map((part) => part.trim())
    .map((part) => {
      const match = part.match(/^(.*?)\s*\((Offline|Online)\)\s*$/);
      return match && match[2] === kind ? match[1].trim() : null;
    })
    .filter((name): name is string => !!name);
}

// Batch lama bisa menyimpan nama polos tanpa sufiks "(Offline)"/"(Online)".
const METHOD_LABELS = [
  "kirim hp", "kirimhp", "offline store", "online store",
  "offline + online store", "kirim hp + offline store", "kirim hp + online store",
];

function legacyStoreName(raw: string): string {
  const value = raw.trim();
  if (!value || value.includes("(")) return "";
  if (METHOD_LABELS.includes(value.toLowerCase())) return "";
  return value;
}

/**
 * Daftar input yang bisa ditambah berkali-kali — dipakai untuk setiap metode
 * pengadaan (mis. belanja di 2 atau 4 offline store dalam satu batch).
 */
function MultiStoreInput({
  type,
  values,
  onChange,
  placeholder,
  country,
  emptyLabel,
  addLabel,
}: {
  type: StoreType;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
  country: string;
  emptyLabel: string;
  addLabel: string;
}) {
  const setAt = (index: number, value: string) => {
    const next = [...values];
    next[index] = value;
    onChange(next);
  };
  const removeAt = (index: number) => {
    onChange(values.filter((_, i) => i !== index));
  };

  // Selalu ada minimal satu baris input supaya metode aktif tidak pernah kosong total.
  const rows = values.length > 0 ? values : [""];
  const addAt = () => {
    onChange([...rows, ""]);
  };

  return (
    <div className="space-y-2">
      {rows.map((value, index) => (
        <div key={index} className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <StoreCombobox
              type={type}
              value={value}
              onChange={(v) => setAt(index, v)}
              placeholder={placeholder}
              country={country}
              emptyLabel={emptyLabel}
            />
          </div>
          {values.length > 0 && (
            <button
              type="button"
              onClick={() => removeAt(index)}
              aria-label={`Hapus ${value || "entri"}`}
              className="shrink-0 h-10 w-10 rounded-xl border border-input bg-white flex items-center justify-center text-muted-foreground hover:text-destructive hover:border-destructive/40 hover:bg-destructive/5 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={addAt}
        className="w-full h-10 rounded-xl border border-dashed border-primary/40 bg-primary/5 text-primary text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-primary/10 hover:border-primary transition-colors"
      >
        <Plus className="w-3.5 h-3.5" /> {addLabel}
      </button>
    </div>
  );
}

function DatePicker({
  value,
  onChange,
  placeholder = "Pilih tanggal",
  disabledDays,
  disabled
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  disabledDays?: (date: Date) => boolean;
  disabled?: boolean;
}) {
  const dateValue = value ? parseISO(value) : undefined;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant={"outline"}
          disabled={disabled}
          className={cn(
            "h-12 w-full justify-start text-left font-medium text-sm rounded-xl border-input hover:bg-slate-50 transition-all",
            !value && "text-muted-foreground",
            value && "border-primary/30 bg-primary/5 text-black font-bold",
            disabled && "opacity-60 cursor-not-allowed hover:bg-white"
          )}
        >
          <Calendar className="mr-2 h-4 w-4 text-black" />
          {value && isValid(dateValue) ? format(dateValue as Date, "dd/MM/yyyy") : <span>{placeholder}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[340px] p-0 rounded-2xl border border-muted shadow-2xl overflow-hidden bg-white" align="start">
        <div className="p-5 bg-primary text-white border-b border-muted">
          <p className="text-[10px] font-black uppercase tracking-[0.2em]">Kalender Perjalanan</p>
          <p className="text-lg font-black mt-1">
            {value && isValid(dateValue) ? format(dateValue as Date, "dd MMMM yyyy", { locale: localeId }) : "Pilih Tanggal"}
          </p>
        </div>
        <CalendarComponent
          mode="single"
          selected={dateValue}
          onSelect={(date) => {
            if (date) {
              onChange(format(date, "yyyy-MM-dd"));
            }
          }}
          disabled={disabledDays}
          initialFocus
          locale={localeId}
          className="p-4 [--cell-size:2.8rem]"
        />
      </PopoverContent>
    </Popover>
  );
}

export function BatchFormDialog({ open, onOpenChange, editBatch }: BatchFormDialogProps) {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const createBatch = useCreateBatch();
  const updateBatch = useUpdateBatch();
  const createProfile = useCreateProfile();
  const updateProfile = useUpdateProfile();
  const recommendLogistics = useRecommendLogistics();
  const createCity = useCreateCity();
  const { data: profilesData } = useProfiles();
  const { data: batchesData } = useBatches();

  const [jastiperMode, setJastiperMode] = useState<"existing" | "new">("existing");
  const [batchSearch, setBatchSearch] = useState("");
  const [batchDropdownOpen, setBatchDropdownOpen] = useState(false);
  const [cityPopoverOpen, setCityPopoverOpen] = useState(false);
  const [citySearch, setCitySearch] = useState("");
  const [countryPopoverOpen, setCountryPopoverOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState("");
  const [editProfileWhatsapp, setEditProfileWhatsapp] = useState("");
  const [editProfileInstagram, setEditProfileInstagram] = useState("");
  const [editProfileThreads, setEditProfileThreads] = useState("");
  // Kawan jastiper: id null = nama yang belum disimpan (jastiper baru dibuat saat submit)
  const [selectedCompanions, setSelectedCompanions] = useState<Array<{ id: number | null; name: string }>>([]);
  const [companionSearch, setCompanionSearch] = useState("");
  const [companionDropdownOpen, setCompanionDropdownOpen] = useState(false);
  // Keberangkatan bareng atau tiap orang beda tanggal (muncul kalau pax > 2 / unit > 2)
  const [departureMode, setDepartureMode] = useState<"bersama" | "beda_beda">("bersama");
  // Pulang di tanggal yang sama dengan berangkat, atau di tanggal lain
  const [sameDayTrip, setSameDayTrip] = useState(false);
  const [prevReturnDate, setPrevReturnDate] = useState("");
  const [formData, setFormData] = useState({
    profileId: "",
    newJastiperName: "",
    phoneNumber: "",
    instagram: "",
    threadsUsername: "",
    country: "",
    city: "",
    offlineStoreNames: [] as string[],
    onlineStoreNames: [] as string[],
    departureDate: "",
    returnDate: "",
    procurementMethods: [] as string[],
    senders: [] as string[],
    unitQuota: "5",
    notes: "",
  });

  const { data: citiesData } = useCities(formData.country);

  const profiles = profilesData?.profiles || [];
  const batches = batchesData?.batches || [];
  const apiCities = citiesData?.cities || [];
  const editProfile = editBatch ? profiles.find((p: any) => p.id === editBatch.profileId) : null;

  // Kawan milik jastiper terpilih saja — tidak boleh dipakai batch jastiper lain
  const companionProfileId = editBatch
    ? editBatch.profileId
    : jastiperMode === "existing" && formData.profileId
      ? parseInt(formData.profileId)
      : null;

  const { data: companionsData } = useCompanions(companionProfileId);
  const { data: editBatchDetail } = useBatch(editBatch?.id || 0);
  const createCompanion = useCreateCompanion();

  const existingCompanions = companionsData?.companions || [];
  const selectedCompanionIds = selectedCompanions
    .map((c) => c.id)
    .filter((id): id is number => id !== null);
  const filteredCompanions = existingCompanions.filter(
    (c) =>
      !selectedCompanionIds.includes(c.id) &&
      c.name.toLowerCase().includes(companionSearch.trim().toLowerCase()),
  );
  const canCreateCompanion =
    companionSearch.trim().length > 0 &&
    !existingCompanions.some((c) => c.name.toLowerCase() === companionSearch.trim().toLowerCase()) &&
    !selectedCompanions.some((c) => c.name.toLowerCase() === companionSearch.trim().toLowerCase());

  const addCompanion = (companion: { id: number | null; name: string }) => {
    setSelectedCompanions((prev) =>
      prev.some((p) => p.name.toLowerCase() === companion.name.toLowerCase()) ? prev : [...prev, companion],
    );
    setCompanionSearch("");
  };

  const removeCompanion = (companion: { id: number | null; name: string }) => {
    setSelectedCompanions((prev) => prev.filter((p) => p.name !== companion.name));
  };

  const handleCreateCompanion = async () => {
    const name = companionSearch.trim();
    if (!name) return;
    if (companionProfileId) {
      try {
        const res = await createCompanion.mutateAsync({ profileId: companionProfileId, name });
        addCompanion({ id: res.companion.id, name: res.companion.name });
      } catch (err: any) {
        toast({
          title: "Gagal menambah kawan",
          description: err?.error || err?.message || "Terjadi kesalahan",
          variant: "destructive",
        });
        return;
      }
    } else {
      // Jastiper baru dibuat saat submit — nama ditahan dulu
      addCompanion({ id: null, name });
    }
    setCompanionSearch("");
    setCompanionDropdownOpen(false);
  };

  const [aiRecommendation, setAiRecommendation] = useState<{ name: string; reason: string } | null>(null);

  // Pre-fill data if editing
  useEffect(() => {
    if (editBatch && open) {
      const notes = editBatch.notes || "";
      let procurement: string[] = [];
      let senders: string[] = [];
      let quota = String(editBatch.totalUnit || 5);

      const storeNameRaw = (editBatch as any).storeName || editBatch.procurementMethod || "";
      if (notes.includes("Online Store") || storeNameRaw.includes("(Online)")) {
        procurement.push("online_store");
      }
      if (notes.includes("Offline Store") || storeNameRaw.includes("(Offline)")) {
        procurement.push("offline_store");
      }
      if (notes.includes("Kirim HP")) {
        procurement.push("sent_hp");
        const shipMatch = notes.match(/Kirim HP oleh (.*?)(?:\s*\+|\n|\\)/);
        if (shipMatch) {
          senders = shipMatch[1].split("&").map((s) => s.trim()).filter(Boolean);
        }
      }
      if (procurement.length === 0) procurement.push("offline_store");

      let offlineStoreNames = parseStoreNames(storeNameRaw, "Offline");
      let onlineStoreNames = parseStoreNames(storeNameRaw, "Online");
      if (offlineStoreNames.length === 0 && onlineStoreNames.length === 0) {
        const legacy = legacyStoreName(storeNameRaw);
        if (legacy) {
          if (procurement.includes("online_store") && !procurement.includes("offline_store")) {
            onlineStoreNames = [legacy];
          } else {
            offlineStoreNames = [legacy];
          }
        }
      }

      const quotaMatch = notes.match(/Kuota: (\d+) Unit/);
      if (quotaMatch) quota = quotaMatch[1];

      const cleanNotes = notes.replace(/Metode:.*$/m, "").replace(/Kuota:.*$/m, "").trim();

      setFormData({
        profileId: String(editBatch.profileId),
        newJastiperName: "",
        phoneNumber: "",
        instagram: "",
        threadsUsername: editProfile?.threadsUsername || "",
        country: editBatch.country || "",
        city: editBatch.city || "",
        offlineStoreNames,
        onlineStoreNames,
        departureDate: editBatch.departureDate,
        returnDate: editBatch.returnDate,
        procurementMethods: procurement,
        senders,
        unitQuota: quota,
        notes: cleanNotes,
      });
      setEditProfileWhatsapp(editProfile?.whatsapp || "");
      setEditProfileInstagram(editProfile?.instagram || "");
      setEditProfileThreads(editProfile?.threadsUsername || "");
      setJastiperMode("existing");
      setSameDayTrip(!!editBatch.departureDate && editBatch.departureDate === editBatch.returnDate);
      setPrevReturnDate(editBatch.returnDate || "");
    } else if (!open) {
      // Reset form when closed
      setFormData({
        profileId: "",
        newJastiperName: "",
        phoneNumber: "",
        instagram: "",
        threadsUsername: "",
        country: "",
        city: "",
        offlineStoreNames: [] as string[],
        onlineStoreNames: [] as string[],
        departureDate: "",
        returnDate: "",
        procurementMethods: [],
        senders: [] as string[],
        unitQuota: "5",
        notes: "",
      });
      setJastiperMode("existing");
      setCitySearch("");
      setCountrySearch("");
      setBatchSearch("");
      setBatchDropdownOpen(false);
      setEditProfileWhatsapp("");
      setEditProfileInstagram("");
      setEditProfileThreads("");
      setSelectedCompanions([]);
      setCompanionSearch("");
      setCompanionDropdownOpen(false);
      setSameDayTrip(false);
      setPrevReturnDate("");
    }
  }, [editBatch, open]);

  // Isi list kawan dari batch yang sedang diedit
  useEffect(() => {
    if (!open || !editBatch) return;
    const list = editBatchDetail?.companions || [];
    if (list.length === 0) return;
    setSelectedCompanions(list.map((c) => ({ id: c.id, name: c.name })));
  }, [editBatchDetail?.companions, open, editBatch]);

  // Real AI Recommendation Logic via OpenRouter API
  useEffect(() => {
    let isMounted = true;
    if (formData.country === "China" && formData.procurementMethods.includes("sent_hp") && formData.city) {
      // Only trigger if not already pre-filled during edit or if city changed
      if (!editBatch || formData.city !== editBatch.city) {
        setAiRecommendation(null);
        recommendLogistics.mutate(formData.city, {
          onSuccess: (data) => {
            if (isMounted) {
              setAiRecommendation({ 
                name: data.recommendedSender, 
                reason: data.reason 
              });
              const senderKey = data.recommendedSender.includes("Isna") ? "Isna - Nanjing" : "Alika - Guangzhou";
              setFormData(prev => ({ ...prev, senders: prev.senders.length ? prev.senders : [senderKey] }));
            }
          },
          onError: () => {
            if (isMounted) {
              toast({ title: "Gagal mendapatkan rekomendasi AI", variant: "destructive" });
            }
          }
        });
      }
    } else {
      setAiRecommendation(null);
    }
    return () => { isMounted = false; };
  }, [formData.city, formData.procurementMethods, formData.country]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let targetProfileId: number | undefined;

    try {
      if (jastiperMode === "new") {
        if (!formData.newJastiperName || !formData.phoneNumber) {
          toast({ title: "Mohon isi nama dan nomor telepon jastiper baru", variant: "destructive" });
          return;
        }
        
        const result = await createProfile.mutateAsync({
          name: formData.newJastiperName,
          whatsapp: formData.phoneNumber,
          instagram: formData.instagram,
          threadsUsername: formData.threadsUsername
        });
        
        targetProfileId = (result as any).id || (result as any).profile?.id;
      } else {
        if (!formData.profileId) {
          toast({ title: "Pilih jastiper terlebih dahulu", variant: "destructive" });
          return;
        }
        targetProfileId = parseInt(formData.profileId);
      }

      if (!targetProfileId) {
        throw new Error("Gagal mendapatkan ID Jastiper");
      }

      // Kawan yang namanya ditahan (jastiper baru dibuat) disimpan dulu ke jastiper barunya
      const companionIds: number[] = selectedCompanions
        .map((c) => c.id)
        .filter((id): id is number => id !== null);
      const resolvedCompanions: Array<{ id: number; name: string }> = selectedCompanions
        .filter((c): c is { id: number; name: string } => c.id !== null)
        .map((c) => ({ id: c.id as number, name: c.name }));
      for (const pending of selectedCompanions.filter((c) => c.id === null)) {
        try {
          const res = await createCompanion.mutateAsync({ profileId: targetProfileId, name: pending.name });
          companionIds.push(res.companion.id);
          resolvedCompanions.push({ id: res.companion.id, name: pending.name });
        } catch {
          // Diabaikan, form tetap tersimpan tanpa companion ini
        }
      }

      const country = formData.country;
      const city = formData.city;
      
      let batchName = editBatch?.batchName;
      if (!editBatch) {
        let countryCode = country.substring(0, 3).toUpperCase();
        if (country === "China") countryCode = "CHN";
        else if (country === "Jepang") countryCode = "JPN";
        else if (country === "Malaysia") countryCode = "MYS";
        
        const countryBatchesCount = batches.filter(b => b.batchName.startsWith(countryCode)).length;
        batchName = `${countryCode}#${String(countryBatchesCount + 1).padStart(3, '0')}`;
      }

      const depDate = parseISO(formData.departureDate);
      const retDate = parseISO(formData.returnDate);
      if (isBefore(retDate, depDate)) {
        toast({ title: "Logika Tanggal Salah", description: "Tanggal pulang tidak boleh sebelum tanggal berangkat!", variant: "destructive" });
        return;
      }

      const onlineStoreNames = formData.procurementMethods.includes("online_store")
        ? formData.onlineStoreNames.map((s) => s.trim()).filter(Boolean)
        : [];
      const offlineStoreNames = formData.procurementMethods.includes("offline_store")
        ? formData.offlineStoreNames.map((s) => s.trim()).filter(Boolean)
        : [];
      const senderNames = formData.procurementMethods.includes("sent_hp")
        ? formData.senders.map((s) => s.trim()).filter(Boolean)
        : [];

      const storeNameVal = [
        ...onlineStoreNames.map((name) => `${name} (Online)`),
        ...offlineStoreNames.map((name) => `${name} (Offline)`),
      ].join(' & ');

      // Label metode mengikuti semantik Telegram bot (normalizeMethod), bukan nama store,
      // supaya kolom procurement_method tidak menduplikasi store_name.
      const methodLabel = (() => {
        const parts: string[] = [];
        if (formData.procurementMethods.includes("sent_hp")) parts.push("Kirim HP");
        const hasOnline = formData.procurementMethods.includes("online_store");
        const hasOffline = formData.procurementMethods.includes("offline_store");
        if (hasOnline && hasOffline) parts.push("Offline + Online Store");
        else if (hasOffline) parts.push("Offline Store");
        else if (hasOnline) parts.push("Online Store");
        return parts.join(" + ") || undefined;
      })();

      // Offline dan online tidak boleh menunjuk seller yang sama.
      const sameStoreSeller = offlineStoreNames.some((offline) =>
        onlineStoreNames.some((online) => normalizeStoreName(offline) === normalizeStoreName(online))
      );
      if (sameStoreSeller) {
        toast({
          title: "Nama store dobel",
          description: "Nama store offline dan online tidak boleh sama untuk seller yang sama.",
          variant: "destructive",
        });
        return;
      }

      const hasStore = offlineStoreNames.length > 0 || onlineStoreNames.length > 0;

      const payload = {
        profileId: targetProfileId,
        batchName: batchName!,
        country,
        city: city,
        storeName: hasStore ? storeNameVal : null,
        departureDate: formData.departureDate,
        returnDate: formData.returnDate,
        totalUnit: parseInt(formData.unitQuota) || 0,
        procurementMethod: methodLabel,
        sentHpSeller: formData.procurementMethods.includes("sent_hp") && senderNames.length
          ? senderNames.join(' & ')
          : null,
        status: editBatch?.status || "deal",
        companionIds,
        notes: `Metode: ${formData.procurementMethods.includes("sent_hp") ? 'Kirim HP oleh ' + senderNames.join(' & ') + (hasStore ? ' + ' : '') : ''}${formData.procurementMethods.includes("online_store") && formData.procurementMethods.includes("offline_store") ? 'Online Store & Offline Store' : formData.procurementMethods.includes("online_store") ? 'Online Store' : formData.procurementMethods.includes("offline_store") ? 'Offline Store' : ''}
Kuota: ${formData.unitQuota} Unit
${formData.notes}`,
      };

      let result;
      if (editBatch) {
        result = await updateBatch.mutateAsync({ id: editBatch.id, data: payload });
        // Update profile WA/Instagram if changed
        if (editProfile && (
          editProfileWhatsapp !== (editProfile.whatsapp || "") ||
          editProfileInstagram !== (editProfile.instagram || "") ||
          editProfileThreads !== (editProfile.threadsUsername || "")
        )) {
          await updateProfile.mutateAsync({
            id: editProfile.id,
            data: {
              ...(editProfileWhatsapp !== (editProfile.whatsapp || "") ? { whatsapp: editProfileWhatsapp } : {}),
              ...(editProfileInstagram !== (editProfile.instagram || "") ? { instagram: editProfileInstagram } : {}),
              ...(editProfileThreads !== (editProfile.threadsUsername || "") ? { threadsUsername: editProfileThreads } : {}),
            },
          });
        }
        toast({ title: "Data batch berhasil diperbarui!" });
      } else {
        result = await createBatch.mutateAsync(payload);

        // Keberangkatan beda-beda: siapkan jadwal per orang (tanggal diisi nanti di Timeline).
        if (departureMode === "beda_beda" && (result as any)?.batch) {
          const created = (result as any).batch;
          const jastiperName = jastiperMode === "new"
            ? formData.newJastiperName
            : (profiles.find((p: any) => String(p.id) === formData.profileId)?.name || "");
          const paxEvents = [
            {
              type: "pulang_pax", date: "", notes: "", companionId: null,
              travelerName: jastiperName, isCompleted: false, isDeparted: false,
            },
            ...resolvedCompanions.map((c) => ({
              type: "pulang_pax", date: "", notes: "", companionId: c.id,
              travelerName: c.name, isCompleted: false, isDeparted: false,
            })),
          ];
          await updateBatch.mutateAsync({
            id: created.id,
            data: { optionalEvents: [...(created.optionalEvents || []), ...paxEvents] },
          });
        }
        toast({ title: "Batch baru berhasil dibuat!" });
      }

      onOpenChange(false);

      // Redirect to the batch detail page if it's new
      if (!editBatch && result && (result as any).id) {
        setLocation(`/batch/${batchSeq((result as any).batch?.batchCode)}`);
      }
    } catch (err: any) {
      console.error("Form submission error:", err);
      const errorMessage = typeof err?.error === 'string' ? err.error : (err?.message || "Gagal memproses data");
      toast({ 
        title: "Gagal memproses data", 
        description: errorMessage,
        variant: "destructive" 
      });
    }
  };

  const isJastiperDataFilled = editBatch
    ? !!editBatch.profileId
    : jastiperMode === "existing"
      ? !!formData.profileId
      : (!!formData.newJastiperName && !!formData.phoneNumber);

  const isLocationFilled = !!formData.country && !!formData.city;

  const depDateObj = formData.departureDate ? parseISO(formData.departureDate) : null;
  const retDateObj = formData.returnDate ? parseISO(formData.returnDate) : null;
  const isDateLogicInvalid = depDateObj && retDateObj && isBefore(retDateObj, depDateObj);

  // Offline dan online store tidak boleh menunjuk seller yang sama
  const isDuplicateStoreSeller = formData.offlineStoreNames.some((offline) =>
    formData.onlineStoreNames.some((online) =>
      offline.trim() !== "" && normalizeStoreName(offline) === normalizeStoreName(online)
    )
  );

  const hasOfflineMethod = formData.procurementMethods.includes("offline_store");
  const hasOnlineMethod = formData.procurementMethods.includes("online_store");
  const hasSentHpMethod = formData.procurementMethods.includes("sent_hp");
  const hasOfflineName = formData.offlineStoreNames.some((s) => s.trim());
  const hasOnlineName = formData.onlineStoreNames.some((s) => s.trim());
  const hasSenderName = formData.senders.some((s) => s.trim());

  const isFormValid = !!(
    isJastiperDataFilled &&
    isLocationFilled &&
    formData.procurementMethods.length > 0 &&
    (!hasOfflineMethod || hasOfflineName) &&
    (!hasOnlineMethod || hasOnlineName) &&
    (!hasSentHpMethod || hasSenderName) &&
    formData.departureDate &&
    formData.returnDate &&
    !isDateLogicInvalid &&
    !isDuplicateStoreSeller
  );

  const filteredCities = apiCities.filter((c: any) =>
    citySearch === "" || c.name.toLowerCase().includes(citySearch.toLowerCase())
  );

  const filteredCountries = COUNTRIES.filter((c: string) =>
    countrySearch === "" || c.toLowerCase().includes(countrySearch.toLowerCase())
  );

  // Batch search: cari batch berdasarkan batchName, batchCode, atau jastiper name
  const filteredBatchResults = batchSearch.trim().length > 0
    ? batches.filter((b: any) => {
        const search = batchSearch.toLowerCase();
        const batchNameMatch = b.batchName?.toLowerCase().includes(search);
        const batchCodeMatch = b.batchCode?.toLowerCase().includes(search);
        const jastiperMatch = profiles.find((p: any) => p.id === b.profileId)?.name?.toLowerCase().includes(search);
        return batchNameMatch || batchCodeMatch || jastiperMatch;
      }).slice(0, 8)
    : [];

  // Batch yang dipilih berdasarkan formData.profileId
  const selectedBatch = batches.find((b: any) => {
    const p = profiles.find((pr: any) => pr.id === b.profileId);
    return b.profileId === Number(formData.profileId);
  });
  const selectedJastiper = selectedBatch
    ? profiles.find((p: any) => p.id === selectedBatch.profileId)
    : null;

  // Semua batch dari jastiper yang sama (untuk ditampilkan setelah dipilih)
  const jastiperBatches = selectedJastiper
    ? batches.filter((b: any) => b.profileId === selectedJastiper.id)
    : [];

  const canAddNewCity = citySearch.trim().length > 0 &&
    !filteredCities.some((c: any) => c.name.toLowerCase() === citySearch.toLowerCase().trim());

  const handleAddNewCity = () => {
    if (citySearch.trim()) {
      createCity.mutate({ name: citySearch.trim(), country: formData.country }, {
        onSuccess: () => {
          setFormData({ ...formData, city: citySearch.trim() });
          setCityPopoverOpen(false);
          setCitySearch("");
        },
      });
    }
  };

  const canSelectProcurement = isJastiperDataFilled && isLocationFilled;

  // Opsi keberangkatan hanya relevan kalau ada banyak orang atau banyak unit.
  const paxCount = 1 + selectedCompanions.length;
  const unitQuotaNum = parseInt(formData.unitQuota || "0") || 0;
  const showDepartureMode = paxCount > 2 || unitQuotaNum > 2;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden bg-white max-h-[90vh] flex flex-col">
        <div className="bg-primary px-10 py-8 text-white relative">
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-bl-[100px]" />
          <DialogHeader>
            <DialogTitle className="text-2xl font-black tracking-tight text-white leading-tight">
              {editBatch ? `Edit Batch #${editBatch.id}` : `Data Batch #${String(batches.length + 1).padStart(3, '0')}`}
            </DialogTitle>
            <p className="text-white/60 text-sm font-medium mt-1">
              {editBatch ? "Perbarui informasi perjalanan jastiper" : "Daftarkan jastiper & buat batch perjalanan baru"}
            </p>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="p-10 space-y-6 max-h-[80vh] overflow-y-auto custom-scrollbar">
          {editBatch && editProfile ? (
            /* Edit mode: jastiper read-only + WA/Instagram editable */
            <div className="space-y-3">
              <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1">Jastiper</label>
              <div className="flex items-center gap-3 p-4 rounded-2xl border border-muted bg-slate-50">
                <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shrink-0">
                  <span className="text-white font-black text-sm">{editProfile.name?.charAt(0).toUpperCase()}</span>
                </div>
                <div>
                  <p className="font-bold text-foreground">{editProfile.name}</p>
                </div>
              </div>

              {/* WhatsApp */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center gap-1.5">
                  <svg viewBox="0 0 24 24" fill="currentColor" className="w-3 h-3"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                  WhatsApp
                </label>
                <Input
                  placeholder="0812..."
                  className="h-11 rounded-xl border-input font-medium text-sm"
                  value={editProfileWhatsapp}
                  onChange={(e) => setEditProfileWhatsapp(e.target.value)}
                />
              </div>

              {/* Instagram */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center gap-1.5">
                  <svg viewBox="0 0 24 24" fill="currentColor" className="w-3 h-3"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.445.595-1.445 1.329 0 .727.637 1.328 1.445 1.328.806 0 1.443-.595 1.443-1.328 0-.734-.637-1.329-1.443-1.329z"/></svg>
                  Instagram
                </label>
                <Input
                  placeholder="@username"
                  className="h-11 rounded-xl border-input font-medium text-sm"
                  value={editProfileInstagram}
                  onChange={(e) => setEditProfileInstagram(e.target.value)}
                />
              </div>

              {/* Username Thread */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center gap-1.5">
                  <AtSign className="w-3 h-3 text-black" />
                  Username Thread
                </label>
                <Input
                  placeholder="username thread"
                  className="h-11 rounded-xl border-input font-medium text-sm"
                  value={editProfileThreads}
                  onChange={(e) => setEditProfileThreads(e.target.value)}
                />
              </div>

              <p className="text-xs text-muted-foreground italic ml-1">Jastiper tidak dapat diubah saat edit. Hapus batch untuk mengganti jastiper.</p>
            </div>
          ) : (
            /* Create mode: full jastiper selection */
            <>
            <div className="flex gap-2 p-1 bg-slate-50 rounded-2xl border border-slate-200 shadow-sm relative z-10">
              {["existing", "new"].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => { setJastiperMode(mode as any); if (mode === "existing") { setBatchSearch(""); setBatchDropdownOpen(false); } }}
                  className={cn(
                    "flex-1 py-4 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all",
                    jastiperMode === mode
                      ? "bg-primary text-white shadow-lg shadow-primary/25 scale-[1.01]"
                      : "text-slate-500 hover:text-slate-600 hover:bg-white/80"
                  )}
                >
                  {mode === "existing" ? "Jastiper Lama" : "Jastiper Baru"}
                </button>
              ))}
            </div>

            <div className="space-y-4 pt-4">
              {jastiperMode === "existing" ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1">Cari Jastiper (via Batch)</label>
                    <button type="button" onClick={() => setJastiperMode("new")} className="text-[10px] font-black text-blue-600 uppercase hover:underline">+ Gunakan Data Jastiper Baru</button>
                  </div>

                  {/* Input fillable — search by batch number */}
                  <div className="relative">
                    <div className="flex items-center gap-2 px-3 h-12 rounded-xl border border-input bg-white shadow-sm focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary/30 transition-all">
                      <Search className="w-4 h-4 shrink-0 opacity-40 text-muted-foreground" />
                      <input
                        className="flex-1 text-sm font-medium bg-transparent outline-none placeholder:text-muted-foreground"
                        placeholder="Ketik nomor batch, misal: CHN#001 atau nama jastiper..."
                        value={batchSearch}
                        onChange={(e) => {
                          setBatchSearch(e.target.value);
                          setBatchDropdownOpen(true);
                          if (e.target.value === "") {
                            setFormData({ ...formData, profileId: "" });
                          }
                        }}
                        onFocus={() => setBatchDropdownOpen(true)}
                        onBlur={() => setTimeout(() => setBatchDropdownOpen(false), 200)}
                      />
                      {batchSearch && (
                        <button
                          type="button"
                          onClick={() => { setBatchSearch(""); setBatchDropdownOpen(false); setFormData({ ...formData, profileId: "" }); }}
                          className="text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Dropdown hasil pencarian */}
                    {batchDropdownOpen && (
                      <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-white rounded-xl border border-muted shadow-2xl overflow-hidden">
                        {filteredBatchResults.length === 0 && batchSearch.trim().length > 0 ? (
                          <div className="px-4 py-6 text-center text-sm text-muted-foreground">
                            Tidak ditemukan batch atau jastiper dengan "{batchSearch}"
                          </div>
                        ) : filteredBatchResults.length === 0 ? (
                          <div className="px-4 py-4 text-center text-xs text-muted-foreground">
                            Ketik nomor batch atau nama jastiper untuk mencari
                          </div>
                        ) : (
                          <ul className="max-h-[280px] overflow-y-auto">
                            {filteredBatchResults.map((batch: any) => {
                              const jastiper = profiles.find((p: any) => p.id === batch.profileId);
                              return (
                                <li
                                  key={batch.id}
                                  onClick={() => {
                                    setFormData({ ...formData, profileId: String(batch.profileId) });
                                    setBatchSearch(batch.batchName || "");
                                    setBatchDropdownOpen(false);
                                    // Kawan milik jastiper sebelumnya tidak boleh ikut
                                    setSelectedCompanions([]);
                                  }}
                                  className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 cursor-pointer border-b border-muted last:border-b-0 transition-colors"
                                >
                                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                                    <span className="text-[10px] font-black text-primary uppercase">
                                      {jastiper?.name?.charAt(0) || "?"}
                                    </span>
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold text-foreground truncate">{jastiper?.name || "Tanpa Nama"}</p>
                                    <p className="text-[10px] text-muted-foreground uppercase tracking-tight">
                                      Batch: <span className="font-bold text-primary">{batch.batchName}</span>
                                      {batch.batchCode && <span className="ml-1 text-muted-foreground/50">({batch.batchCode})</span>}
                                      {batch.country && <span className="ml-1">· {batch.country}</span>}
                                      {batch.city && <span className="ml-1">· {batch.city}</span>}
                                    </p>
                                  </div>
                                  <CheckCircle2 className={cn("w-4 h-4 shrink-0", formData.profileId === String(batch.profileId) ? "opacity-100 text-primary" : "opacity-0")} />
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Info jastiper yang sudah dipilih */}
                  {selectedJastiper && (
                    <div className="flex items-center gap-3 p-4 rounded-2xl border border-green-200 bg-green-50 shadow-sm">
                      <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shrink-0">
                        <span className="text-white font-black text-sm">{selectedJastiper.name?.charAt(0).toUpperCase()}</span>
                      </div>
                      <div>
                        <p className="font-bold text-foreground">{selectedJastiper.name}</p>
                        <p className="text-[10px] text-green-700 font-medium">
                          {jastiperBatches.length} batch(s) sebelumnya · {selectedBatch?.batchName}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1">Nama Jastiper Baru</label>
                      <button type="button" onClick={() => { setJastiperMode("existing"); setBatchSearch(""); setBatchDropdownOpen(false); }} className="text-[10px] font-black text-slate-500 uppercase hover:underline">← Kembali ke List Jastiper</button>
                    </div>
                    <Input placeholder="Nama Lengkap" className="h-12 rounded-xl border-input focus:ring-2 focus:ring-primary/20 font-medium shadow-sm" value={formData.newJastiperName} onChange={(e) => setFormData({ ...formData, newJastiperName: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center justify-between">WhatsApp <span className="text-[9px] opacity-40 lowercase tracking-normal font-medium">*wajib</span></label>
                      <Input placeholder="0812..." className="h-12 rounded-xl border-input focus:ring-2 focus:ring-primary/20 font-medium shadow-sm" value={formData.phoneNumber} onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center justify-between">Instagram <span className="text-[9px] opacity-40 lowercase tracking-normal font-medium">(opsional)</span></label>
                      <Input placeholder="@username" className="h-12 rounded-xl border-input focus:ring-2 focus:ring-primary/20 font-medium shadow-sm" value={formData.instagram} onChange={(e) => setFormData({ ...formData, instagram: e.target.value })} />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5"><AtSign className="w-3 h-3 text-black" /> Username Thread</span>
                        <span className="text-[9px] opacity-40 lowercase tracking-normal font-medium">(opsional)</span>
                      </label>
                      <Input placeholder="username thread" className="h-12 rounded-xl border-input focus:ring-2 focus:ring-primary/20 font-medium shadow-sm" value={formData.threadsUsername} onChange={(e) => setFormData({ ...formData, threadsUsername: e.target.value })} />
                    </div>
                  </div>
                </div>
              )}
            </div>
            </>
          )}

          {/* Kawan Jastiper — milik jastiper terpilih saja */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center gap-1.5">
                <Users className="w-3 h-3 text-black" /> Kawan Jastiper
              </label>
              <span className="text-[9px] opacity-40 lowercase tracking-normal font-medium">
                {companionProfileId ? "daftar milik jastiper ini" : "akan disimpan pada jastiper ini"}
              </span>
            </div>

            {selectedCompanions.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {selectedCompanions.map((c) => (
                  <span
                    key={`${c.id ?? "new"}-${c.name}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-soft text-primary text-xs font-bold"
                  >
                    {c.name}
                    <button
                      type="button"
                      onClick={() => removeCompanion(c)}
                      className="opacity-60 hover:opacity-100 hover:text-destructive transition-colors"
                      title="Hapus kawan"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="relative">
              <div className="flex items-center gap-2 px-3 h-12 rounded-xl border border-input bg-white shadow-sm focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary/30 transition-all">
                <Search className="w-4 h-4 shrink-0 opacity-40 text-muted-foreground" />
                <input
                  className="flex-1 text-sm font-medium bg-transparent outline-none placeholder:text-muted-foreground"
                  placeholder="Cari atau ketik nama kawan..."
                  value={companionSearch}
                  onChange={(e) => {
                    setCompanionSearch(e.target.value);
                    setCompanionDropdownOpen(true);
                  }}
                  onFocus={() => setCompanionDropdownOpen(true)}
                  onBlur={() => setTimeout(() => setCompanionDropdownOpen(false), 200)}
                />
                {companionSearch && (
                  <button
                    type="button"
                    onClick={() => { setCompanionSearch(""); setCompanionDropdownOpen(false); }}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {companionDropdownOpen && (
                <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-white rounded-xl border border-muted shadow-2xl overflow-hidden">
                  <ul className="max-h-[260px] overflow-y-auto">
                    {filteredCompanions.map((c) => (
                      <li
                        key={c.id}
                        onClick={() => addCompanion({ id: c.id, name: c.name })}
                        className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 cursor-pointer border-b border-muted last:border-b-0 transition-colors"
                      >
                        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                          <span className="text-[10px] font-black text-primary uppercase">{c.name.charAt(0)}</span>
                        </div>
                        <p className="text-sm font-bold text-foreground truncate">{c.name}</p>
                      </li>
                    ))}
                    {canCreateCompanion && (
                      <li
                        onClick={handleCreateCompanion}
                        className="flex items-center gap-3 px-4 py-3 hover:bg-primary-soft cursor-pointer transition-colors"
                      >
                        <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shrink-0">
                          <Plus className="w-4 h-4 text-white" />
                        </div>
                        <p className="text-sm font-semibold text-foreground">
                          Tambah <span className="font-black">"{companionSearch.trim()}"</span> sebagai kawan
                        </p>
                      </li>
                    )}
                  </ul>
                  {filteredCompanions.length === 0 && !canCreateCompanion && (
                    <div className="px-4 py-4 text-center text-xs text-muted-foreground">
                      Ketik nama untuk menambah kawan baru
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            {/* Negara */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center gap-1.5"><Globe className="w-3 h-3 text-black" /> Negara</label>
              <Popover open={countryPopoverOpen} onOpenChange={(v) => { setCountryPopoverOpen(v); if (v) setCountrySearch(""); }}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={countryPopoverOpen}
                    className="h-12 w-full justify-start text-left px-3 rounded-xl border-input font-medium hover:bg-white transition-all shadow-sm"
                  >
                    <span className={cn("truncate", !formData.country && "text-muted-foreground")}>
                      {formData.country || "Pilih Negara"}
                    </span>
                    <ChevronDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[300px] p-0 rounded-2xl border-muted shadow-2xl bg-white" align="start">
                  <div className="flex items-center border-b px-3">
                    <Search className="w-4 h-4 shrink-0 opacity-50 mr-2" />
                    <input
                      className="flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
                      placeholder="Cari negara..."
                      value={countrySearch}
                      onChange={(e) => setCountrySearch(e.target.value)}
                      autoFocus
                    />
                  </div>
                  <ul className="max-h-[300px] overflow-y-auto overflow-x-hidden p-1" role="listbox">
                    {filteredCountries.length === 0 && (
                      <li className="py-6 px-3 text-center text-sm text-muted-foreground">
                        Negara tidak ditemukan.
                      </li>
                    )}
                    {filteredCountries.map((c: string) => (
                      <li
                        key={c}
                        role="option"
                        aria-selected={formData.country === c}
                        onClick={() => {
                          setFormData({ ...formData, country: c, city: "" });
                          setCountryPopoverOpen(false);
                          setCountrySearch("");
                        }}
                        className={cn(
                          "relative flex cursor-pointer select-none items-center rounded-sm px-2 py-2.5 text-sm outline-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground hover:bg-accent/50 transition-colors font-medium",
                          formData.country === c && "bg-accent text-accent-foreground"
                        )}
                      >
                        <CheckCircle2 className={cn("mr-2 h-4 w-4 shrink-0", formData.country === c ? "opacity-100 text-primary" : "opacity-0")} />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                </PopoverContent>
              </Popover>
            </div>

            {/* Kota/Distrik — selalu tampil */}
            {formData.country && (
              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center gap-1.5"><MapPin className="w-3 h-3 text-black" /> Kota/Distrik</label>
                <Popover open={cityPopoverOpen} onOpenChange={(v) => { setCityPopoverOpen(v); if (!v) setCitySearch(""); }}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={cityPopoverOpen}
                      className="h-12 w-full justify-start text-left px-3 rounded-xl border-input font-medium hover:bg-white transition-all shadow-sm"
                    >
                      <span className={cn("truncate", !formData.city && "text-muted-foreground")}>
                        {formData.city || "Ketik atau pilih kota/distrik"}
                      </span>
                      <ChevronDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[300px] p-0 rounded-2xl border-muted shadow-2xl bg-white" align="start">
                    <div className="flex items-center border-b px-3">
                      <Search className="w-4 h-4 shrink-0 opacity-50 mr-2" />
                      <input
                        className="flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
                        placeholder="Ketik nama kota atau distrik..."
                        value={citySearch}
                        onChange={(e) => setCitySearch(e.target.value)}
                        autoFocus
                      />
                    </div>
                    <ul className="max-h-[300px] overflow-y-auto overflow-x-hidden p-1" role="listbox">
                      {filteredCities.length === 0 && citySearch.trim().length > 0 && canAddNewCity && (
                        <li>
                          <button
                            onClick={handleAddNewCity}
                            className="w-full text-left px-3 py-3 text-sm text-primary font-semibold hover:bg-primary-soft rounded-lg transition-colors flex items-center gap-2 border-t border-muted mt-1"
                          >
                            <Plus className="w-4 h-4" />
                            Tambah "{citySearch}" sebagai kota baru
                          </button>
                        </li>
                      )}
                      {filteredCities.length === 0 && !canAddNewCity && (
                        <li className="py-6 px-3 text-center text-sm text-muted-foreground">
                          Ketik nama kota atau distrik untuk mencari
                        </li>
                      )}
                      {filteredCities.map((city: any) => (
                        <li
                          key={city.id}
                          role="option"
                          aria-selected={formData.city === city.name}
                          onClick={() => {
                            setFormData({ ...formData, city: city.name });
                            setCityPopoverOpen(false);
                            setCitySearch("");
                          }}
                          className={cn(
                            "relative flex cursor-pointer select-none items-center rounded-sm px-2 py-2.5 text-sm outline-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground hover:bg-accent/50 transition-colors",
                            formData.city === city.name && "bg-accent text-accent-foreground"
                          )}
                        >
                          <CheckCircle2 className={cn("mr-2 h-4 w-4 shrink-0", formData.city === city.name ? "opacity-100 text-primary" : "opacity-0")} />
                          <span className="font-medium">{city.name}</span>
                        </li>
                      ))}
                    </ul>
                  </PopoverContent>
                </Popover>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1">Durasi Perjalanan</label>
              <div className="grid grid-cols-2 gap-2 w-full sm:w-[360px]">
                {[
                  { id: "sama" as const, label: "Tanggal Sama", desc: "Berangkat & pulang hari yang sama" },
                  { id: "beda" as const, label: "Tanggal Berbeda", desc: "Ada selisih beberapa hari" },
                ].map((opt) => {
                  const active = opt.id === "sama" ? sameDayTrip : !sameDayTrip;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (opt.id === "sama") {
                          setPrevReturnDate(formData.returnDate);
                          setSameDayTrip(true);
                          setFormData({ ...formData, returnDate: formData.departureDate });
                        } else {
                          setSameDayTrip(false);
                          setFormData({ ...formData, returnDate: prevReturnDate });
                        }
                      }}
                      className={cn(
                        "text-left px-3 py-2 rounded-xl border-2 transition-all",
                        active
                          ? "border-primary bg-primary/5"
                          : "border-muted bg-white hover:border-primary/40"
                      )}
                    >
                      <span className={cn("block text-[11px] font-black uppercase tracking-wide", active ? "text-primary" : "text-black/60")}>
                        {opt.label}
                      </span>
                      <span className="block text-[10px] text-black/50 leading-tight">{opt.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center gap-1.5"><Calendar className="w-3 h-3 text-black" /> Berangkat</label>
                <DatePicker
                  value={formData.departureDate}
                  onChange={(val) => setFormData(sameDayTrip ? { ...formData, departureDate: val, returnDate: val } : { ...formData, departureDate: val })}
                  placeholder="25/05/2026"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center gap-1.5"><Calendar className="w-3 h-3 text-black" /> Pulang</label>
                <DatePicker
                  value={formData.returnDate}
                  onChange={(val) => { setPrevReturnDate(val); setFormData({ ...formData, returnDate: val }); }}
                  placeholder={sameDayTrip ? "Sama dengan berangkat" : "30/05/2026"}
                  disabled={sameDayTrip}
                  disabledDays={(date) => formData.departureDate ? isBefore(date, startOfDay(parseISO(formData.departureDate))) : false}
                />
              </div>
            </div>
            {sameDayTrip && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-primary/5 text-black border border-primary/20">
                <Calendar className="w-4 h-4 text-primary" />
                <p className="text-[10px] font-black uppercase">Perjalanan 1 hari — berangkat &amp; pulang di tanggal yang sama</p>
              </div>
            )}
            {isDateLogicInvalid && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-destructive/10 text-destructive border border-destructive/20 animate-in shake-in duration-300">
                <AlertTriangle className="w-4 h-4" />
                <p className="text-[10px] font-black uppercase">Error: Tanggal pulang mendahului berangkat!</p>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <label className={cn("text-[11px] font-bold uppercase tracking-widest ml-1 transition-colors", canSelectProcurement ? "text-black" : "text-destructive")}>
              Metode Pengadaan {!canSelectProcurement && "(Lengkapi data di atas dulu)"}
            </label>
            <div className="grid grid-cols-3 gap-3">
              {[
                { id: "sent_hp", label: "Kirim HP", icon: Smartphone },
                { id: "offline_store", label: "Offline Store", icon: Store },
                { id: "online_store", label: "Online Store", icon: Globe }
              ].map((method) => (
                <button
                  key={method.id}
                  type="button"
                  disabled={!canSelectProcurement}
                  onClick={() => {
                    const active = formData.procurementMethods.includes(method.id);
                    const methods = active
                      ? formData.procurementMethods.filter(m => m !== method.id)
                      : [...formData.procurementMethods, method.id];
                    const next = { ...formData, procurementMethods: methods };
                    if (!active) {
                      // Metode yang baru aktif langsung dapat satu input kosong.
                      if (method.id === "offline_store" && next.offlineStoreNames.length === 0) {
                        next.offlineStoreNames = [""];
                      }
                      if (method.id === "online_store" && next.onlineStoreNames.length === 0) {
                        next.onlineStoreNames = [""];
                      }
                      if (method.id === "sent_hp" && next.senders.length === 0) {
                        next.senders = [""];
                      }
                    }
                    setFormData(next);
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center gap-3 p-4 rounded-2xl border-2 transition-all group",
                    !canSelectProcurement && "opacity-40 cursor-not-allowed border-dashed grayscale",
                    formData.procurementMethods.includes(method.id) && canSelectProcurement ? "border-primary bg-primary/5 text-primary" : "border-muted bg-white text-muted-foreground hover:border-primary/20"
                  )}
                >
                  <method.icon className={cn("w-5 h-5", formData.procurementMethods.includes(method.id) && canSelectProcurement ? "text-primary" : "text-muted-foreground group-hover:text-primary/60")} />
                  <span className="text-[10px] font-black uppercase tracking-tight text-center">{method.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Nama Store — pisah untuk Offline / Online Store, bisa banyak */}
          {canSelectProcurement && (formData.procurementMethods.includes("offline_store") || formData.procurementMethods.includes("online_store")) && (
            <div className="space-y-3">
              {formData.procurementMethods.includes("offline_store") && (
                <div className="space-y-2">
                  <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center gap-1.5">
                    <Store className="w-3 h-3 text-black" /> Nama Store (Offline)
                  </label>
                  <MultiStoreInput
                    type="offline"
                    values={formData.offlineStoreNames}
                    onChange={(v) => setFormData({ ...formData, offlineStoreNames: v })}
                    placeholder="Contoh: Guang Ann, DASHATOU..."
                    country={formData.country}
                    emptyLabel="Belum ada nama offline store tersimpan"
                    addLabel="Tambah offline store lain"
                  />
                </div>
              )}
              {formData.procurementMethods.includes("online_store") && (
                <div className="space-y-2">
                  <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center gap-1.5">
                    <Globe className="w-3 h-3 text-black" /> Nama Store (Online)
                  </label>
                  <MultiStoreInput
                    type="online"
                    values={formData.onlineStoreNames}
                    onChange={(v) => setFormData({ ...formData, onlineStoreNames: v })}
                    placeholder="Contoh: AIHUISHOU..."
                    country={formData.country}
                    emptyLabel="Belum ada nama online store tersimpan"
                    addLabel="Tambah online store lain"
                  />
                </div>
              )}
              {isDuplicateStoreSeller && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-destructive/10 text-destructive border border-destructive/20">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <p className="text-[10px] font-black uppercase">Nama store offline dan online tidak boleh sama</p>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4">
            {formData.procurementMethods.includes("sent_hp") && canSelectProcurement && (
              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center gap-1.5">
                  <Smartphone className="w-3 h-3 text-black" /> Nama Pengirim (Kirim HP)
                </label>
                <MultiStoreInput
                  type="sent_hp"
                  values={formData.senders}
                  onChange={(v) => setFormData({ ...formData, senders: v })}
                  placeholder="Contoh: Isna - Nanjing, Alika - Guangzhou..."
                  country={formData.country}
                  emptyLabel="Belum ada pengirim tersimpan"
                  addLabel="Tambah pengirim lain"
                />
              </div>
            )}

            {formData.procurementMethods.includes("sent_hp") && formData.country === "China" && canSelectProcurement && (
              <div className="p-5 rounded-[2rem] bg-indigo-50/50 border border-indigo-100/50 animate-in slide-in-from-top-2 duration-300 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-[10px] font-black text-white italic shadow-sm">AI</div>
                    <span className="text-xs font-black text-indigo-900 uppercase tracking-tight flex items-center gap-2">
                      Rekomendasi Logistik
                    </span>
                  </div>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-7 text-[9px] font-black uppercase text-primary hover:bg-primary/5"
                    disabled={!formData.city || recommendLogistics.isPending}
                    onClick={() => {
                      recommendLogistics.mutate(formData.city, {
                        onSuccess: (data: any) => {
                          setAiRecommendation({ 
                            name: data.recommendedSender, 
                            reason: data.reason 
                          });
                          const senderKey = data.recommendedSender.includes("Isna") ? "Isna - Nanjing" : "Alika - Guangzhou";
                          setFormData(prev => ({
                            ...prev,
                            senders: prev.senders.length ? [senderKey, ...prev.senders.slice(1)] : [senderKey],
                          }));
                          toast({ title: "Rekomendasi AI Diterapkan", description: data.reason });
                        }
                      });
                    }}
                  >
                    {recommendLogistics.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <TrendingUp className="w-3 h-3 mr-1" />}
                    Cek Rekomendasi AI
                  </Button>
                </div>
                {aiRecommendation && !recommendLogistics.isPending && (
                  <div className="mt-3 flex items-start gap-2 p-3 bg-white/50 rounded-xl border border-indigo-100">
                    <Info className="w-4 h-4 text-indigo-500 mt-0.5 shrink-0" />
                    <p className="text-[11px] font-medium text-indigo-600/90 leading-relaxed italic">{aiRecommendation.reason}</p>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between p-5 rounded-[2rem] border border-muted bg-slate-50/50 shadow-sm">
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-widest text-black">Kuota Unit Master</label>
                <p className="text-[10px] font-medium text-muted-foreground/60 leading-none">Batas maksimal unit di sistem budgeting</p>
              </div>
              <div className="flex items-center gap-3">
                <Input type="number" className="h-12 rounded-xl border-input bg-white font-black text-xl w-20 text-center shadow-sm" value={formData.unitQuota} onChange={(e) => setFormData({ ...formData, unitQuota: e.target.value })} />
                <span className="text-[11px] font-black text-black/40">PCS</span>
              </div>
            </div>
          </div>

          {/* Keberangkatan — bareng atau tiap orang beda tanggal */}
          {showDepartureMode && !editBatch && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold uppercase tracking-widest text-black ml-1 flex items-center gap-1.5">
                  <Users className="w-3 h-3 text-black" /> Keberangkatan
                </label>
                <span className="text-[9px] opacity-40 lowercase tracking-normal font-medium">
                  {paxCount} orang · {unitQuotaNum} unit
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  {
                    id: "bersama" as const,
                    title: "Bersama",
                    desc: "Semua berangkat & pulang bareng. Cukup isi tanggal batch di atas.",
                  },
                  {
                    id: "beda_beda" as const,
                    title: "Beda-beda",
                    desc: "Tiap orang punya tanggal berangkat & pulang sendiri. Jadwal tiap orang otomatis dibuat dan wajib diisi.",
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDepartureMode(opt.id)}
                    className={cn(
                      "text-left p-4 rounded-2xl border-2 transition-all",
                      departureMode === opt.id
                        ? "border-primary bg-primary/5"
                        : "border-muted bg-white hover:border-primary/20",
                    )}
                  >
                    <span className={cn("text-xs font-black uppercase tracking-wide", departureMode === opt.id ? "text-primary" : "text-foreground")}>
                      {opt.title}
                    </span>
                    <span className="block text-[11px] text-muted-foreground mt-1 leading-relaxed">{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <Button type="submit" className="w-full h-16 rounded-[1.5rem] font-black text-lg shadow-xl shadow-primary/30 transition-all hover:scale-[1.01] active:scale-[0.99] mt-4" disabled={!isFormValid || createBatch.isPending || createProfile.isPending || updateBatch.isPending}>
            {createBatch.isPending || createProfile.isPending || updateBatch.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : editBatch ? "PERBARUI DATA BATCH" : "PROSES & SIMPAN DATA"}
          </Button>
        </form>
        </DialogContent>
    </Dialog>
  );
}
