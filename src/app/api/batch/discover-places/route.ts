import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { discoverCompaniesByTrade, DISCOVERY_TRADES, isPlacesConfigured } from "@/lib/places";
import { computeIcpScore } from "@/lib/icp";
import { sleep } from "@/lib/utils";
import type { Trade } from "@/lib/icp";

// ─── Geo-grid: 150 US cities across every major home-services market ──────────
const US_CITIES: { city: string; state: string }[] = [
  // Sun Belt / South — hottest HVAC markets
  { city: "Houston", state: "TX" },
  { city: "Dallas", state: "TX" },
  { city: "San Antonio", state: "TX" },
  { city: "Austin", state: "TX" },
  { city: "Fort Worth", state: "TX" },
  { city: "El Paso", state: "TX" },
  { city: "Arlington", state: "TX" },
  { city: "Plano", state: "TX" },
  { city: "Corpus Christi", state: "TX" },
  { city: "Lubbock", state: "TX" },
  { city: "Garland", state: "TX" },
  { city: "Irving", state: "TX" },
  { city: "Laredo", state: "TX" },
  { city: "Amarillo", state: "TX" },
  { city: "Waco", state: "TX" },
  { city: "Midland", state: "TX" },
  { city: "Killeen", state: "TX" },
  { city: "Phoenix", state: "AZ" },
  { city: "Tucson", state: "AZ" },
  { city: "Mesa", state: "AZ" },
  { city: "Scottsdale", state: "AZ" },
  { city: "Tempe", state: "AZ" },
  { city: "Chandler", state: "AZ" },
  { city: "Surprise", state: "AZ" },
  { city: "Gilbert", state: "AZ" },
  { city: "Glendale", state: "AZ" },
  { city: "Peoria", state: "AZ" },
  { city: "Atlanta", state: "GA" },
  { city: "Augusta", state: "GA" },
  { city: "Columbus", state: "GA" },
  { city: "Savannah", state: "GA" },
  { city: "Macon", state: "GA" },
  { city: "Jacksonville", state: "FL" },
  { city: "Tampa", state: "FL" },
  { city: "Orlando", state: "FL" },
  { city: "Miami", state: "FL" },
  { city: "Fort Lauderdale", state: "FL" },
  { city: "Cape Coral", state: "FL" },
  { city: "St Petersburg", state: "FL" },
  { city: "Pembroke Pines", state: "FL" },
  { city: "Tallahassee", state: "FL" },
  { city: "Gainesville", state: "FL" },
  { city: "Charlotte", state: "NC" },
  { city: "Raleigh", state: "NC" },
  { city: "Greensboro", state: "NC" },
  { city: "Durham", state: "NC" },
  { city: "Winston-Salem", state: "NC" },
  { city: "Fayetteville", state: "NC" },
  { city: "Nashville", state: "TN" },
  { city: "Memphis", state: "TN" },
  { city: "Knoxville", state: "TN" },
  { city: "Chattanooga", state: "TN" },
  { city: "Clarksville", state: "TN" },
  { city: "Las Vegas", state: "NV" },
  { city: "Henderson", state: "NV" },
  { city: "North Las Vegas", state: "NV" },
  { city: "Reno", state: "NV" },
  { city: "Oklahoma City", state: "OK" },
  { city: "Tulsa", state: "OK" },
  { city: "Baton Rouge", state: "LA" },
  { city: "New Orleans", state: "LA" },
  { city: "Shreveport", state: "LA" },
  { city: "Birmingham", state: "AL" },
  { city: "Montgomery", state: "AL" },
  { city: "Huntsville", state: "AL" },
  { city: "Jackson", state: "MS" },
  { city: "Little Rock", state: "AR" },
  { city: "Columbia", state: "SC" },
  { city: "Charleston", state: "SC" },
  { city: "Richmond", state: "VA" },
  { city: "Virginia Beach", state: "VA" },
  { city: "Norfolk", state: "VA" },
  { city: "Chesapeake", state: "VA" },
  { city: "Hampton", state: "VA" },
  // Midwest
  { city: "Chicago", state: "IL" },
  { city: "Indianapolis", state: "IN" },
  { city: "Columbus", state: "OH" },
  { city: "Cincinnati", state: "OH" },
  { city: "Cleveland", state: "OH" },
  { city: "Toledo", state: "OH" },
  { city: "Akron", state: "OH" },
  { city: "Dayton", state: "OH" },
  { city: "Detroit", state: "MI" },
  { city: "Grand Rapids", state: "MI" },
  { city: "Warren", state: "MI" },
  { city: "Sterling Heights", state: "MI" },
  { city: "Kansas City", state: "MO" },
  { city: "St Louis", state: "MO" },
  { city: "Springfield", state: "MO" },
  { city: "Milwaukee", state: "WI" },
  { city: "Madison", state: "WI" },
  { city: "Minneapolis", state: "MN" },
  { city: "St Paul", state: "MN" },
  { city: "Omaha", state: "NE" },
  { city: "Lincoln", state: "NE" },
  { city: "Des Moines", state: "IA" },
  { city: "Wichita", state: "KS" },
  { city: "Overland Park", state: "KS" },
  { city: "Sioux Falls", state: "SD" },
  { city: "Fort Wayne", state: "IN" },
  { city: "Peoria", state: "IL" },
  { city: "Naperville", state: "IL" },
  { city: "Rockford", state: "IL" },
  // Northeast
  { city: "New York", state: "NY" },
  { city: "Philadelphia", state: "PA" },
  { city: "Pittsburgh", state: "PA" },
  { city: "Baltimore", state: "MD" },
  { city: "Washington", state: "DC" },
  { city: "Boston", state: "MA" },
  { city: "Worcester", state: "MA" },
  { city: "Springfield", state: "MA" },
  { city: "Providence", state: "RI" },
  { city: "Bridgeport", state: "CT" },
  { city: "Newark", state: "NJ" },
  { city: "Jersey City", state: "NJ" },
  { city: "Rochester", state: "NY" },
  { city: "Buffalo", state: "NY" },
  { city: "Syracuse", state: "NY" },
  { city: "Yonkers", state: "NY" },
  { city: "Manchester", state: "NH" },
  // Mountain West
  { city: "Denver", state: "CO" },
  { city: "Colorado Springs", state: "CO" },
  { city: "Aurora", state: "CO" },
  { city: "Fort Collins", state: "CO" },
  { city: "Lakewood", state: "CO" },
  { city: "Salt Lake City", state: "UT" },
  { city: "West Valley City", state: "UT" },
  { city: "Albuquerque", state: "NM" },
  { city: "Boise", state: "ID" },
  // West Coast
  { city: "Los Angeles", state: "CA" },
  { city: "San Diego", state: "CA" },
  { city: "San Jose", state: "CA" },
  { city: "San Francisco", state: "CA" },
  { city: "Fresno", state: "CA" },
  { city: "Sacramento", state: "CA" },
  { city: "Long Beach", state: "CA" },
  { city: "Oakland", state: "CA" },
  { city: "Bakersfield", state: "CA" },
  { city: "Anaheim", state: "CA" },
  { city: "Santa Ana", state: "CA" },
  { city: "Riverside", state: "CA" },
  { city: "Stockton", state: "CA" },
  { city: "Irvine", state: "CA" },
  { city: "Fontana", state: "CA" },
  { city: "Modesto", state: "CA" },
  { city: "Moreno Valley", state: "CA" },
  { city: "Glendale", state: "CA" },
  { city: "Huntington Beach", state: "CA" },
  { city: "Santa Clarita", state: "CA" },
  { city: "Garden Grove", state: "CA" },
  { city: "Oxnard", state: "CA" },
  { city: "Oceanside", state: "CA" },
  { city: "Lancaster", state: "CA" },
  { city: "Elk Grove", state: "CA" },
  { city: "Salinas", state: "CA" },
  { city: "Pomona", state: "CA" },
  { city: "Escondido", state: "CA" },
  { city: "Sunnyvale", state: "CA" },
  { city: "Torrance", state: "CA" },
  { city: "Pasadena", state: "CA" },
  { city: "Corona", state: "CA" },
  { city: "Roseville", state: "CA" },
  { city: "Seattle", state: "WA" },
  { city: "Spokane", state: "WA" },
  { city: "Tacoma", state: "WA" },
  { city: "Bellevue", state: "WA" },
  { city: "Portland", state: "OR" },
  { city: "Eugene", state: "OR" },
  { city: "Louisville", state: "KY" },
  { city: "Lexington", state: "KY" },
  { city: "McAllen", state: "TX" },
  { city: "Brownsville", state: "TX" },
  { city: "Murfreesboro", state: "TN" },
  { city: "Paterson", state: "NJ" },
  { city: "Flint", state: "MI" },
  { city: "Anchorage", state: "AK" },
];

export const TOTAL_CITIES = US_CITIES.length; // 176

// Setting key: "places_offset_hvac", "places_offset_plumbing", etc.
function offsetKey(trade: string) {
  return `places_offset_${trade}`;
}

export async function GET() {
  if (!isPlacesConfigured()) {
    return NextResponse.json({ configured: false, totalCities: TOTAL_CITIES });
  }

  const trades = Object.keys(DISCOVERY_TRADES);
  const offsets: Record<string, number> = {};
  for (const t of trades) {
    const s = await prisma.setting.findUnique({ where: { key: offsetKey(t) } });
    offsets[t] = s ? parseInt(s.value) : 0;
  }

  const discovered = await prisma.prospect.count({ where: { source: "places" } });

  return NextResponse.json({
    configured: true,
    totalCities: TOTAL_CITIES,
    offsets,
    discovered,
  });
}

export async function POST(request: Request) {
  if (!isPlacesConfigured()) {
    return NextResponse.json(
      { error: "GOOGLE_PLACES_API_KEY not configured" },
      { status: 400 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const trade: Trade = body.trade ?? "hvac";
  // Up to 40 cities per call — safe on local dev server (no serverless timeout)
  const citiesPerBatch: number = Math.min(body.citiesPerBatch ?? 3, 40);
  // Pass reset: true to explicitly restart a trade from city 0
  const reset: boolean = body.reset === true;

  const key = offsetKey(trade);
  const setting = await prisma.setting.findUnique({ where: { key } });
  let offset = setting ? parseInt(setting.value) : 0;

  // If this trade already completed all cities, report done — don't wrap silently
  if (offset >= TOTAL_CITIES && !reset) {
    return NextResponse.json({
      discovered: 0,
      skipped: 0,
      citiesProcessed: 0,
      citiesScannedTotal: offset,
      citiesRemaining: 0,
      done: true,
      alreadyComplete: true,
    });
  }

  // Explicit reset: restart from city 0
  if (reset || offset >= TOTAL_CITIES) {
    offset = 0;
    await prisma.setting.upsert({
      where: { key },
      update: { value: "0" },
      create: { key, value: "0" },
    });
  }

  const cityBatch = US_CITIES.slice(offset, offset + citiesPerBatch);

  // Guard: offset is past the end of the array — treat as done
  if (cityBatch.length === 0) {
    return NextResponse.json({
      discovered: 0,
      skipped: 0,
      citiesProcessed: 0,
      citiesScannedTotal: TOTAL_CITIES,
      citiesRemaining: 0,
      done: true,
    });
  }

  let totalDiscovered = 0;
  let totalSkipped = 0;

  for (const { city, state } of cityBatch) {
    let companies;
    try {
      companies = await discoverCompaniesByTrade(trade, city, state);
    } catch {
      continue;
    }

    for (const company of companies) {
      // Dedup by placesId first, then by name+city
      const existing = await prisma.prospect.findFirst({
        where: {
          OR: [
            { placesId: company.placeId },
            { companyName: company.name, city },
          ],
        },
        select: { id: true },
      });

      if (existing) {
        totalSkipped++;
        continue;
      }

      // Placeholder contact — real contact info enriched later via Apollo
      const email = `places+${company.placeId}@discovery.internal`;

      const input = {
        companyName: company.name,
        contactFirstName: "Owner",
        email,
        phone: company.phone ?? undefined,
        websiteUrl: company.website ?? undefined,
        trade,
        city,
        state,
        googleRating: company.rating ?? undefined,
        googleReviewCount: company.reviewCount ?? undefined,
        source: "places" as const,
        onServiceTitan: true,
      };

      await prisma.prospect.create({
        data: {
          ...input,
          placesId: company.placeId,
          icpScore: computeIcpScore(input),
        },
      });

      totalDiscovered++;
    }

    await sleep(500);
  }

  const newOffset = offset + cityBatch.length;

  await prisma.setting.upsert({
    where: { key },
    update: { value: String(newOffset) },
    create: { key, value: String(newOffset) },
  });

  return NextResponse.json({
    discovered: totalDiscovered,
    skipped: totalSkipped,
    citiesProcessed: cityBatch.length,
    citiesScannedTotal: newOffset,
    citiesRemaining: Math.max(0, TOTAL_CITIES - newOffset),
    done: newOffset >= TOTAL_CITIES,
  });
}
