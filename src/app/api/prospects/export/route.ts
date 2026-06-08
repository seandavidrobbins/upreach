import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const prospects = await prisma.prospect.findMany({
    orderBy: [{ icpScore: "desc" }, { createdAt: "desc" }],
  });

  const headers = [
    "first_name",
    "last_name",
    "email",
    "phone",
    "company_name",
    "trade",
    "city",
    "state",
    "employee_count",
    "icp_score",
    "google_review_count",
    "google_rating",
    "has_direct_phone",
    "status",
    "source",
  ];

  const escape = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return s.includes(",") || s.includes('"') || s.includes("\n")
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };

  const rows = prospects.map((p) =>
    [
      p.contactFirstName,
      p.contactLastName ?? "",
      p.email,
      p.phone ?? "",
      p.companyName,
      p.trade,
      p.city,
      p.state,
      p.employeeCount ?? "",
      p.icpScore,
      p.googleReviewCount ?? "",
      p.googleRating ?? "",
      p.hasDirectPhone ? "true" : "",
      p.status,
      p.source,
    ]
      .map(escape)
      .join(","),
  );

  const csv = [headers.join(","), ...rows].join("\n");
  const date = new Date().toISOString().slice(0, 10);

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="upreach-leads-${date}.csv"`,
    },
  });
}
