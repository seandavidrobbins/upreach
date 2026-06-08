import Link from "next/link";
import { Header, PartnerBadge } from "@/components/Brand";

export default function HomePage() {
  return (
    <>
      <Header dark />
      <section className="hero-gradient px-6 pb-20 pt-16">
        <div className="mx-auto max-w-4xl text-center">
          <div className="mb-6 flex justify-center">
            <PartnerBadge />
          </div>
          <h1 className="mb-6 text-4xl font-bold leading-tight tracking-tight text-white md:text-5xl">
            The hardest-working outbound
            <br />
            <span style={{ color: "#2384da" }}>for home services</span>
          </h1>
          <p className="mx-auto mb-10 max-w-2xl text-lg leading-relaxed text-white/70">
            UpReach sources ICP-matched HVAC, plumbing, and electrical operators on
            ServiceTitan, personalizes outreach, and captures tenant IDs for pipeline analysis.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link href="/admin" className="btn-primary no-underline">
              Open Dashboard
            </Link>
            <Link href="/capture" className="btn-secondary no-underline !text-black !border-white/20 hover:!bg-white/10 hover:!text-white">
              View Capture Page
            </Link>
          </div>
        </div>

        <div className="mx-auto mt-16 grid max-w-4xl grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { label: "Discovery sources", value: "Apollo + Maps" },
            { label: "Personalization", value: "LLM" },
            { label: "Sequence", value: "2-step email" },
            { label: "Conversion", value: "ST Tenant ID" },
          ].map((s) => (
            <div key={s.label} className="stat-card text-center">
              <div className="text-xl font-bold text-white">{s.value}</div>
              <div className="mt-1 text-xs text-white/50">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="px-6 py-20">
        <div className="mx-auto max-w-4xl">
          <p className="section-label mb-3 text-center">How it works</p>
          <h2 className="mb-12 text-center text-3xl font-bold" style={{ color: "#183b5d" }}>
            Five steps from prospect to pipeline
          </h2>
          <div className="grid gap-6 md:grid-cols-5">
            {[
              { n: "01", title: "Source", desc: "Apollo + Google Places builds company universe" },
              { n: "02", title: "Personalize", desc: "Unique opener per company" },
              { n: "03", title: "Sequence", desc: "Initial email + follow-up via Resend" },
              { n: "04", title: "Capture", desc: "Prospect submits ServiceTitan ID" },
              { n: "05", title: "Handoff", desc: "Slack alert + optional HubSpot sync" },
            ].map((step) => (
              <div key={step.n} className="card-elevated p-5 text-center">
                <div
                  className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white"
                  style={{ background: "#2384da" }}
                >
                  {step.n}
                </div>
                <h3 className="mb-1 font-semibold" style={{ color: "#183b5d" }}>
                  {step.title}
                </h3>
                <p className="text-xs leading-relaxed text-[#64748b]">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-6 pb-20" style={{ background: "#f8fafc" }}>
        <div className="mx-auto max-w-3xl">
          <div className="card-elevated p-8 md:p-10">
            <p className="section-label mb-4">Case study reference</p>
            <blockquote className="mb-4 text-lg leading-relaxed" style={{ color: "#183b5d" }}>
              &ldquo;I don&apos;t have time for software that promises the world and gives me a
              dashboard. UpSmith brought in $147K in 3 months, cut our cancellation rate by a
              quarter, and I didn&apos;t hire a single person to make it work.&rdquo;
            </blockquote>
            <p className="text-sm font-medium text-[#64748b]">
              — Texas Medley, Owner, Medley AC · $6M+ HVAC &amp; Plumbing · Texas
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
