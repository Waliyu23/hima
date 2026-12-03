import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { amountPesewas, externalRef } from '../common/fields';
import { IdempotentStore, stableHash } from '../common/idempotent-store';
import { parseBody } from '../common/validation';

/** Mock billers (all simulated; no real biller is contacted). */
export const BILLERS = [
  { code: 'ECG_PREPAID', name: 'Mock ECG Prepaid Electricity', category: 'ELECTRICITY', returnsToken: true },
  { code: 'GWL', name: 'Mock Ghana Water', category: 'WATER', returnsToken: false },
  { code: 'DSTV', name: 'Mock DStv Subscription', category: 'TV', returnsToken: false },
  { code: 'AIRTIME_MTN', name: 'Mock MTN Airtime', category: 'AIRTIME', returnsToken: false },
] as const;

const validateSchema = z.object({ accountNumber: z.string().regex(/^[\w-]{4,30}$/) });
const paySchema = z.object({
  externalRef,
  accountNumber: z.string().regex(/^[\w-]{4,30}$/),
  amountPesewas,
});

const CUSTOMER_NAMES = ['K. Mensah', 'A. Owusu', 'E. Tetteh', 'Y. Boateng', 'A. Darko', 'K. Addo'];

/**
 * Simulated biller aggregator. Skeleton for Phase 5.
 * Test rule: an account number ending in 000 does not exist (404).
 */
@Controller('billers')
export class BillersController {
  constructor(private readonly store: IdempotentStore) {}

  @Get()
  list() {
    return { billers: BILLERS };
  }

  @Post(':code/validate')
  @HttpCode(200)
  validate(@Param('code') code: string, @Body() body: unknown) {
    this.biller(code);
    const { accountNumber } = parseBody(validateSchema, body);
    if (accountNumber.endsWith('000')) {
      throw new NotFoundException({ error: 'ACCOUNT_NOT_FOUND' });
    }
    const h = stableHash(`${code}:${accountNumber}`);
    return {
      billerCode: code,
      accountNumber,
      customerName: CUSTOMER_NAMES[h % CUSTOMER_NAMES.length],
      outstandingPesewas: code === 'ECG_PREPAID' ? 0 : (h % 50_000) + 1_000,
    };
  }

  @Post(':code/payments')
  @HttpCode(200)
  pay(@Param('code') code: string, @Body() body: unknown) {
    const biller = this.biller(code);
    const input = parseBody(paySchema, body);
    const [tx, replayed] = this.store.run(`BILLER:${code}`, input.externalRef, input, () => ({
      ...input,
      billerCode: code,
      status: 'SUCCESSFUL' as const,
      receiptNumber: `RCPT-${randomInt(100_000_000, 999_999_999)}`,
      // A prepaid electricity token is 20 digits, shown in-app and sent by SMS.
      token: biller.returnsToken
        ? Array.from({ length: 5 }, () => String(randomInt(0, 10_000)).padStart(4, '0')).join('-')
        : null,
    }));
    return { ...tx, replayed };
  }

  private biller(code: string) {
    const found = BILLERS.find((b) => b.code === code);
    if (!found) throw new NotFoundException({ error: 'BILLER_NOT_FOUND' });
    return found;
  }
}
