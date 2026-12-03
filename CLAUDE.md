# Hima — Ghana e-wallet prototype

## What this project is
Hima is a research prototype of a secure, interoperable e-wallet for Ghana with remote
onboarding. It is the build stage of a Design Science study in three stages:
1. Research and architecture
2. A working prototype (this repo)
3. Evaluation, then journal and conference papers

The full feature specification is in `docs/feature-spec.pdf` (18 sections). Read it
before planning any phase. Section 18 says what to build and what to leave as design only.

This is a prototype for research and demos, not a live financial service. It must never
move real money. Every outside system (NIA, GhIPSS, card issuer, mobile networks, billers)
is simulated by a mock service in this repo.

## Tech stack
| Part | Technology |
|---|---|
| Mobile app | Flutter (Android first, iOS later), Riverpod for state, go_router for navigation |
| Backend API | Node.js + NestJS + TypeScript |
| Database | PostgreSQL (Prisma ORM) |
| Admin dashboard | React + Vite + TypeScript |
| Mock services | NestJS modules or a separate `mocks/` service: NIA IVSP, GhIPSS MMI, GIP, GhQR switch, card issuer, SMS/OTP, billers |
| Face and liveness | Google ML Kit face detection on-device for liveness; the NIA face match is mocked on the backend |
| Local dev | Docker Compose (Postgres + backend + mocks) |

## Repository layout (target)
```
hima/
  apps/
    mobile/      Flutter app
    admin/       React admin dashboard
  services/
    api/         NestJS backend (wallet, ledger, auth, KYC, QR, payments)
    mocks/       Simulated NIA, GhIPSS (MMI, GIP, GhQR), card issuer, SMS, billers
  docs/          Spec, architecture notes, API docs, evaluation notes
  docker-compose.yml
```

## Core rules (do not break these)
- **Money is integers.** Store amounts in pesewas (GH¢1 = 100 pesewas) as integers. Never floats.
- **Double-entry ledger.** Every movement writes balanced debit and credit entries in one DB
  transaction. Balances are derived from the ledger or kept in step inside the same transaction.
- **Idempotency.** Every payment endpoint takes an idempotency key; a retried request never
  charges twice.
- **Identity first.** No wallet is active until liveness and the (mock) NIA face match pass.
  There is no unverified tier (Bank of Ghana 2026 rules).
- **Tiers and limits** come from config, not code: Tier 1 GH¢5,000 balance / GH¢2,000 daily;
  Tier 2 GH¢20,000 / GH¢5,000; Tier 3 GH¢100,000 / GH¢25,000 (proposed prototype values).
- **QR codes carry signed, revocable tokens**, never account or phone numbers. The payer sees
  only a masked display name ("Ama O***") before confirming.
- **Name confirmation** before every transfer.
- **Security:** PIN hashed with argon2; JWT access + refresh tokens; device binding; lock after
  3 wrong PINs; secrets only in `.env` (never committed).
- **No e-levy.** Ghana repealed the e-levy from 2 April 2025. Keep a configurable tax engine
  set to zero.
- **Test data only.** Seed realistic Ghanaian test users and fake Ghana Card numbers in the
  format `GHA-XXXXXXXXX-X`. Never use real personal data.

## Build phases
| Phase | Scope | Done when |
|---|---|---|
| 0 Setup | Monorepo, Docker Compose, NestJS skeleton, Prisma schema (users, wallets, ledger, KYC, devices, QR tokens), mock services skeleton, CI | `docker compose up` runs API + DB + mocks; tests pass |
| 1 Onboarding | Phone + OTP, Ghana Card entry, liveness (ML Kit), mock NIA match, AML screening mock, PIN, biometrics, device binding | A new user opens a verified wallet on an Android phone |
| 2 Core wallet | Ledger, balance, P2P with name confirmation, history, receipts | Two test phones send money to each other |
| 3 QR | Static and dynamic personal QR, merchant QR (GhQR-style payload), signed tokens | Users pay each other by scanning |
| 4 Top-up and withdrawal | Mock MoMo (MMI) and bank (GIP) in/out, agent cash-out codes | Fund and withdraw through the mocks |
| 5 Savings and bills | Savings pockets, round-up, scheduled saving, bill payments via mock billers | Save and pay bills |
| 6 Visa card | Virtual card through a card-issuing sandbox or mock, card controls | View and control a virtual card |
| 7 Admin | KYC review queue, transaction monitoring, reports | Operator dashboard works |
| 8 Evaluation | Security checks (OWASP MASVS), load tests, SUS survey screens, onboarding analytics | Data ready for the papers |

## How to work in this repo
- Work one phase at a time. Start each phase with a short plan, then build, then run tests.
- Write tests with each feature: backend unit + integration tests (Jest), Flutter widget tests.
- Keep `docs/progress.md` updated at the end of each session: what was built, what is next,
  open decisions.
- Commit in small steps with clear messages. Never commit `.env` or secrets.
- Explain decisions in plain language; the owner is a researcher, not a full-time developer.

## Owner context
The owner is a doctoral researcher. Evaluation results (onboarding success rate, time to
onboard, FAR/FRR, liveness spoofing resistance, SUS score, latency) feed stage 3 papers, so
log the metrics the evaluation needs from the start.
