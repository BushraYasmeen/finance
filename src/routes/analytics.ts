import { Router } from "express";
import { z } from "zod";
import type { AuthedRequest } from "../middleware/auth.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { Permission } from "../lib/permissions.js";
import * as analyticsService from "../services/analyticsService.js";
import { wrapAsync } from "../lib/wrapAsync.js";

export const analyticsRouter = Router();

const summaryQuery = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  recentLimit: z.coerce.number().min(1).max(50).optional(),
});

analyticsRouter.get(
  "/summary",
  requirePermission(
    Permission.ANALYTICS_READ_SCOPE,
    Permission.ANALYTICS_READ_ALL
  ),
  wrapAsync(async (req: AuthedRequest, res) => {
    const parsed = summaryQuery.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const data = await analyticsService.summary(
      req.user!.id,
      req.user!.role,
      parsed.data
    );
    res.json(data);
  })
);
