import { useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { CheckCircle2, ChevronDown, Plus, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCreateStore, useStores, type StoreType } from "@/hooks/use-api";

/**
 * Normalisasi nama seller supaya "UNITECH SDN BHD." dan "unitech sdn bhd"
 * dianggap satu seller yang sama.
 */
export function normalizeStoreName(value: string) {
  return value.trim().replace(/[.,\-\s]+$/, "").toLowerCase();
}

interface StoreComboboxProps {
  type: StoreType;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  country?: string;
  emptyLabel?: string;
}

/**
 * Dropdown nama store/seller: offering nilai yang tersimpan sebelumnya,
 * dan kalau belum ada yang cocok, user bisa membuat nilai baru.
 */
export function StoreCombobox({
  type,
  value,
  onChange,
  placeholder = "Ketik atau pilih nama store...",
  country,
  emptyLabel = "Belum ada nama store tersimpan",
}: StoreComboboxProps) {
  const { data } = useStores(type);
  const createStore = useCreateStore();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const stores = data?.stores || [];
  const query = search.trim().toLowerCase();
  const filtered = stores.filter((s) => query === "" || s.name.toLowerCase().includes(query));
  const canCreate =
    query.length > 0 && !stores.some((s) => normalizeStoreName(s.name) === normalizeStoreName(search));

  const handleCreate = async () => {
    const name = search.trim();
    if (!name) return;
    try {
      const result = await createStore.mutateAsync({ name, type, country });
      onChange(result?.store?.name || name);
    } catch {
      onChange(name);
    }
    setOpen(false);
    setSearch("");
  };

  return (
    <Popover
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="h-12 w-full justify-start text-left px-3 rounded-xl border-input font-medium hover:bg-white transition-all shadow-sm"
        >
          <span className={cn("truncate", !value && "text-muted-foreground")}>
            {value || placeholder}
          </span>
          <ChevronDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] p-0 rounded-2xl border-muted shadow-2xl bg-white" align="start">
        <div className="flex items-center border-b px-3">
          <Search className="w-4 h-4 shrink-0 opacity-50 mr-2" />
          <input
            className="flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
            placeholder="Cari nama store..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
        </div>
        <ul className="max-h-[300px] overflow-y-auto overflow-x-hidden p-1" role="listbox">
          {canCreate && (
            <li>
              <button
                type="button"
                onClick={handleCreate}
                disabled={createStore.isPending}
                className="w-full text-left px-3 py-3 text-sm text-primary font-semibold hover:bg-primary-soft rounded-lg transition-colors flex items-center gap-2 border-t border-muted mt-1"
              >
                <Plus className="w-4 h-4" />
                Tambah "{search.trim()}" sebagai nama baru
              </button>
            </li>
          )}
          {filtered.length === 0 && !canCreate && (
            <li className="py-6 px-3 text-center text-sm text-muted-foreground">
              {emptyLabel}
            </li>
          )}
          {filtered.map((store) => (
            <li
              key={store.id}
              role="option"
              aria-selected={value === store.name}
              onClick={() => {
                onChange(store.name);
                setOpen(false);
                setSearch("");
              }}
              className={cn(
                "relative flex cursor-pointer select-none items-center rounded-sm px-2 py-2.5 text-sm outline-none hover:bg-accent/50 transition-colors",
                value === store.name && "bg-accent text-accent-foreground"
              )}
            >
              <CheckCircle2 className={cn("mr-2 h-4 w-4 shrink-0", value === store.name ? "opacity-100 text-primary" : "opacity-0")} />
              <span className="font-medium truncate">{store.name}</span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
