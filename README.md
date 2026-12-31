# PostingExpress.ai

An AI social media marketing manager for small businesses in Asia. A business builds a Brand Brain from its website,
sets up Market Profiles, generates campaign drafts, approves them, and schedules or publishes them.

The code started as a copy of SEOExpress.ai. Its login, teams, billing, crawler and posting code are reused. Its SEO
features are still in the code and are being hidden, not deleted.

## Documents

- `docs/PRODUCT_REQUIREMENTS.md`: what we build, and for whom
- `docs/TECHNICAL_ARCHITECTURE.md`: how it is built, and the decisions made so far
- `docs/LOCALIZATION_SPEC.md`: how content is adapted to each market
- `docs/ROADMAP.md`: the milestones
- `docs/CURSOR_MASTER_PROMPT.md`: the brief this project started from
- `.cursor/rules/`: rules every agent follows

## Running it

Needs Node 26 (the version used by CI).

```
npm install
copy .env.example .env    (then fill it in)
npm run dev
```

| Command | What it does |
|---|---|
| `npm run typecheck` | Checks the types |
| `npm test` | The offline tests. No keys, no database, no AI cost |
| `npm run db:status` | Lists which database migrations are applied |
| `npm run db:migrate` | Applies the waiting migrations to the database in `.env` |

The `test:*-sql` scripts connect to the database in `.env`, so they are not part of `npm test` or CI.

## Important

Do not promise a social network integration before its current API access, permissions, review requirements, formats,
limits and price have been checked in the official documentation.
