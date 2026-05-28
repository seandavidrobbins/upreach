import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { computeIcpScore, parseCsv } from "@/lib/icp";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const csv = typeof body.csv === "string" ? body.csv : null;

  if (!csv) {
    return NextResponse.json({ error: "csv field required" }, { status: 400 });
  }

  const rows = parseCsv(csv);
  if (!rows.length) {
    return NextResponse.json({ error: "No valid rows found" }, { status: 400 });
  }

  const created = await Promise.all(
    rows.map((row) =>
      prisma.prospect.create({
        data: {
          ...row,
          icpScore: computeIcpScore(row),
        },
      })
    )
  );

  return NextResponse.json({ imported: created.length, prospects: created });
}

export async function GET() {
  const prospects = await prisma.prospect.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { outreachLogs: true } },
    },
  });

  return NextResponse.json(prospects);
}
