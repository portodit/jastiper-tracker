import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { unitsTable } from "../../lib/db/src/schema/units";
import { costItemsTable } from "../../lib/db/src/schema/cost-items";
import { eq } from "drizzle-orm";

const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL || "postgresql://postgres:password@127.0.0.1:5432/jastiper_db" });
const db = drizzle(pool);

const BATCH_ID = 39;

async function main() {
  console.log("=== Seed Batch 39 ===\n");

  // Delete existing data
  console.log("Deleting existing costs and units for batch 39...");
  await db.delete(costItemsTable).where(eq(costItemsTable.batchId, BATCH_ID));
  await db.delete(unitsTable).where(eq(unitsTable.batchId, BATCH_ID));
  console.log("Deleted.\n");

  // ─── 6 UNITS ───────────────────────────────────────────────────────────────
  const unitDefs = [
    { model: "iPhone 11 Basic 128gb White", imei: "356748100230011", color: "White" },
    { model: "iPhone 12 Basic 128gb White", imei: "356748100230012", color: "White" },
    { model: "iPhone 12 Basic 128gb Red",   imei: "356748100230013", color: "Red" },
    { model: "iPhone 13 Basic 128gb Black", imei: "356748100230014", color: "Black" },
    { model: "iPhone 13 Basic 128gb Pink", imei: "356748100230015", color: "Pink" },
    { model: "iPhone 15 Basic 128gb Pink", imei: "356748100230016", color: "Pink" },
  ];

  const createdUnits = [];
  for (const u of unitDefs) {
    const [row] = await db.insert(unitsTable).values({
      batchId: BATCH_ID,
      model: u.model,
      imei: u.imei,
      color: u.color,
      purchasePrice: 0,
    }).returning({ id: unitsTable.id });
    createdUnits.push({ ...u, id: row.id });
    console.log(`  [UNIT] id=${row.id} — ${u.model} (${u.imei})`);
  }

  // Map by index for easy reference
  const [ip11w, ip12w, ip12r, ip13b, ip13p, ip15p] = createdUnits;

  // ─── UNIT COSTS (6 items — one per unit) ───────────────────────────────────
  console.log("\nCreating unit costs...");
  for (const u of createdUnits) {
    const [row] = await db.insert(costItemsTable).values({
      batchId: BATCH_ID,
      unitId: u.id,
      category: "Modal Unit (Stok)",
      itemName: u.model,
      amount: 0,
      quantity: 1,
      paidAmount: 0,
      isPaid: true,
      currency: "IDR",
      exchangeRate: "1",
    }).returning({ id: costItemsTable.id });
    console.log(`  [UNIT COST] id=${row.id} — ${u.model}`);
  }

  // ─── DUS — iPhone 11 & iPhone 12 (3 units: ip11, ip12w, ip12r) ────────────
  // Dus uses series-based grouping in modal calculation
  const [dus1] = await db.insert(costItemsTable).values({
    batchId: BATCH_ID,
    category: "dus",
    itemName: "Dus iPhone 11",
    amount: 0,
    paidAmount: 0,
    isPaid: true,
    quantity: 1,
    currency: "IDR",
    exchangeRate: "1",
    series: "iPhone 11",
  }).returning({ id: costItemsTable.id });
  console.log(`\n[DUS] id=${dus1.id} — iPhone 11 (covers 1 unit)`);

  const [dus2] = await db.insert(costItemsTable).values({
    batchId: BATCH_ID,
    category: "dus",
    itemName: "Dus iPhone 12 (2 unit)",
    amount: 0,
    paidAmount: 0,
    isPaid: true,
    quantity: 1,
    currency: "IDR",
    exchangeRate: "1",
    series: "iPhone 12",
  }).returning({ id: costItemsTable.id });
  console.log(`[DUS] id=${dus2.id} — iPhone 12 (covers 2 units)`);

  // ─── FEE JASTIP — 500rb/hp × 6 units = 3jt ────────────────────────────────
  const [feeJastip] = await db.insert(costItemsTable).values({
    batchId: BATCH_ID,
    category: "fee_jastip",
    itemName: "Fee Jastip",
    amount: 3000000,
    paidAmount: 3000000,
    isPaid: true,
    quantity: 1,
    currency: "IDR",
    exchangeRate: "1",
  }).returning({ id: costItemsTable.id });
  console.log(`\n[FEE JASTIP] id=${feeJastip.id} — 3jt total (500rb × 6 unit)`);

  // ─── PAJAK 1 — iPhone 12 (2 units) bagi rata 800rb total = 400rb/unit ─────
  const [pajak1] = await db.insert(costItemsTable).values({
    batchId: BATCH_ID,
    unitId: ip12w.id,
    unitIds: [ip12w.id, ip12r.id],
    category: "pajak",
    itemName: `${ip12w.imei}, ${ip12r.imei}`,
    amount: 800000,
    paidAmount: 800000,
    isPaid: true,
    quantity: 1,
    currency: "IDR",
    exchangeRate: "1",
    unitAmounts: { [ip12w.id]: 400000, [ip12r.id]: 400000 },
  }).returning({ id: costItemsTable.id });
  console.log(`\n[PAJAK 1] id=${pajak1.id} — iPhone 12: 400rb + 400rb = 800rb`);

  // ─── PAJAK 2 — iPhone 13 (2 units) bagi rata 1jt total = 500rb/unit ───────
  const [pajak2] = await db.insert(costItemsTable).values({
    batchId: BATCH_ID,
    unitId: ip13b.id,
    unitIds: [ip13b.id, ip13p.id],
    category: "pajak",
    itemName: `${ip13b.imei}, ${ip13p.imei}`,
    amount: 1000000,
    paidAmount: 1000000,
    isPaid: true,
    quantity: 1,
    currency: "IDR",
    exchangeRate: "1",
    unitAmounts: { [ip13b.id]: 500000, [ip13p.id]: 500000 },
  }).returning({ id: costItemsTable.id });
  console.log(`[PAJAK 2] id=${pajak2.id} — iPhone 13: 500rb + 500rb = 1jt`);

  // ─── PAJAK 3 — iPhone 15 (500rb) + iPhone 11 (200rb) = 700rb ─────────────
  const [pajak3] = await db.insert(costItemsTable).values({
    batchId: BATCH_ID,
    unitId: ip15p.id,
    unitIds: [ip15p.id, ip11w.id],
    category: "pajak",
    itemName: `${ip15p.imei}, ${ip11w.imei}`,
    amount: 700000,
    paidAmount: 700000,
    isPaid: true,
    quantity: 1,
    currency: "IDR",
    exchangeRate: "1",
    unitAmounts: { [ip15p.id]: 500000, [ip11w.id]: 200000 },
  }).returning({ id: costItemsTable.id });
  console.log(`[PAJAK 3] id=${pajak3.id} — iPhone 15: 500rb + iPhone 11: 200rb = 700rb`);

  // ─── SERVIS — iPhone 12 White suntik 50rb ─────────────────────────────────
  const [servis1] = await db.insert(costItemsTable).values({
    batchId: BATCH_ID,
    unitId: ip12w.id,
    category: "servis",
    itemName: "Servis Suntik / Tag On",
    amount: 50000,
    paidAmount: 50000,
    isPaid: true,
    quantity: 1,
    currency: "IDR",
    exchangeRate: "1",
  }).returning({ id: costItemsTable.id });
  console.log(`\n[SERVIS] id=${servis1.id} — iPhone 12 White suntik 50rb`);

  // ─── SERVIS — iPhone 13 Black Ganti Housing 500rb ──────────────────────────
  const [servis2] = await db.insert(costItemsTable).values({
    batchId: BATCH_ID,
    unitId: ip13b.id,
    category: "servis",
    itemName: "Servis Ganti Housing",
    amount: 500000,
    paidAmount: 500000,
    isPaid: true,
    quantity: 1,
    currency: "IDR",
    exchangeRate: "1",
  }).returning({ id: costItemsTable.id });
  console.log(`[SERVIS] id=${servis2.id} — iPhone 13 Black Ganti Housing 500rb`);

  // ─── ONGKIR INDO 200rb ──────────────────────────────────────────────────────
  const [ongkirIndo] = await db.insert(costItemsTable).values({
    batchId: BATCH_ID,
    category: "ongkir_indo",
    itemName: "Ongkir Indo",
    amount: 200000,
    paidAmount: 200000,
    isPaid: true,
    quantity: 1,
    currency: "IDR",
    exchangeRate: "1",
  }).returning({ id: costItemsTable.id });
  console.log(`\n[ONGKIR INDO] id=${ongkirIndo.id} — 200rb`);

  // ─── ONGKIR CHINA 100rb ─────────────────────────────────────────────────────
  const [ongkirCina] = await db.insert(costItemsTable).values({
    batchId: BATCH_ID,
    category: "ongkir_cina",
    itemName: "Ongkir Cina (CNY 100)",
    amount: 100000,
    paidAmount: 100000,
    isPaid: true,
    quantity: 1,
    currency: "IDR",
    exchangeRate: "1",
    originalAmount: 100,
  }).returning({ id: costItemsTable.id });
  console.log(`[ONGKIR CHINA] id=${ongkirCina.id} — 100rb`);

  console.log("\n=== Done! ===");
}

main().then(() => pool.end()).catch(err => {
  console.error("ERROR:", err);
  pool.end();
  process.exit(1);
});
