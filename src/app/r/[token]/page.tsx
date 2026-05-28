"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Header, PartnerBadge } from "@/components/Brand";

function PersonalizedCapture() {
  const params = useParams();
  const token = params.token as string;
  const [prospect, setProspect] = useState<{
    companyName: string;
    contactFirstName: string;
    email: string;
  } | null>(null);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    companyName: "",
    serviceTitanId: "",
    role: "",
  });
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    fetch("/api/prospects")
      .then((r) => r.json())
      .then((list: Array<{ token: string; companyName: string; contactFirstName: string; email: string }>) => {
        const match = list.find((p) => p.token === token);
        if (match) {
          setProspect(match);
          setForm((f) => ({
            ...f,
            fullName: match.contactFirstName,
            email: match.email,
            companyName: match.companyName,
          }));
        }
      });
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, token }),
    });
    setSubmitted(true);
  }

  if (submitted) {
    return (
      <div className="card-elevated p-10 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full text-2xl text-white" style={{ background: "#059669" }}>✓</div>
        <h2 className="mb-2 text-xl font-bold" style={{ color: "#183b5d" }}>Analysis queued</h2>
        <p className="text-[#64748b]">
          Thanks{prospect ? `, ${prospect.contactFirstName}` : ""}. We&apos;ll be in touch shortly.
        </p>
      </div>
    );
  }

  return (
    <>
      <Header />
      <div className="hero-gradient px-6 py-10">
        <div className="mx-auto max-w-lg text-center">
          <PartnerBadge />
          {prospect && (
            <p className="mt-4 text-sm text-white/60">
              Prepared for <strong className="text-white">{prospect.companyName}</strong>
            </p>
          )}
          <h1 className="mt-3 text-2xl font-bold text-white">Your free ServiceTitan analysis</h1>
        </div>
      </div>
      <div className="mx-auto -mt-6 max-w-lg px-6 pb-20">
        <form onSubmit={handleSubmit} className="card-elevated space-y-4 p-8">
          <div>
            <label className="mb-1 block text-sm font-medium" style={{ color: "#183b5d" }}>Full name</label>
            <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium" style={{ color: "#183b5d" }}>Work email</label>
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium" style={{ color: "#183b5d" }}>Company name</label>
            <input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold" style={{ color: "#183b5d" }}>ServiceTitan Company ID *</label>
            <input required value={form.serviceTitanId} onChange={(e) => setForm({ ...form, serviceTitanId: e.target.value })} className="!border-[#2384da]/40" />
          </div>
          <button type="submit" className="btn-primary w-full !py-3.5">Submit &amp; queue my analysis</button>
        </form>
      </div>
    </>
  );
}

export default function ProspectCapturePage() {
  return (
    <Suspense fallback={<div className="p-16 text-center text-[#64748b]">Loading…</div>}>
      <PersonalizedCapture />
    </Suspense>
  );
}
