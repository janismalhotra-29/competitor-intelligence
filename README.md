# Competitor Intelligence

[![Open the live demo](https://img.shields.io/badge/Open_the_live_demo-B0114C?style=for-the-badge)](https://janismalhotra-29.github.io/competitor-intelligence/)
[![CI](https://github.com/janismalhotra-29/competitor-intelligence/actions/workflows/ci.yml/badge.svg)](https://github.com/janismalhotra-29/competitor-intelligence/actions/workflows/ci.yml)

**Know when a competitor changes its price, before your customers do.** This app opens competitors' public web pages every night, shows exactly what changed, and explains what it means for you.

[![The app opens the website of every competitor, shows the old and the new price of each, puts them beside your own, and sends a message](docs/story.gif)](https://janismalhotra-29.github.io/competitor-intelligence/#story)

*A 20-second story from the [live demo](https://janismalhotra-29.github.io/competitor-intelligence/). It runs in your browser with invented companies, so you can click everything.*

## What it does

| | |
| :--- | :--- |
| **Finds changes** | Reads each page every night and compares it with the last version: words, prices and pixels |
| **Explains them** | Says in simple words what changed and how big it is, using OpenAI |
| **Compares prices** | Shows who is cheaper than you, and how every price moved over 12 weeks |
| **Goes back in time** | Keeps every version of a page, with the prices of that day |
| **Tells your team** | Sends alerts to Slack or Discord, and a report every Monday |

<details>
<summary>Everything else it can do</summary>

- **Watch words**: choose a word such as "free trial", and get an alert when it appears on a page or disappears from it.
- **Your own company**: enter your price and features once, and see what others offer that you don't.
- **Search**: find old changes by word, competitor or size, and save them as a file for Excel.
- **3D views, each with a flat or list version**: prices as towers, websites with their older versions behind them, and a wheel of everything that is new.
- **Light and dark**, on a laptop or a phone.

</details>

## Pictures

| Prices around your own | One company, with its older websites |
| :--- | :--- |
| ![The home page: a 3D model of prices around your own, and a list of all competitors](docs/overview.png) | ![The page of one company: its website in 3D with older versions behind it, and a tower for every price](docs/company.png) |
| **Opening screen** | **A change in three layers** |
| ![A wheel of cards around a light, with one card in front, and what it means in plain words beside it](docs/opening.png) | ![The old page, the new page and their differences](docs/what-changed.png) |

## How it works

```mermaid
flowchart LR
    A[Nightly check] --> B[Read the page]
    B --> C[Compare with the last version]
    C --> D[Summarise and rate]
    D --> E[Dashboard]
    D --> F[Slack and Discord]
    B --> G[Screenshot and prices]
    G --> E
```

The interesting problems, and how they are solved:

- **Pages that need a browser.** Plain HTML is read first because it is fast. If it holds almost no text, the page is opened in Chromium and read after its scripts have run.
- **False alarms.** Dates, times and "5 minutes ago" are ignored, so they don't count as changes.
- **Safety.** The server opens addresses that people type in, so every address, redirect and request is checked, and the private network is off limits.
- **Good manners.** It follows `robots.txt` and waits between requests to the same site.
- **Trust.** AI only sees the text that changed, and is never asked to fill gaps. A missing price is shown as "Not found".

[How it works](docs/how-it-works.md) explains each part and why it was built that way.

## Built with

| Part | Tools |
| :--- | :--- |
| Backend | NestJS, Prisma, SQLite, Playwright, OpenAI |
| Frontend | Next.js, React, Three.js, Tailwind CSS |
| Quality | TypeScript, Vitest, Playwright, GitHub Actions, Docker |

## Run it yourself

To look around, the [live demo](https://janismalhotra-29.github.io/competitor-intelligence/) is enough. To watch real websites, you need Docker:

```bash
git clone https://github.com/janismalhotra-29/competitor-intelligence.git
cd competitor-intelligence
docker compose up --build
```

Open http://localhost:3000 and add a competitor's pricing page.

It works without an OpenAI key too. You then see how much changed and the exact words, but no written summary.

<details>
<summary>Run it without Docker</summary>

You need Node.js 22 or newer.

```bash
# First terminal
cd backend
npm ci
cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
npx prisma generate
npx prisma db push
npx playwright install chromium
npm run start:dev         # http://localhost:3001

# Second terminal
cd frontend
npm ci
npm run dev               # http://localhost:3000
```

</details>

<details>
<summary>Run only the demo, without a backend</summary>

Put `NEXT_PUBLIC_DEMO=1` in `frontend/.env.local` and run `npm run dev` in `frontend`.

GitHub puts it online by itself after every change on `main` that passes the tests. To host it with Vercel instead, import this repository, set the root directory to `frontend`, and add `NEXT_PUBLIC_DEMO` with the value `1`.

</details>

## Tests

| What | Command |
| :--- | :--- |
| Backend rules and services | `cd backend && npm test` |
| Reading pages in a real browser | `cd backend && npm run test:browser` |
| Frontend calculations and components | `cd frontend && npm test` |
| The whole dashboard, clicked through in a browser | `cd frontend && npm run test:e2e` (build the demo first) |

All of them run on every pull request.

## Limits

- **There is no sign-in.** It is made for one team on its own computer or private network, so don't put the backend on the public internet. The demo is safe to publish.
- **It runs on one server.** SQLite and local screenshots keep the setup simple. [Deployment](docs/deployment.md) covers what to change for more.
- **Some sites block automated visits.** The app then says that the check failed.
- **`cheerio` has open security notices** without a fixed release (December 2026). They let a hostile page slow down its own check. Pages are limited to 5 MB.

## Licence

Not open source. Please ask before reusing the code.
