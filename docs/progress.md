# Progress log

## 2026-12-03 — Phase 0 (Setup)

### Built
- Git repository and private GitHub repo; npm workspaces monorepo (`services/api`, `services/mocks`).
- **API skeleton** (NestJS 12): environment check at start-up, `/health` (database + mocks)
  and `/health/live`, request IDs, per-request latency logging.
- **Database** (PostgreSQL 17, Prisma 7): users, devices, KYC checks, onboarding sessions and
  events (evaluation metrics), wallets, double-entry ledger (accounts, journals, entries),
  idempotency keys, QR tokens, audit log.
- **Database-enforced rules**: balanced journals, append-only ledger and audit log, no
  overdraft, balance kept in step by trigger, reconciliation view, no wallet activation before
  KYC, one wallet per Ghana Card, one active device per user, Ghana Card and phone formats.
- **Product config** (`config/product.yaml`): tier limits, fees, tax engine with e-levy off,
  PIN/onboarding/QR settings; checked at start-up.
- **Money helpers** in integer pesewas; **fee and tax engine**.
- **Seed** with four fake verified users and opening balances (safe to re-run).
- **Mock service**: NIA IVSP face match (fake register with test scenarios), MNO SIM-swap
  check, SMS gateway with dev outbox, AML screening, GhIPSS MMI / GIP / GhQR (idempotent by
  `externalRef`), card issuer (virtual card skeleton), billers; configurable latency and
  failure injection.
- **Docker Compose** (Postgres + mocks + API) and **GitHub Actions CI** (typecheck, unit
  tests, migrations, seed, integration tests, build, `docker compose up` health check).

### Tests
- API: 51 unit tests, 31 integration tests (against a real PostgreSQL).
- Mocks: 18 tests.
- Run locally against a temporary PostgreSQL 17; Docker itself not yet installed on the
  development PC, so `docker compose up` is verified in CI.

### Next (Phase 1 — Onboarding)
- Install Flutter SDK + Android Studio; create `apps/mobile`.
- API: phone + OTP, Ghana Card entry, liveness result intake, mock NIA match with pass /
  review / fail thresholds, AML screening, PIN (argon2), device binding, JWT access + refresh,
  consent, wallet activation; onboarding events logged at each step.
- App: onboarding screens with ML Kit face detection for liveness.

### Open decisions
- Liveness: active (blink / turn head) vs passive check, or both. ML Kit gives face landmarks
  and eye-open probability, which supports an active check on-device.
- For testing on a physical phone, the API must be reachable on the local network (Compose
  binds ports to 127.0.0.1 today). Decide in Phase 1: LAN binding or a tunnel.
- Final fee schedule (all fees are 0 for now).
- The GitHub repo was made **public** on 2026-12-03 because Actions minutes were blocked by a
  billing issue on the private repo. The owner plans to upgrade the GitHub plan; the repo can
  be made private again then. Until then, never commit real personal data or secrets.
