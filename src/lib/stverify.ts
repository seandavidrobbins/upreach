// Ordered by signal strength. First match wins.
const ST_PATTERNS = [
  // Customer-specific booking/portal subdomains — gold standard
  { re: /https?:\/\/[\w-]+\.myservicetitan\.com/gi, strength: "confirmed", score: 100 },
  // Scheduler embed
  { re: /https?:\/\/scheduler\.servicetitan\.com/gi, strength: "confirmed", score: 100 },
  // Online booking widget
  { re: /https?:\/\/booking\.servicetitan\.com/gi, strength: "confirmed", score: 100 },
  // ST static assets (DNI scripts, text2chat, widgets)
  { re: /https?:\/\/static\.servicetitan\.com/gi, strength: "confirmed", score: 100 },
  // ST API references
  { re: /https?:\/\/api\.servicetitan\.io/gi, strength: "confirmed", score: 100 },
  // ST CDN assets
  { re: /https?:\/\/cdn\.servicetitan\.com/gi, strength: "confirmed", score: 100 },
  // Any servicetitan.com path that isn't the marketing homepage
  { re: /servicetitan\.com\/(?:api|booking|widget|assets|marketing|text2chat|textchat|schedule|portal)/gi, strength: "confirmed", score: 95 },
  // "Powered by ServiceTitan" footer attribution
  { re: /powered by servicetitan/gi, strength: "confirmed", score: 90 },
  // Generic servicetitan.com reference (login links, DNS prefetch, etc.)
  { re: /servicetitan\.com/gi, strength: "likely", score: 70 },
  // Plain-text mention of ServiceTitan (careers pages, job posts, etc.)
  { re: /servicetitan/gi, strength: "likely", score: 50 },
] as const;

// Pages where ST booking widgets and scheduling links commonly appear.
// Checked when homepage has no match.
const BOOKING_SUBPAGES = [
  "/schedule",
  "/book",
  "/book-online",
  "/book-now",
  "/schedule-service",
  "/schedule-appointment",
  "/request-service",
  "/request-appointment",
  "/contact",
  "/contact-us",
  "/service-request",
  "/appointment",
  "/get-a-quote",
  "/careers",
  "/jobs",
];

export type STStrength = "confirmed" | "likely" | "none";

export interface STVerifyResult {
  verified: boolean;
  strength: STStrength;
  score: number; // 0–100 confidence
  evidence: string | null;
}

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Cache-Control": "no-cache",
};

async function fetchHtml(url: string, maxBytes = 400_000): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: BROWSER_HEADERS,
      redirect: "follow",
    });
    clearTimeout(timeout);
    if (!res.ok) return null;

    const reader = res.body?.getReader();
    if (!reader) return null;

    let html = "";
    let bytes = 0;
    while (bytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      html += new TextDecoder().decode(value);
      bytes += value.byteLength;
    }
    reader.cancel();
    return html;
  } catch {
    return null;
  }
}

function scanForST(html: string): STVerifyResult | null {
  for (const { re, strength, score } of ST_PATTERNS) {
    const match = html.match(re);
    if (match) {
      return {
        verified: strength === "confirmed",
        strength,
        score,
        evidence: match[0].slice(0, 120),
      };
    }
  }
  return null;
}

export async function verifyServiceTitan(websiteUrl: string): Promise<STVerifyResult> {
  const none: STVerifyResult = { verified: false, strength: "none", score: 0, evidence: null };

  try {
    const base = websiteUrl.startsWith("http") ? websiteUrl : `https://${websiteUrl}`;
    const origin = new URL(base).origin;
    const wwwOrigin = origin.replace(/^https:\/\/(?!www\.)/, "https://www.");

    // Check homepage + www variant first, then booking/careers subpages
    const urlsToTry = [
      base,
      ...(wwwOrigin !== origin ? [wwwOrigin] : []),
      ...BOOKING_SUBPAGES.map((p) => `${origin}${p}`),
    ];

    for (const url of urlsToTry) {
      const html = await fetchHtml(url);
      if (!html) continue;
      const result = scanForST(html);
      if (result) return result;
    }

    return none;
  } catch {
    return none;
  }
}
