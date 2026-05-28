"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/Brand";

interface Prospect {
  id: string;
  token: string;
  companyName: string;
  contactFirstName: string;
  email: string;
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
}

export default function AdminPage() {
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [csv, setCsv] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"info" | "success" | "error">("info");
  const [apolloConfigured, setApolloConfigured] = useState(false);
  const [activeTab, setActiveTab] = useState<"apollo" | "csv">("apollo");

  async function refresh() {
    const [pRes, aRes] = await Promise.all([
      fetch("/api/prospects"),
      fetch("/api/leads/apollo"),
    ]);
    setProspects(await pRes.json());
    const apollo = await aRes.json();
    setApolloConfigured(apollo.configured);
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
    notify("Searching Apollo for ICP-matched owners in TX & FL…");
    const res = await fetch("/api/leads/apollo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trade, perPage: 5 }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      notify(data.error ?? "Apollo search failed", "error");
      return;
    }
    notify(
      `Imported ${data.imported} new prospects (${data.skipped ?? 0} duplicates skipped)`,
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

  async function personalizeAll() {
    setLoading(true);
    notify("Generating personalized openers…");
    const res = await fetch("/api/batch/personalize");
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

  return (
    <>
      <Header />
      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8">
          <p className="section-label mb-1">Outbound</p>
          <h1 className="text-3xl font-bold" style={{ color: "#183b5d" }}>
            Pipeline
          </h1>
          <p className="mt-2 text-[#64748b]">
            Source → personalize → send sequence → capture ServiceTitan tenant IDs
          </p>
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
                Searches Apollo for "owner/founder titles at HVAC, plumbing, and electrical companies
                (20–80 employees) in Texas &amp; Florida with ServiceTitan in their tech stack.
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
                  {loading ? "Searching…" : "Fetch all trades (TX + FL)"}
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

        {/* Step 2: Personalize */}
        <section className="card-elevated mb-8 p-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: "#2384da" }}>2</span>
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

        {/* Step 3: Prospects table */}
        <section className="card-elevated p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: "#2384da" }}>3</span>
            <h2 className="text-lg font-semibold" style={{ color: "#183b5d" }}>
              Prospects &amp; sequence ({prospects.length})
            </h2>
          </div>

          {prospects.length === 0 ? (
            <p className="py-8 text-center text-[#64748b]">
              No prospects yet — fetch from Apollo or import a CSV above.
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
                  {prospects.map((p) => (
                    <tr key={p.id} className="table-row border-b border-[#f1f5f9]">
                      <td className="py-4 pr-4">
                        <div className="font-semibold" style={{ color: "#183b5d" }}>{p.companyName}</div>
                        <div className="text-xs text-[#94a3b8]">
                          {p.trade} · {p.city}, {p.state} · {p.source}
                        </div>
                      </td>
                      <td className="py-4 pr-4">
                        <div className="font-medium">{p.contactFirstName}</div>
                        <div className="text-xs text-[#94a3b8]">{p.email}</div>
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
