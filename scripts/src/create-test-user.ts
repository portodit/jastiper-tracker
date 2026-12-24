import { db, usersTable } from "../../lib/db/src/index";
import bcrypt from "bcryptjs";

async function createNewUser() {
  const email = "test@example.com";
  const password = process.env.TEST_USER_PASSWORD ?? "";
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    await db.insert(usersTable).values({ email, passwordHash });
    console.log("User created: test@example.com");
  } catch (err) {
    console.error("Failed to create user:", err.message);
  } finally {
    process.exit();
  }
}

createNewUser();