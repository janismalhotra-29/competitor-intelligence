# Backend

NestJS API for the AI Competitor Intelligence Platform. See the [main README](../README.md) for the overview.

```bash
npm ci
cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
npx prisma generate
npx prisma db push
npx playwright install chromium
npm run start:dev         # http://localhost:3001
```

| Command | Purpose |
| :--- | :--- |
| `npm test` | Unit tests |
| `npm run test:browser` | Reading pages in a real browser |
| `npm run lint` | Lint with oxlint |
| `npm run build` | Compile to `dist/` |
