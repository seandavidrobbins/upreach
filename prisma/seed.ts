import { PrismaClient } from "@prisma/client";
import { computeIcpScore } from "../src/lib/icp";
import { readFileSync } from "fs";
import { join } from "path";
import { parseCsv } from "../src/lib/icp";

const prisma = new PrismaClient();

async function main() {
  const csvPath = join(__dirname, "../data/sample-leads.csv");
  const csv = readFileSync(csvPath, "utf-8");
  const rows = parseCsv(csv);

  for (const row of rows) {
    await prisma.prospect.create({
      data: {
        ...row,
        icpScore: computeIcpScore(row),
      },
    });
  }

  console.log(`Seeded ${rows.length} prospects`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
