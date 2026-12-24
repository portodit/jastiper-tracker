import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// Design-system type scale. tailwind-merge's default theme treats every `text-*`
// class as a color (`color: [isAny]`), which silently dropped `text-primary-foreground`
// whenever a size token was passed alongside it. Registering them as font sizes keeps
// `cn("text-primary-foreground", "text-subtitle")` -> both survive.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["display", "title", "subtitle", "body", "caption", "label"],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Extracts the sequence number from a batch code (e.g. "APJE1-006" -> "6")
export function batchSeq(batchCode: string | undefined | null): string {
  if (!batchCode) return "";
  const parts = batchCode.split("-");
  const seq = parts[parts.length - 1] ?? "";
  return String(parseInt(seq, 10) || 0);
}
