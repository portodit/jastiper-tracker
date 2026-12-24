// Hitung ulang kode batch mengikuti urutan waktu.
// Memakai endpoint POST /api/batches/renumber-codes (server adalah satu-satunya
// sumber aturan penomoran).
//   node scripts/generate-batch-codes.cjs
const { readFileSync } = require("fs");
const path = require("path");

const BASE = process.env.API_BASE || "http://localhost:8083/api";
const root = path.resolve(__dirname, "..");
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

  const renumber = await fetch(`${BASE}/batches/renumber-codes`, { method: "POST", headers: auth });
  const renumberBody = await renumber.json();
  console.log("Kode yang berubah:");
  (renumberBody.changed || []).forEach(c => console.log(`  [${c.id}] ${c.from} -> ${c.to}`));
  if (!renumberBody.changed || renumberBody.changed.length === 0) console.log("  (tidak ada perubahan)");

  const batches = await (await fetch(`${BASE}/batches`, { headers: auth })).json();
  console.log("\nKode akhir (urut dari tanggal berangkat):");
  [...batches.batches]
    .sort((a, b) => String(a.departureDate).localeCompare(String(b.departureDate)))
    .forEach(b => console.log(`  [${b.id}] "${b.batchName}" ${b.country} ${b.departureDate} -> ${b.batchCode}`));
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
