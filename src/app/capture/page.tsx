"use client";

import { useState } from "react";
import { Header, PartnerBadge } from "@/components/Brand";

function CaptureForm({ token }: { token?: string }) {
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    companyName: "",
    serviceTitanId: "",
    role: "",
  });
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const res = await fetch("/api/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, token }),
    });

    if (!res.ok) {
      const data = await res.json();
      setError(typeof data.error === "string" ? data.error : "Submission failed");
      return;
    }

    setSubmitted(true);
  }

  if (submitted) {
    return (
      <div className="card-elevated p-10 text-center">
        <div
          className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full text-2xl text-white"
          style={{ background: "#059669" }}
        >
          ✓
        </div>
        <h2 className="mb-2 text-xl font-bold" style={{ color: "#183b5d" }}>
          You&apos;re in the queue
        </h2>
        <p className="text-[#64748b]">
          We received your ServiceTitan company ID. UpSmith will run your free pipeline
          analysis and follow up within one business day.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="card-elevated space-y-5 p-8">
      <div>
        <label className="mb-1.5 block text-sm font-medium" style={{ color: "#183b5d" }}>
          Full name
        </label>
        <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
      </div>
      <div>
        <label className="mb-1.5 block text-sm font-medium" style={{ color: "#183b5d" }}>
          Work email
        </label>
        <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      </div>
      <div>
        <label className="mb-1.5 block text-sm font-medium" style={{ color: "#183b5d" }}>
          Company name
        </label>
        <input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
      </div>
      <div>
        <label className="mb-1.5 block text-sm font-medium" style={{ color: "#183b5d" }}>
          Your role <span className="font-normal text-[#94a3b8]">(optional)</span>
        </label>
        <input value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="Owner, GM, etc." />
      </div>
      <div>
        <label className="mb-1.5 block text-sm font-semibold" style={{ color: "#183b5d" }}>
          ServiceTitan Company ID *
        </label>
        <input
          required
          placeholder="e.g. 123456789"
          value={form.serviceTitanId}
          onChange={(e) => setForm({ ...form, serviceTitanId: e.target.value })}
          className="!border-[#2384da]/40"
        />
        <p className="mt-1.5 text-xs text-[#94a3b8]">
          Settings → Company Profile in ServiceTitan, or ask your ST admin.
        </p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" className="btn-primary w-full !py-3.5">
        Get my free pipeline analysis
      </button>
    </form>
  );
}

export default function CapturePage() {
  return (
    <>
      <Header />
      <div className="hero-gradient px-6 py-12">
        <div className="mx-auto max-w-lg text-center">
          <PartnerBadge />
          <h1 className="mt-6 text-3xl font-bold text-white md:text-4xl">
            See where revenue is leaking
          </h1>
          <p className="mt-3 text-white/70">
            Free ServiceTitan pipeline analysis — open estimates, missed calls, membership gaps.
          </p>
        </div>
      </div>
      <div className="mx-auto -mt-8 max-w-lg px-6 pb-20">
        <div className="card-elevated mb-6 p-5">
          <p className="text-sm leading-relaxed text-[#64748b]">
            <strong style={{ color: "#183b5d" }}>Medley AC</strong> recovered{" "}
            <strong style={{ color: "#2384da" }}>$147K in 3 months</strong> from leaks in their
            ServiceTitan data — without new hires. Share your tenant ID and we&apos;ll run the
            same analysis.
          </p>
        </div>
        <CaptureForm />
      </div>
    </>
  );
}
