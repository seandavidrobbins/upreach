import Anthropic from "@anthropic-ai/sdk";
import type { ProspectInput } from "./icp";

const SYSTEM_PROMPT = `You write cold outbound email openers for UpSmith, which sells AI agents for home services companies on ServiceTitan.

Rules:
- Write ONE opening sentence only (max 28 words)
- Peer-to-peer tone for owner/operators — no hype, no emojis
- Reference a plausible operational pain: open estimates, missed calls, or membership renewals
- Mention their city or trade naturally when relevant
- Do NOT mention UpSmith in the opener
- Return ONLY valid JSON with no markdown: {"opener": "...", "subject": "..."}
- Subject line max 8 words, lowercase except proper nouns`;

const FALLBACK_OPENERS = [
  "Most {trade} operators your size in {city} have hundreds of open estimates sitting untouched in ServiceTitan.",
  "With a team your size in {state}, missed inbound calls usually mean six figures left on the table every quarter.",
  "Membership renewals slipping through the cracks is the quiet leak a lot of {city} {trade} shops don't see until Q4.",
];

export async function personalizeProspect(prospect: ProspectInput & { companyName: string }) {
  const tradeLabel =
    prospect.trade === "hvac" ? "HVAC" : prospect.trade === "plumbing" ? "plumbing" : "electrical";

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    const template = FALLBACK_OPENERS[Math.floor(Math.random() * FALLBACK_OPENERS.length)];
    const opener = template
      .replace("{trade}", tradeLabel)
      .replace("{city}", prospect.city)
      .replace("{state}", prospect.state);
    return {
      opener,
      subject: `${prospect.companyName} — open estimates in ST?`,
    };
  }

  const client = new Anthropic({ apiKey });
  const response = await client.messages.create({
    model: "claude-sonnet-4-5-20250929",
    max_tokens: 200,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: JSON.stringify({
          company: prospect.companyName,
          trade: tradeLabel,
          city: prospect.city,
          state: prospect.state,
          employees: prospect.employeeCount,
          trucks: prospect.truckEstimate,
        }),
      },
    ],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  const raw = textBlock?.type === "text" ? textBlock.text : "{}";
  const jsonStr = raw.replace(/^```json?\s*/i, "").replace(/\s*```$/i, "").trim();
  const parsed = JSON.parse(jsonStr) as { opener?: string; subject?: string };

  return {
    opener:
      parsed.opener ??
      FALLBACK_OPENERS[0]
        .replace("{trade}", tradeLabel)
        .replace("{city}", prospect.city)
        .replace("{state}", prospect.state),
    subject: parsed.subject ?? "Quick question about your ServiceTitan pipeline",
  };
}

export function buildInitialEmail(params: {
  firstName: string;
  companyName: string;
  opener: string;
  captureUrl: string;
  subjectLine?: string;
}) {
  const { firstName, companyName, opener, captureUrl, subjectLine } = params;
  const sender = process.env.SENDER_NAME ?? "UpSmith Team";

  return {
    subject: subjectLine ?? `${companyName} — open estimates in ServiceTitan?`,
    body: `${opener}

Hi ${firstName},

We work with owner-operated HVAC, plumbing, and electrical shops on ServiceTitan — usually 15–30 trucks — who know revenue is stuck in the database but the team doesn't have bandwidth to work it.

Medley AC ($6M+, Texas) ran AI agents inside their existing ServiceTitan setup — no new hires — and recovered $147K in 3 months by going after:
• Aging equipment / replacement opportunities
• Cold estimates never followed up
• Day-before appointment confirmations
• Lapsing memberships

If you're open to it, we'll run a free analysis on YOUR ServiceTitan data — open pipeline, missed calls, membership gaps — and show where revenue is leaking.

All I need is your ServiceTitan company ID:
→ ${captureUrl}

Takes 30 seconds. We'll turn around a short summary you can actually use.

Worth a look?

— ${sender}`,
  };
}

export function buildFollowupEmail(params: { firstName: string; captureUrl: string }) {
  const { firstName, captureUrl } = params;
  const sender = process.env.SENDER_NAME ?? "UpSmith Team";

  return {
    subject: "Re: ServiceTitan pipeline — still worth a quick look?",
    body: `Hi ${firstName} — quick bump in case this got buried.

The reason we ask for a ServiceTitan company ID (not a demo call) is simple: we pull your actual open estimates, missed calls, and membership data and show you the dollar impact — using the same approach that drove $147K for Medley AC in 90 days.

No rip-and-replace. No new CSR headcount.

If you want the free analysis:
→ ${captureUrl}

If not a fit, just reply "pass" and I'll close the loop.

— ${sender}`,
  };
}
