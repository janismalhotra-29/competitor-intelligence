# AI Coding Agents Instructions

This document contains explicit instructions for AI coding agents working on the AI Competitor Intelligence project. Agents must read and adhere to these guidelines before suggesting or implementing changes.

## Project Purpose
The system monitors competitor websites, stores snapshots, detects changes, and uses AI/LLM analysis to interpret and present meaningful insights on a dashboard.

## Current Tech Stack
- **Frontend:** Next.js + TypeScript
- **Backend:** NestJS + TypeScript, Prisma + SQLite
- **Crawling:** `fetch` + cheerio for page text, Playwright for screenshots and for pages that need JavaScript
- **AI:** OpenAI, model set by `OPENAI_MODEL`, and without a key only the size of a change is reported

*(Note: Competitors, crawling, snapshots, change detection, AI analysis, alerts, webhooks, pricing, screenshots, battlecard, digest, watch words and the user's own company are all built. Read `backend/src/` before adding anything new.)*

## Things to know
- `docs/how-it-works.md` explains each part and why it was built that way. Keep it current.
- Open pages only through `BrowserService.withPage()`, which keeps them away from the private network.
- Every scan writes a `Change` row, including "no change" ones. Filter by `hasChanges: true` whenever changes are counted or shown.
- Never show data that was not observed on a competitor's page. The one exception is `own-company`, which the user types in and which is always marked as "you".
- `frontend/src/lib/demo/` answers the same requests as the backend, for the public demo. Update it when an API response changes.
- Each competitor keeps one color everywhere, from `competitorColors()`. They are all shades of raspberry, from wine to nearly white, so names must always stand beside them. Navy (`--you`) is for the user's own company (and for added text in a comparison).
- Someone who has never seen the app must understand it: say what happened in a plain sentence first (`lib/plainChange.ts`), then show a chart. Every chart says how to read it.
- The home page has one big thing: the 3D model (`components/insights/riseScene.ts`, its numbers come from `lib/rise.ts`). Other charts belong to Changes and Compare.
- 3D models share their light and floor from `components/three/studio.ts`. A company page has `components/competitor/siteScene.ts`, with its versions from `lib/siteVersions.ts`.
- The story (`components/story/`) shows what every competitor changed last. `lib/story.ts` picks the changes and writes the sentences; without any website picture there is no story. It starts by itself in the demo, and once per browser elsewhere (`lib/greeting.ts`). `storyScene.ts` draws every moment from the time alone, so keep it free of state that builds up.
- Text is bold enough, large and high in contrast. Never print sentences on 3D cards, where they turn blurry, and never put words on top of moving things. The `.tone` class keeps a part dark in the light theme (opening screen, top bar). Colors are the variables in `styles/tokens.css`.
- 3D scenes live in `frontend/src/components/insights/barScene.ts`. Always give them a flat or text alternative.
- Styles: one file per part of the app in `frontend/src/styles/`, with its phone rules at the end of the same file. A rule for small screens only works when it comes after the plain rule.
- The frontend talks to the backend only through the typed functions in `lib/api.ts`, and components get their data from `hooks/`.
- Services in the backend decide and save. Turning data into text (reports, Slack and Discord messages) or numbers (prices, image differences) belongs in plain functions beside them, which are easy to test.
- Before a pull request: `npm run lint`, `npm run typecheck` and `npm test` in `backend`, and `npm run lint` and `npm test` in `frontend`. No `any` outside of tests.
- Webhook URLs are secrets. Return `getPublicConfig()` from the API, never `getConfig()`.

## Architecture & Principles
- **Build one feature at a time and keep each feature independently understandable and maintainable.**
- **Feature-wise / Fractal Decomposition:** Organize code by feature (e.g., competitors, crawler, dashboard) rather than by type (controllers, services) where possible.
- **DRY (Don't Repeat Yourself):** Abstract reusable logic.
- **SOLID Principles:** Follow object-oriented design principles, especially in the NestJS backend.
- **Separation of Concerns:** Keep frontend and backend responsibilities strictly separate. Do not put business logic directly inside UI components.
- **Dependencies:** Prefer official CLI tools and existing stable libraries. Avoid adding unnecessary dependencies.
- **Consistency:** Follow clean naming conventions. Write maintainable and readable code.

## Workflow Rules
- **Git Branches:** Always use Git branches for new features or documentation (e.g., `feature/...`, `docs/...`).
- **Commits:** Keep commits focused and meaningful. Do not modify unrelated code.
- **Pull Requests:** Use Pull Requests for introducing changes into the main branch.
- **Exploration:** Ask or inspect the existing architecture before introducing a completely new pattern.
- **Scope Discipline:** Never implement future phases unless explicitly requested by the user.
