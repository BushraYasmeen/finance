import { Router } from "express";
import { z } from "zod";
import * as authService from "../services/authService.js";
import { authMiddleware, type AuthedRequest } from "../middleware/auth.js";
import { wrapAsync } from "../lib/wrapAsync.js";

export const authRouter = Router();

const loginBody = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post(
  "/login",
  wrapAsync(async (req, res) => {
    const parsed = loginBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const result = await authService.login(
      parsed.data.email,
      parsed.data.password
    );
    if (!result) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }
    res.json(result);
  })
);

authRouter.get(
  "/me",
  authMiddleware,
  wrapAsync(async (req: AuthedRequest, res) => {
    res.json({ user: req.user! });
  })
);
