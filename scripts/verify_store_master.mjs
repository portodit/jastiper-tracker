import { readFileSync } from "node:fs";
import path from "node:path";

const BASE = "http://localhost:8083/api";
const root = path.resolve(import.meta.dirname, "..");
const credentials = JSON.parse(readFileSync(path.join(root, "login.json"), "utf8"));

async function main() {
  const login = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(credentials),
  });
  const loginBody = await login.json();
  const token = loginBody.token || loginBody.accessToken;
  if (!token) throw new Error("login gagal: " + JSON.stringify(loginBody));
  const auth = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  const get = async (p) => {
    const r = await fetch(`${BASE}${p}`, { headers: auth });
    return { status: r.status, body: await r.json() };
  };
  const post = async (p, data) => {
    const r = await fetch(`${BASE}${p}`, { method: "POST", headers: auth, body: JSON.stringify(data) });
    return { status: r.status, body: await r.json() };
  };

  console.log("== A. create offline store ==");
  console.log(JSON.stringify(await post("/master-data/stores", { name: "UNITECH SDN BHD.", type: "offline" })));

  console.log("== B. create lagi persis sama (harus 200, id sama) ==");
  console.log(JSON.stringify(await post("/master-data/stores", { name: "UNITECH SDN BHD.", type: "offline" })));

  console.log("== C. varian kapitalisasi + tanpa titik (harus 200, id sama) ==");
  console.log(JSON.stringify(await post("/master-data/stores", { name: "unitech sdn bhd", type: "offline" })));

  console.log("== D. tipe berbeda, nama sama (harus dibuat baru) ==");
  console.log(JSON.stringify(await post("/master-data/stores", { name: "UNITECH SDN BHD.", type: "online" })));

  console.log("== E. list semua store ==");
  const stores = (await get("/master-data/stores")).body?.stores ?? [];
  console.log(JSON.stringify(stores.map((s) => `${s.type}:${s.name} (#${s.id})`)));

  console.log("== F. profile + username thread ==");
  const profile = await post("/jastiper-profiles", {
    name: "HANA SUH SAQINA",
    whatsapp: "082215768802",
    instagram: "@hana",
    threadsUsername: "hana_saqina",
  });
  console.log(JSON.stringify(profile.body?.profile));
  const profileId = profile.body?.profile?.id;

  console.log("== G. batch: offline + online + kirim HP ==");
  const batch = await post("/batches", {
    profileId,
    batchName: "CHN#902",
    country: "China",
    city: "Guangzhou",
    storeName: "AIHUISHOU (Online) & UNITECH SDN BHD. (Offline)",
    sentHpSeller: "Isna - Nanjing",
    departureDate: "2026-06-01",
    returnDate: "2026-06-05",
    totalUnit: 5,
    procurementMethod: "kirim hp",
    status: "deal",
    notes: "Metode: Kirim HP oleh Isna - Nanjing + Online Store & Offline Store\nKuota: 5 Unit\n",
  });
  console.log("status:", batch.status, "| storeName:", batch.body?.batch?.storeName);

  console.log("== H. list store setelah simpan batch ==");
  const after = (await get("/master-data/stores")).body?.stores ?? [];
  console.log(JSON.stringify(after.map((s) => `${s.type}:${s.name} (#${s.id})`)));

  console.log("== I. batch list ==");
  const batches = (await get("/batches")).body?.batches ?? [];
  console.log(JSON.stringify(batches.map((b) => ({ id: b.id, store: b.storeName, method: b.procurementMethod }))));
}

main().catch((err) => {
  console.error("GAGAL:", err);
  process.exit(1);
});
