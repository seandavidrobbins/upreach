import type { ProspectInput, Trade } from "./icp";
import { sleep } from "./utils";

const APOLLO_BASE = "https://api.apollo.io/api/v1";

export interface ApolloSearchParams {
  trade?: Trade;
  states?: string[];
  perPage?: number;
  page?: number;
}

interface ApolloPhoneNumber {
  raw_number?: string;
  sanitized_number?: string;
  type?: string | null; // "mobile" | "work" | "direct" | null
}

interface ApolloPerson {
  id: string;
  first_name?: string;
  last_name?: string;
  last_name_obfuscated?: string;
  title?: string;
  email?: string;
  phone_numbers?: ApolloPhoneNumber[];
  mobile_phone?: string;
  organization_phone?: string;
  has_direct_phone?: boolean;
  city?: string;
  state?: string;
  organization?: {
    name?: string;
    city?: string;
    state?: string;
    estimated_num_employees?: number;
    phone?: string;
    website_url?: string;
  };
}

const TRADE_KEYWORDS: Record<Trade, string[]> = {
  hvac: [
    "hvac",
    "heating and cooling",
    "air conditioning",
    "heating contractor",
    "cooling contractor",
    "mechanical contractor",
    "furnace repair",
    "ac repair",
  ],
  plumbing: [
    "plumbing",
    "plumber",
    "plumbing contractor",
    "drain cleaning",
    "pipe repair",
    "sewer repair",
  ],
  electrical: [
    "electrical contractor",
    "electrician",
    "electrical company",
    "electrical services",
    "electrical repair",
  ],
};

const TRADE_TITLES = [
  "owner",
  "president",
  "ceo",
  "general manager",
  "founder",
  "co-owner",
  "managing partner",
];

function apolloHeaders() {
  const key = process.env.APOLLO_API_KEY;
  if (!key) throw new Error("APOLLO_API_KEY not configured");
  return {
    "Content-Type": "application/json",
    "Cache-Control": "no-cache",
    accept: "application/json",
    "x-api-key": key,
  };
}

// Prefer mobile > direct > work > any available number
function bestPhone(p: ApolloPerson): string | undefined {
  if (p.mobile_phone) return p.mobile_phone;
  const nums = p.phone_numbers ?? [];
  const order = ["mobile", "direct", "work"];
  for (const type of order) {
    const match = nums.find((n) => n.type === type);
    if (match?.sanitized_number ?? match?.raw_number)
      return match.sanitized_number ?? match.raw_number;
  }
  const any = nums[0];
  if (any?.sanitized_number ?? any?.raw_number) return any.sanitized_number ?? any.raw_number;
  return p.organization_phone ?? p.organization?.phone;
}

function parseState(raw?: string): string {
  if (!raw) return "";
  const parts = raw.split(",");
  const state = parts[parts.length - 1]?.trim() ?? raw;
  return state.length === 2 ? state.toUpperCase() : state;
}

export async function searchApolloProspects(params: ApolloSearchParams = {}) {
  const trade = params.trade ?? "hvac";
  const states = params.states ?? ["United States", "Canada"];
  const perPage = Math.min(params.perPage ?? 10, 25);
  const page = params.page ?? 1;

  const query = new URLSearchParams();
  TRADE_KEYWORDS[trade].forEach((k) => query.append("q_organization_keyword_tags[]", k));
  TRADE_TITLES.forEach((t) => query.append("person_titles[]", t));
  query.append("person_seniorities[]", "owner");
  query.append("person_seniorities[]", "founder");
  query.append("person_seniorities[]", "c_suite");
  states.forEach((s) => query.append("organization_locations[]", s));
  // 10–200 employees covers owner-operated to mid-sized operators
  query.append("organization_num_employees_ranges[]", "10,200");
  // Note: no ServiceTitan technographic filter — Apollo has near-zero coverage for
  // field-service software (used internally, no web footprint). We identify ST users
  // through the capture form instead, and use Google reviews + trade/size as ICP signals.
  query.append("contact_email_status[]", "verified");
  query.append("contact_email_status[]", "likely_to_engage");
  query.append("per_page", String(perPage));
  query.append("page", String(page));

  const searchRes = await fetch(`${APOLLO_BASE}/mixed_people/api_search?${query}`, {
    method: "POST",
    headers: apolloHeaders(),
  });

  if (!searchRes.ok) {
    const err = await searchRes.text();
    throw new Error(`Apollo search failed (${searchRes.status}): ${err}`);
  }

  const searchData = (await searchRes.json()) as {
    people?: ApolloPerson[];
    total_entries?: number;
  };

  const people = searchData.people ?? [];
  if (!people.length) {
    return { total: searchData.total_entries ?? 0, prospects: [] as ProspectInput[] };
  }

  // Reveal emails via bulk_match (1 export credit per person).
  // Capped at 10 per page to keep monthly usage sustainable.
  const byId = new Map<string, ApolloPerson>();
  try {
    const enrichRes = await fetch(`${APOLLO_BASE}/people/bulk_match`, {
      method: "POST",
      headers: apolloHeaders(),
      body: JSON.stringify({ details: people.slice(0, 10).map((p) => ({ id: p.id })) }),
    });
    if (enrichRes.ok) {
      const enrichData = (await enrichRes.json()) as { matches?: ApolloPerson[] };
      enrichData.matches?.forEach((m) => { if (m?.id) byId.set(m.id, m); });
    } else {
      const errData = await enrichRes.json().catch(() => ({})) as { error?: string };
      if (errData.error?.includes("insufficient credits")) {
        console.warn("[Apollo] Export credits exhausted — visit app.apollo.io/#/settings/credits to check your reset date.");
      }
    }
  } catch (e) {
    console.warn("[Apollo] bulk_match failed:", e);
  }

  const enriched = people.map((p) => ({ ...p, ...(byId.get(p.id) ?? {}) }));

  const prospects: ProspectInput[] = enriched
    .filter((p) => p.first_name && p.organization?.name)
    .map((p) => {
      const org = p.organization!;
      const employees = org.estimated_num_employees;
      return {
        companyName: org.name!,
        contactFirstName: p.first_name!,
        contactLastName: p.last_name ?? p.last_name_obfuscated?.replace(/\*/g, "") ?? undefined,
        email: p.email ?? "",
        phone: bestPhone(p),
        hasDirectPhone: p.has_direct_phone ?? false,
        websiteUrl: org.website_url ?? undefined,
        trade,
        city: p.city ?? org.city ?? "",
        state: parseState(p.state ?? org.state),
        employeeCount: employees,
        truckEstimate: employees ? Math.round(employees / 2.5) : undefined,
        onServiceTitan: true,
        source: "apollo",
      };
    })
    .filter((p) => p.email);

  return {
    total: searchData.total_entries ?? prospects.length,
    prospects,
  };
}

