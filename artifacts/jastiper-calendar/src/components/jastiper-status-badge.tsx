import { JastiperStatus } from "@workspace/api-client-react";

interface StatusBadgeProps {
  status: JastiperStatus;
  className?: string;
}

const CFG: Record<string, { label: string; dot: string; text: string; bg: string }> = {
  deal:      { label: "Deal",      dot: "bg-slate-400",   text: "text-slate-600",   bg: "bg-slate-100"   },
  berangkat: { label: "Berangkat", dot: "bg-amber-400",   text: "text-amber-700",   bg: "bg-amber-50"    },
  beli:      { label: "Beli HP",   dot: "bg-blue-400",    text: "text-blue-700",    bg: "bg-blue-50"     },
  kirim:     { label: "Kirim",     dot: "bg-violet-400",  text: "text-violet-700",  bg: "bg-violet-50"   },
  selesai:   { label: "Selesai",   dot: "bg-emerald-400", text: "text-emerald-700", bg: "bg-emerald-50"  },
};

export function JastiperStatusBadge({ status, className = "" }: StatusBadgeProps) {
  const c = CFG[status] ?? CFG.deal;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${c.bg} ${c.text} ${className}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${c.dot}`} />
      {c.label}
    </span>
  );
}

export { CFG as STATUS_CFG };
