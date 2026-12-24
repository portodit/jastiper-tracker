import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./lib/db/src/schema/index.ts";

const pool = new pg.Pool({ connectionString: "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db" });
const db = drizzle(pool, { schema });

async function testSummary() {
  try {
    const { inArray, desc } = await import("drizzle-orm");

    const profiles = await db
      .select()
      .from(schema.jastiperProfilesTable)
      .orderBy(desc(schema.jastiperProfilesTable.createdAt));

    if (profiles.length === 0) {
      console.log("No profiles");
      return;
    }

    const profileIds = profiles.map(p => p.id);
    
    const allBatches = await db
      .select()
      .from(schema.jastiperBatchesTable)
      .where(inArray(schema.jastiperBatchesTable.profileId, profileIds))
      .orderBy(desc(schema.jastiperBatchesTable.createdAt));

    console.log("All batches:", allBatches.length);
  } catch(e) {
    console.error("ERROR", e);
  } finally {
    pool.end();
  }
}

testSummary();