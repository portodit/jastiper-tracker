import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";

/**
 * Jarak antar pemeriksaan versi data (ms).
 */
const POLL_INTERVAL_MS = 5000;

/**
 * Memantau versi data di server. Kalau berubah (ada batch baru, unit baru,
 * atau data diubah dari perangkat lain/bot), semua query yang sedang tampil
 * dimuat ulang — jadi layar selalu zeigen data terbaru tanpa refresh manual.
 */
export function useLiveDataSync() {
  const queryClient = useQueryClient();
  const lastVersion = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      try {
        const token = localStorage.getItem("jt_token");
        const res = await fetch("/api/data-version", {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: number };
        if (cancelled || typeof data.version !== "number") return;

        // Cek pertama hanya mencatat versi awal, belum memuat ulang apa pun.
        if (lastVersion.current === null) {
          lastVersion.current = data.version;
          return;
        }

        if (lastVersion.current !== data.version) {
          lastVersion.current = data.version;
          queryClient.invalidateQueries();
        }
      } catch {
        // Jaringan putus sesaat — coba lagi pada siklus berikutnya.
      }
    };

    check();
    const timer = setInterval(check, POLL_INTERVAL_MS);

    // Balik ke aplikasi (terutama di hp) → langsung segarkan.
    const onFocus = () => {
      queryClient.invalidateQueries();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [queryClient]);
}
