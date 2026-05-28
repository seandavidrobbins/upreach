import { Resend } from "resend";

export async function sendEmail(params: {
  to: string;
  subject: string;
  body: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.FROM_EMAIL ?? "onboarding@resend.dev";

  if (!apiKey) {
    console.log("\n--- EMAIL (dev mode — RESEND_API_KEY not set) ---");
    console.log(`To: ${params.to}`);
    console.log(`Subject: ${params.subject}`);
    console.log(params.body);
    console.log("---\n");
    return { id: "mock", mocked: true };
  }

  const resend = new Resend(apiKey);
  const result = await resend.emails.send({
    from,
    to: params.to,
    subject: params.subject,
    text: params.body,
  });

  if (result.error) throw new Error(result.error.message);
  return { id: result.data?.id ?? "unknown", mocked: false };
}

export async function notifySlack(message: string) {
  const webhook = process.env.SLACK_WEBHOOK_URL;
  if (!webhook) {
    console.log("\n--- SLACK (dev mode — SLACK_WEBHOOK_URL not set) ---");
    console.log(message);
    console.log("---\n");
    return;
  }

  await fetch(webhook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: message }),
  });
}

export async function syncToHubSpot(params: {
  email: string;
  fullName: string;
  companyName: string;
  serviceTitanId: string;
  role?: string;
}) {
  const token = process.env.HUBSPOT_ACCESS_TOKEN;
  if (!token) return { synced: false, reason: "no_token" };

  const [firstName, ...rest] = params.fullName.split(" ");
  const lastName = rest.join(" ") || undefined;

  const res = await fetch("https://api.hubapi.com/crm/v3/objects/contacts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      properties: {
        email: params.email,
        firstname: firstName,
        lastname: lastName,
        company: params.companyName,
        jobtitle: params.role,
        servicetitan_tenant_id: params.serviceTitanId,
      },
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.warn("HubSpot sync failed:", err);
    return { synced: false, reason: err };
  }

  const data = await res.json();
  return { synced: true, contactId: data.id };
}

export function appUrl(path = "") {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return `${base.replace(/\/$/, "")}${path}`;
}
