import type { EntryType, Prisma, Role } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { hasPermission, Permission } from "../lib/permissions.js";

export type ListEntriesQuery = {
  page?: number;
  pageSize?: number;
  category?: string;
  type?: EntryType;
  from?: string;
  to?: string;
  userId?: string;
};

function canReadAll(role: Role) {
  return hasPermission(role, Permission.ENTRIES_READ_ALL);
}

function canWriteAny(role: Role) {
  return hasPermission(role, Permission.ENTRIES_WRITE_ANY);
}

function canWriteOwn(role: Role) {
  return hasPermission(role, Permission.ENTRIES_WRITE_OWN);
}

function canDeleteAny(role: Role) {
  return hasPermission(role, Permission.ENTRIES_DELETE_ANY);
}

function canDeleteOwn(role: Role) {
  return hasPermission(role, Permission.ENTRIES_DELETE_OWN);
}

export async function listEntries(
  actorId: string,
  role: Role,
  q: ListEntriesQuery
) {
  const page = Math.max(1, q.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, q.pageSize ?? 20));
  const where: Prisma.FinancialEntryWhereInput = {};

  if (!canReadAll(role)) {
    where.userId = actorId;
  } else if (q.userId) {
    where.userId = q.userId;
  }

  if (q.category) where.category = q.category;
  if (q.type) where.type = q.type;
  if (q.from || q.to) {
    where.occurredAt = {};
    if (q.from) where.occurredAt.gte = new Date(q.from);
    if (q.to) where.occurredAt.lte = new Date(q.to);
  }

  const [items, total] = await Promise.all([
    prisma.financialEntry.findMany({
      where,
      orderBy: { occurredAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
    }),
    prisma.financialEntry.count({ where }),
  ]);

  return {
    data: items,
    meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

export async function getEntry(actorId: string, role: Role, id: string) {
  const entry = await prisma.financialEntry.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
    },
  });
  if (!entry) return null;
  if (!canReadAll(role) && entry.userId !== actorId) return null;
  return entry;
}

export async function createEntry(
  actorId: string,
  role: Role,
  body: {
    type: EntryType;
    amount: number;
    currency?: string;
    category: string;
    description?: string | null;
    occurredAt: string;
    userId?: string;
  }
) {
  if (!canWriteAny(role) && !canWriteOwn(role)) {
    return { error: "Forbidden" as const };
  }

  const ownerId =
    canWriteAny(role) && body.userId ? body.userId : actorId;

  if (!canWriteAny(role) && body.userId && body.userId !== actorId) {
    return { error: "Cannot create entry for another user" as const };
  }

  const entry = await prisma.financialEntry.create({
    data: {
      userId: ownerId,
      type: body.type,
      amount: body.amount,
      currency: body.currency ?? "USD",
      category: body.category,
      description: body.description ?? null,
      occurredAt: new Date(body.occurredAt),
    },
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
    },
  });
  return { entry };
}

export async function updateEntry(
  actorId: string,
  role: Role,
  id: string,
  patch: Partial<{
    type: EntryType;
    amount: number;
    currency: string;
    category: string;
    description: string | null;
    occurredAt: string;
  }>
) {
  const existing = await prisma.financialEntry.findUnique({ where: { id } });
  if (!existing) return { error: "not_found" as const };

  const allowed =
    canWriteAny(role) ||
    (existing.userId === actorId && canWriteOwn(role));
  if (!allowed) return { error: "forbidden" as const };

  const entry = await prisma.financialEntry.update({
    where: { id },
    data: {
      ...(patch.type !== undefined && { type: patch.type }),
      ...(patch.amount !== undefined && { amount: patch.amount }),
      ...(patch.currency !== undefined && { currency: patch.currency }),
      ...(patch.category !== undefined && { category: patch.category }),
      ...(patch.description !== undefined && { description: patch.description }),
      ...(patch.occurredAt !== undefined && {
        occurredAt: new Date(patch.occurredAt),
      }),
    },
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
    },
  });
  return { entry };
}

export async function deleteEntry(actorId: string, role: Role, id: string) {
  const existing = await prisma.financialEntry.findUnique({ where: { id } });
  if (!existing) return { error: "not_found" as const };

  const allowed =
    canDeleteAny(role) ||
    (existing.userId === actorId && canDeleteOwn(role));
  if (!allowed) return { error: "forbidden" as const };

  await prisma.financialEntry.delete({ where: { id } });
  return { ok: true as const };
}
