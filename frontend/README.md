# Frontend

Next.js dashboard for the AI Competitor Intelligence Platform. See the [main README](../README.md) for the overview.

```bash
npm ci
npm run dev               # http://localhost:3000
```

The backend address comes from `NEXT_PUBLIC_API_URL` (default `http://127.0.0.1:3001`).

| Command | Purpose |
| :--- | :--- |
| `npm test` | Unit and component tests |
| `npm run test:e2e` | Browser tests of the demo. Build it first with `NEXT_PUBLIC_DEMO=1` |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Type check |
| `npm run build` | Production build |
