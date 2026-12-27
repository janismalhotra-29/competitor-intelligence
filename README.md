# Competitor Intelligence

[![CI](https://github.com/janismalhotra-29/competitor-intelligence/actions/workflows/ci.yml/badge.svg)](https://github.com/janismalhotra-29/competitor-intelligence/actions)

Companies change their prices and pages without telling anyone. This app watches competitors' public web pages every night, shows exactly what changed, and explains why it matters.

## See it in 20 seconds

![The app reads the website of every competitor, shows the old and the new price of each, puts them beside your own, and sends a message](docs/story.gif)

![Opening screen: a wheel of curved cards around a soft light, with one card in front, and what it means in plain words beside it](docs/opening.png)

![One opened card, with the numbers of that competitor beside it](docs/card.png)

![The home page: a 3D model of prices around your own, what happened this week, before and after, and all competitors](docs/overview.png)

![The page of one company: its website in 3D with older versions behind it, and a tower for every price](docs/company.png)

| Compare two competitors | See a change in layers |
| :--- | :--- |
| ![Head to head comparison beside 3D price towers](docs/compare.png) | ![The old page, the new page and their differences](docs/what-changed.png) |

*The pictures show the built-in demo, which uses invented companies.*

## What it does

- **Plays a 20-second 3D story by itself**: every competitor comes forward and shows what it changed, for someone who has never seen the app. A link that ends in `#story` starts with it.
- **Checks each page every night**, and saves its text, its prices and a screenshot.
- **Shows what changed**: the exact words, the exact pixels, and a before and after slider.
- **Explains the change** in simple words and says how big it is, using OpenAI.
- **Tracks prices over time** and compares plans and features between competitors.
- **Shows where you stand**: enter your own company and price once, and see who is cheaper and what others offer that you don't.
- **Watches words you choose**, such as "free trial". You get an alert when one appears on a page or disappears from it.
- **Finds old changes again** by word, competitor or size, and saves them as a file for Excel.
- **Shows prices rise and fall in 3D**: your company in the middle, the competitors as towers around it, and a pink ring at your price. Play the last 12 weeks, or click a tower.
- **Travels back in time**: every company has a 3D page with its website and all older versions behind it. Step back, and the prices of that day rise and fall beside it.
- **Opens with everything it found**: websites, prices and changes come out of a light and form a slow 3D wheel. Click a card to see its numbers.
- **Tells your team** through Slack or Discord, with a report every Monday.

It works without an OpenAI key too. You then see how much changed and the exact words, but no written summary.

## Try it

You need Docker.

```bash
git clone https://github.com/janismalhotra-29/competitor-intelligence.git
cd competitor-intelligence
docker compose up --build
```

Open http://localhost:3000 and add a competitor's pricing page.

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

To put it online with Vercel, import this repository, set the root directory to `frontend`, and add the environment variable `NEXT_PUBLIC_DEMO` with the value `1`.

</details>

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

The interesting problems were:

- **Pages that need a browser.** Plain HTML is read first because it is fast. If it holds almost no text, the page is opened in Chromium and read after its scripts have run.
- **False alarms.** Dates, times and "5 minutes ago" are ignored, so they don't count as changes.
- **Safety.** The server opens addresses that people type in, so every address, redirect and request is checked, and the private network is off limits.
- **Good manners.** It follows `robots.txt` and waits between requests to the same site.
- **Trust.** AI only sees the text that changed, and is never asked to fill gaps. A missing price is shown as "Not found".

[How it works](docs/how-it-works.md) explains each part and why it was built that way.

**Built with** NestJS, Prisma, SQLite, Playwright and OpenAI on the backend, and Next.js, React and Three.js on the frontend. Everything is TypeScript.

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
