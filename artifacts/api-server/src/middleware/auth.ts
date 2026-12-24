import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { randomBytes } from "node:crypto";

// Tanpa SESSION_SECRET, memakai konstanta yang diketahui publik membuat token
// bisa dipalsukan. Jadi di fallback kita buat kunci acak per boot (sesi lokal
// hilang tiap restart) dan beri peringatan.
const JWT_SECRET = (() => {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  console.warn(
    "[auth] SESSION_SECRET belum diset — memakai kunci acak sementara. " +
      "Token yang sudah terbit tidak akan valid setelah restart.",
  );
  return randomBytes(32).toString("hex");
})();

export interface AuthPayload {
  userId: number;
  email: string;
}

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });
}

export function verifyToken(token: string): AuthPayload {
  return jwt.verify(token, JWT_SECRET) as AuthPayload;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const token = authHeader.slice(7);
  try {
    const payload = verifyToken(token);
    (req as Request & { user: AuthPayload }).user = payload;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}
