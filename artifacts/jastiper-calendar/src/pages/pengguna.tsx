import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { UserCog, Loader2, Plus, ShieldCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface UserRow {
  id: number;
  email: string;
  role: string;
  createdAt?: string;
}

function getToken(): string | null {
  try {
    return localStorage.getItem("jt_token");
  } catch {
    return null;
  }
}

export default function PenggunaPage() {
  const { toast } = useToast();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [form, setForm] = useState({ email: "", password: "", role: "officer" });
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/users", { headers: { Authorization: `Bearer ${getToken()}` } });
      if (!res.ok) throw new Error("gagal memuat");
      setUsers((await res.json()) as UserRow[]);
    } catch {
      toast({ title: "Gagal memuat daftar pengguna", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const changeRole = async (id: number, role: string) => {
    setSavingId(id);
    try {
      const res = await fetch(`/api/auth/users/${id}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({ role }),
      });
      if (!res.ok) throw new Error();
      setUsers(prev => prev.map(u => (u.id === id ? { ...u, role } : u)));
      toast({ title: "Role diperbarui", description: `Role diubah menjadi ${role}.` });
    } catch {
      toast({ title: "Gagal mengubah role", variant: "destructive" });
    } finally {
      setSavingId(null);
    }
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/auth/users", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal membuat user");
      setUsers(prev => [...prev, data as UserRow]);
      setForm({ email: "", password: "", role: "officer" });
      toast({ title: "User dibuat", description: `${data.email} siap login.` });
    } catch (err) {
      toast({ title: "Gagal membuat user", description: err instanceof Error ? err.message : undefined, variant: "destructive" });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-display text-ink">PENGGUNA</h1>
        <p className="text-body text-gray-500 mt-1">
          Role bersifat label untuk penandaan laporan, semua user tetap punya akses menu yang sama.
        </p>
      </div>

      <Card className="border-none shadow-soft bg-white">
        <CardContent className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <UserCog className="w-4 h-4 text-blue-600" />
            <h2 className="text-label font-semibold uppercase tracking-widest text-gray-500">Tambah Pengguna</h2>
          </div>
          <form onSubmit={createUser} className="grid gap-3 sm:grid-cols-[1fr_1fr_160px_auto]">
            <Input
              type="email"
              placeholder="email@contoh.com"
              value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
              required
            />
            <Input
              type="password"
              placeholder="password min. 6 karakter"
              value={form.password}
              onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
              required
              minLength={6}
            />
            <select
              className="h-10 rounded-xl border border-border bg-white px-3 text-sm font-semibold"
              value={form.role}
              onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
            >
              <option value="officer">Officer</option>
              <option value="admin">Admin</option>
            </select>
            <Button type="submit" disabled={creating} className="rounded-xl bg-blue-600 hover:bg-blue-700">
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Simpan
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="border-none shadow-soft bg-white overflow-hidden">
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-gray-500" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[520px]">
                <thead>
                  <tr className="bg-gray-50 text-left text-[11px] uppercase tracking-wider text-gray-500">
                    <th className="px-5 py-3 font-black">Email</th>
                    <th className="px-5 py-3 font-black">Role</th>
                    <th className="px-5 py-3 font-black">Dibuat</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u.id} className="border-t border-gray-100">
                      <td className="px-5 py-3 font-semibold text-gray-800">{u.email}</td>
                      <td className="px-5 py-3">
                        <select
                          className="h-9 rounded-lg border border-border bg-white px-2 text-xs font-bold uppercase"
                          value={u.role}
                          disabled={savingId === u.id}
                          onChange={e => changeRole(u.id, e.target.value)}
                        >
                          <option value="admin">Admin</option>
                          <option value="officer">Officer</option>
                        </select>
                      </td>
                      <td className="px-5 py-3 text-gray-500 text-xs">
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString("id-ID") : "-"}
                      </td>
                    </tr>
                  ))}
                  {users.length === 0 && (
                    <tr><td colSpan={3} className="px-5 py-8 text-center text-gray-500 text-sm">Belum ada pengguna.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-2 text-xs text-gray-500">
        <ShieldCheck className="w-3.5 h-3.5" />
        <Badge variant="outline" className="text-[10px] font-black uppercase">admin</Badge>
        <span>= pengelola data</span>
        <Badge variant="outline" className="text-[10px] font-black uppercase">officer</Badge>
        <span>= operasional lapangan</span>
      </div>
    </div>
  );
}
