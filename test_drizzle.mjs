import "dotenv/config";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

async function test() {
  try {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, "bliaditdev@gmail.com"));
    console.log("User found:", user);
  } catch (err) {
    console.error("Drizzle query failed:", err);
  } finally {
    process.exit();
  }
}

test();