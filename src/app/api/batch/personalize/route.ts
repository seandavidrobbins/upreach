import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { personalizeProspect } from "@/lib/outreach";

export async function GET() {
  const pending = await prisma.prospect.count({
    where: { personalizedOpener: null, status: "new" },
  });
  return NextResponse.json({ pending });
}

export async function POST() {
  const prospects = await prisma.prospect.findMany({
    where: { personalizedOpener: null, status: "new" },
  });

  const personalized: string[] = [];
  for (const p of prospects) {
    const { opener, subject } = await personalizeProspect(p);
    await prisma.prospect.update({
      where: { id: p.id },
      data: { personalizedOpener: opener, subjectLine: subject },
    });
    personalized.push(p.id);
  }

  return NextResponse.json({ personalized: personalized.length });
}
