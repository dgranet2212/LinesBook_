# LinesBook Live MVP

A responsive sports-market dashboard connected to **The Odds API**.

## Live features

- Live and upcoming NFL, NBA, MLB, and NHL prices
- Moneyline, spread, and total markets
- Sportsbook comparison and best-line highlighting
- American-odds implied probability
- Search and league filters
- API quota feedback
- Session-based line movement snapshots when you refresh

## Start it

Browsers can block API requests when a file is opened directly, so run a local server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Connect live data

1. Create an account with The Odds API and copy your API key.
2. Open LinesBook.
3. Select **API settings**.
4. Paste the key and choose **Save and connect**.

The key is stored in your browser's local storage. This is acceptable for private testing, but **do not expose a paid or production key on a public website**. Before public deployment, put the API call behind a Vercel/Netlify/server-side function and store the key as an environment variable.

## Important notes

- Each league request consumes API quota. Choosing **All leagues** makes four requests per refresh.
- The live endpoint supplies current prices, not historical charts. LinesBook builds a temporary movement chart from snapshots collected while the page remains open.
- Some leagues may have no upcoming events depending on the season.
- LinesBook provides market information only and does not accept wagers.


## Marketing additions in V4

- Product-positioning page under F5 / About
- Early-access form prototype using local storage
- Copyable one-line startup pitch
- Copyable selected-market snapshot
- Exportable 1200 × 630 branded social card
- Automated 60-second product-demo sequence
- Open Graph and social-sharing metadata placeholders

Before a real launch, connect the waitlist form to Supabase, Formspree, or another backend and replace the placeholder social metadata with a deployed URL and image.


## V5: Mission, founder, and recruiting

The About view now includes a mission statement, founder profile, technical co-founder role, and a founding-team application form. In this static prototype, applications are stored in the visitor's browser under `linesbook_cofounder_applications`. Before sharing publicly, connect the form to Supabase, Airtable, Formspree, or another secure backend and add a privacy notice.


## Past sportsbook lines

V6 records a timestamped local snapshot whenever a sportsbook market changes or is refreshed after 15 minutes. Select any sportsbook row to view opening, current, high, low, and the complete timestamped archive, then export it to CSV. Demo markets include seeded historical lines so the feature can be shown immediately. Because this static MVP has no server, real sportsbook history begins on the device when the app is first used. A production deployment should store snapshots centrally in Supabase/Postgres or use a licensed historical-odds feed.

## V8 additions

- Personal watchlist with local persistence
- Rule-based price and divergence alerts
- Data-driven market summaries
- Cross-market divergence signal
- Readable line-movement timeline
- New My Terminal workspace (F5)

This remains a browser-only prototype. Watchlists and alerts are stored in localStorage and are evaluated on refresh. Production notifications require a backend and notification provider.


## V11 Market Lab
Adds a simulated $10,000 portfolio, Market Challenge historical decision exercises, learning scores, Academy lessons, and an education-first About message. All progress is stored in localStorage and no real-money wagering is offered.


## V13 Scenario Lab

Adds an education-first historical scenario builder with analog samples, reaction-speed statistics, move distributions, similarity scores, and replay links. Prototype data is simulated and explicitly presented as historical context rather than a forecast.

## Version 1.0 Beta structure

The product is organized around one mission: helping people understand how markets move.

Core navigation:
- Home: market intelligence dashboard
- Markets: sportsbook lines, prediction-market feeds, history, and line intelligence
- Research: historical behavior search, comparable events, and saved notebooks
- Replay: interactive Market Challenge
- Market Lab: historical Scenario Lab
- Portfolio: risk-free simulated portfolio and learning progress
- About: mission, founder, early access, and co-founder application


## Opportunities / Arbitrage

The Opportunities tab calculates true two-outcome arbitrage only when the best available prices for every outcome imply a combined probability below 100%. Demo opportunities appear when a two-sided live feed is unavailable. Always confirm prices, limits, market rules, and execution before relying on any displayed calculation.

## Opening LinesBook on a phone

A phone cannot conveniently run the project directly from the ZIP. Use one of these methods:

### Same Wi-Fi test
1. On your computer, run the LinesBook server.
2. Find your computer's local IP address.
3. On your phone, while connected to the same Wi-Fi, open `http://YOUR-COMPUTER-IP:8000`.
4. If it does not load, allow the server through your computer firewall.

### Public link
Deploy the project to Vercel, Netlify, Render, or another HTTPS host. Then the resulting URL will open normally on iPhone and Android.

This build includes a responsive navigation bar, horizontally scrollable data tables, stacked mobile dashboards, touch-friendly controls, and mobile-safe modal sizing.

## Recruiter-ready V1.2

This build adds clearer beta labeling, a project overview, engineering highlights, a public changelog, improved mobile presentation, and email-connected early-access and cofounder forms.

### Configure email notifications

1. Create a Resend account and API key.
2. Copy `.env.example` to `.env`.
3. Submissions are configured to go to `granetd6@gmail.com`. You can change `NOTIFY_EMAIL` later if needed.
4. Set `RESEND_API_KEY` and a verified `FROM_EMAIL`. For initial testing, Resend provides an onboarding sender.
5. Run `npm start`.

The browser posts forms to `/api/contact`, and the default notification inbox is `granetd6@gmail.com`. The API key stays on the server, never in frontend JavaScript. The endpoint validates email addresses, limits request size, and rate-limits repeated submissions.


## V1.4 feedback workflow

The About page now includes a recruiter-focused roadmap, engineering challenges, and a suggestion box. Suggestions are submitted to the secure `/api/contact` endpoint and emailed to `NOTIFY_EMAIL` (default: `granetd6@gmail.com`). Set `RESEND_API_KEY` in `.env` before deployment.


## V1.6 Interactive Academy

The Learn tab now includes nine structured lessons across fundamentals, market structure, strategy, and case studies. Each lesson includes a worked example, key takeaways, an interactive quiz, persistent completion tracking, accuracy metrics, filters, and learner levels. Progress remains local to the browser in this prototype.


## V1.6.1 Learn navigation

The Learn tab opens with a normal click on the top navigation. The page also supports the direct URL hash `#learn`, so a shared link can open the Academy immediately.


## V1.6.2 Kalshi reliability fix

Kalshi market and candlestick requests now pass through the local LinesBook Node server instead of being requested directly from the browser. This avoids browser CORS failures, uses Kalshi's recommended production API host, adds timeouts and short-lived caching, and retains labeled demo data when Kalshi is temporarily unavailable. Run the app with `npm start`; opening `index.html` directly will not provide the Kalshi proxy.


## V1.7 Week-one personalization

Adds a local beta profile, sign-in-style onboarding, favorite teams and leagues, a personalized home dashboard, and saved watchlists. Profile data is stored only in the browser for prototype testing; production authentication and cloud sync remain future work.

## V2 Market Intelligence Engine

LinesBook V2 shifts the product from an odds dashboard toward a market-intelligence terminal.

### New product layer
- **Market Scanner** ranks live/demo markets by signal strength.
- **Signal scoring** combines move size, sportsbook breadth, freshness, and cross-market divergence.
- **Why Did It Move?** explains the evidence behind a signal instead of only showing the price.
- **Market Tape** gives recruiters/investors a compact view of the signals the engine is monitoring.
- The homepage and About positioning now emphasize market intelligence, price discovery, and research rather than wagering.

### Production sportsbook architecture
Public deployments should keep The Odds API key on the server:

```text
The Odds API → LinesBook Node API → normalization → signal engine → browser
```

The browser calls `/api/odds`; the server reads `ODDS_API_KEY` from the environment, applies a short cache, and returns normalized upstream data to the existing frontend. A browser-stored key remains available only as a private local-development fallback.

### Render deployment
1. Push this project to GitHub.
2. Create a new Web Service in Render using the repository.
3. Use `npm install` as the build command and `npm start` as the start command.
4. Add `ODDS_API_KEY` as a secret environment variable.
5. Optionally add `RESEND_API_KEY`, `FROM_EMAIL`, and `NOTIFY_EMAIL` for recruiter/waitlist/feedback email delivery.
6. Render can also use the included `render.yaml` blueprint.

The server exposes `/api/status` so deployment health and live-data configuration can be checked without exposing secrets.

### Recruiter / investor story
The recommended one-line description is:

> **LinesBook is a market-intelligence terminal for sports and prediction markets that aggregates prices, tracks movement, detects cross-market signals, and helps users understand why markets move.**

The product is intentionally educational and does not accept wagers.

## V2.1 Market Intelligence Engine

V2.1 reframes LinesBook around a single product thesis: **see what moved, understand why, and study what happened next.**

### Production data architecture

```text
The Odds API
     ↓
LinesBook Node API (/api/odds)
     ↓
20-second server cache + timeout handling
     ↓
Frontend normalization
     ↓
Market Scanner / signal engine
```

The sportsbook API key belongs in the hosting provider's environment variables as `ODDS_API_KEY`. Do not commit a real key to GitHub or place it in browser JavaScript.

### Render

The included `render.yaml` configures the Node service and `/api/status` health check. In Render, add `ODDS_API_KEY` under Environment Variables, then redeploy.

### Diagnostics

- `/api/status` confirms whether the server sees the environment variable without exposing its value.
- `/api/odds/health` verifies that the server can reach The Odds API and returns upstream/quota information when available.
- `/api/odds?sport=baseball_mlb&market=h2h` is the production sportsbook proxy.

The app logs the HTTP status and upstream detail when an odds request fails, instead of collapsing every problem into `Failed to fetch`.

### Local development

Copy `.env.example` to `.env`. The included key is intentionally fake and is only an example of placement. Replace it with a valid key for live data. For private localhost testing, the Settings dialog may store a browser key as a fallback if the server key is not configured; production deployments should use the server variable.

### Product improvements

- F4 Market Scanner
- Signal scoring (movement, book breadth, cross-market divergence, freshness)
- Why Did It Move? evidence panel
- Market Tape ranked by signal strength
- Server-side sportsbook proxy and caching
- Recruiter/investor-oriented product positioning
- Render health check and diagnostics
