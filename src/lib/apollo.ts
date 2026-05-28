import type { ProspectInput, Trade } from "./icp";

const APOLLO_BASE = "https://api.apollo.io/api/v1";

export interface ApolloSearchParams {
  trade?: Trade;
  states?: string[];
  perPage?: number;
  page?: number;
}

interface ApolloPerson {
  id: string;
  first_name?: string;
  last_name?: string;
  last_name_obfuscated?: string;
  title?: string;
  email?: string;
  city?: string;
  state?: string;
  organization?: {
    name?: string;
    city?: string;
    state?: string;
    estimated_num_employees?: number;
  };
}

const TRADE_KEYWORDS: Record<Trade, string[]> = {
  hvac: ["hvac", "heating and cooling", "air conditioning"],
  plumbing: ["plumbing", "plumber"],
  electrical: ["electrical contractor", "electrician"],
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

function inferTrade(orgName: string, keywords: string[]): Trade {
  const lower = orgName.toLowerCase();
  if (lower.includes("plumb")) return "plumbing";
  if (lower.includes("electric")) return "electrical";
  if (keywords.some((k) => k.includes("plumb"))) return "plumbing";
  if (keywords.some((k) => k.includes("electric"))) return "electrical";
  return "hvac";
}

function parseState(raw?: string): string {
  if (!raw) return "";
  const parts = raw.split(",");
  const state = parts[parts.length - 1]?.trim() ?? raw;
  return state.length === 2 ? state.toUpperCase() : state;
}

export async function searchApolloProspects(params: ApolloSearchParams = {}) {
  const trade = params.trade ?? "hvac";
  const states = params.states ?? ["Texas, US", "Florida, US"];
  const perPage = Math.min(params.perPage ?? 10, 25);
  const page = params.page ?? 1;

  const query = new URLSearchParams();
  TRADE_KEYWORDS[trade].forEach((k) => query.append("q_organization_keyword_tags[]", k));
  TRADE_TITLES.forEach((t) => query.append("person_titles[]", t));
  query.append("person_seniorities[]", "owner");
  query.append("person_seniorities[]", "founder");
  query.append("person_seniorities[]", "c_suite");
  states.forEach((s) => query.append("organization_locations[]", s));
  query.append("organization_num_employees_ranges[]", "20,80");
  query.append("organization_num_employees_ranges[]", "15,50");
  // Technographic: must be on ServiceTitan (non-negotiable ICP requirement)
  query.append("currently_using_any_of_technology_uids[]", "servicetitan");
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

  // Enrich up to 10 at a time for emails
  const ids = people.map((p) => p.id).slice(0, 10);
  const enrichRes = await fetch(`${APOLLO_BASE}/people/bulk_match`, {
    method: "POST",
    headers: apolloHeaders(),
    body: JSON.stringify({ details: ids.map((id) => ({ id })) }),
  });

  let enriched: ApolloPerson[] = people;
  if (enrichRes.ok) {
    const enrichData = (await enrichRes.json()) as { matches?: ApolloPerson[] };
    if (enrichData.matches?.length) {
      const byId = new Map(enrichData.matches.map((m) => [m.id, m]));
      enriched = people.map((p) => ({ ...p, ...byId.get(p.id) }));
    }
  }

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

export async function searchAllTrades(states?: string[], perTrade = 5) {
  const trades: Trade[] = ["hvac", "plumbing", "electrical"];
  const all: ProspectInput[] = [];

  for (const trade of trades) {
    try {
      const { prospects } = await searchApolloProspects({ trade, states, perPage: perTrade });
      all.push(...prospects);
    } catch (e) {
      console.warn(`Apollo search for ${trade} failed:`, e);
    }
  }

  return all;
}
