import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { personalizeProspect } from "@/lib/outreach";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const prospect = await prisma.prospect.findUnique({ where: { id } });

  if (!prospect) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { opener, subject } = await personalizeProspect(prospect);

  const updated = await prisma.prospect.update({
    where: { id },
    data: {
      personalizedOpener: opener,
      subjectLine: subject,
    },
  });

  return NextResponse.json(updated);
}
