"use client";

import { useEffect, useRef, useState } from "react";
import { Header } from "@/components/Brand";

interface Prospect {
  id: string;
  token: string;
  companyName: string;
  contactFirstName: string;
  email: string;
  phone: string | null;
  trade: string;
  city: string;
  state: string;
  icpScore: number;
  status: string;
  personalizedOpener: string | null;
  subjectLine: string | null;
  initialSentAt: string | null;
  followupSentAt: string | null;
  serviceTitanId: string | null;
  source: string;
  googleReviewCount: number | null;
  googleRating: number | null;
  hasDirectPhone: boolean | null;
  websiteUrl: string | null;
  serviceTitanVerified: boolean;
  serviceTitanEvidence: string | null;
}

export default function AdminPage() {
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [csv, setCsv] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"info" | "success" | "error">("info");
  const [apolloConfigured, setApolloConfigured] = useState(false);
  const [placesConfigured, setPlacesConfigured] = useState(false);
  const [phonesPending, setPhonesPending] = useState(0);
  const [stPending, setStPending] = useState(0);
  const [stVerified, setStVerified] = useState(0);
  const [activeTab, setActiveTab] = useState<"apollo" | "places" | "csv">("apollo");
  const [filterST, setFilterST] = useState(false);
  const [filterTrade, setFilterTrade] = useState<string>("all");
  const [placesDiscoverTrade, setPlacesDiscoverTrade] = useState<"hvac" | "plumbing" | "electrical">("hvac");
  const [placesOffsets, setPlacesOffsets] = useState<Record<string, number>>({});
  const [placesDiscovered, setPlacesDiscovered] = useState(0);
  const [overnightRunning, setOvernightRunning] = useState(false);
  const [overnightProgress, setOvernightProgress] = useState({ trade: "", city: 0, total: 0, found: 0 });
  const overnightAbortRef = useRef(false);
  const TOTAL_CITIES = 176;

  async function refresh() {
    const [pRes, aRes, placesRes, phonesRes, discoverRes] = await Promise.all([
      fetch("/api/prospects"),
      fetch("/api/leads/apollo"),
      fetch("/api/batch/enrich-reviews"),
      fetch("/api/batch/enrich-phones"),
      fetch("/api/batch/discover-places"),
    ]);
    setProspects(await pRes.json());
    const apollo = await aRes.json();
    setApolloConfigured(apollo.configured);
    const places = await placesRes.json();
    setPlacesConfigured(!!places.configured);
    const phones = await phonesRes.json();
    setPhonesPending(phones.pending ?? 0);
    const stRes = await fetch("/api/batch/verify-servicetitan");
    const st = await stRes.json();
    setStPending(st.pending ?? 0);
    setStVerified(st.verified ?? 0);
    const discover = await discoverRes.json();
    setPlacesOffsets(discover.offsets ?? {});
    setPlacesDiscovered(discover.discovered ?? 0);
  }

  useEffect(() => {
    refresh();
  }, []);

  function notify(text: string, type: "info" | "success" | "error" = "info") {
    setMessage(text);
    setMessageType(type);
  }

  async function fetchApollo(trade: string) {
    setLoading(true);
    notify("Fetching up to 375 leads from Apollo (5 pages × 3 trades)…");
    const res = await fetch("/api/leads/apollo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trade }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      notify(data.error ?? "Apollo search failed", "error");
      return;
    }
    const totalNote = data.total ? ` — ~${data.total.toLocaleString()} total match your filters in Apollo` : "";
    notify(
      `Imported ${data.imported} new prospects (${data.skipped ?? 0} duplicates skipped)${totalNote}`,
      "success"
    );
    refresh();
  }

  async function importCsv() {
    setLoading(true);
    const res = await fetch("/api/prospects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csv }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      notify(data.error ?? "Import failed", "error");
      return;
    }
    notify(`Imported ${data.imported} prospects from CSV`, "success");
    setCsv("");
    refresh();
  }

  async function verifyServiceTitan() {
    setLoading(true);
    let totalVerified = 0;
    let totalChecked = 0;

    try {
      // Loop until the server says done (offset wrapped through the whole table)
      // Uses batchSize=100 — safe now that placeholder-email companies are filtered out
      while (true) {
        notify(`Scanning websites… ${totalChecked} checked, ${totalVerified} confirmed so far`);
        const res = await fetch("/api/batch/verify-servicetitan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ batchSize: 100 }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          notify(data.error ?? "Verification failed — retrying…", "error");
          await new Promise((r) => setTimeout(r, 3000));
          continue;
        }
        const data = await res.json();
        totalVerified += data.verified ?? 0;
        totalChecked += data.checked ?? 0;

        // Lightweight live update
        fetch("/api/batch/verify-servicetitan")
          .then((r) => r.json())
          .then((d) => { setStVerified(d.verified ?? 0); setStPending(d.pending ?? 0); })
          .catch(() => {});

        if (data.done || data.total === 0) break;
        await new Promise((r) => setTimeout(r, 200));
      }

      notify(
        `Done — confirmed ServiceTitan on ${totalVerified} of ${totalChecked} sites scanned`,
        totalVerified > 0 ? "success" : "info",
      );
    } finally {
      setLoading(false);
      refresh();
    }
  }

  async function manualConfirmST(id: string, confirmed: boolean) {
    const res = await fetch("/api/batch/verify-servicetitan", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, confirmed }),
    });
    if (res.ok) {
      setProspects((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                serviceTitanVerified: confirmed,
                serviceTitanEvidence: confirmed ? (p.serviceTitanEvidence ?? "manually confirmed") : null,
                icpScore: confirmed ? 100 : p.icpScore,
              }
            : p
        )
      );
    }
  }

  async function runAllCities(forceReset = false) {
    setOvernightRunning(true);
    overnightAbortRef.current = false;
    const trades: Array<"hvac" | "plumbing" | "electrical"> = ["hvac", "plumbing", "electrical"];
    let grandTotal = 0;

    try {
      for (const trade of trades) {
        if (overnightAbortRef.current) break;

        // Skip this trade if it's already fully scanned (unless forcing a reset)
        const currentOffset = placesOffsets[trade] ?? 0;
        if (!forceReset && currentOffset >= TOTAL_CITIES) {
          setOvernightProgress((p) => ({ ...p, trade: `${trade} ✓ (skipped — already complete)`, city: TOTAL_CITIES, total: TOTAL_CITIES, found: grandTotal }));
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }

        let done = false;
        let errorBackoff = 1000;

        while (!done && !overnightAbortRef.current) {
          try {
            const res = await fetch("/api/batch/discover-places", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                trade,
                citiesPerBatch: 15,
                ...(forceReset && currentOffset >= TOTAL_CITIES ? { reset: true } : {}),
              }),
            });

            if (!res.ok) {
              // Wait and retry — never bail out
              await new Promise((r) => setTimeout(r, errorBackoff));
              errorBackoff = Math.min(errorBackoff * 2, 30_000); // cap at 30s
              continue;
            }

            const data = await res.json();
            errorBackoff = 1000; // reset backoff on success
            grandTotal += data.discovered ?? 0;
            done = data.done || data.alreadyComplete;

            setOvernightProgress({
              trade,
              city: data.citiesScannedTotal ?? 0,
              total: TOTAL_CITIES,
              found: grandTotal,
            });

            // Lightweight status refresh
            fetch("/api/batch/discover-places")
              .then((r) => r.json())
              .then((d) => {
                setPlacesOffsets(d.offsets ?? {});
                setPlacesDiscovered(d.discovered ?? 0);
              })
              .catch(() => {});

            if (!done) await new Promise((r) => setTimeout(r, 600));
          } catch {
            // Network error — back off and retry, never stop
            await new Promise((r) => setTimeout(r, errorBackoff));
            errorBackoff = Math.min(errorBackoff * 2, 30_000);
          }
        }
      }

      if (!overnightAbortRef.current) {
        notify(
          `Scan complete — ${grandTotal} new companies discovered. All 177 cities × 3 trades covered.`,
          grandTotal > 0 ? "success" : "info",
        );
      }
      refresh();
    } finally {
      setOvernightRunning(false);
      setOvernightProgress({ trade: "", city: 0, total: 0, found: 0 });
    }
  }

  async function discoverPlaces(trade: "hvac" | "plumbing" | "electrical") {
    setLoading(true);
    notify(`Scanning Google Places for ${trade} companies…`);
    const res = await fetch("/api/batch/discover-places", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trade, citiesPerBatch: 3 }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      notify(data.error ?? "Discovery failed", "error");
      return;
    }
    notify(
      `Found ${data.discovered} new companies in ${data.citiesProcessed} cities (${data.skipped} already in DB). ${data.citiesRemaining > 0 ? `${data.citiesRemaining} cities remaining.` : "All cities scanned — click again to rescan."}`,
      data.discovered > 0 ? "success" : "info",
    );
    refresh();
  }

  async function enrichPhones() {
    setLoading(true);
    notify(`Looking up phone numbers for ${phonesPending} prospects via Apollo…`);
    const res = await fetch("/api/batch/enrich-phones", { method: "POST" });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      notify(data.error ?? "Phone enrichment failed", "error");
      return;
    }
    notify(`Found phone numbers for ${data.enriched} of ${data.total} prospects`, "success");
    refresh();
  }

  async function enrichReviews() {
    setLoading(true);
    notify("Looking up Google reviews for all unenriched prospects…");
    const res = await fetch("/api/batch/enrich-reviews", { method: "POST" });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      notify(data.error ?? "Review enrichment failed", "error");
      return;
    }
    notify(`Enriched ${data.enriched} of ${data.total} prospects with Google review data`, "success");
    refresh();
  }

  async function personalizeAll() {
    setLoading(true);
    notify("Generating personalized openers…");
    const res = await fetch("/api/batch/personalize", { method: "POST" });
    const data = await res.json();
    setLoading(false);
    notify(`Personalized ${data.personalized} prospects`, "success");
    refresh();
  }

  async function personalizeOne(id: string) {
    setLoading(true);
    await fetch(`/api/prospects/${id}/personalize`, { method: "POST" });
    setLoading(false);
    refresh();
  }

  async function send(id: string, step: "initial" | "followup") {
    setLoading(true);
    const res = await fetch(`/api/prospects/${id}/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) notify(data.error ?? "Send failed", "error");
    else notify(`Sent ${step} email`, "success");
    refresh();
  }

  function statusBadge(status: string) {
    const map: Record<string, string> = {
      new: "badge-new",
      messaged: "badge-messaged",
      followup_sent: "badge-followup",
      captured: "badge-captured",
    };
    return <span className={`badge ${map[status] ?? "badge-new"}`}>{status.replace("_", " ")}</span>;
  }

  const stats = {
    total: prospects.length,
    new: prospects.filter((p) => p.status === "new").length,
    messaged: prospects.filter((p) => p.status === "messaged" || p.status === "followup_sent").length,
    captured: prospects.filter((p) => p.status === "captured").length,
  };

  const filteredProspects = prospects.filter((p) => {
    if (filterST && !p.serviceTitanVerified) return false;
    if (filterTrade !== "all" && p.trade !== filterTrade) return false;
    return true;
  });

  return (
    <>
      <Header />
      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <p className="section-label mb-1">Outbound</p>
            <h1 className="text-3xl font-bold" style={{ color: "#183b5d" }}>
              Pipeline
            </h1>
            <p className="mt-2 text-[#64748b]">
              Source → personalize → send sequence → capture ServiceTitan tenant IDs
            </p>
          </div>
          <a
            href="/api/prospects/export"
            download
            className="btn-secondary no-underline !text-[#183b5d] flex items-center gap-2 whitespace-nowrap"
          >
            ↓ Download CSV
            {prospects.length > 0 && (
              <span className="rounded-full bg-[#f1f5f9] px-2 py-0.5 text-xs font-semibold">
                {prospects.length}
              </span>
            )}
          </a>
        </div>

        <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { label: "Total prospects", value: stats.total },
            { label: "Ready to message", value: stats.new },
            { label: "In sequence", value: stats.messaged },
            { label: "ST IDs captured", value: stats.captured },
          ].map((s) => (
            <div key={s.label} className="card-elevated p-5">
              <div className="text-2xl font-bold" style={{ color: "#183b5d" }}>
                {s.value}
              </div>
              <div className="mt-1 text-xs text-[#64748b]">{s.label}</div>
            </div>
          ))}
        </div>

        {message && (
          <div className={`alert mb-6 alert-${messageType === "error" ? "error" : messageType === "success" ? "success" : "info"}`}>
            {message}
          </div>
        )}

        {/* Step 1: Source */}
        <section className="card-elevated mb-8 p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: "#2384da" }}>1</span>
            <h2 className="text-lg font-semibold" style={{ color: "#183b5d" }}>Source ICP leads</h2>
          </div>

          <div className="mb-4 flex gap-2">
            <button
              onClick={() => setActiveTab("apollo")}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${activeTab === "apollo" ? "text-white" : "text-[#64748b] hover:text-[#183b5d]"}`}
              style={activeTab === "apollo" ? { background: "#183b5d" } : { background: "#f1f5f9" }}
            >
              Apollo API
            </button>
            <button
              onClick={() => setActiveTab("places")}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${activeTab === "places" ? "text-white" : "text-[#64748b] hover:text-[#183b5d]"}`}
              style={activeTab === "places" ? { background: "#183b5d" } : { background: "#f1f5f9" }}
            >
              Google Places
            </button>
            <button
              onClick={() => setActiveTab("csv")}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${activeTab === "csv" ? "text-white" : "text-[#64748b] hover:text-[#183b5d]"}`}
              style={activeTab === "csv" ? { background: "#183b5d" } : { background: "#f1f5f9" }}
            >
              CSV Import
            </button>
          </div>

          {activeTab === "apollo" ? (
            <div>
              <p className="mb-4 text-sm text-[#64748b]">
                Searches Apollo for owner/founder titles at HVAC, plumbing, and electrical companies
                (20–80 employees) in the United States &amp; Canada. Returns verified emails and direct contact info.
              </p>
              {!apolloConfigured && (
                <div className="alert alert-error mb-4">
                  Add <code>APOLLO_API_KEY</code> to your <code>.env</code> file.
                  Get one free at{" "}
                  <a href="https://app.apollo.io/#/settings/integrations/api" target="_blank" rel="noreferrer">
                    apollo.io → Settings → API
                  </a>
                </div>
              )}
              <div className="flex flex-wrap gap-3">
                <button onClick={() => fetchApollo("all")} disabled={loading || !apolloConfigured} className="btn-primary">
                  {loading ? "Searching…" : "Fetch all trades (US + CA)"}
                </button>
                <button onClick={() => fetchApollo("hvac")} disabled={loading || !apolloConfigured} className="btn-secondary">
                  HVAC only
                </button>
                <button onClick={() => fetchApollo("plumbing")} disabled={loading || !apolloConfigured} className="btn-secondary">
                  Plumbing only
                </button>
                <button onClick={() => fetchApollo("electrical")} disabled={loading || !apolloConfigured} className="btn-secondary">
                  Electrical only
                </button>
              </div>
            </div>
          ) : activeTab === "places" ? (
            <div>
              <p className="mb-4 text-sm text-[#64748b]">
                Scans Google Places across {TOTAL_CITIES} US cities for HVAC, plumbing, and electrical businesses — finds
                operators Apollo misses entirely. Each run covers 15 cities per trade. Companies land without contact info;
                enrich confirmed ST leads with Apollo after verification.
              </p>
              {!placesConfigured ? (
                <div className="alert alert-error mb-4">
                  Add <code>GOOGLE_PLACES_API_KEY</code> to your <code>.env</code> file.{" "}
                  <a href="https://console.cloud.google.com/apis/library/places-backend.googleapis.com" target="_blank" rel="noreferrer" className="underline">
                    Get a free key at Google Cloud Console →
                  </a>
                </div>
              ) : (
                <>
                  {/* Progress bars per trade */}
                  <div className="mb-4 grid gap-2 md:grid-cols-3">
                    {(["hvac", "plumbing", "electrical"] as const).map((t) => {
                      const scanned = Math.min(placesOffsets[t] ?? 0, TOTAL_CITIES);
                      const pct = Math.round((scanned / TOTAL_CITIES) * 100);
                      return (
                        <div key={t} className="rounded-lg border border-[#e2e8f0] p-3">
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="font-semibold capitalize" style={{ color: "#183b5d" }}>{t}</span>
                            <span className="text-[#94a3b8]">{scanned}/{TOTAL_CITIES} cities</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-[#e2e8f0]">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${pct}%`, background: pct === 100 ? "#059669" : "#2384da" }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {placesDiscovered > 0 && (
                    <div className="mb-4 text-sm font-medium" style={{ color: "#059669" }}>
                      {placesDiscovered.toLocaleString()} companies discovered via Google Places so far
                    </div>
                  )}

                  {/* Overnight progress bar */}
                  {overnightRunning && overnightProgress.trade && (
                    <div className="mb-4 rounded-lg border border-[#bfdbfe] bg-[#eff6ff] p-4">
                      <div className="mb-2 flex items-center justify-between text-sm font-semibold" style={{ color: "#183b5d" }}>
                        <span>
                          Scanning {overnightProgress.trade} — city {overnightProgress.city} of {overnightProgress.total}
                        </span>
                        <span style={{ color: "#059669" }}>+{overnightProgress.found.toLocaleString()} new</span>
                      </div>
                      <div className="mb-2 h-2 overflow-hidden rounded-full bg-[#bfdbfe]">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.round(((["hvac","plumbing","electrical"].indexOf(overnightProgress.trade) * overnightProgress.total + overnightProgress.city) / (3 * overnightProgress.total)) * 100)}%`,
                            background: "#2384da",
                          }}
                        />
                      </div>
                      <p className="text-xs text-[#64748b]">
                        Running in background — you can leave this tab open and come back. Don&apos;t close the browser.
                      </p>
                      <button
                        onClick={() => { overnightAbortRef.current = true; }}
                        className="mt-2 text-xs text-red-500 hover:underline"
                      >
                        Stop scan
                      </button>
                    </div>
                  )}

                  {/* Show which trades are complete vs remaining */}
                  {Object.keys(placesOffsets).length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-2 text-xs">
                      {(["hvac", "plumbing", "electrical"] as const).map((t) => {
                        const off = placesOffsets[t] ?? 0;
                        const complete = off >= TOTAL_CITIES;
                        return (
                          <span
                            key={t}
                            className={`rounded-full px-2 py-1 font-medium capitalize ${complete ? "bg-[#dcfce7] text-[#059669]" : "bg-[#fef9c3] text-[#854d0e]"}`}
                          >
                            {t} {complete ? "✓ done" : `${off}/${TOTAL_CITIES}`}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    {/* Primary: continue/complete remaining trades */}
                    <button
                      onClick={() => runAllCities(false)}
                      disabled={overnightRunning || loading}
                      className="btn-primary flex items-center gap-2"
                    >
                      {overnightRunning ? (
                        <>
                          <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                          Scanning…
                        </>
                      ) : (
                        "Continue scan (skip completed trades)"
                      )}
                    </button>

                    {/* Secondary: force full rescan */}
                    <button
                      onClick={() => runAllCities(true)}
                      disabled={overnightRunning || loading}
                      className="btn-secondary !text-sm"
                      title="Resets all offsets to 0 and rescans everything"
                    >
                      Reset &amp; rescan all
                    </button>

                    {overnightRunning && (
                      <button
                        onClick={() => { overnightAbortRef.current = true; }}
                        className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-500 hover:bg-red-50"
                      >
                        Stop
                      </button>
                    )}
                  </div>
                  <p className="mt-3 text-xs text-[#94a3b8]">
                    "Continue" skips already-complete trades and picks up Electrical where it left off. "Reset &amp; rescan" starts all 3 trades from city 0 to find newly opened businesses.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div>
              <p className="mb-4 text-sm text-[#64748b]">
                Paste a CSV or export from Apollo manually. See{" "}
                <code className="rounded bg-[#f1f5f9] px-1.5 py-0.5 text-xs" style={{ color: "#2384da" }}>
                  data/sample-leads.csv
                </code>
              </p>
              <textarea
                rows={5}
                value={csv}
                onChange={(e) => setCsv(e.target.value)}
                placeholder="company_name,first_name,last_name,email,trade,city,state,employee_count..."
                className="mb-3 font-mono text-sm"
              />
              <button onClick={importCsv} disabled={loading || !csv.trim()} className="btn-primary">
                Import CSV
              </button>
            </div>
          )}
        </section>

        {/* Step 2: Data Enrichment */}
        <section className="card-elevated mb-8 p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: "#2384da" }}>2</span>
            <h2 className="text-lg font-semibold" style={{ color: "#183b5d" }}>Enrich leads</h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Phone enrichment */}
            <div className="rounded-lg border border-[#e2e8f0] p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-semibold" style={{ color: "#183b5d" }}>📞 Phone numbers</span>
                <a
                  href="https://app.apollo.io/#/people"
                  target="_blank"
                  rel="noreferrer"
                  className="btn-navy !py-1.5 !px-3 !text-xs no-underline"
                >
                  Export from Apollo →
                </a>
              </div>
              <p className="text-xs text-[#64748b]">
                New leads fetch phones automatically. For existing leads, export them with phones from{" "}
                <a href="https://app.apollo.io/#/people" target="_blank" rel="noreferrer" className="text-[#2384da] hover:underline">app.apollo.io</a>
                {" "}and re-import via CSV.
                Apollo&apos;s <code className="rounded bg-[#f1f5f9] px-1 text-xs">bulk_match</code> API costs export credits — disabled to protect your balance.
              </p>
            </div>

            {/* ServiceTitan website verification */}
            <div className="rounded-lg border border-[#e2e8f0] p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-semibold" style={{ color: "#183b5d" }}>
                  ✓ ServiceTitan verify
                  {stVerified > 0 && (
                    <span className="ml-2 rounded-full bg-[#dcfce7] px-2 py-0.5 text-xs font-semibold text-[#059669]">
                      {stVerified} confirmed
                    </span>
                  )}
                </span>
                <button
                  onClick={verifyServiceTitan}
                  disabled={loading || stPending === 0}
                  className="btn-navy !py-1.5 !px-3 !text-xs"
                >
                  {loading ? "Scanning…" : `Scan ${stPending} sites`}
                </button>
              </div>
              <p className="text-xs text-[#64748b]">
                Fetches each company&apos;s website and looks for ServiceTitan booking links, portals, or
                widgets (e.g. <code className="rounded bg-[#f1f5f9] px-1 text-xs">*.myservicetitan.com</code>).
                Confirmed leads get a full ICP score boost.
              </p>
            </div>

            {/* Google reviews enrichment */}
            <div className="rounded-lg border border-[#e2e8f0] p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-semibold" style={{ color: "#183b5d" }}>⭐ Google reviews</span>
                <button onClick={enrichReviews} disabled={loading || !placesConfigured} className="btn-navy !py-1.5 !px-3 !text-xs">
                  {loading ? "Looking up…" : "Enrich reviews"}
                </button>
              </div>
              <p className="text-xs text-[#64748b]">
                Fetches review count and star rating. 100+ reviews = ICP score boost.
                Requires <code className="rounded bg-[#f1f5f9] px-1 py-0.5 text-xs">GOOGLE_PLACES_API_KEY</code>.
              </p>
              {!placesConfigured && (
                <a href="https://console.cloud.google.com/apis/library/places-backend.googleapis.com" target="_blank" rel="noreferrer" className="mt-2 block text-xs text-[#2384da] hover:underline">
                  Get a free key at Google Cloud Console →
                </a>
              )}
            </div>
          </div>
        </section>

        {/* Step 3: Personalize */}
        <section className="card-elevated mb-8 p-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: "#2384da" }}>3</span>
              <h2 className="text-lg font-semibold" style={{ color: "#183b5d" }}>Personalization</h2>
            </div>
            <button onClick={personalizeAll} disabled={loading} className="btn-navy !py-2 !px-4 !text-sm">
              Personalize all new
            </button>
          </div>
          <p className="text-sm text-[#64748b]">
            Generates a unique opener and subject line per prospect. Requires{" "}
            <code className="rounded bg-[#f1f5f9] px-1.5 py-0.5 text-xs">ANTHROPIC_API_KEY</code> in .env
            (uses templates when unset).
          </p>
        </section>

        {/* Step 4: Prospects table */}
        <section className="card-elevated p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: "#2384da" }}>4</span>
              <h2 className="text-lg font-semibold" style={{ color: "#183b5d" }}>
                Prospects &amp; sequence{" "}
                <span className="text-base font-normal text-[#94a3b8]">
                  ({filteredProspects.length}{filteredProspects.length !== prospects.length ? ` of ${prospects.length}` : ""})
                </span>
              </h2>
            </div>

            {/* Filter bar */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setFilterST(!filterST)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${filterST ? "text-white" : "text-[#059669] border border-[#059669]"}`}
                style={filterST ? { background: "#059669" } : {}}
              >
                ✓ ST confirmed{filterST ? ` (${stVerified})` : ""}
              </button>

              {["all", "hvac", "plumbing", "electrical"].map((t) => (
                <button
                  key={t}
                  onClick={() => setFilterTrade(t)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium capitalize transition-colors ${filterTrade === t ? "text-white" : "text-[#64748b]"}`}
                  style={filterTrade === t ? { background: "#183b5d" } : { background: "#f1f5f9" }}
                >
                  {t === "all" ? "All trades" : t}
                </button>
              ))}
            </div>
          </div>

          {filteredProspects.length === 0 ? (
            <p className="py-8 text-center text-[#64748b]">
              {prospects.length === 0
                ? "No prospects yet — fetch from Apollo or import a CSV above."
                : "No prospects match the current filters."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e2e8f0] text-xs uppercase tracking-wide text-[#94a3b8]">
                    <th className="pb-3 pr-4 font-semibold">Company</th>
                    <th className="pb-3 pr-4 font-semibold">Contact</th>
                    <th className="pb-3 pr-4 font-semibold">ICP</th>
                    <th className="pb-3 pr-4 font-semibold">Status</th>
                    <th className="pb-3 pr-4 font-semibold">Opener</th>
                    <th className="pb-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProspects.map((p) => (
                    <tr key={p.id} className="table-row border-b border-[#f1f5f9]">
                      <td className="py-4 pr-4">
                        <div className="font-semibold" style={{ color: "#183b5d" }}>{p.companyName}</div>
                        <div className="text-xs text-[#94a3b8]">
                          {p.trade} · {p.city}, {p.state} · {p.source}
                        </div>
                        {p.googleReviewCount !== null && p.googleReviewCount !== undefined && (
                          <div className="mt-1 flex items-center gap-1 text-xs font-medium text-[#f59e0b]">
                            ★ {p.googleRating?.toFixed(1)}{" "}
                            <span className="font-normal text-[#94a3b8]">
                              ({p.googleReviewCount.toLocaleString()} reviews)
                            </span>
                          </div>
                        )}
                        <div className="mt-1">
                          {p.serviceTitanVerified ? (
                            <div className="flex flex-wrap items-center gap-1">
                              {p.serviceTitanEvidence && p.serviceTitanEvidence.startsWith("http") ? (
                                <a
                                  href={p.serviceTitanEvidence}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-full bg-[#dcfce7] px-2 py-0.5 text-xs font-semibold text-[#059669] hover:bg-[#bbf7d0] no-underline"
                                  title={p.serviceTitanEvidence}
                                >
                                  ✓ ST confirmed ↗
                                </a>
                              ) : (
                                <span className="rounded-full bg-[#dcfce7] px-2 py-0.5 text-xs font-semibold text-[#059669]">
                                  ✓ ST confirmed
                                </span>
                              )}
                              <button
                                onClick={() => manualConfirmST(p.id, false)}
                                className="rounded px-1 py-0.5 text-[10px] text-[#94a3b8] hover:text-red-500"
                                title="Remove confirmation"
                              >
                                ✕
                              </button>
                              {p.serviceTitanEvidence && (
                                <div className="mt-0.5 w-full max-w-[180px] truncate text-xs text-[#94a3b8]" title={p.serviceTitanEvidence}>
                                  {p.serviceTitanEvidence}
                                </div>
                              )}
                            </div>
                          ) : (
                            <button
                              onClick={() => manualConfirmST(p.id, true)}
                              className="rounded border border-dashed border-[#cbd5e1] px-2 py-0.5 text-xs text-[#94a3b8] hover:border-[#059669] hover:text-[#059669]"
                              title="Manually confirm ServiceTitan"
                            >
                              + confirm ST
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-4 pr-4">
                        <div className="font-medium">{p.contactFirstName}</div>
                        <div className="text-xs text-[#94a3b8]">{p.email}</div>
                        {p.phone && (
                          <a href={`tel:${p.phone}`} className="text-xs font-medium text-[#2384da] hover:underline">
                            {p.phone}
                          </a>
                        )}
                        {!p.phone && p.hasDirectPhone && (
                          <span className="text-xs font-medium text-[#f59e0b]">📞 upgrade to reveal</span>
                        )}
                        {!p.phone && !p.hasDirectPhone && (
                          <span className="text-xs italic text-[#cbd5e1]">no phone</span>
                        )}
                      </td>
                      <td className="py-4 pr-4">
                        <span
                          className="font-bold"
                          style={{ color: p.icpScore >= 80 ? "#059669" : p.icpScore >= 60 ? "#2384da" : "#64748b" }}
                        >
                          {p.icpScore}
                        </span>
                      </td>
                      <td className="py-4 pr-4">{statusBadge(p.status)}</td>
                      <td className="max-w-[200px] py-4 pr-4 text-xs leading-relaxed text-[#64748b]">
                        {p.personalizedOpener ?? (
                          <span className="italic text-[#94a3b8]">Not yet personalized</span>
                        )}
                      </td>
                      <td className="py-4">
                        <div className="flex flex-col gap-1.5">
                          <a href={`/r/${p.token}`} target="_blank" className="text-xs font-medium">
                            ↗ Capture link
                          </a>
                          {!p.personalizedOpener && (
                            <button onClick={() => personalizeOne(p.id)} className="text-left text-xs text-[#64748b] hover:text-[#2384da]">
                              Personalize
                            </button>
                          )}
                          {!p.initialSentAt && (
                            <button onClick={() => send(p.id, "initial")} className="text-left text-xs font-medium text-[#2384da]">
                              Send initial
                            </button>
                          )}
                          {p.initialSentAt && !p.followupSentAt && p.status !== "captured" && (
                            <button onClick={() => send(p.id, "followup")} className="text-left text-xs font-medium text-[#2384da]">
                              Send follow-up
                            </button>
                          )}
                          {p.serviceTitanId && (
                            <span className="text-xs font-semibold text-[#059669]">
                              ✓ ST: {p.serviceTitanId}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
