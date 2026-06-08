# UpReach

Outbound automation for home services companies on ServiceTitan. UpReach sources ICP-matched prospects, personalizes outreach, runs a two-step email sequence, and captures ServiceTitan tenant IDs with optional HubSpot and Slack handoff.

## Features

- **Multi-source discovery** — Apollo API + Google Places geo-grid across 177 US cities
- **ServiceTitan verification** — multi-page website crawler with 10+ signal patterns and confidence scoring
- **ICP scoring** — weighted fit score at import (trade, size, geo, Google reviews, ST confirmation)
- **Personalization** — LLM-generated openers per prospect (Anthropic)
- **Email sequence** — initial outreach + follow-up via Resend
- **Capture** — tokenized landing pages for ServiceTitan tenant ID submission
- **CRM sync** — HubSpot contact creation on capture (Service Key / private app token)

## Quick start

```bash
git clone <repo-url>
cd UpReach
cp .env.example .env
npm install
npm run db:push
npm run db:seed   # optional sample leads
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

| Route | Description |
|-------|-------------|
| `/` | Overview |
| `/admin` | Import leads, personalize, send sequence |
| `/capture` | Generic tenant ID form |
| `/r/[token]` | Personalized capture link from outreach |

## Environment variables

| Variable | Required | Purpose |
|----------|----------|---------|
| `DATABASE_URL` | Yes | SQLite path (default in `.env.example`) |
| `ANTHROPIC_API_KEY` | No | Personalized openers (template fallback if unset) |
| `APOLLO_API_KEY` | No | Live lead sourcing from Apollo |
| `GOOGLE_PLACES_API_KEY` | No | Google Places geo-grid discovery + review enrichment |
| `RESEND_API_KEY` | No | Outbound email delivery |
| `FROM_EMAIL` | If using Resend | Sender address |
| `SENDER_NAME` | No | Email signature (default: UpSmith Team) |
| `SLACK_WEBHOOK_URL` | No | Notify on tenant ID capture |
| `HUBSPOT_ACCESS_TOKEN` | No | Sync contacts to HubSpot |
| `APP_URL` | Prod | Base URL for links in emails |

## Lead sourcing

**Apollo API** (`src/lib/apollo.ts`) — narrower but includes verified emails and contact names:
- Trades: HVAC, plumbing, electrical
- Titles: owner, president, GM, founder, co-owner
- Company size: 10–200 employees
- Geo: United States and Canada
- Email status: verified or likely to engage

**Google Places geo-grid** (`src/lib/places.ts`, `src/app/api/batch/discover-places/`) — broadest coverage:
- Searches 177 US cities × 3 trades × trade-specific keywords
- Each result is enriched with Place Details (website URL + phone)
- Stores discovered companies with placeholder contact info; enrich contacts via Apollo after ST verification
- Deduplicates by `placesId` and `(companyName, city)`

**ServiceTitan verification** (`src/lib/stverify.ts`):
- Crawls homepage + 15 booking/scheduling/careers subpages per company
- 10+ signal patterns (myservicetitan.com subdomains, scheduler/booking/static/api/cdn domains, "powered by ServiceTitan", plain-text mentions)
- Returns confidence score (0–100) alongside binary `verified` flag

CSV import uses the format in `data/sample-leads.csv`.

## HubSpot setup

1. Create contact property `servicetitan_tenant_id` (single-line text)
2. Create a [Service Key](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/account-service-keys) with `crm.objects.contacts.read` and `crm.objects.contacts.write`
3. Add token to `HUBSPOT_ACCESS_TOKEN`

## Stack

Next.js 15 · Prisma · SQLite · Anthropic · Apollo · Google Places · Resend

## License

Private — all rights reserved.
