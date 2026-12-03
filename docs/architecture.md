# Hima architecture notes

Plain-language notes on how the prototype is built and why. Updated as each phase lands.

## The parts

```
 Flutter app ──HTTPS──►  API (NestJS)  ──SQL──►  PostgreSQL
 (Phase 1+)               services/api             ledger, users, KYC...
                               │
                               └──HTTP──►  Mock outside systems (services/mocks)
                                           NIA IVSP · GhIPSS MMI / GIP / GhQR
                                           card issuer · SMS · MNO SIM-swap · AML · billers
```

**Why the mocks are a separate service.** The API talks to "NIA" and "GhIPSS" over the
network, exactly as a real wallet would talk to the real systems. This keeps the architecture
diagram honest for the papers, lets us measure realistic latency, and means a real
integration later replaces one service without touching the wallet code. Each mock adds a
configurable delay (`MOCK_LATENCY_MS`, `MOCK_LATENCY_JITTER_MS`) and failure rate
(`MOCK_FAILURE_RATE`), and single requests can force an outage (`x-mock-fail: true`) or a
delay (`x-mock-latency-ms`). This is what the load and resilience tests in Phase 8 use.

## Money

- Amounts are **whole pesewas** (GH¢1 = 100 pesewas), stored in `BIGINT` columns and handled
  as JavaScript `bigint`. Floating-point numbers are never used for money, because they cannot
  represent values like 0.10 exactly.
- `services/api/src/common/money.ts` converts typed amounts ("12.50") into pesewas, refusing
  anything with more than two decimal places instead of rounding silently.

## The double-entry ledger

Every movement of money is a **journal** with two or more **entries**. Each entry is a debit
or a credit to one **ledger account**. In every journal, total debits = total credits, so money
is never created or destroyed by accident.

| Account | Normal side | Meaning |
|---|---|---|
| User wallet | Credit | Money Hima owes the user |
| Trust float | Debit | Money in the operator's trust account at a bank, backing all e-money |
| MMI / GIP / GhQR settlement | Debit | Money in transit with a GhIPSS rail |
| Fee income, tax payable, biller payable | Credit | Owed to the operator, the state, billers |

Example: Ama sends Kofi GH¢25 → one journal: debit Ama's wallet 2,500, credit Kofi's wallet 2,500.

**The database enforces the rules itself** (migration `20261203000100_integrity_rules`), so a
bug in application code cannot break them:

| Rule | How PostgreSQL enforces it |
|---|---|
| Every journal balances | A constraint trigger checks debits = credits when the transaction commits; otherwise everything rolls back |
| Ledger is append-only | Triggers block `UPDATE`, `DELETE` and `TRUNCATE` on entries and journals. Mistakes are fixed with a new reversing journal |
| Balances stay in step | A trigger updates the account's cached balance in the same transaction as each entry |
| No overdraft | `CHECK` stops user wallets going below zero |
| Balances can be audited | The `ledger_reconciliation` view recomputes every balance from the entries; the difference must always be 0 |

Application code checks the same rules first (`src/ledger/journal-rules.ts`) to give clear
error messages; the database is the safety net.

## Identity first

There is no unverified tier (Bank of Ghana 2026 rules). In the database:

- a user cannot be `ACTIVE` without a KYC tier and verification time;
- a wallet cannot become `ACTIVE` unless its owner is verified (trigger);
- one Ghana Card can open only one wallet (unique constraint);
- one active device per user (partial unique index), so a new phone means revoking the old one.

Each identity check (OTP, SIM swap, liveness, NIA face match, AML, duplicate ID) is stored as a
`kyc_checks` row with its score and result. Retries are new rows, never edits.

## Settings come from config, not code

`services/api/config/product.yaml` holds tier limits, fees, the tax engine, PIN rules and
onboarding thresholds (face-match pass/review scores, attempts). The API checks the file at
start-up and refuses to run if a value is missing or wrong. The e-levy rule is present but
switched off at 0% (repealed 2 April 2025), so a future levy is a config change.

## Data for the evaluation (stage 3)

Collected from day one:

- **Onboarding funnel**: `onboarding_sessions` + `onboarding_events` record each step with a
  timestamp, status, attempt number and duration → completion rate, drop-off by step, median
  time to verified wallet.
- **Biometric accuracy**: every face-match and liveness result is a `kyc_checks` row with its
  score → FAR/FRR at any threshold. The mock NIA can be told to act as an impostor
  (`x-mock-face-scenario: NO_MATCH`) for controlled experiments.
- **Latency**: every API request is logged with a request ID and duration in ms
  (`LOG_JSON=true` for machine-readable lines).
- **Audit trail**: `audit_log` is append-only.

## Technology versions (December 2026)

| Part | Version | Note |
|---|---|---|
| Node.js | 24 LTS in Docker/CI; 22.12+ works | |
| NestJS | 12 | Ships as ES modules; Jest runs with `--experimental-vm-modules` for that reason |
| Prisma | 7.10 | The 8.0 release candidate is skipped until it is stable |
| TypeScript | 6.0 | 7.0 is not yet supported by the test tooling |
| PostgreSQL | 17 | |
