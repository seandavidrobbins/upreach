import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { personalizeProspect } from "@/lib/outreach";

export async function POST() {
  const prospects = await prisma.prospect.findMany({
    where: {
      status: { in: ["messaged"] },
      initialSentAt: { not: null },
      followupSentAt: null,
      capturedAt: null,
    },
  });

  const results = [];
  for (const prospect of prospects) {
    const res = await fetch(
      `${process.env.APP_URL ?? "http://localhost:3000"}/api/prospects/${prospect.id}/send`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "followup" }),
      }
    );
    results.push({ id: prospect.id, ok: res.ok });
  }

  return NextResponse.json({ processed: results.length, results });
}

export async function GET() {
  const pending = await prisma.prospect.findMany({
    where: {
      personalizedOpener: null,
      status: "new",
    },
  });

  const personalized = [];
  for (const p of pending) {
    const { opener, subject } = await personalizeProspect(p);
    await prisma.prospect.update({
      where: { id: p.id },
      data: { personalizedOpener: opener, subjectLine: subject },
    });
    personalized.push(p.id);
  }

  return NextResponse.json({ personalized: personalized.length });
}
