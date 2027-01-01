import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const API_BASE = "/api";

export interface FapiaoChinaInput {
  invoiceNo: string;
  date: string;
  buyerName: string;
  spec: string;
  unitPriceCny: number;
  imei?: string;
  remark?: string;
}

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem("jt_token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/** Pratinjau nominal + tulisan huruf besarnya (dicek sebelum diunduh). */
export function useFapiaoPreview() {
  return useMutation({
    mutationFn: async (data: FapiaoChinaInput) => {
      const res = await fetch(`${API_BASE}/fapiao/china/preview`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Gagal menghitung nominal" }));
        throw { status: res.status, ...err };
      }
      return (await res.json()) as { total: number; totalChinese: string };
    },
  });
}

/** Status template invoice china di server. */
export function useFapiaoTemplate() {
  return useQuery({
    queryKey: ["fapiao-template"],
    queryFn: async () => {
      const token = localStorage.getItem("jt_token");
      const res = await fetch(`${API_BASE}/fapiao/china/template`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw { status: res.status };
      return (await res.json()) as { installed: boolean; updatedAt: string | null; size: number | null };
    },
  });
}

/** Unggah/ganti template .docx invoice china. */
export function useUploadFapiaoTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      const token = localStorage.getItem("jt_token");
      const res = await fetch(`${API_BASE}/fapiao/china/template`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Gagal mengunggah template" }));
        throw { status: res.status, ...err };
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fapiao-template"] });
    },
  });
}

/** Buat file invoice china (.docx) dari template. */
export function useGenerateFapiao() {
  return useMutation({
    mutationFn: async (data: FapiaoChinaInput) => {
      const res = await fetch(`${API_BASE}/fapiao/china`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Gagal membuat invoice china" }));
        throw { status: res.status, ...err };
      }
      return res.blob();
    },
  });
}
