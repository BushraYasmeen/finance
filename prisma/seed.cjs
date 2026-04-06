const { PrismaClient, Role, EntryType } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

async function main() {
  const password = await bcrypt.hash("demo1234", 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@demo.local" },
    update: {},
    create: {
      email: "admin@demo.local",
      passwordHash: password,
      name: "Admin User",
      role: Role.ADMIN,
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: "manager@demo.local" },
    update: {},
    create: {
      email: "manager@demo.local",
      passwordHash: password,
      name: "Finance Manager",
      role: Role.FINANCE_MANAGER,
    },
  });

  const analyst = await prisma.user.upsert({
    where: { email: "analyst@demo.local" },
    update: {},
    create: {
      email: "analyst@demo.local",
      passwordHash: password,
      name: "Analyst",
      role: Role.ANALYST,
    },
  });

  const viewer = await prisma.user.upsert({
    where: { email: "viewer@demo.local" },
    update: {},
    create: {
      email: "viewer@demo.local",
      passwordHash: password,
      name: "Viewer",
      role: Role.VIEWER,
    },
  });

  const users = [admin, manager, analyst, viewer];
  const base = new Date();
  const categories = ["Payroll", "Software", "Travel", "Revenue", "Tax"];

  const existingCount = await prisma.financialEntry.count();
  if (existingCount === 0) {
    for (let i = 0; i < 40; i++) {
      const u = users[i % users.length];
      const daysAgo = i % 90;
      const d = new Date(base);
      d.setDate(d.getDate() - daysAgo);
      const isIncome = i % 5 === 0;
      await prisma.financialEntry.create({
        data: {
          userId: u.id,
          type: isIncome ? EntryType.INCOME : EntryType.EXPENSE,
          amount: isIncome ? 5000 + i * 120 : 100 + i * 35,
          category: categories[i % categories.length],
          description: `Seed entry ${i + 1}`,
          occurredAt: d,
        },
      });
    }
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    prisma.$disconnect();
    process.exit(1);
  });
