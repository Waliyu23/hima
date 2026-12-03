# Hima

Research prototype of a secure, interoperable e-wallet for Ghana with remote onboarding
(Design Science study, stage 2). **Not a live financial service: it never moves real money.**
Every outside system (NIA, GhIPSS, card issuer, mobile networks, billers) is simulated by
`services/mocks`, using fake test data only.

- Project brief and rules: [CLAUDE.md](CLAUDE.md)
- Feature specification: [docs/feature-spec.pdf](docs/feature-spec.pdf)
- How it is built and why: [docs/architecture.md](docs/architecture.md)
- What is done and what is next: [docs/progress.md](docs/progress.md)

## Layout

```
apps/
  mobile/      Flutter app (from Phase 1)
  admin/       React admin dashboard (Phase 7)
services/
  api/         NestJS backend: wallet, ledger, auth, KYC, QR, payments
  mocks/       Simulated NIA, GhIPSS (MMI, GIP, GhQR), card issuer, SMS, AML, billers
docs/          Spec, architecture notes, progress log
docker-compose.yml
```

## Run it

You need **Node.js 22.12+** and **Docker Desktop**.

```bash
cp .env.example .env            # then change POSTGRES_PASSWORD (and DATABASE_URL to match)
docker compose up --build       # PostgreSQL + mocks + API
docker compose exec api npm run db:seed   # add the fake test users
```

- API health: http://localhost:3000/health → `{"status":"ok", "checks": {"database":"up","mocks":"up"}}`
- Mocks health: http://localhost:4000/health
- See "sent" SMS/OTP messages: http://localhost:4000/sms/outbox

## Develop without rebuilding containers

```bash
npm install
docker compose up -d db mocks   # just the database and mocks
npm run db:migrate              # apply migrations to the local database
npm run db:seed
npm run dev:api                 # API with auto-reload on http://localhost:3000
```

## Tests

```bash
npm run typecheck   # TypeScript checks for every service
npm test            # unit tests (no database needed)
npm run test:int    # integration tests (needs PostgreSQL with migrations applied)
```

CI (GitHub Actions) runs all of these on every push, then builds the Docker images and checks
that `docker compose up` starts a healthy stack.

## Test data

All people, Ghana Card numbers (`GHA-99…`) and phone numbers (`+233 20 000 0xxx`) are fake.

| Name | Phone | Ghana Card | Tier | Balance |
|---|---|---|---|---|
| Ama Owusu | +233200000001 | GHA-990000001-1 | 1 | GH¢ 1,500 |
| Kofi Asante | +233200000002 | GHA-990000002-2 | 1 | GH¢ 800 |
| Akosua Mensah | +233200000003 | GHA-990000003-3 | 1 | GH¢ 250 |
| Yaw Boateng | +233200000004 | GHA-990000004-4 | 2 | GH¢ 3,200 |

More fake people for onboarding tests (happy path, borderline match, impostor, under-18, PEP
hit, non-citizen) are in [services/mocks/src/data/nia-registry.ts](services/mocks/src/data/nia-registry.ts).
