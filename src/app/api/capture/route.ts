import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { notifySlack, syncToHubSpot } from "@/lib/notify";

const schema = z.object({
  fullName: z.string().min(1),
  email: z.string().email(),
  companyName: z.string().min(1),
  serviceTitanId: z.string().min(1),
  role: z.string().optional(),
  token: z.string().optional(),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const data = parsed.data;
  let prospect = data.token
    ? await prisma.prospect.findUnique({ where: { token: data.token } })
    : null;

  const submission = await prisma.submission.create({
    data: {
      fullName: data.fullName,
      email: data.email,
      companyName: data.companyName,
      serviceTitanId: data.serviceTitanId,
      role: data.role,
      prospectId: prospect?.id,
    },
  });

  if (prospect) {
    prospect = await prisma.prospect.update({
      where: { id: prospect.id },
      data: {
        status: "captured",
        serviceTitanId: data.serviceTitanId,
        capturedAt: new Date(),
      },
    });
  }

  const slackMessage = [
    "🎯 *New ServiceTitan ID captured*",
    `*Name:* ${data.fullName}`,
    `*Company:* ${data.companyName}`,
    `*Email:* ${data.email}`,
    `*ServiceTitan ID:* \`${data.serviceTitanId}\``,
    prospect ? `*Source:* Outbound to ${prospect.companyName}` : "*Source:* Direct / organic",
  ].join("\n");

  await notifySlack(slackMessage);

  const hubspot = await syncToHubSpot({
    email: data.email,
    fullName: data.fullName,
    companyName: data.companyName,
    serviceTitanId: data.serviceTitanId,
    role: data.role,
  });

  await prisma.submission.update({
    where: { id: submission.id },
    data: {
      notifiedSlack: true,
      syncedHubspot: hubspot.synced,
    },
  });

  return NextResponse.json({
    ok: true,
    submissionId: submission.id,
    hubspot,
  });
}

export async function GET() {
  const submissions = await prisma.submission.findMany({
    orderBy: { createdAt: "desc" },
    include: { prospect: true },
  });
  return NextResponse.json(submissions);
}
