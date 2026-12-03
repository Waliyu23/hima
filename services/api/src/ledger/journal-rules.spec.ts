import { assertBalanced, EntryLine, UnbalancedJournalError } from './journal-rules';

const debit = (accountId: string, amount: bigint, currency?: string): EntryLine => ({
  accountId,
  side: 'DEBIT',
  amountPesewas: amount,
  currency,
});
const credit = (accountId: string, amount: bigint, currency?: string): EntryLine => ({
  accountId,
  side: 'CREDIT',
  amountPesewas: amount,
  currency,
});

describe('assertBalanced (double-entry rule)', () => {
  it('accepts a simple P2P transfer: debit sender, credit receiver', () => {
    expect(() => assertBalanced([debit('ama', 5000n), credit('kofi', 5000n)])).not.toThrow();
  });

  it('accepts a transfer with a fee split across several lines', () => {
    expect(() =>
      assertBalanced([debit('ama', 5100n), credit('kofi', 5000n), credit('fee-income', 100n)]),
    ).not.toThrow();
  });

  it('rejects debits that do not equal credits', () => {
    expect(() => assertBalanced([debit('ama', 5000n), credit('kofi', 4999n)])).toThrow(
      UnbalancedJournalError,
    );
  });

  it('rejects a single-entry journal', () => {
    expect(() => assertBalanced([debit('ama', 5000n)])).toThrow(UnbalancedJournalError);
  });

  it('rejects a journal with only debits', () => {
    expect(() => assertBalanced([debit('a', 1n), debit('b', 1n)])).toThrow(UnbalancedJournalError);
  });

  it('rejects zero or negative amounts', () => {
    expect(() => assertBalanced([debit('a', 0n), credit('b', 0n)])).toThrow(UnbalancedJournalError);
    expect(() => assertBalanced([debit('a', -5n), credit('b', -5n)])).toThrow(
      UnbalancedJournalError,
    );
  });

  it('rejects non-bigint amounts (e.g. a float sneaking in from JSON)', () => {
    const bad = { accountId: 'a', side: 'DEBIT', amountPesewas: 50.5 } as unknown as EntryLine;
    expect(() => assertBalanced([bad, credit('b', 50n)])).toThrow(UnbalancedJournalError);
  });

  it('checks each currency on its own', () => {
    // Balanced overall in number terms, but GHS and USD each are unbalanced.
    expect(() =>
      assertBalanced([
        debit('a', 100n, 'GHS'),
        credit('b', 100n, 'USD'),
        debit('c', 100n, 'USD'),
        credit('d', 100n, 'GHS'),
      ]),
    ).not.toThrow();
    expect(() =>
      assertBalanced([debit('a', 100n, 'GHS'), credit('b', 100n, 'USD')]),
    ).toThrow(UnbalancedJournalError);
  });
});
