import { db, usersTable } from "./lib/db/src/index";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";

async function createTestUser() {
  const email = "test@jastiper.com";
  const password = process.env.TEST_USER_PASSWORD ?? "";
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    await db.delete(usersTable).where(eq(usersTable.email, email));
  } catch(e) {}

  try {
    await db.insert(usersTable).values({ email, passwordHash });
    console.log("User created:", email, "/", password);
  } catch (err) {
    console.error("Failed:", err.message);
  } finally {
    process.exit();
  }
}

createTestUser();
