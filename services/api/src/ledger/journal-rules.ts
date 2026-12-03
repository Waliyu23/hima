/**
 * Double-entry rules, checked in application code before anything is written.
 *
 * The database checks the same rule again when the transaction commits (see the
 * `integrity_rules` migration), so a bug here cannot leave the ledger unbalanced.
 */
import type { Pesewas } from '../common/money';

export type EntrySide = 'DEBIT' | 'CREDIT';

export interface EntryLine {
  accountId: string;
  side: EntrySide;
  amountPesewas: Pesewas;
  currency?: string;
}

export class UnbalancedJournalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnbalancedJournalError';
  }
}

const DEFAULT_CURRENCY = 'GHS';

/**
 * Throws unless the lines form a valid journal:
 * - at least one debit and one credit
 * - every amount is a positive whole number of pesewas
 * - for each currency, total debits equal total credits
 */
export function assertBalanced(lines: readonly EntryLine[]): void {
  if (lines.length < 2) {
    throw new UnbalancedJournalError('a journal needs at least two entries');
  }
  if (!lines.some((l) => l.side === 'DEBIT') || !lines.some((l) => l.side === 'CREDIT')) {
    throw new UnbalancedJournalError('a journal needs at least one debit and one credit');
  }

  const net = new Map<string, bigint>();
  for (const line of lines) {
    if (typeof line.amountPesewas !== 'bigint' || line.amountPesewas <= 0n) {
      throw new UnbalancedJournalError(
        `entry for account ${line.accountId} must be a positive whole number of pesewas`,
      );
    }
    const currency = line.currency ?? DEFAULT_CURRENCY;
    const signed = line.side === 'DEBIT' ? line.amountPesewas : -line.amountPesewas;
    net.set(currency, (net.get(currency) ?? 0n) + signed);
  }

  for (const [currency, difference] of net) {
    if (difference !== 0n) {
      throw new UnbalancedJournalError(
        `journal is not balanced in ${currency}: debits − credits = ${difference} pesewas`,
      );
    }
  }
}
