import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import type { AuthPayload } from "../middleware/auth.js";

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) return null;
  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) return null;

  const payload: AuthPayload = { sub: user.id, role: user.role };
  const token = jwt.sign(payload, env.jwtSecret, { expiresIn: "8h" });

  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
  };
}
