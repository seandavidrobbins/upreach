export type Trade = "hvac" | "plumbing" | "electrical";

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
}

export function computeIcpScore(p: ProspectInput): number {
  let score = 0;

  if (["hvac", "plumbing", "electrical"].includes(p.trade)) score += 25;

  const trucks = p.truckEstimate ?? Math.round((p.employeeCount ?? 0) / 2.5);
  if (trucks >= 15 && trucks <= 30) score += 30;
  else if (trucks >= 10 && trucks <= 40) score += 15;

  if (p.onServiceTitan !== false) score += 30;

  if (["TX", "FL"].includes(p.state.toUpperCase())) score += 10;

  const employees = p.employeeCount ?? 0;
  if (employees >= 20 && employees <= 80) score += 5;

  return Math.min(score, 100);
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
