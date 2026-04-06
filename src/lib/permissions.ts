import type { Role } from "@prisma/client";

/**
 * Role behaviour (core requirements):
 * - VIEWER: dashboard / summary only (aggregates + recent activity in scope); no financial entry CRUD or list.
 * - ANALYST: view all records, insights, create/update/delete own entries.
 * - FINANCE_MANAGER: org-wide record management + full analytics; cannot manage users (no USERS_MANAGE).
 * - ADMIN: full system access including user and role management.
 */
export const Permission = {
  ENTRIES_READ_OWN: "entries:read:own",
  ENTRIES_READ_ALL: "entries:read:all",
  ENTRIES_WRITE_OWN: "entries:write:own",
  ENTRIES_WRITE_ANY: "entries:write:any",
  ENTRIES_DELETE_OWN: "entries:delete:own",
  ENTRIES_DELETE_ANY: "entries:delete:any",
  ANALYTICS_READ_SCOPE: "analytics:read:scope",
  ANALYTICS_READ_ALL: "analytics:read:all",
  USERS_MANAGE: "users:manage",
} as const;

export type PermissionKey = (typeof Permission)[keyof typeof Permission];

const rolePermissions: Record<Role, PermissionKey[]> = {
  ADMIN: Object.values(Permission),
  FINANCE_MANAGER: [
    Permission.ENTRIES_READ_ALL,
    Permission.ENTRIES_WRITE_ANY,
    Permission.ENTRIES_DELETE_ANY,
    Permission.ANALYTICS_READ_ALL,
  ],
  ANALYST: [
    Permission.ENTRIES_READ_ALL,
    Permission.ENTRIES_WRITE_OWN,
    Permission.ENTRIES_DELETE_OWN,
    Permission.ANALYTICS_READ_ALL,
  ],
  VIEWER: [Permission.ANALYTICS_READ_SCOPE],
};

export function permissionsForRole(role: Role): Set<PermissionKey> {
  return new Set(rolePermissions[role]);
}

export function hasPermission(
  role: Role,
  permission: PermissionKey
): boolean {
  return permissionsForRole(role).has(permission);
}
