import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { usersTable } from "./src/schema/users";
import { eq } from "drizzle-orm";

const { Pool } = pg;

const pool = new Pool({ connectionString: "postgresql://jastiper:jastiper123@localhost:5432/jastiper_db" });
const db = drizzle(pool);

async function test() {
  try {
    const res = await db.select().from(usersTable).where(eq(usersTable.email, 'bliaditdev@gmail.com'));
    console.log("Result:", res);
  } catch (err) {
    console.error("Drizzle failed:", err);
  } finally {
    await pool.end();
  }
}

test();