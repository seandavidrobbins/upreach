import Link from "next/link";

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2 no-underline">
      <div
        className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold"
        style={{
          background: light ? "rgba(255,255,255,0.15)" : "#2384da",
          color: "#ffffff",
        }}
      >
        U
      </div>
      <span
        className="text-lg font-bold tracking-tight"
        style={{ color: light ? "#ffffff" : "#183b5d" }}
      >
        UpReach
      </span>
    </Link>
  );
}

export function Header({ dark = false }: { dark?: boolean }) {
  return (
    <header
      className="sticky top-0 z-50 border-b backdrop-blur-md"
      style={{
        background: dark ? "rgba(15, 40, 64, 0.95)" : "rgba(255,255,255,0.95)",
        borderColor: dark ? "rgba(255,255,255,0.08)" : "#e2e8f0",
      }}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <Logo light={dark} />
        <nav className="flex items-center gap-6 text-sm font-medium">
          <Link
            href="/admin"
            className="no-underline transition-colors"
            style={{ color: dark ? "rgba(255,255,255,0.75)" : "#64748b" }}
          >
            Dashboard
          </Link>
          <Link
            href="/capture"
            className="no-underline transition-colors"
            style={{ color: dark ? "rgba(255,255,255,0.75)" : "#64748b" }}
          >
            Capture
          </Link>
          <Link href="/admin" className="btn-primary !py-2 !px-4 !text-sm no-underline hover:!text-white">
            Get Started
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function PartnerBadge() {
  return (
    <span className="partner-badge">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
      </svg>
      ServiceTitan Integration
    </span>
  );
}
