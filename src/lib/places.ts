export interface GooglePlacesResult {
  rating?: number;
  reviewCount?: number;
}

export function isPlacesConfigured() {
  return !!process.env.GOOGLE_PLACES_API_KEY;
}

export async function lookupGoogleReviews(
  companyName: string,
  city: string,
  state: string,
): Promise<GooglePlacesResult> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return {};

  const query = encodeURIComponent(`${companyName} ${city} ${state}`);
  const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${query}&type=establishment&key=${key}`;

  try {
    const res = await fetch(url);
    if (!res.ok) return {};
    const data = (await res.json()) as {
      results?: Array<{ rating?: number; user_ratings_total?: number }>;
    };
    const top = data.results?.[0];
    if (!top) return {};
    return { rating: top.rating, reviewCount: top.user_ratings_total };
  } catch {
    return {};
  }
}

// Primary search keyword per trade — "HVAC contractor Dallas TX" style queries
export const DISCOVERY_TRADES: Record<string, string[]> = {
  hvac: ["HVAC contractor", "air conditioning service", "heating contractor"],
  plumbing: ["plumber", "plumbing service", "drain cleaning"],
  electrical: ["electrician", "electrical contractor"],
};

export interface PlacesCompany {
  placeId: string;
  name: string;
  formattedAddress?: string;
  website?: string;
  phone?: string;
  rating?: number;
  reviewCount?: number;
}

async function fetchPlaceDetails(
  placeId: string,
  key: string,
): Promise<{ website?: string; phone?: string }> {
  try {
    const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(placeId)}&fields=website,formatted_phone_number&key=${key}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6_000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return {};
    const data = (await res.json()) as {
      result?: { website?: string; formatted_phone_number?: string };
    };
    return { website: data.result?.website, phone: data.result?.formatted_phone_number };
  } catch {
    return {};
  }
}

/**
 * Text Search for trade businesses in a city, then Place Details for website + phone.
 * Detail calls run in parallel so the full batch stays under ~2s per city.
 */
export async function discoverCompaniesByTrade(
  trade: string,
  city: string,
  state: string,
  keywordIndex = 0,
): Promise<PlacesCompany[]> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return [];

  const keywords = DISCOVERY_TRADES[trade] ?? [trade];
  const keyword = keywords[keywordIndex % keywords.length];
  const query = encodeURIComponent(`${keyword} ${city} ${state}`);
  const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${query}&key=${key}`;

  type RawPlace = {
    place_id: string;
    name: string;
    formatted_address?: string;
    rating?: number;
    user_ratings_total?: number;
  };

  let rawPlaces: RawPlace[] = [];
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: RawPlace[] };
    rawPlaces = data.results ?? [];
  } catch {
    return [];
  }

  const details = await Promise.all(rawPlaces.map((p) => fetchPlaceDetails(p.place_id, key)));

  return rawPlaces.map((p, i) => ({
    placeId: p.place_id,
    name: p.name,
    formattedAddress: p.formatted_address,
    website: details[i].website,
    phone: details[i].phone,
    rating: p.rating,
    reviewCount: p.user_ratings_total,
  }));
}
