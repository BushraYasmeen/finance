import type { Response, NextFunction } from "express";
import type { AuthedRequest } from "./auth.js";
import { hasPermission, type PermissionKey } from "../lib/permissions.js";

export function requirePermission(...perms: PermissionKey[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const ok = perms.some((p) => hasPermission(req.user!.role, p));
    if (!ok) {
      res.status(403).json({ error: "Forbidden", required: perms });
      return;
    }
    next();
  };
}
