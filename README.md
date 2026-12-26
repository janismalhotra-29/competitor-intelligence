# AI Competitor Intelligence Platform

[![CI Pipeline](https://github.com/janismalhotra-29/competitor-intelligence/actions/workflows/ci.yml/badge.svg)](https://github.com/janismalhotra-29/competitor-intelligence/actions)
![Node Version](https://img.shields.io/badge/node-v22%2B-blue)
![NestJS](https://img.shields.io/badge/backend-NestJS%2012-red)
![Next.js](https://img.shields.io/badge/frontend-Next.js%2016-black)
![Prisma](https://img.shields.io/badge/orm-Prisma%205.14-green)
![Playwright](https://img.shields.io/badge/screenshots-Playwright-orange)

A full-stack app that watches competitors' public web pages. It checks each page nightly, saves the text and a screenshot, pinpoints what changed, summarises the change with AI, and reports it through a dashboard, Slack/Discord alerts and a weekly digest.

![Overview: a 3D chart of weekly changes, a price trend graph and the most active competitors](docs/overview.png)

<details>
<summary>Compare two competitors, and every price in 3D</summary>

![Head to head comparison beside 3D price towers](docs/compare.png)

</details>

<details>
<summary>See what changed on a page</summary>

![The old page, the new page and their differences as layers in 3D](docs/what-changed.png)

</details>

*Pictures show the built-in demo, which uses invented companies.*

---

## 🌟 Key Capabilities & Features

### 1. 🤖 Page Collection
- Nightly page collection (`fetch` + cheerio) and 1280×720 screenshots (Playwright headless Chromium).
- SSRF (Server-Side Request Forgery) protection with private subnet and cloud metadata blocking (`validatePublicUrl`).
- `robots.txt` compliance checking and per-domain rate limiting.

### 2. 🔍 Pixel-Level Visual Diffing & Heatmap Engine (`pixelmatch`)
- Computes exact pixel alteration metrics and diff percentage between snapshots.
- Generates high-contrast visual difference heatmaps.
- Interactive **Before vs After Split-Curtain Slider** and side-by-side visual inspector.

### 3. 🧠 AI-Powered Change Analysis & Business Insights
- OpenAI `gpt-6-luna` (change it with `OPENAI_MODEL`) with structured outputs validated by Zod.
- Only the changed text and a little surrounding context is sent, not the whole page.
- Classifies change significance (None, Low, Medium, High) with a plain-English summary.
- Without an API key, a clearly labelled mock summary is used instead.

### 4. ⚡ AI Competitive Battlecard & Benchmarking Engine
- **Cross-Competitor Capability Matrix**: Side-by-side comparison table evaluating feature availability across all tracked competitors.
- **Velocity Leader**: Identifies which competitor's site changes most often.
- **Lowest Entry Price**: Cheapest published plan, kept separate per currency.
- **Summary**: Built only from recorded changes, prices and features.
- **1-Click Export**: Generates complete executive battlecard report (`.md` format) for leadership presentations.

### 5. 💰 Automated Pricing Intelligence Extractor
- Discovers and parses pricing tiers (Plan name, billing period, rates, and feature breakdown).
- Cross-competitor comparison matrix table.
- Price history: a record is saved whenever a plan or price changes, which feeds the trend graph.
- Markdown Executive Intelligence Report export (`.md` download).

### 6. 🖥️ Dashboard
- **Overview**: a 3D chart of changes per week that you can turn and click, a price trend graph, the most active competitors, and the latest change with a before/after slider.
- **A page per competitor**: screenshot, plans and prices, activity and full change history.
- **Check now** and **Check all**, which say what was found or why a check failed.
- **Compare**: two competitors head to head, every price as 3D towers, and a full table.
- **3D layers**: the old page, the new page and the differences, lifted apart.
- Every 3D view has a flat or table version, and motion is reduced for people who ask for that.
- **Changes** and **Digest** pages, each with its own link.
- Light and dark themes, keyboard access throughout, and layouts for phones.
- `Ctrl K` / `⌘K` opens search and commands.

### 7. 🔔 Interactive Integrations & Webhook Manager (Slack & Discord)
- **Direct Webhook Configuration**: UI dialog (`⌘I`) to configure Slack Incoming Webhooks and Discord Webhook URLs without touching `.env`.
- **Customizable Alert Sensitivity**: Filter alerts by minimum severity (`HIGH`, `MEDIUM`, `LOW`).
- **1-Click Connection Test**: Instant test alert dispatcher with live status reporting to verify channel delivery.

### 8. 📑 Automated Weekly Executive Digest Generator
- **Multi-Window Aggregation**: Compiles 7-day, 14-day, or 30-day competitor changes, AI significance ratings, and pricing tiers into one executive briefing.
- **Automated Weekly Cron**: Scheduled background digest job (Mondays at 08:00 server time) that dispatches summaries to enabled Slack/Discord channels.
- **1-Click Dispatch & Export**: Send the digest on-demand to Slack/Discord or download a formatted `.md` report.

---

## 🏗️ Architecture & Tech Stack

```mermaid
graph TD
    A["Frontend (Next.js 16 + Xenon Kit)"] -->|REST API / HTTP| B["Backend (NestJS API Engine)"]
    B --> C["Page Crawler (fetch + cheerio) and Screenshots (Playwright)"]
    B --> D["Visual Diff Engine (pixelmatch + pngjs)"]
    B --> E["AI Change Analysis (OpenAI / Grounded Fallback)"]
    B --> F["Scheduler & Automation (@nestjs/schedule)"]
    B --> G["Database Layer (Prisma ORM + SQLite)"]
    C -->|Store Screenshots| H["Local File Storage (/uploads)"]
```

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, `@xenon-kit/web`, `@phosphor-icons/react`, `three` (3D) |
| **Backend** | NestJS 12, TypeScript, Express, `@nestjs/schedule` |
| **Database & ORM** | SQLite, Prisma ORM v5.14 |
| **Crawling & Images**| Playwright (Headless Chromium), `cheerio`, `pixelmatch`, `pngjs` |
| **AI / Intelligence** | OpenAI API (Zod structured output format), Grounded NLP fallback |
| **Testing** | Vitest v4 unit tests, ESLint, oxlint |
| **DevOps** | Docker, Docker Compose, GitHub Actions CI |

---

## 🐳 Quickstart with Docker (Recommended)

Run the entire platform (Frontend, Backend, Database, and Headless Browser) with a single command:

```bash
# 1. Clone repository
git clone https://github.com/janismalhotra-29/competitor-intelligence.git
cd competitor-intelligence

# 2. Start services in Docker
docker compose up --build
```

* **Frontend Dashboard:** [http://localhost:3000](http://localhost:3000)
* **Backend API:** [http://localhost:3001](http://localhost:3001)
* **Health Check:** [http://localhost:3001/health](http://localhost:3001/health)

---

## 💻 Local Development Setup

### Prerequisites
* Node.js `>= 22`
* npm `>= 10.0.0`

### 1. Backend Setup
```bash
cd backend
npm install
npx prisma generate
npx prisma db push
npm run start:dev
```
Backend runs on **`http://localhost:3001`**.

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Frontend runs on **`http://localhost:3000`**.

---

## 🌐 Live Demo Mode

The dashboard can be built as a demo with sample data. It needs no backend, database or API key, and visitors cannot change anything for others.

To host it free on Vercel: import this repository, set **Root Directory** to `frontend`, add the environment variable `NEXT_PUBLIC_DEMO` = `1`, and deploy.

To try it locally, put `NEXT_PUBLIC_DEMO=1` in `frontend/.env.local` and run `npm run dev`.

---

## 🧪 Testing & Quality Verification

CI runs the backend tests and lint, the frontend lint, and both builds on every pull request.

- **Backend Unit Tests:**
  ```bash
  cd backend && npm test
  ```
- **Frontend Type Check:**
  ```bash
  cd frontend && npx tsc --noEmit
  ```
- **Frontend Linter:**
  ```bash
  cd frontend && npm run lint
  ```
- **Production Build:**
  ```bash
  cd frontend && npm run build
  ```

---

## 📁 Repository Structure

```text
├── backend/
│   ├── src/
│   │   ├── alerts/           # In-app notifications & webhook dispatchers
│   │   ├── automation/       # Scheduled recurring cron jobs
│   │   ├── battlecard/       # AI Competitive Battlecard & Benchmarking Engine
│   │   ├── change-detection/ # Heuristic & text diff algorithms
│   │   ├── common/           # SSRF validator, text diff
│   │   ├── competitors/      # Domain registration & CRUD controllers
│   │   ├── crawler/          # fetch + cheerio page collector
│   │   ├── digest/           # Weekly digest and webhook delivery
│   │   ├── pricing/          # Pricing plan extraction & markdown report generator
│   │   ├── screenshots/      # Pixelmatch image diff engine & storage controller
│   │   └── main.ts           # NestJS bootstrap with CORS
│   └── prisma/               # SQLite database schema
├── frontend/
│   ├── src/
│   │   ├── app/              # Next.js App Router (page.tsx, layout.tsx)
│   │   ├── components/
│   │   │   ├── alerts/       # Alerts menu and Slack/Discord settings
│   │   │   ├── changes/      # Change history and the before/after dialog
│   │   │   ├── competitor/   # One competitor's own page
│   │   │   ├── compare/      # Plans and features side by side
│   │   │   ├── digest/       # Weekly digest
│   │   │   ├── overview/     # Latest change, competitor cards and activity map
│   │   │   ├── shell/        # Top bar and command menu
│   │   │   └── ui/           # Dialog, slider and other shared pieces
│   │   ├── hooks/            # Data and page state (one hook per feature)
│   │   └── lib/              # API client wrapper
└── README.md
```

---

## ⚠️ Known Limitations

- **No login yet.** Run it locally or on a private network; do not expose the API publicly.
- Page text comes from the server's HTML, so sites that render entirely in the browser may yield little text. Screenshots are unaffected.
- SQLite and local screenshot storage suit a single server. See `DEPLOYMENT.md` for the scaling path.

---

## 📄 License
UNLICENSED — Private Academic / Enterprise Project.
