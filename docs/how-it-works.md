# How it works

What happens between "check this page" and "the Team plan went up by $3", and why each part was built this way.

## 1. Reading a page

`backend/src/crawler/`, `backend/src/browser/`

The address is checked first (see part 5), then `robots.txt`. After that the HTML is fetched and turned into text with one line per heading, paragraph or list item.

Many modern sites send an almost empty page and build it with JavaScript. If the HTML has scripts but fewer than 200 characters of text, the page is opened in Chromium and read after its scripts have run.

**Why not always use a browser?** It takes seconds and a lot of memory. A plain request takes a fraction of that and is enough for most sites.

**Why does the check fail when the browser can't open the page?** Saving the near-empty page would look as if everything on it had been deleted.

## 2. Finding what changed

`backend/src/change-detection/`, `backend/src/common/text-diff.ts`

The new text is compared with the last successful version. Dates, clock times, "5 minutes ago" and long random codes are ignored first, because they change on every visit and mean nothing.

Screenshots are compared pixel by pixel, which catches changes that text can't show, such as a new banner.

**Why one line per block?** If the whole page were a single line, one changed price would mark the whole page as changed.

## 3. Explaining the change

`backend/src/ai-analysis/`

Only the changed lines and a little around them are sent to OpenAI. The answer must fit a fixed shape (checked with Zod): one summary and an impact of none, low, medium or high.

**Why not send the whole page?** It costs more, and the model starts describing things that didn't change.

**Why no AI for finding the change?** Comparing text is exact, free and always gives the same answer. AI is used only where judgement is needed.

### Watch words

`backend/src/watch-words/`

People can list words they care about, such as "free trial". When a check finds a change, the old and the new text are searched for each word. A word that is in only one of them raises a high impact alert.

**Why not leave this to the AI?** The AI rates how much a change matters in general. A word that matters to one team can be a small edit to everyone else, and this works without an OpenAI key.

**Why whole words only?** Otherwise "AI" would be found in "email".

## 4. Prices

`backend/src/pricing/`

Plans are read from the page text. The current plans are kept for comparing, and a price record is added only when something differs from the last one. That is what the trend graph draws.

Prices in different currencies are never drawn on one line or compared, because the exchange rate would look like a price change.

### Your own company

`backend/src/own-company/`, `frontend/src/lib/standing.ts`

Your name, price and features are typed in, not read from a page. They are kept apart from the competitors, so they never count in the digest or the number of changes.

## 5. Safety

`backend/src/common/url-validator.ts`, `backend/src/browser/browser.service.ts`

The server opens addresses that people type in. Without checks, someone could ask it to open `http://169.254.169.254` or a router on the private network and read the answer. This is called server-side request forgery (SSRF).

- Names are looked up, and private addresses are refused.
- Redirects are checked again before they are followed or shown.
- In the browser, everything the page tries to load is checked too.

Slack and Discord addresses are secrets, so the API only returns a masked version.

The CSV file of changes holds text from other people's pages. A cell that starts like a formula gets a `'` in front, so that Excel shows it instead of running it.

**What is left?** A name could point somewhere else between the check and the request. Closing that gap needs a proxy that all requests go through.

## 6. The dashboard

`frontend/src/`

One hook loads the data, and each page is a component that receives it. The 3D charts are plain Three.js, loaded only when one is on the page, and each has a flat or table version.

**Why does the demo have no server?** `frontend/src/lib/demo/` answers the same requests as the backend from sample data in the browser. It costs nothing to host, and one visitor can't change what another sees.

## Decisions

| Choice | Why | When it should change |
| :--- | :--- | :--- |
| SQLite | No server to run, and one process writes to it | With more than one backend: Prisma makes the move to PostgreSQL small |
| Screenshots on disk | Simple, and free | With more than one backend: use S3 or similar |
| Timer inside the backend | Nothing extra to run | With more than one backend: use a job queue, or every copy runs the check |
| No sign-in | One team on a private network | Before the backend is put on the internet |
