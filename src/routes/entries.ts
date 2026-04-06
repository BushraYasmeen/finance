import { Router } from "express";
import { z } from "zod";
import { EntryType } from "@prisma/client";
import type { AuthedRequest } from "../middleware/auth.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { Permission } from "../lib/permissions.js";
import * as entryService from "../services/entryService.js";
import { wrapAsync } from "../lib/wrapAsync.js";

export const entriesRouter = Router();

const listQuery = z.object({
  page: z.coerce.number().optional(),
  pageSize: z.coerce.number().optional(),
  category: z.string().optional(),
  type: z.nativeEnum(EntryType).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  userId: z.string().optional(),
});

entriesRouter.get(
  "/",
  requirePermission(Permission.ENTRIES_READ_OWN, Permission.ENTRIES_READ_ALL),
  wrapAsync(async (req: AuthedRequest, res) => {
    const parsed = listQuery.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const out = await entryService.listEntries(
      req.user!.id,
      req.user!.role,
      parsed.data
    );
    res.json(out);
  })
);

entriesRouter.get(
  "/:id",
  requirePermission(Permission.ENTRIES_READ_OWN, Permission.ENTRIES_READ_ALL),
  wrapAsync(async (req: AuthedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const entry = await entryService.getEntry(
      req.user.id,
      req.user.role,
      String(req.params.id)
    );
    if (!entry) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.json(entry);
  })
);

const createBody = z.object({
  type: z.nativeEnum(EntryType),
  amount: z.number().positive(),
  currency: z.string().min(1).optional(),
  category: z.string().min(1),
  description: z.string().nullable().optional(),
  occurredAt: z.string().datetime(),
  userId: z.string().optional(),
});

entriesRouter.post(
  "/",
  requirePermission(
    Permission.ENTRIES_WRITE_OWN,
    Permission.ENTRIES_WRITE_ANY
  ),
  wrapAsync(async (req: AuthedRequest, res) => {
    const parsed = createBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const result = await entryService.createEntry(
      req.user!.id,
      req.user!.role,
      parsed.data
    );
    if ("error" in result) {
      res.status(result.error === "Forbidden" ? 403 : 400).json({
        error: result.error,
      });
      return;
    }
    res.status(201).json(result.entry);
  })
);

const patchBody = createBody.partial().omit({ userId: true });

entriesRouter.patch(
  "/:id",
  requirePermission(
    Permission.ENTRIES_WRITE_OWN,
    Permission.ENTRIES_WRITE_ANY
  ),
  wrapAsync(async (req: AuthedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const parsed = patchBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const result = await entryService.updateEntry(
      req.user.id,
      req.user.role,
      String(req.params.id),
      parsed.data
    );
    if (result.error === "not_found") {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (result.error === "forbidden") {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    res.json(result.entry);
  })
);

entriesRouter.delete(
  "/:id",
  requirePermission(
    Permission.ENTRIES_DELETE_OWN,
    Permission.ENTRIES_DELETE_ANY
  ),
  wrapAsync(async (req: AuthedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const result = await entryService.deleteEntry(
      req.user.id,
      req.user.role,
      String(req.params.id)
    );
    if (result.error === "not_found") {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (result.error === "forbidden") {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    res.status(204).send();
  })
);
