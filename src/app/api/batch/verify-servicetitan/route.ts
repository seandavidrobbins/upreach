import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyServiceTitan } from "@/lib/stverify";
import { computeIcpScore } from "@/lib/icp";
import { sleep } from "@/lib/utils";

const OFFSET_KEY = "st_scan_offset";

// Free and placeholder email domains — no website to derive from these
const FREE_DOMAINS = new Set([
  "gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "aol.com",
  "icloud.com", "live.com", "msn.com", "me.com", "mac.com",
  "discovery.internal",
]);

function websiteFromEmail(email: string): string | null {
  if (email.startsWith("places+")) return null;
  const domain = email.split("@")[1]?.toLowerCase();
  if (!domain || FREE_DOMAINS.has(domain)) return null;
  return `https://${domain}`;
}

// Prospects with a real website — excludes Places companies that only have placeholder emails
const SCANNABLE_FILTER = {
  OR: [
    { websiteUrl: { not: null } },
    { AND: [{ websiteUrl: null }, { email: { not: { startsWith: "places+" } } }] },
  ],
};

export async function GET() {
  const [pending, verified, offsetSetting] = await Promise.all([
    prisma.prospect.count({ where: { serviceTitanVerified: false } }),
    prisma.prospect.count({ where: { serviceTitanVerified: true } }),
    prisma.setting.findUnique({ where: { key: OFFSET_KEY } }),
  ]);
  return NextResponse.json({ pending, verified, scannedSoFar: offsetSetting ? parseInt(offsetSetting.value) : 0 });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const batchSize: number = body.batchSize ?? 100;

    const select = {
      id: true, email: true, websiteUrl: true, companyName: true,
      trade: true, city: true, state: true, employeeCount: true,
      truckEstimate: true, onServiceTitan: true,
      googleReviewCount: true, googleRating: true, hasDirectPhone: true,
    };

    const offsetSetting = await prisma.setting.findUnique({ where: { key: OFFSET_KEY } });
    let offset = offsetSetting ? parseInt(offsetSetting.value) : 0;

    let prospects = await prisma.prospect.findMany({
      where: { serviceTitanVerified: false, ...SCANNABLE_FILTER },
      orderBy: { createdAt: "asc" },
      skip: offset,
      take: batchSize,
      select,
    });

    if (prospects.length === 0 && offset > 0) {
      offset = 0;
      await prisma.setting.upsert({
        where: { key: OFFSET_KEY },
        update: { value: "0" },
        create: { key: OFFSET_KEY, value: "0" },
      });
      prospects = await prisma.prospect.findMany({
        where: { serviceTitanVerified: false, ...SCANNABLE_FILTER },
        orderBy: { createdAt: "asc" },
        skip: 0,
        take: batchSize,
        select,
      });
    }

    if (prospects.length === 0) {
      return NextResponse.json({ verified: 0, checked: 0, total: 0, done: true });
    }

    let verified = 0;
    let checked = 0;

    for (const p of prospects) {
      const url = p.websiteUrl ?? websiteFromEmail(p.email);
      if (!url) continue;

      if (!p.websiteUrl) {
        await prisma.prospect.update({ where: { id: p.id }, data: { websiteUrl: url } });
      }

      const result = await verifyServiceTitan(url);
      checked++;

      if (result.verified) {
        await prisma.prospect.update({
          where: { id: p.id },
          data: {
            serviceTitanVerified: true,
            serviceTitanEvidence: result.evidence,
            onServiceTitan: true,
            icpScore: computeIcpScore({
              ...p,
              onServiceTitan: true,
              serviceTitanVerified: true,
            } as Parameters<typeof computeIcpScore>[0]),
          },
        });
        verified++;
      }

      await sleep(400);
    }

    await prisma.setting.upsert({
      where: { key: OFFSET_KEY },
      update: { value: String(offset + prospects.length) },
      create: { key: OFFSET_KEY, value: String(offset + prospects.length) },
    });

    return NextResponse.json({ verified, checked, total: prospects.length, done: false });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Verification failed" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request) {
  const { id, confirmed } = await request.json().catch(() => ({}));
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const prospect = await prisma.prospect.findUnique({ where: { id } });
  if (!prospect) return NextResponse.json({ error: "not found" }, { status: 404 });

  const updated = await prisma.prospect.update({
    where: { id },
    data: {
      serviceTitanVerified: confirmed,
      serviceTitanEvidence: confirmed ? (prospect.serviceTitanEvidence ?? "manually confirmed") : null,
      onServiceTitan: confirmed ? true : prospect.onServiceTitan,
      icpScore: computeIcpScore({
        companyName: prospect.companyName,
        contactFirstName: prospect.contactFirstName,
        email: prospect.email,
        trade: prospect.trade,
        city: prospect.city,
        state: prospect.state,
        employeeCount: prospect.employeeCount,
        truckEstimate: prospect.truckEstimate,
        onServiceTitan: confirmed ? true : prospect.onServiceTitan ?? undefined,
        googleReviewCount: prospect.googleReviewCount,
        serviceTitanVerified: confirmed,
      }),
    },
  });

  return NextResponse.json({ success: true, icpScore: updated.icpScore });
}
