import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { searchAllTrades, searchApolloProspects } from "@/lib/apollo";
import { computeIcpScore } from "@/lib/icp";
import type { Trade } from "@/lib/icp";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));

  if (!process.env.APOLLO_API_KEY) {
    return NextResponse.json(
      {
        error: "APOLLO_API_KEY not configured",
      },
      { status: 400 }
    );
  }

  try {
    const trade = body.trade as Trade | "all" | undefined;
    const perPage = body.perPage ?? 5;
    const states = body.states ?? ["Texas, US", "Florida, US"];

    let prospects;
    let total = 0;

    if (trade && trade !== "all") {
      const result = await searchApolloProspects({ trade, states, perPage });
      prospects = result.prospects;
      total = result.total;
    } else {
      prospects = await searchAllTrades(states, perPage);
      total = prospects.length;
    }

    if (!prospects.length) {
      return NextResponse.json({
        imported: 0,
        total,
        message: "No prospects with verified emails found. Try different filters.",
      });
    }

    const created = [];
    for (const row of prospects) {
      const existing = await prisma.prospect.findFirst({
        where: { email: row.email },
      });
      if (existing) continue;

      const prospect = await prisma.prospect.create({
        data: {
          ...row,
          icpScore: computeIcpScore(row),
        },
      });
      created.push(prospect);
    }

    return NextResponse.json({
      imported: created.length,
      skipped: prospects.length - created.length,
      total,
      prospects: created,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Apollo search failed" },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    configured: !!process.env.APOLLO_API_KEY,
    description: "POST to search Apollo for ICP-matched home services owners in TX/FL",
  });
}
