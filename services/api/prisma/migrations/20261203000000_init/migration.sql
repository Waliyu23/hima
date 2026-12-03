-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "user_status" AS ENUM ('ONBOARDING', 'ACTIVE', 'LOCKED', 'FROZEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "gender" AS ENUM ('MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "device_status" AS ENUM ('ACTIVE', 'REVOKED');

-- CreateEnum
CREATE TYPE "kyc_check_type" AS ENUM ('PHONE_OTP', 'SIM_SWAP', 'GHANA_CARD_FORMAT', 'LIVENESS', 'NIA_FACE_MATCH', 'AML_SCREENING', 'DUPLICATE_IDENTITY');

-- CreateEnum
CREATE TYPE "kyc_check_result" AS ENUM ('PASS', 'FAIL', 'REVIEW', 'ERROR');

-- CreateEnum
CREATE TYPE "onboarding_outcome" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'FAILED', 'MANUAL_REVIEW', 'ABANDONED');

-- CreateEnum
CREATE TYPE "onboarding_step" AS ENUM ('PHONE_ENTRY', 'OTP_VERIFY', 'GHANA_CARD_ENTRY', 'LIVENESS', 'NIA_FACE_MATCH', 'DATA_CONFIRM', 'AML_SCREENING', 'PIN_SETUP', 'BIOMETRICS_SETUP', 'DEVICE_BINDING', 'CONSENT', 'WALLET_ACTIVATED');

-- CreateEnum
CREATE TYPE "onboarding_event_status" AS ENUM ('STARTED', 'SUCCEEDED', 'FAILED', 'RETRIED', 'ABANDONED');

-- CreateEnum
CREATE TYPE "wallet_status" AS ENUM ('PENDING_ACTIVATION', 'ACTIVE', 'FROZEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "ledger_account_type" AS ENUM ('USER_WALLET', 'SAVINGS_POCKET', 'TRUST_FLOAT', 'MMI_SETTLEMENT', 'GIP_SETTLEMENT', 'GHQR_SETTLEMENT', 'CARD_SETTLEMENT', 'BILLER_PAYABLE', 'FEE_INCOME', 'TAX_PAYABLE', 'SUSPENSE');

-- CreateEnum
CREATE TYPE "entry_side" AS ENUM ('DEBIT', 'CREDIT');

-- CreateEnum
CREATE TYPE "journal_type" AS ENUM ('P2P_TRANSFER', 'QR_PAYMENT', 'TOPUP_MMI', 'TOPUP_GIP', 'WITHDRAWAL_MMI', 'WITHDRAWAL_GIP', 'AGENT_CASH_OUT', 'BILL_PAYMENT', 'SAVINGS_TRANSFER', 'CARD_AUTHORISATION', 'FEE', 'TAX', 'REVERSAL', 'ADJUSTMENT', 'OPENING_BALANCE');

-- CreateEnum
CREATE TYPE "idempotency_status" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "qr_token_type" AS ENUM ('STATIC_PERSONAL', 'DYNAMIC_REQUEST', 'MERCHANT_STATIC', 'MERCHANT_DYNAMIC', 'PAY_BY_SHOWING');

-- CreateEnum
CREATE TYPE "qr_token_status" AS ENUM ('ACTIVE', 'USED', 'REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "actor_type" AS ENUM ('USER', 'ADMIN', 'SYSTEM');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "phone_number" TEXT NOT NULL,
    "ghana_card_number" TEXT,
    "legal_name" TEXT,
    "date_of_birth" DATE,
    "gender" "gender",
    "display_name" TEXT,
    "handle" TEXT,
    "status" "user_status" NOT NULL DEFAULT 'ONBOARDING',
    "kyc_tier" SMALLINT,
    "kyc_verified_at" TIMESTAMP(3),
    "pin_hash" TEXT,
    "pin_failed_attempts" SMALLINT NOT NULL DEFAULT 0,
    "pin_locked_at" TIMESTAMP(3),
    "consent_accepted_at" TIMESTAMP(3),
    "consent_version" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "devices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "device_id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "model" TEXT,
    "os_version" TEXT,
    "app_version" TEXT,
    "public_key" TEXT,
    "biometrics_enabled" BOOLEAN NOT NULL DEFAULT false,
    "status" "device_status" NOT NULL DEFAULT 'ACTIVE',
    "bound_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "revoked_reason" TEXT,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kyc_checks" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "kyc_check_type" NOT NULL,
    "result" "kyc_check_result" NOT NULL,
    "score" DOUBLE PRECISION,
    "provider" TEXT NOT NULL,
    "provider_ref" TEXT,
    "attempt" SMALLINT NOT NULL DEFAULT 1,
    "details" JSONB,
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kyc_checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onboarding_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "client_ref" TEXT NOT NULL,
    "platform" TEXT,
    "app_version" TEXT,
    "outcome" "onboarding_outcome" NOT NULL DEFAULT 'IN_PROGRESS',
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "onboarding_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onboarding_events" (
    "id" BIGSERIAL NOT NULL,
    "session_id" UUID NOT NULL,
    "step" "onboarding_step" NOT NULL,
    "status" "onboarding_event_status" NOT NULL,
    "attempt" SMALLINT NOT NULL DEFAULT 1,
    "duration_ms" INTEGER,
    "error_code" TEXT,
    "metadata" JSONB,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "onboarding_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "ledger_account_id" UUID NOT NULL,
    "status" "wallet_status" NOT NULL DEFAULT 'PENDING_ACTIVATION',
    "activated_at" TIMESTAMP(3),
    "frozen_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_accounts" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "type" "ledger_account_type" NOT NULL,
    "normal_side" "entry_side" NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'GHS',
    "balance_pesewas" BIGINT NOT NULL DEFAULT 0,
    "allow_negative" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ledger_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journals" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "type" "journal_type" NOT NULL,
    "description" TEXT,
    "currency" CHAR(3) NOT NULL DEFAULT 'GHS',
    "initiated_by" TEXT,
    "idempotency_key_id" UUID,
    "reverses_journal_id" UUID,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "journals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" BIGSERIAL NOT NULL,
    "journal_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "side" "entry_side" NOT NULL,
    "amount_pesewas" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'GHS',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL,
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "status" "idempotency_status" NOT NULL DEFAULT 'IN_PROGRESS',
    "response_status" INTEGER,
    "response_body" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qr_tokens" (
    "id" UUID NOT NULL,
    "token_id" TEXT NOT NULL,
    "wallet_id" UUID NOT NULL,
    "type" "qr_token_type" NOT NULL,
    "status" "qr_token_status" NOT NULL DEFAULT 'ACTIVE',
    "amount_pesewas" BIGINT,
    "currency" CHAR(3) NOT NULL DEFAULT 'GHS',
    "reference" TEXT,
    "single_use" BOOLEAN NOT NULL DEFAULT false,
    "expires_at" TIMESTAMP(3),
    "used_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qr_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" BIGSERIAL NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_type" "actor_type" NOT NULL,
    "actor_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "device_id" TEXT,
    "ip_address" TEXT,
    "request_id" TEXT,
    "metadata" JSONB,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_number_key" ON "users"("phone_number");

-- CreateIndex
CREATE UNIQUE INDEX "users_ghana_card_number_key" ON "users"("ghana_card_number");

-- CreateIndex
CREATE UNIQUE INDEX "users_handle_key" ON "users"("handle");

-- CreateIndex
CREATE INDEX "devices_user_id_idx" ON "devices"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "devices_user_id_device_id_key" ON "devices"("user_id", "device_id");

-- CreateIndex
CREATE INDEX "kyc_checks_user_id_type_idx" ON "kyc_checks"("user_id", "type");

-- CreateIndex
CREATE INDEX "kyc_checks_type_result_created_at_idx" ON "kyc_checks"("type", "result", "created_at");

-- CreateIndex
CREATE INDEX "onboarding_sessions_outcome_started_at_idx" ON "onboarding_sessions"("outcome", "started_at");

-- CreateIndex
CREATE INDEX "onboarding_events_session_id_occurred_at_idx" ON "onboarding_events"("session_id", "occurred_at");

-- CreateIndex
CREATE INDEX "onboarding_events_step_status_idx" ON "onboarding_events"("step", "status");

-- CreateIndex
CREATE UNIQUE INDEX "wallets_user_id_key" ON "wallets"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "wallets_ledger_account_id_key" ON "wallets"("ledger_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_accounts_code_key" ON "ledger_accounts"("code");

-- CreateIndex
CREATE INDEX "ledger_accounts_type_idx" ON "ledger_accounts"("type");

-- CreateIndex
CREATE UNIQUE INDEX "journals_reference_key" ON "journals"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "journals_idempotency_key_id_key" ON "journals"("idempotency_key_id");

-- CreateIndex
CREATE UNIQUE INDEX "journals_reverses_journal_id_key" ON "journals"("reverses_journal_id");

-- CreateIndex
CREATE INDEX "journals_type_created_at_idx" ON "journals"("type", "created_at");

-- CreateIndex
CREATE INDEX "ledger_entries_journal_id_idx" ON "ledger_entries"("journal_id");

-- CreateIndex
CREATE INDEX "ledger_entries_account_id_created_at_idx" ON "ledger_entries"("account_id", "created_at");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_scope_key_key" ON "idempotency_keys"("scope", "key");

-- CreateIndex
CREATE UNIQUE INDEX "qr_tokens_token_id_key" ON "qr_tokens"("token_id");

-- CreateIndex
CREATE INDEX "qr_tokens_wallet_id_status_idx" ON "qr_tokens"("wallet_id", "status");

-- CreateIndex
CREATE INDEX "audit_log_actor_type_actor_id_occurred_at_idx" ON "audit_log"("actor_type", "actor_id", "occurred_at");

-- CreateIndex
CREATE INDEX "audit_log_entity_type_entity_id_idx" ON "audit_log"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_log_action_occurred_at_idx" ON "audit_log"("action", "occurred_at");

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kyc_checks" ADD CONSTRAINT "kyc_checks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_sessions" ADD CONSTRAINT "onboarding_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_events" ADD CONSTRAINT "onboarding_events_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "onboarding_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_ledger_account_id_fkey" FOREIGN KEY ("ledger_account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journals" ADD CONSTRAINT "journals_idempotency_key_id_fkey" FOREIGN KEY ("idempotency_key_id") REFERENCES "idempotency_keys"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journals" ADD CONSTRAINT "journals_reverses_journal_id_fkey" FOREIGN KEY ("reverses_journal_id") REFERENCES "journals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_journal_id_fkey" FOREIGN KEY ("journal_id") REFERENCES "journals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "qr_tokens" ADD CONSTRAINT "qr_tokens_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
