import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { searchApolloProspects } from "@/lib/apollo";
import { computeIcpScore } from "@/lib/icp";
import { sleep } from "@/lib/utils";
import type { Trade } from "@/lib/icp";

const ALL_TRADES: Trade[] = ["hvac", "plumbing", "electrical"];
const PER_PAGE = 25;      // Apollo max per page on standard tier
const PAGES_PER_FETCH = 5; // pages per trade per button click → 125 leads per trade, 375 total

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));

  if (!process.env.APOLLO_API_KEY) {
    return NextResponse.json(
      { error: "APOLLO_API_KEY not configured" },
      { status: 400 }
    );
  }

  try {
    const trade = body.trade as Trade | "all" | undefined;
    const states = body.states ?? ["United States", "Canada"];

    let prospects: Awaited<ReturnType<typeof searchApolloProspects>>["prospects"] = [];
    let total = 0;

    const tradesToFetch: Trade[] = trade && trade !== "all" ? [trade as Trade] : ALL_TRADES;

    for (const t of tradesToFetch) {
      const pageKey = `apollo_page_${t}`;
      const pageSetting = await prisma.setting.findUnique({ where: { key: pageKey } });
      const startPage = pageSetting ? parseInt(pageSetting.value) : 1;
      let pagesWithResults = 0;

      for (let i = 0; i < PAGES_PER_FETCH; i++) {
        const page = startPage + i;
        try {
          const result = await searchApolloProspects({ trade: t, states, perPage: PER_PAGE, page });
          if (result.prospects.length === 0) break; // exhausted this trade's results
          prospects = prospects.concat(result.prospects);
          total = result.total; // keep the most recent total_entries value
          pagesWithResults++;
        } catch (e) {
          console.warn(`Apollo search for ${t} page ${page} failed:`, e);
          break;
        }
        if (i < PAGES_PER_FETCH - 1) await sleep(300);
      }

      // Advance cursor by however many pages we successfully fetched
      await prisma.setting.upsert({
        where: { key: pageKey },
        update: { value: String(startPage + pagesWithResults) },
        create: { key: pageKey, value: String(startPage + pagesWithResults) },
      });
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
      total, // total matching in Apollo across all fetched trades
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
    description: "POST to search Apollo for ICP-matched home services owners in US & Canada",
  });
}
