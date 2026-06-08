import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { lookupGoogleReviews, isPlacesConfigured } from "@/lib/places";
import { computeIcpScore } from "@/lib/icp";
import { sleep } from "@/lib/utils";

export async function GET() {
  const pending = await prisma.prospect.count({
    where: { googleReviewCount: null },
  });
  return NextResponse.json({
    configured: isPlacesConfigured(),
    pending,
  });
}

export async function POST() {
  if (!isPlacesConfigured()) {
    return NextResponse.json(
      { error: "GOOGLE_PLACES_API_KEY not configured" },
      { status: 400 },
    );
  }

  const prospects = await prisma.prospect.findMany({
    where: { googleReviewCount: null },
  });

  let enriched = 0;
  for (const p of prospects) {
    const reviews = await lookupGoogleReviews(p.companyName, p.city, p.state);
    if (reviews.reviewCount !== undefined || reviews.rating !== undefined) {
      const updatedScore = computeIcpScore({
        ...p,
        googleReviewCount: reviews.reviewCount,
        googleRating: reviews.rating,
      });
      await prisma.prospect.update({
        where: { id: p.id },
        data: {
          googleReviewCount: reviews.reviewCount ?? null,
          googleRating: reviews.rating ?? null,
          icpScore: updatedScore,
        },
      });
      enriched++;
    }
    await sleep(150);
  }

  return NextResponse.json({ enriched, total: prospects.length });
}
