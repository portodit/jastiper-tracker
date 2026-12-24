import { Plane } from "lucide-react";
import { cn } from "@/lib/utils";

type FlagDef = {
  keys: string[];
  label: string;
  src?: string;
  emoji?: string;
};

/** Bendera yang punya aset gambar; sisanya pakai emoji. */
const FLAGS: FlagDef[] = [
  { keys: ["china", "cina", "chongqing", "guangzhou", "shenzhen"], label: "China", src: "/flags/flag-cn.png" },
  { keys: ["jepang", "japan", "tokyo", "osaka"], label: "Jepang", src: "/flags/flag-jp.png" },
  { keys: ["malaysia", "malaya", "kuala lumpur"], label: "Malaysia", src: "/flags/flag-my.png" },
  { keys: ["singapura", "singapore"], label: "Singapura", src: "/flags/flag-sg.png" },
  { keys: ["thailand"], label: "Thailand", emoji: "🇹🇭" },
  { keys: ["vietnam"], label: "Vietnam", emoji: "🇻🇳" },
  { keys: ["korea"], label: "Korea", emoji: "🇰🇷" },
  { keys: ["hongkong", "hong kong"], label: "Hongkong", emoji: "🇭🇰" },
  { keys: ["taiwan"], label: "Taiwan", emoji: "🇹🇼" },
];

/** Bendera untuk nama negara (atau kota). Null kalau tidak dikenali. */
export function countryFlagOf(country?: string | null): FlagDef | null {
  const value = (country ?? "").trim().toLowerCase();
  if (!value) return null;
  return FLAGS.find((f) => f.keys.some((k) => value.includes(k))) ?? null;
}

export function CountryFlag({
  country,
  className,
}: {
  country?: string | null;
  className?: string;
}) {
  const flag = countryFlagOf(country);
  if (!flag) return <Plane className={cn("w-4 h-4 text-gray-400", className)} />;
  if (flag.emoji) {
    return (
      <span title={flag.label} className={cn("inline-flex items-center justify-center leading-none", className)}>
        {flag.emoji}
      </span>
    );
  }
  return (
    <img
      src={flag.src}
      alt={flag.label}
      title={flag.label}
      className={cn("object-cover rounded-sm ring-1 ring-black/10", className)}
    />
  );
}
