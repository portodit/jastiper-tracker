import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { usersTable } from "../../lib/db/src/schema/users";
import { eq } from "drizzle-orm";

const { Pool } = pg;

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);

async function seedAuth() {
  const email = process.env.SEED_EMAIL ?? "bliaditdev@gmail.com";
  const password = process.env.SEED_PASSWORD;

  if (!password) {
    throw new Error("SEED_PASSWORD belum diset. Contoh: SEED_PASSWORD=... pnpm tsx scripts/src/seed-auth.ts");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  // Upsert user
  const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, email));

  if (existing) {
    await db.update(usersTable).set({ passwordHash }).where(eq(usersTable.email, email));
    console.log(`✓ Updated password for ${email}`);
  } else {
    await db.insert(usersTable).values({ email, passwordHash });
    console.log(`✓ Created user ${email}`);
  }

  await pool.end();
}

seedAuth().catch((err) => {
  console.error("Seeder failed:", err);
  process.exit(1);
});
