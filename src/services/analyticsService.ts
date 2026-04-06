import type { EntryType, Role } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { hasPermission, Permission } from "../lib/permissions.js";

export type AnalyticsQuery = {
  from?: string;
  to?: string;
  /** Recent transactions for dashboard feed (1–50, default 10). */
  recentLimit?: number;
};

export type DashboardRecentItem = {
  id: string;
  type: EntryType;
  amount: number;
  currency: string;
  category: string;
  description: string | null;
  occurredAt: string;
  user: { id: string; name: string; email: string };
};

function isoWeekKey(d: Date): string {
  const t = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  );
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const yearStart = new Date(Date.UTC(y, 0, 1));
  const weekNo = Math.ceil(
    ((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  return `${y}-W${String(weekNo).padStart(2, "0")}`;
}

function scopeUserId(actorId: string, role: Role): string | undefined {
  if (hasPermission(role, Permission.ANALYTICS_READ_ALL)) return undefined;
  if (hasPermission(role, Permission.ANALYTICS_READ_SCOPE)) return actorId;
  return "__none__";
}

export async function summary(actorId: string, role: Role, q: AnalyticsQuery) {
  const userFilter = scopeUserId(actorId, role);
  if (userFilter === "__none__") {
    return {
      totals: { income: 0, expense: 0, net: 0, entryCount: 0 },
      byCategory: [] as { category: string; type: string; sum: number }[],
      byMonth: [] as { month: string; income: number; expense: number }[],
      byWeek: [] as { week: string; income: number; expense: number }[],
      recentActivity: [] as DashboardRecentItem[],
    };
  }

  const dateFilter =
    q.from || q.to
      ? {
          occurredAt: {
            ...(q.from ? { gte: new Date(q.from) } : {}),
            ...(q.to ? { lte: new Date(q.to) } : {}),
          },
        }
      : {};

  const baseWhere = {
    ...dateFilter,
    ...(userFilter ? { userId: userFilter } : {}),
  };

  const recentLimit = Math.min(50, Math.max(1, q.recentLimit ?? 10));

  const [incomeAgg, expenseAgg, byCategory, rows, recentRows] =
    await Promise.all([
      prisma.financialEntry.aggregate({
        where: { ...baseWhere, type: "INCOME" },
        _sum: { amount: true },
        _count: true,
      }),
      prisma.financialEntry.aggregate({
        where: { ...baseWhere, type: "EXPENSE" },
        _sum: { amount: true },
        _count: true,
      }),
      prisma.financialEntry.groupBy({
        by: ["category", "type"],
        where: baseWhere,
        _sum: { amount: true },
      }),
      prisma.financialEntry.findMany({
        where: baseWhere,
        select: { type: true, amount: true, occurredAt: true },
      }),
      prisma.financialEntry.findMany({
        where: baseWhere,
        orderBy: { occurredAt: "desc" },
        take: recentLimit,
        select: {
          id: true,
          type: true,
          amount: true,
          currency: true,
          category: true,
          description: true,
          occurredAt: true,
          user: { select: { id: true, name: true, email: true } },
        },
      }),
    ]);

  const income = incomeAgg._sum.amount ?? 0;
  const expense = expenseAgg._sum.amount ?? 0;

  const monthMap = new Map<string, { income: number; expense: number }>();
  const weekMap = new Map<string, { income: number; expense: number }>();
  for (const r of rows) {
    const d = r.occurredAt;
    const monthKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const m = monthMap.get(monthKey) ?? { income: 0, expense: 0 };
    if (r.type === "INCOME") m.income += r.amount;
    else m.expense += r.amount;
    monthMap.set(monthKey, m);

    const wk = isoWeekKey(d);
    const w = weekMap.get(wk) ?? { income: 0, expense: 0 };
    if (r.type === "INCOME") w.income += r.amount;
    else w.expense += r.amount;
    weekMap.set(wk, w);
  }

  const byMonth = [...monthMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({ month, ...v }));

  const byWeek = [...weekMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, v]) => ({ week, ...v }));

  const recentActivity: DashboardRecentItem[] = recentRows.map((r) => ({
    id: r.id,
    type: r.type,
    amount: r.amount,
    currency: r.currency,
    category: r.category,
    description: r.description,
    occurredAt: r.occurredAt.toISOString(),
    user: r.user,
  }));

  return {
    totals: {
      income,
      expense,
      net: income - expense,
      entryCount: incomeAgg._count + expenseAgg._count,
    },
    byCategory: byCategory.map((c) => ({
      category: c.category,
      type: c.type,
      sum: c._sum.amount ?? 0,
    })),
    byMonth,
    byWeek,
    recentActivity,
  };
}
