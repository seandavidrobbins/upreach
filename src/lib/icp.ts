export type Trade = "hvac" | "plumbing" | "electrical";

const US_STATES = new Set([
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA",
  "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ",
  "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT",
  "VA", "WA", "WV", "WI", "WY", "DC",
]);

const CA_PROVINCES = new Set([
  "AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT",
]);

export interface ProspectInput {
  companyName: string;
  contactFirstName: string;
  contactLastName?: string | null;
  email: string;
  phone?: string | null;
  trade: Trade | string;
  city: string;
  state: string;
  employeeCount?: number | null;
  truckEstimate?: number | null;
  onServiceTitan?: boolean;
  source?: string;
  googleReviewCount?: number | null;
  googleRating?: number | null;
  hasDirectPhone?: boolean | null;
  websiteUrl?: string | null;
  serviceTitanVerified?: boolean | null;
}

export function computeIcpScore(p: ProspectInput): number {
  // ServiceTitan confirmed via website scan = perfect lead, no further calculation needed
  if (p.serviceTitanVerified) return 100;

  // Unconfirmed leads — score probabilistically, capped at 99
  let score = 0;

  // Target trade
  if (["hvac", "plumbing", "electrical"].includes(p.trade)) score += 25;

  // Fleet size sweet spot
  const trucks = p.truckEstimate ?? Math.round((p.employeeCount ?? 0) / 2.5);
  if (trucks >= 15 && trucks <= 30) score += 25;
  else if (trucks >= 10 && trucks <= 40) score += 12;

  // ServiceTitan assumed (unconfirmed)
  if (p.onServiceTitan !== false) score += 15;

  // US / Canada geography
  const region = p.state.toUpperCase();
  if (US_STATES.has(region) || CA_PROVINCES.has(region)) score += 10;

  // Google reviews — established business signal
  const reviews = p.googleReviewCount ?? 0;
  if (reviews >= 250) score += 15;
  else if (reviews >= 100) score += 10;
  else if (reviews >= 25) score += 5;

  // Employee headcount in target range
  const employees = p.employeeCount ?? 0;
  if (employees >= 20 && employees <= 80) score += 5;

  // Hard cap at 99 — 100 is reserved exclusively for ST-confirmed leads
  return Math.min(score, 99);
}

export function parseCsv(text: string): ProspectInput[] {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];

  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name);

  return lines.slice(1).filter(Boolean).map((line) => {
    const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const trade = (cols[idx("trade")] || "hvac").toLowerCase() as Trade;

    return {
      companyName: cols[idx("company_name")] || cols[idx("company")] || "",
      contactFirstName: cols[idx("first_name")] || cols[idx("contact_first_name")] || "",
      contactLastName: cols[idx("last_name")] || cols[idx("contact_last_name")] || undefined,
      email: cols[idx("email")] || "",
      phone: cols[idx("phone")] || undefined,
      trade: ["hvac", "plumbing", "electrical"].includes(trade) ? trade : "hvac",
      city: cols[idx("city")] || "",
      state: cols[idx("state")] || "",
      employeeCount: cols[idx("employee_count")] ? Number(cols[idx("employee_count")]) : undefined,
      truckEstimate: cols[idx("truck_estimate")] ? Number(cols[idx("truck_estimate")]) : undefined,
      onServiceTitan: cols[idx("on_servicetitan")] !== "false",
      source: cols[idx("source")] || "csv",
    };
  }).filter((p) => p.companyName && p.email && p.contactFirstName);
}
