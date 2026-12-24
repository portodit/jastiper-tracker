import { db, jastiperProfilesTable, jastiperBatchesTable, unitsTable, costItemsTable } from "./lib/db/src/index.ts";
import { eq } from "drizzle-orm";

async function main() {
  console.log("Adding Priska data...");

  // 1. Profile
  let profile = await db.query.jastiperProfilesTable.findFirst({
    where: eq(jastiperProfilesTable.name, "Priska")
  });

  if (!profile) {
    const [newProfile] = await db.insert(jastiperProfilesTable).values({
      name: "Priska",
      jastiperCode: "PRISKA",
      whatsapp: "",
      bankAccount: "",
      notes: "Offline Store Tokyo"
    }).returning();
    profile = newProfile;
  }
  console.log("Profile ID:", profile.id);

  // 2. Batch
  const [batch] = await db.insert(jastiperBatchesTable).values({
    profileId: profile.id,
    batchName: "Trip Tokyo Jepang",
    batchOrder: 1,
    departureDate: "2026-06-02",
    returnDate: "2026-06-08",
    country: "Jepang",
    city: "Tokyo",
    procurementMethod: "Offline Store",
    status: "berangkat",
    totalDays: 6,
    totalUnit: 4
  }).returning();
  console.log("Batch ID:", batch.id);

  // 3. Units & Costs
  const unitsData = [
    { model: "iPhone 13 128GB", color: "Starlight", price: 4228374 },
    { model: "iPhone 13 256GB", color: "Pink", price: 4450000 },
    { model: "iPhone 13 128GB", color: "Midnight", price: 3200000 },
    { model: "Menyusul (TBD)", color: "-", price: 0 }
  ];

  for (const u of unitsData) {
    // Insert Unit
    const [unit] = await db.insert(unitsTable).values({
      batchId: batch.id,
      model: u.model,
      color: u.color,
      imei: "-",
      purchasePrice: u.price
    }).returning();
    console.log("Inserted unit:", unit.id);

    // Insert Cost (Modal)
    await db.insert(costItemsTable).values({
      batchId: batch.id,
      unitId: unit.id,
      category: "Modal Unit (Stok)",
      itemName: u.model,
      amount: u.price,
      quantity: 1,
      paidAmount: u.price,
      isPaid: true,
      paidDate: "2026-06-02",
      color: u.color
    });

    // Insert Cost (Fee Jastip)
    await db.insert(costItemsTable).values({
      batchId: batch.id,
      unitId: unit.id,
      category: "Fee Jastip",
      itemName: `Fee Jastip ${u.model}`,
      amount: 500000,
      quantity: 1,
      paidAmount: 0,
      isPaid: false
    });
  }

  console.log("Done inserting Priska data!");
  process.exit(0);
}

main().catch(console.error);
