import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  buildFollowupEmail,
  buildInitialEmail,
  personalizeProspect,
} from "@/lib/outreach";
import { appUrl, sendEmail } from "@/lib/notify";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const step = body.step === "followup" ? "followup" : "initial";

  const prospect = await prisma.prospect.findUnique({ where: { id } });
  if (!prospect) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (step === "followup" && !prospect.initialSentAt) {
    return NextResponse.json({ error: "Send initial first" }, { status: 400 });
  }

  if (step === "initial" && prospect.initialSentAt) {
    return NextResponse.json({ error: "Initial already sent" }, { status: 400 });
  }

  if (step === "followup" && prospect.followupSentAt) {
    return NextResponse.json({ error: "Follow-up already sent" }, { status: 400 });
  }

  let opener = prospect.personalizedOpener;
  let subjectLine = prospect.subjectLine;

  if (!opener) {
    const personalized = await personalizeProspect(prospect);
    opener = personalized.opener;
    subjectLine = personalized.subject;
    await prisma.prospect.update({
      where: { id },
      data: { personalizedOpener: opener, subjectLine },
    });
  }

  const captureUrl = appUrl(`/r/${prospect.token}`);

  const email =
    step === "initial"
      ? buildInitialEmail({
          firstName: prospect.contactFirstName,
          companyName: prospect.companyName,
          opener: opener!,
          captureUrl,
          subjectLine: subjectLine ?? undefined,
        })
      : buildFollowupEmail({
          firstName: prospect.contactFirstName,
          captureUrl,
        });

  const subject =
    step === "initial" && subjectLine ? subjectLine : email.subject;

  try {
    await sendEmail({
      to: prospect.email,
      subject,
      body: email.body,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Send failed" },
      { status: 500 }
    );
  }

  await prisma.outreachLog.create({
    data: {
      prospectId: id,
      step,
      subject,
      body: email.body,
      status: "sent",
    },
  });

  const updated = await prisma.prospect.update({
    where: { id },
    data: {
      status: step === "initial" ? "messaged" : "followup_sent",
      ...(step === "initial" ? { initialSentAt: new Date() } : { followupSentAt: new Date() }),
    },
  });

  return NextResponse.json(updated);
}
