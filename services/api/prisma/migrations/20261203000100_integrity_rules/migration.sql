-- Integrity rules enforced by PostgreSQL itself.
--
-- Prisma's schema language cannot express these, so they live in hand-written SQL.
-- They are the last line of defence: even if application code has a bug, the database
-- refuses data that breaks the core rules in CLAUDE.md.
--
-- NOTE for future `prisma migrate dev` runs: Prisma does not know about the partial index
-- `devices_one_active_per_user` below. Check each generated migration and make sure it does
-- not drop it.

-- --- Simple CHECK constraints ------------------------------------------------

-- Money moves as positive amounts; the entry side (DEBIT/CREDIT) gives the direction.
ALTER TABLE "ledger_entries"
  ADD CONSTRAINT "ledger_entries_amount_positive" CHECK ("amount_pesewas" > 0);

-- No account may go below zero unless it is a system account flagged allow_negative.
ALTER TABLE "ledger_accounts"
  ADD CONSTRAINT "ledger_accounts_no_negative_balance"
  CHECK ("allow_negative" OR "balance_pesewas" >= 0);

-- User money (wallets, pockets) can never be allowed to go negative.
ALTER TABLE "ledger_accounts"
  ADD CONSTRAINT "ledger_accounts_user_money_never_negative"
  CHECK (NOT ("allow_negative" AND "type" IN ('USER_WALLET', 'SAVINGS_POCKET')));

ALTER TABLE "qr_tokens"
  ADD CONSTRAINT "qr_tokens_amount_positive"
  CHECK ("amount_pesewas" IS NULL OR "amount_pesewas" > 0);

ALTER TABLE "users"
  ADD CONSTRAINT "users_kyc_tier_range" CHECK ("kyc_tier" IS NULL OR "kyc_tier" BETWEEN 1 AND 3);

-- Ghana Card PIN format: GHA-XXXXXXXXX-X (9 digits, then 1 check digit).
ALTER TABLE "users"
  ADD CONSTRAINT "users_ghana_card_format"
  CHECK ("ghana_card_number" IS NULL OR "ghana_card_number" ~ '^GHA-[0-9]{9}-[0-9]$');

-- Ghana mobile numbers in E.164 form: +233 followed by 9 digits.
ALTER TABLE "users"
  ADD CONSTRAINT "users_phone_e164_ghana" CHECK ("phone_number" ~ '^\+233[0-9]{9}$');

ALTER TABLE "users"
  ADD CONSTRAINT "users_pin_attempts_non_negative" CHECK ("pin_failed_attempts" >= 0);

-- Identity first: a user can only be ACTIVE once KYC is verified (there is no unverified tier).
ALTER TABLE "users"
  ADD CONSTRAINT "users_active_requires_verified_kyc"
  CHECK ("status" <> 'ACTIVE' OR ("kyc_tier" IS NOT NULL AND "kyc_verified_at" IS NOT NULL));

-- --- One active device per user ----------------------------------------------

CREATE UNIQUE INDEX "devices_one_active_per_user" ON "devices" ("user_id") WHERE "status" = 'ACTIVE';

-- --- Identity first: a wallet cannot become ACTIVE before KYC passes ---------

CREATE FUNCTION hima_wallet_requires_verified_user() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'ACTIVE' AND NOT EXISTS (
    SELECT 1 FROM "users" u
    WHERE u.id = NEW.user_id AND u.kyc_tier IS NOT NULL AND u.kyc_verified_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'wallet % cannot be activated: owner identity is not verified', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "wallets_require_verified_user"
  BEFORE INSERT OR UPDATE OF "status" ON "wallets"
  FOR EACH ROW EXECUTE FUNCTION hima_wallet_requires_verified_user();

-- --- Append-only tables ------------------------------------------------------
-- Ledger entries, journals and the audit log are never changed or removed.
-- Mistakes are fixed with a new, reversing journal.

CREATE FUNCTION hima_forbid_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% on table % is not allowed: it is append-only', TG_OP, TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER "ledger_entries_append_only"
  BEFORE UPDATE OR DELETE ON "ledger_entries"
  FOR EACH ROW EXECUTE FUNCTION hima_forbid_change();
CREATE TRIGGER "ledger_entries_no_truncate"
  BEFORE TRUNCATE ON "ledger_entries"
  FOR EACH STATEMENT EXECUTE FUNCTION hima_forbid_change();

CREATE TRIGGER "journals_append_only"
  BEFORE UPDATE OR DELETE ON "journals"
  FOR EACH ROW EXECUTE FUNCTION hima_forbid_change();
CREATE TRIGGER "journals_no_truncate"
  BEFORE TRUNCATE ON "journals"
  FOR EACH STATEMENT EXECUTE FUNCTION hima_forbid_change();

CREATE TRIGGER "audit_log_append_only"
  BEFORE UPDATE OR DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION hima_forbid_change();
CREATE TRIGGER "audit_log_no_truncate"
  BEFORE TRUNCATE ON "audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION hima_forbid_change();

-- --- Keep account balances in step with the ledger ---------------------------
-- Each new entry moves its account's cached balance in the same transaction.
-- Balance is measured on the account's normal side:
--   entry on the normal side      -> balance goes up
--   entry on the opposite side    -> balance goes down
-- The no-negative CHECK above then stops a wallet being overdrawn.

CREATE FUNCTION hima_apply_entry_to_balance() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  acct RECORD;
BEGIN
  SELECT normal_side, currency INTO acct FROM "ledger_accounts" WHERE id = NEW.account_id FOR UPDATE;
  IF acct.currency <> NEW.currency THEN
    RAISE EXCEPTION 'entry currency % does not match account currency %', NEW.currency, acct.currency
      USING ERRCODE = 'check_violation';
  END IF;
  UPDATE "ledger_accounts"
     SET balance_pesewas = balance_pesewas
           + CASE WHEN NEW.side = acct.normal_side THEN NEW.amount_pesewas ELSE -NEW.amount_pesewas END,
         updated_at = now()
   WHERE id = NEW.account_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "ledger_entries_apply_balance"
  AFTER INSERT ON "ledger_entries"
  FOR EACH ROW EXECUTE FUNCTION hima_apply_entry_to_balance();

-- --- Double-entry rule: every journal balances -------------------------------
-- Checked when the transaction COMMITs (DEFERRABLE INITIALLY DEFERRED), so all the entries of
-- a journal can be inserted one by one inside a transaction first. If debits <> credits for any
-- currency, or the journal has fewer than two entries, the whole transaction is rolled back.

CREATE FUNCTION hima_check_journal_balanced() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  jid uuid;
  entry_count int;
  unbalanced RECORD;
BEGIN
  IF TG_TABLE_NAME = 'journals' THEN
    jid := NEW.id;
  ELSE
    jid := NEW.journal_id;
  END IF;

  SELECT count(*) INTO entry_count FROM "ledger_entries" WHERE journal_id = jid;
  IF entry_count < 2 THEN
    RAISE EXCEPTION 'journal % has % entries; a journal needs at least one debit and one credit', jid, entry_count
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT currency,
         sum(CASE WHEN side = 'DEBIT'  THEN amount_pesewas ELSE 0 END) AS debits,
         sum(CASE WHEN side = 'CREDIT' THEN amount_pesewas ELSE 0 END) AS credits
    INTO unbalanced
    FROM "ledger_entries"
   WHERE journal_id = jid
   GROUP BY currency
  HAVING sum(CASE WHEN side = 'DEBIT' THEN amount_pesewas ELSE -amount_pesewas END) <> 0
   LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'journal % is not balanced in %: debits % <> credits %',
      jid, unbalanced.currency, unbalanced.debits, unbalanced.credits
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "journals_must_balance"
  AFTER INSERT ON "journals"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION hima_check_journal_balanced();

CREATE CONSTRAINT TRIGGER "ledger_entries_journal_must_balance"
  AFTER INSERT ON "ledger_entries"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION hima_check_journal_balanced();

-- --- Reconciliation view -----------------------------------------------------
-- Compares each account's cached balance with the balance re-computed from its entries.
-- In a healthy system `difference` is always 0. Used by tests and, later, the admin dashboard.

CREATE VIEW "ledger_reconciliation" AS
SELECT a.id AS account_id,
       a.code,
       a.type,
       a.balance_pesewas AS cached_balance_pesewas,
       COALESCE(sum(CASE WHEN e.side = a.normal_side THEN e.amount_pesewas ELSE -e.amount_pesewas END), 0)::bigint
         AS ledger_balance_pesewas,
       a.balance_pesewas
         - COALESCE(sum(CASE WHEN e.side = a.normal_side THEN e.amount_pesewas ELSE -e.amount_pesewas END), 0)::bigint
         AS difference
  FROM "ledger_accounts" a
  LEFT JOIN "ledger_entries" e ON e.account_id = a.id
 GROUP BY a.id;
