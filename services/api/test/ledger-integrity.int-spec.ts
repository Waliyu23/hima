/**
 * Proves the database itself enforces the ledger rules, independent of application code.
 */
import type { PrismaClient } from '../src/generated/prisma/client';
import {
  balanceOf,
  createFloatAccount,
  createTestPrisma,
  createWalletAccount,
  fund,
  uniqueRef,
} from './helpers';

describe('ledger integrity (enforced by PostgreSQL)', () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrisma();
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('commits a balanced journal and moves both balances in the same transaction', async () => {
    const float = await createFloatAccount(prisma);
    const ama = await createWalletAccount(prisma);

    await fund(prisma, float.id, ama.id, 150_000n);

    expect(await balanceOf(prisma, ama.id)).toBe(150_000n); // wallet (credit-normal) up
    expect(await balanceOf(prisma, float.id)).toBe(150_000n); // float (debit-normal asset) up
  });

  it('moves money between two wallets (P2P) and keeps the total unchanged', async () => {
    const float = await createFloatAccount(prisma);
    const ama = await createWalletAccount(prisma);
    const kofi = await createWalletAccount(prisma);
    await fund(prisma, float.id, ama.id, 10_000n);

    await prisma.journal.create({
      data: {
        reference: uniqueRef('P2P'),
        type: 'P2P_TRANSFER',
        entries: {
          create: [
            { accountId: ama.id, side: 'DEBIT', amountPesewas: 2_500n },
            { accountId: kofi.id, side: 'CREDIT', amountPesewas: 2_500n },
          ],
        },
      },
    });

    expect(await balanceOf(prisma, ama.id)).toBe(7_500n);
    expect(await balanceOf(prisma, kofi.id)).toBe(2_500n);
  });

  it('rolls back an unbalanced journal: debits ≠ credits', async () => {
    const float = await createFloatAccount(prisma);
    const ama = await createWalletAccount(prisma);
    const reference = uniqueRef('BAD');

    await expect(
      prisma.journal.create({
        data: {
          reference,
          type: 'ADJUSTMENT',
          entries: {
            create: [
              { accountId: float.id, side: 'DEBIT', amountPesewas: 1_000n },
              { accountId: ama.id, side: 'CREDIT', amountPesewas: 999n },
            ],
          },
        },
      }),
    ).rejects.toThrow(/not balanced/);

    expect(await prisma.journal.findUnique({ where: { reference } })).toBeNull();
    expect(await balanceOf(prisma, ama.id)).toBe(0n);
    expect(await balanceOf(prisma, float.id)).toBe(0n);
  });

  it('rolls back a single-entry journal', async () => {
    const ama = await createWalletAccount(prisma);
    await expect(
      prisma.journal.create({
        data: {
          reference: uniqueRef('BAD'),
          type: 'ADJUSTMENT',
          entries: { create: [{ accountId: ama.id, side: 'CREDIT', amountPesewas: 500n }] },
        },
      }),
    ).rejects.toThrow(/at least one debit and one credit/);
    expect(await balanceOf(prisma, ama.id)).toBe(0n);
  });

  it('rolls back a journal with no entries at all', async () => {
    await expect(
      prisma.journal.create({ data: { reference: uniqueRef('EMPTY'), type: 'ADJUSTMENT' } }),
    ).rejects.toThrow(/has 0 entries/);
  });

  it('refuses to overdraw a user wallet', async () => {
    const float = await createFloatAccount(prisma);
    const ama = await createWalletAccount(prisma);
    const kofi = await createWalletAccount(prisma);
    await fund(prisma, float.id, ama.id, 1_000n);

    await expect(
      prisma.journal.create({
        data: {
          reference: uniqueRef('OVERDRAW'),
          type: 'P2P_TRANSFER',
          entries: {
            create: [
              { accountId: ama.id, side: 'DEBIT', amountPesewas: 1_001n },
              { accountId: kofi.id, side: 'CREDIT', amountPesewas: 1_001n },
            ],
          },
        },
      }),
    ).rejects.toThrow(/ledger_accounts_no_negative_balance/);

    expect(await balanceOf(prisma, ama.id)).toBe(1_000n);
    expect(await balanceOf(prisma, kofi.id)).toBe(0n);
  });

  it('refuses zero or negative entry amounts', async () => {
    const float = await createFloatAccount(prisma);
    const ama = await createWalletAccount(prisma);
    await expect(fund(prisma, float.id, ama.id, 0n)).rejects.toThrow(/amount_positive/);
    await expect(fund(prisma, float.id, ama.id, -5n)).rejects.toThrow(/amount_positive/);
  });

  it('refuses an entry whose currency differs from its account', async () => {
    const float = await createFloatAccount(prisma);
    const ama = await createWalletAccount(prisma);
    await expect(
      prisma.journal.create({
        data: {
          reference: uniqueRef('FX'),
          type: 'ADJUSTMENT',
          entries: {
            create: [
              { accountId: float.id, side: 'DEBIT', amountPesewas: 100n, currency: 'USD' },
              { accountId: ama.id, side: 'CREDIT', amountPesewas: 100n, currency: 'USD' },
            ],
          },
        },
      }),
    ).rejects.toThrow(/does not match account currency/);
  });

  it('does not allow user money accounts to be flagged allow_negative', async () => {
    await expect(
      prisma.ledgerAccount.create({
        data: {
          code: uniqueRef('TEST:BAD'),
          type: 'USER_WALLET',
          normalSide: 'CREDIT',
          allowNegative: true,
        },
      }),
    ).rejects.toThrow(/user_money_never_negative/);
  });

  describe('append-only tables', () => {
    it('blocks UPDATE and DELETE on ledger entries', async () => {
      const float = await createFloatAccount(prisma);
      const ama = await createWalletAccount(prisma);
      const journal = await fund(prisma, float.id, ama.id, 500n);
      const entry = await prisma.ledgerEntry.findFirstOrThrow({ where: { journalId: journal.id } });

      await expect(
        prisma.$executeRaw`UPDATE ledger_entries SET amount_pesewas = 1 WHERE id = ${entry.id}`,
      ).rejects.toThrow(/append-only/);
      await expect(
        prisma.$executeRaw`DELETE FROM ledger_entries WHERE id = ${entry.id}`,
      ).rejects.toThrow(/append-only/);
      await expect(prisma.$executeRaw`TRUNCATE ledger_entries`).rejects.toThrow(/append-only/);
    });

    it('blocks UPDATE and DELETE on journals', async () => {
      const float = await createFloatAccount(prisma);
      const ama = await createWalletAccount(prisma);
      const journal = await fund(prisma, float.id, ama.id, 500n);
      await expect(
        prisma.journal.update({ where: { id: journal.id }, data: { description: 'edited' } }),
      ).rejects.toThrow(/append-only/);
      await expect(prisma.journal.delete({ where: { id: journal.id } })).rejects.toThrow(
        /append-only/,
      );
    });

    it('blocks UPDATE and DELETE on the audit log', async () => {
      const row = await prisma.auditLog.create({
        data: { actorType: 'SYSTEM', action: 'test.event', metadata: { ok: true } },
      });
      await expect(
        prisma.auditLog.update({ where: { id: row.id }, data: { action: 'test.edited' } }),
      ).rejects.toThrow(/append-only/);
      await expect(prisma.auditLog.delete({ where: { id: row.id } })).rejects.toThrow(
        /append-only/,
      );
    });
  });

  it('keeps every cached balance equal to the balance re-computed from entries', async () => {
    const rows = await prisma.$queryRaw<{ code: string; difference: bigint }[]>`
      SELECT code, difference FROM ledger_reconciliation WHERE difference <> 0`;
    expect(rows).toEqual([]);
  });
});
