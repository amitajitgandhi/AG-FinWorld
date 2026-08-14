# Net Worth Tracker

A mobile-first, family net worth tracker built with Next.js (App Router, TypeScript) and
Tailwind CSS. It tracks assets and liabilities for four fixed family members —
**Amit, Rashmi (wife), Ajit (dad), Suvarna (mom)** — in Indian Rupees (₹), and shows
dashboards, per-member breakdowns, and trend/insights charts (via Recharts).

There is **no hosted database**. All data lives in a single JSON file
(`data/portfolio.json`) that is read/written through the **GitHub Contents API**, so
every save is a Git commit — you get full version history and backups for free, using
nothing but a GitHub repo and a personal access token. When no GitHub token is
configured (e.g. for local development), the app transparently falls back to reading and
writing that JSON file on the local filesystem.

## What it does

- **Dashboard** (`/`) — total family net worth (assets − liabilities), split into
  assets/liabilities, trend vs. 1 month ago and 3 months ago (₹ and %), and a quick card
  per family member showing their individual net worth.
- **Member page** (`/members/[member]`) — all of a member's entries grouped by category,
  with current value, invested/principal value, and last-updated date. Tap any entry to
  edit it.
- **Add entry** (`/add`) — add an asset or liability: member, category, name,
  institution, current value, invested value, interest rate, maturity date, notes.
- **Edit entry** (`/entries/[id]/edit`) — update any field (e.g. mark a matured FD's
  value to 0) or delete the entry.
- **Insights** (`/insights`) — net worth trend line chart, asset allocation by category
  (pie chart), net worth by member (bar chart), top 5 value movers, debt-to-asset ratio,
  and plain-language facts (e.g. "Gold is up 12% over 3 months").
- Every add/edit/delete recomputes totals and **upserts a snapshot for today's date**
  (one snapshot per calendar day — a second edit on the same day overwrites, it doesn't
  duplicate). This snapshot history is what powers the "N months ago" comparisons on the
  dashboard and insights page.
- **Simple shared-password auth** — a single password (`APP_PASSWORD`) protects the
  whole app via an httpOnly cookie checked in `middleware.ts` (and again in each API
  route, belt-and-suspenders). No user accounts, no multi-tenancy.

## Tech stack

- Next.js 14 (App Router) + TypeScript
- Tailwind CSS (hand-written components, no UI library)
- Recharts for charts
- Zero database dependencies — persistence is a JSON file via the GitHub REST Contents
  API using plain `fetch` (no `octokit`), with a local-filesystem fallback

## Data model

`lib/types.ts` defines:
- `Member`: `'Amit' | 'Rashmi' | 'Ajit' | 'Suvarna'`
- Asset categories: Bank Account, Fixed Deposit, Bond, Mutual Fund, Gold, Stocks,
  PPF/EPF, Real Estate, Other
- Liability categories: Home Loan, Personal Loan, Other
- `Entry`: one asset or liability line item
- `Snapshot`: a single day's totals (`totalAssets`, `totalLiabilities`, `netWorth`,
  `byMember`, `byCategory`)
- `PortfolioData`: `{ entries: Entry[], snapshots: Snapshot[] }` — this whole object is
  what gets stored as the JSON file.

## Setting up storage: a GitHub repo + personal access token

Since there's no database, the app stores its single JSON data file in a GitHub repo of
your choosing (can be private) and commits to it on every change.

1. **Create a repo** (can be a brand-new, empty private repo) to hold the data file,
   e.g. `yourname/networth-data`. It doesn't need to be the same repo as this app's
   source code.
2. **Create a personal access token**:
   - Go to GitHub → Settings → Developer settings → Personal access tokens →
     **Tokens (classic)**.
   - Generate a new token with the **`repo`** scope (this grants read/write access to
     repository contents).
   - Copy the token — you'll only see it once.
3. That's it — no need to create the data file yourself; the app will create
   `data/portfolio.json` (or whatever path you configure) automatically, seeded with
   sample data, the first time it runs if the file doesn't exist yet (`404` from GitHub
   is handled explicitly).

## Environment variables

| Variable          | Required | Default              | Description                                                   |
|--------------------|----------|-----------------------|----------------------------------------------------------------|
| `GITHUB_TOKEN`     | No*      | —                     | Personal access token with `repo` scope. If unset, the app falls back to a local file. |
| `GITHUB_REPO`      | No*      | —                     | `owner/repo` of the repo that stores the data file.            |
| `GITHUB_BRANCH`    | No       | `main`                | Branch to read/write the data file on.                        |
| `DATA_FILE_PATH`   | No       | `data/portfolio.json` | Path (within the repo, or locally) of the JSON data file.     |
| `APP_PASSWORD`     | Yes      | —                     | The single shared password used to log in.                     |
| `SESSION_SECRET`   | Yes      | —                     | Random secret string used to derive the session cookie value (`sha256(password + SESSION_SECRET)`). |

\* `GITHUB_TOKEN` and `GITHUB_REPO` are optional together — if either is missing, the app
uses the local-filesystem fallback (`./data/portfolio.json` relative to the project
root). For a real deployment on Vercel you should set both, since Vercel's filesystem is
ephemeral/read-only at runtime.

## Running locally

```bash
npm install
npm run dev
```

Create a `.env.local` file with at minimum:

```
APP_PASSWORD=choose-a-password
SESSION_SECRET=choose-a-long-random-string
```

Without `GITHUB_TOKEN`/`GITHUB_REPO` set, the app will read and write
`data/portfolio.json` directly on disk — perfect for local development and testing. The
repo already ships with a seeded `data/portfolio.json` containing realistic sample data
across all 4 members and 4 months of snapshots, so the dashboard and insights pages have
something to show immediately.

Visit `http://localhost:3000`, log in with your `APP_PASSWORD`, and start adding entries.

## Deploying to Vercel

1. Push this repository to GitHub (a separate repo from wherever you store the data
   file, or the same one — your choice).
2. In Vercel, **Import Project** from that GitHub repo.
3. In the Vercel project's **Settings → Environment Variables**, add:
   - `GITHUB_TOKEN` — your personal access token
   - `GITHUB_REPO` — `owner/repo` of the repo holding `data/portfolio.json`
   - `GITHUB_BRANCH` — usually `main`
   - `DATA_FILE_PATH` — usually `data/portfolio.json`
   - `APP_PASSWORD` — your chosen shared password
   - `SESSION_SECRET` — a long random string (e.g. `openssl rand -hex 32`)
4. Deploy. Vercel will build with `next build` and serve the app; because
   `GITHUB_TOKEN`/`GITHUB_REPO` are set, all reads/writes go through the GitHub Contents
   API instead of the (ephemeral) local filesystem.

## How data and backups work

- Every time you add, edit, or delete an entry, the server recomputes all totals, upserts
  today's snapshot into the `snapshots` array, and writes the **entire** `PortfolioData`
  object back with a single commit (`"update portfolio data"`) to your GitHub repo via
  the Contents API (`GET` for the current file `sha`, then `PUT` with the new content).
- Because each write is a normal Git commit, **your GitHub repo's commit history is a
  complete, free backup/audit trail** of every change ever made — you can view diffs,
  revert to any past state, or `git clone` the data repo at any time.
- Snapshots are deduplicated by date: if you make multiple edits on the same day, the
  snapshot for that date is overwritten in place rather than duplicated, so `snapshots`
  contains at most one entry per calendar day.
- The "1 month ago" / "3 months ago" comparisons on the dashboard/insights pages look up
  the snapshot whose date is closest to (today − N months) while still being on or
  before today, so they degrade gracefully even if you haven't recorded data every single
  day.

## Project structure

```
app/                     Next.js App Router pages and API routes
  api/auth/               login / logout
  api/data/               GET full portfolio + computed insights
  api/entries/[id]/       PUT / DELETE a single entry
  api/entries/            POST a new entry
  login/                  login page
  members/[member]/       per-member entry list
  add/                    add-entry form
  entries/[id]/edit/      edit-entry form (reuses <EntryForm/>)
  insights/               charts + plain-language facts
components/               BottomNav, HeaderBar, EntryForm, TrendChip, Loading
lib/
  types.ts                Member/Category/Entry/Snapshot/PortfolioData types
  github.ts                GitHub Contents API read/write + local fs fallback
  portfolio.ts             add/update/delete entry, snapshot upsert, insights engine
  auth.ts                  session token hashing/verification
  requireAuth.ts           per-route auth guard
  format.ts                ₹ / date / % formatting helpers
  seed.ts                  seed data used on first run
middleware.ts             cookie-based auth gate for all pages/APIs except /login
data/portfolio.json       seeded sample data (local fallback / initial GitHub content)
```
