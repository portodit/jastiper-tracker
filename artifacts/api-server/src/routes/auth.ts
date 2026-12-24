import { Router, type IRouter } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { signToken, requireAuth, requireAdmin } from "../middleware/auth";
import { z } from "zod";

const router: IRouter = Router();

const LoginBody = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid email or password format" });
    return;
  }


  console.log('[DEBUG] Login attempt for:', parsed.data.email);
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, parsed.data.email));

  if (!user) {
    console.log('[DEBUG] User NOT FOUND in database');
    res.status(401).json({ error: "Email atau password salah" });
    return;
  }
  
  console.log('[DEBUG] User found, comparing password...');
  const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  console.log('[DEBUG] Password valid:', valid);

  if (!valid) {
    res.status(401).json({ error: "Email atau password salah" });
    return;
  }

  const token = signToken({ userId: user.id, email: user.email, role: user.role });
  res.json({ token, user: { id: user.id, email: user.email, role: user.role } });
});

router.get("/auth/me", requireAuth, async (req, res): Promise<void> => {
  const user = (req as typeof req & { user: { userId: number; email: string } }).user;
  const [row] = await db
    .select({ id: usersTable.id, email: usersTable.email, role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, user.userId));
  if (!row) {
    res.status(404).json({ error: "User tidak ditemukan" });
    return;
  }
  res.json(row);
});

// POST /auth/users — tambah user baru (admin / officer)
const CreateUserBody = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["admin", "officer"]).default("officer"),
});

router.post("/auth/users", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const parsed = CreateUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Email valid dan password minimal 6 karakter" });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const [existing] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.email, email));
  if (existing) {
    res.status(409).json({ error: "Email sudah terdaftar" });
    return;
  }
  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const [created] = await db
    .insert(usersTable)
    .values({ email, passwordHash, role: parsed.data.role })
    .returning({ id: usersTable.id, email: usersTable.email, role: usersTable.role });
  res.status(201).json(created);
});

// GET /auth/users — daftar user (role sebagai label, bukan pembatas akses)
router.get("/auth/users", requireAuth, requireAdmin, async (_req, res): Promise<void> => {
  const rows = await db
    .select({ id: usersTable.id, email: usersTable.email, role: usersTable.role, createdAt: usersTable.createdAt })
    .from(usersTable)
    .orderBy(usersTable.id);
  res.json(rows);
});

// PATCH /auth/users/:id/role — ubah role (admin / officer)
const UpdateRoleBody = z.object({
  role: z.enum(["admin", "officer"]),
});

router.patch("/auth/users/:id/role", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const parsed = UpdateRoleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Role harus 'admin' atau 'officer'" });
    return;
  }
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: "ID user tidak valid" });
    return;
  }
  const [updated] = await db
    .update(usersTable)
    .set({ role: parsed.data.role })
    .where(eq(usersTable.id, id))
    .returning({ id: usersTable.id, email: usersTable.email, role: usersTable.role });
  if (!updated) {
    res.status(404).json({ error: "User tidak ditemukan" });
    return;
  }
  res.json(updated);
});

// GET /auth/check-email?email=xxx — cek apakah email terdaftar
router.get("/auth/check-email", async (req, res): Promise<void> => {
  const email = req.query.email as string;
  if (!email) {
    res.status(400).json({ exists: false, error: "Email parameter required" });
    return;
  }
  const [user] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, email.toLowerCase()));
  res.json({ exists: !!user });
});

export default router;
