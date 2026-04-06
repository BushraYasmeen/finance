import { Router } from "express";
import { z } from "zod";
import { Role } from "@prisma/client";
import type { AuthedRequest } from "../middleware/auth.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { Permission } from "../lib/permissions.js";
import * as userService from "../services/userService.js";
import { wrapAsync } from "../lib/wrapAsync.js";

export const usersRouter = Router();

usersRouter.use(requirePermission(Permission.USERS_MANAGE));

usersRouter.get(
  "/",
  wrapAsync(async (_req: AuthedRequest, res) => {
    const users = await userService.listUsers();
    res.json({ data: users });
  })
);

const createBody = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1),
  role: z.nativeEnum(Role),
});

usersRouter.post("/", wrapAsync(async (_req, res) => {
  const parsed = createBody.safeParse(_req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  try {
    const user = await userService.createUser(parsed.data);
    res.status(201).json(user);
  } catch (e: unknown) {
    if (
      e &&
      typeof e === "object" &&
      "code" in e &&
      (e as { code: string }).code === "P2002"
    ) {
      res.status(409).json({ error: "Email already in use" });
      return;
    }
    throw e;
  }
}));

const roleBody = z.object({ role: z.nativeEnum(Role) });

usersRouter.patch("/:id/role", wrapAsync(async (req, res) => {
  const parsed = roleBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  try {
    const user = await userService.updateUserRole(
      String(req.params.id),
      parsed.data.role
    );
    res.json(user);
  } catch (e: unknown) {
    if (
      e &&
      typeof e === "object" &&
      "code" in e &&
      (e as { code: string }).code === "P2025"
    ) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    throw e;
  }
}));

const activeBody = z.object({ isActive: z.boolean() });

usersRouter.patch("/:id/active", wrapAsync(async (req, res) => {
  const parsed = activeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }
  try {
    const user = await userService.setUserActive(
      String(req.params.id),
      parsed.data.isActive
    );
    res.json(user);
  } catch (e: unknown) {
    if (
      e &&
      typeof e === "object" &&
      "code" in e &&
      (e as { code: string }).code === "P2025"
    ) {
      res.status(404).json({ error: "User not found" });
      return;
    }
    throw e;
  }
}));
