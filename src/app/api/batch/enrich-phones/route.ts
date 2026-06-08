import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const pending = await prisma.prospect.count({ where: { phone: null } });
  return NextResponse.json({ configured: !!process.env.APOLLO_API_KEY, pending });
}

export async function POST() {
  // bulk_match consumes Apollo export credits. New leads fetch phones on import automatically.
  // For existing leads, export from app.apollo.io with phones and re-import via CSV.
  return NextResponse.json(
    { error: "Disabled — export leads with phones from app.apollo.io and re-import via CSV." },
    { status: 400 },
  );
}
