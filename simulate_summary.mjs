import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { jastiperProfilesTable, jastiperBatchesTable, costItemsTable, salesTable } from './lib/db/src/schema/index.js';
import { eq, sql, desc, and, inArray } from "drizzle-orm";

const connectionString = "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db";

async function main() {
  const client = new pg.Client({ connectionString });
  await client.connect();
  const db = drizzle(client);

  try {
    console.log("1. Fetching profiles...");
    const profiles = await db
      .select()
      .from(jastiperProfilesTable)
      .orderBy(desc(jastiperProfilesTable.createdAt));

    console.log(`Found ${profiles.length} profiles.`);
    if (profiles.length === 0) return;

    const profileIds = profiles.map(p => p.id);

    console.log("2. Fetching all batches...");
    const allBatches = await db
      .select()
      .from(jastiperBatchesTable)
      .where(inArray(jastiperBatchesTable.profileId, profileIds))
      .orderBy(desc(jastiperBatchesTable.createdAt));

    console.log(`Found ${allBatches.length} batches.`);
    const batchIds = allBatches.map(b => b.id);

    let allUnits = [];
    let allCosts = [];
    let allSales = [];

    if (batchIds.length > 0) {
      console.log("3. Fetching all costs...");
      allCosts = await db
        .select()
        .from(costItemsTable)
        .where(inArray(costItemsTable.batchId, batchIds));

      allUnits = allCosts.filter(c => c.category === "Modal Unit (Stok)");
      const unitIds = allUnits.map(u => u.id);

      if (unitIds.length > 0) {
        console.log("4. Fetching all sales...");
        allSales = await db
          .select()
          .from(salesTable)
          .where(inArray(salesTable.unitId, unitIds));
      }
    }

    const salesUnitIds = new Set(allSales.map(s => s.unitId));

    console.log("5. Aggregating data...");
    const summaries = profiles.map(profile => {
      const jastiperBatches = allBatches.filter(b => b.profileId === profile.id);
      const jastiperBatchIds = jastiperBatches.map(b => b.id);
      
      const jastiperUnits = allUnits.filter(u => jastiperBatchIds.includes(u.batchId));
      const jastiperCosts = allCosts.filter(c => jastiperBatchIds.includes(c.batchId));
      
      const totalModalLunas = jastiperCosts
        .filter(c => c.isPaid)
        .reduce((sum, c) => sum + (c.amount * c.quantity), 0);
      
      const totalKekurangan = jastiperCosts.reduce((sum, c) => {
        const totalCost = c.amount * c.quantity;
        return sum + (totalCost - c.paidAmount);
      }, 0);

      const soldUnitsCount = jastiperUnits.filter(u => salesUnitIds.has(u.id)).length;
      
      const ongoingBatches = jastiperBatches.filter(b => b.status !== "selesai" && b.status !== "tutup");
      const ongoingBatchIds = ongoingBatches.map(b => b.id);
      const ongoingUnitsCount = jastiperUnits.filter(u => 
        ongoingBatchIds.includes(u.batchId) && !salesUnitIds.has(u.id)
      ).length;

      return {
        profile,
        batches: jastiperBatches,
        stats: {
          totalBatches: jastiperBatches.length,
          ongoingUnits: ongoingUnitsCount,
          soldUnits: soldUnitsCount,
          totalUnits: jastiperUnits.length,
          totalModalLunas,
          totalKekurangan
        }
      };
    });

    console.log("Aggregation complete.");
    console.log(JSON.stringify(summaries, null, 2));

  } catch (err) {
    console.error("ERROR during aggregation simulation:", err);
  } finally {
    await client.end();
  }
}

main();
