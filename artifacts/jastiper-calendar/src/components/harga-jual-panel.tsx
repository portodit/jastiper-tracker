import { useEffect, useMemo, useState } from "react";
import { useIphoneModels, useUpdateIphoneModel, type IphoneModel } from "@/hooks/use-api";
import { modelLabel } from "@/lib/projected-price";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronDown, ChevronUp, Loader2, Tag, Trash2, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface HargaJualPanelProps {
  /** Id model (iphone_models) yang dipakai unit di batch ini. */
  modelIds: number[];
}

const COLLAPSE_KEY = "harga-jual-panel-collapsed";

function formatNumber(val: unknown): string {
  if (!val && val !== 0) return "";
  const str = String(val);
  const num = str.replace(/\D/g, "");
  if (!num) return "";
  return new Intl.NumberFormat("id-ID").format(parseInt(num));
}

/**
 * Panel pengaturan proyeksi harga jual per model+storage.
 * Nilainya disimpan di iphone_models.projected_price sehingga dipakai bersama
 * oleh tabel modal per unit (kolom "Proyeksi Keuntungan").
 */
export function HargaJualPanel({ modelIds }: HargaJualPanelProps) {
  const { toast } = useToast();
  const { data: modelsData } = useIphoneModels();
  const updateModel = useUpdateIphoneModel();

  const models: IphoneModel[] = modelsData?.models || [];
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [extraModelIds, setExtraModelIds] = useState<number[]>([]);
  const [extraModelId, setExtraModelId] = useState<string>("");
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    } catch {
      // localStorage bisa diblokir (private mode) — abaikan saja
    }
  }, [collapsed]);

  const listedIds = useMemo(() => {
    const ids = new Set(modelIds);
    extraModelIds.forEach(id => ids.add(id));
    return ids;
  }, [modelIds, extraModelIds]);

  const listedModels = useMemo(
    () => models.filter(m => listedIds.has(m.id)).sort((a, b) => modelLabel(a).localeCompare(modelLabel(b))),
    [models, listedIds],
  );

  const availableModels = useMemo(
    () => models.filter(m => !listedIds.has(m.id)).sort((a, b) => modelLabel(a).localeCompare(modelLabel(b))),
    [models, listedIds],
  );

  const filledCount = listedModels.filter(m => m.projectedPrice != null).length;

  const save = async (modelId: number, raw: string) => {
    const digits = raw.replace(/\D/g, "");
    const value = digits ? parseInt(digits, 10) : null;
    try {
      await updateModel.mutateAsync({ id: modelId, data: { projectedPrice: value } });
      toast({ title: "Harga jual proyeksi disimpan" });
    } catch (err: any) {
      toast({ title: "Gagal menyimpan harga jual", description: err?.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setCollapsed(c => !c)}
        className="w-full flex items-center gap-2 text-left"
        aria-expanded={!collapsed}
      >
        <Tag className="w-4 h-4 text-primary shrink-0" />
        <h3 className="text-sm font-bold text-foreground">
          Harga Jual Proyeksi
        </h3>
        {collapsed && (
          <span className="text-[11px] text-muted-foreground truncate">
            {filledCount}/{listedModels.length} terisi
          </span>
        )}
        <span className="ml-auto flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground shrink-0">
          {collapsed ? "Buka" : "Minimize"}
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </span>
      </button>

      {!collapsed && (
        <>
          <p className="text-xs text-muted-foreground">
            Dipakai untuk menghitung kolom &quot;Proyeksi Keuntungan&quot; di tabel modal per unit.
          </p>

          <div className="max-h-[320px] overflow-y-auto pr-1 space-y-2">
            {listedModels.length === 0 && (
              <p className="text-xs text-muted-foreground italic">Belum ada model di batch ini.</p>
            )}
            {listedModels.map(m => {
              const draft = drafts[m.id] !== undefined ? drafts[m.id] : m.projectedPrice ? formatNumber(m.projectedPrice) : "";
              return (
                <div key={m.id} className="rounded-xl border border-border px-3 py-2 space-y-1.5 bg-white">
                  <p className="text-[11px] font-semibold text-foreground/80 truncate" title={modelLabel(m)}>
                    {modelLabel(m)}
                  </p>
                  <div className="flex items-center gap-2">
                    <Input
                      type="text"
                      inputMode="numeric"
                      placeholder="0"
                      className="h-9 border-border rounded-lg font-semibold text-right text-sm flex-1 min-w-0"
                      value={draft}
                      onChange={e => setDrafts(p => ({ ...p, [m.id]: e.target.value }))}
                      onBlur={e => {
                        const digits = e.target.value.replace(/\D/g, "");
                        const value = digits ? parseInt(digits, 10) : null;
                        if ((value ?? null) !== (m.projectedPrice ?? null)) save(m.id, e.target.value);
                      }}
                    />
                    <span className="text-[11px] font-semibold text-foreground/50 shrink-0">Rp</span>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => save(m.id, "")}
                      title="Kosongkan harga"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                    {extraModelIds.includes(m.id) && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={() => setExtraModelIds(ids => ids.filter(id => id !== m.id))}
                        title="Hapus dari daftar"
                      >
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {availableModels.length > 0 && (
            <Select
              value={extraModelId}
              onValueChange={v => {
                setExtraModelIds(ids => (ids.includes(Number(v)) ? ids : [...ids, Number(v)]));
                setExtraModelId("");
              }}
            >
              <SelectTrigger className="h-9 border-border rounded-lg text-xs">
                <SelectValue placeholder="+ Tambah model lain" />
              </SelectTrigger>
              <SelectContent className="max-h-64">
                {availableModels.map(m => (
                  <SelectItem key={m.id} value={String(m.id)} className="text-xs">
                    {modelLabel(m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {updateModel.isPending && (
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Loader2 className="w-3 h-3 animate-spin" /> Menyimpan...
            </p>
          )}
        </>
      )}
    </div>
  );
}
