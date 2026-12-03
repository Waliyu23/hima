/**
 * Simulated GhIPSS rails. No real money moves.
 *
 * MMI  – Mobile Money Interoperability: to/from MTN MoMo, Telecel Cash, AT Money wallets
 * GIP  – GhIPSS Instant Pay: to/from bank accounts
 * GhQR – national QR switch
 *
 * Every money call takes an `externalRef`. Sending the same externalRef again returns the first
 * result (no double movement); reusing it with a different request returns 409.
 *
 * Test rules (so scenarios are repeatable):
 *   MMI name enquiry:  a number ending in 000 has no wallet (404)
 *   MMI debit request: a number ending in 8 declines the approval prompt (FAILED)
 *   GIP name enquiry:  an account number ending in 000 does not exist (404)
 */
import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { amountPesewas, externalRef, ghanaPhone } from '../common/fields';
import { IdempotentStore, stableHash } from '../common/idempotent-store';
import { parseBody } from '../common/validation';

const FIRST_NAMES = ['Adwoa', 'Kwesi', 'Afia', 'Kwaku', 'Yaa', 'Fiifi', 'Akua', 'Kobina', 'Esi', 'Yao'];
const LAST_NAMES = ['Ansah', 'Owusu', 'Tetteh', 'Agyeman', 'Opoku', 'Amoah', 'Frimpong', 'Lamptey'];

/** A stable fake account holder name for an account identifier. */
function fakeName(id: string): string {
  const h = stableHash(id);
  return `${FIRST_NAMES[h % FIRST_NAMES.length]} ${LAST_NAMES[(h >>> 8) % LAST_NAMES.length]}`;
}

const network = z.enum(['MTN', 'TELECEL', 'AT']);

// ─── MMI ────────────────────────────────────────────────────────────────────

const mmiNameSchema = z.object({ network, msisdn: ghanaPhone });
const mmiMoneySchema = z.object({
  externalRef,
  network,
  msisdn: ghanaPhone,
  amountPesewas,
  narration: z.string().max(140).optional(),
});

@Controller('ghipss/mmi')
export class MmiController {
  constructor(private readonly store: IdempotentStore) {}

  @Post('name-enquiry')
  @HttpCode(200)
  nameEnquiry(@Body() body: unknown) {
    const { network, msisdn } = parseBody(mmiNameSchema, body);
    if (msisdn.endsWith('000')) {
      throw new NotFoundException({ error: 'ACCOUNT_NOT_FOUND', message: 'No wallet for this number' });
    }
    return { network, msisdn, accountName: fakeName(`${network}:${msisdn}`) };
  }

  /** Pull money FROM a mobile money wallet (top-up). The wallet owner "approves" instantly. */
  @Post('debit-requests')
  @HttpCode(200)
  debitRequest(@Body() body: unknown) {
    const input = parseBody(mmiMoneySchema, body);
    const [tx, replayed] = this.store.run('MMI_DEBIT', input.externalRef, input, () =>
      input.msisdn.endsWith('8')
        ? { ...input, status: 'FAILED' as const, reason: 'CUSTOMER_DECLINED' }
        : { ...input, status: 'SUCCESSFUL' as const },
    );
    return { ...tx, replayed };
  }

  /** Push money TO a mobile money wallet (withdrawal). */
  @Post('credits')
  @HttpCode(200)
  credit(@Body() body: unknown) {
    const input = parseBody(mmiMoneySchema, body);
    const [tx, replayed] = this.store.run('MMI_CREDIT', input.externalRef, input, () => ({
      ...input,
      status: 'SUCCESSFUL' as const,
    }));
    return { ...tx, replayed };
  }

  @Get('transactions/:externalRef')
  status(@Param('externalRef') ref: string) {
    const tx = this.store.find('MMI_DEBIT', ref) ?? this.store.find('MMI_CREDIT', ref);
    if (!tx) throw new NotFoundException({ error: 'TRANSACTION_NOT_FOUND' });
    return tx;
  }
}

// ─── GIP ────────────────────────────────────────────────────────────────────

/** FAKE banks for the simulator. */
export const TEST_BANKS = [
  { bankCode: '990101', name: 'Volta Test Bank' },
  { bankCode: '990102', name: 'Ashanti Test Bank' },
  { bankCode: '990103', name: 'Coastal Test Bank' },
] as const;

const bankCode = z.enum(TEST_BANKS.map((b) => b.bankCode) as [string, ...string[]]);
const accountNumber = z.string().regex(/^\d{10,16}$/, 'must be 10–16 digits');
const gipNameSchema = z.object({ bankCode, accountNumber });
const gipTransferSchema = z.object({
  externalRef,
  bankCode,
  accountNumber,
  amountPesewas,
  narration: z.string().max(140).optional(),
});

@Controller('ghipss/gip')
export class GipController {
  constructor(private readonly store: IdempotentStore) {}

  @Get('banks')
  banks() {
    return { banks: TEST_BANKS };
  }

  @Post('name-enquiry')
  @HttpCode(200)
  nameEnquiry(@Body() body: unknown) {
    const { bankCode, accountNumber } = parseBody(gipNameSchema, body);
    if (accountNumber.endsWith('000')) {
      throw new NotFoundException({ error: 'ACCOUNT_NOT_FOUND', message: 'No such account' });
    }
    return { bankCode, accountNumber, accountName: fakeName(`${bankCode}:${accountNumber}`) };
  }

  /** Send money from the wallet operator to a bank account (withdrawal to bank). */
  @Post('transfers')
  @HttpCode(200)
  transfer(@Body() body: unknown) {
    const input = parseBody(gipTransferSchema, body);
    const [tx, replayed] = this.store.run('GIP', input.externalRef, input, () => ({
      ...input,
      status: 'SUCCESSFUL' as const,
    }));
    return { ...tx, replayed };
  }

  @Get('transfers/:externalRef')
  status(@Param('externalRef') ref: string) {
    const tx = this.store.find('GIP', ref);
    if (!tx) throw new NotFoundException({ error: 'TRANSACTION_NOT_FOUND' });
    return tx;
  }
}

// ─── GhQR ───────────────────────────────────────────────────────────────────

const ghqrPaymentSchema = z.object({
  externalRef,
  /** Reference decoded from the scanned GhQR payload (never an account number). */
  qrReference: z.string().min(6).max(128),
  amountPesewas,
});

/** Skeleton of the GhIPSS central QR switch. Phase 3 adds the GhQR payload format. */
@Controller('ghipss/ghqr')
export class GhqrController {
  constructor(private readonly store: IdempotentStore) {}

  @Post('payments')
  @HttpCode(200)
  pay(@Body() body: unknown) {
    const input = parseBody(ghqrPaymentSchema, body);
    const [tx, replayed] = this.store.run('GHQR', input.externalRef, input, () => ({
      ...input,
      status: 'SUCCESSFUL' as const,
    }));
    return { ...tx, replayed };
  }
}
