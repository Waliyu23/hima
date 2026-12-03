import { randomInt, randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

export function createTestPrisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL must be set for integration tests');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

/** A random, valid-format test phone number (+233 29 xxx xxxx block, test only). */
export function testPhone(): string {
  return `+23329${String(randomInt(0, 10_000_000)).padStart(7, '0')}`;
}

/** A random, valid-format fake Ghana Card number (starts with 98: integration tests only). */
export function testGhanaCard(): string {
  return `GHA-98${String(randomInt(0, 10_000_000)).padStart(7, '0')}-${randomInt(0, 10)}`;
}

export function uniqueRef(prefix = 'TEST'): string {
  return `${prefix}-${randomUUID()}`;
}

/** A user-wallet ledger account (credit-normal, can never go negative). */
export async function createWalletAccount(prisma: PrismaClient) {
  return prisma.ledgerAccount.create({
    data: { code: uniqueRef('TEST:WALLET'), type: 'USER_WALLET', normalSide: 'CREDIT' },
  });
}

/** A system float account (debit-normal asset). */
export async function createFloatAccount(prisma: PrismaClient) {
  return prisma.ledgerAccount.create({
    data: { code: uniqueRef('TEST:FLOAT'), type: 'TRUST_FLOAT', normalSide: 'DEBIT' },
  });
}

/** Put money into a wallet the proper way: a balanced journal from the float. */
export async function fund(
  prisma: PrismaClient,
  floatId: string,
  walletAccountId: string,
  amountPesewas: bigint,
) {
  return prisma.journal.create({
    data: {
      reference: uniqueRef('FUND'),
      type: 'ADJUSTMENT',
      entries: {
        create: [
          { accountId: floatId, side: 'DEBIT', amountPesewas },
          { accountId: walletAccountId, side: 'CREDIT', amountPesewas },
        ],
      },
    },
  });
}

/** A fully verified user (tier 1) – needed before a wallet can be ACTIVE. */
export async function createVerifiedUser(prisma: PrismaClient) {
  return prisma.user.create({
    data: {
      phoneNumber: testPhone(),
      ghanaCardNumber: testGhanaCard(),
      legalName: 'Test Person',
      status: 'ACTIVE',
      kycTier: 1,
      kycVerifiedAt: new Date(),
    },
  });
}

export async function balanceOf(prisma: PrismaClient, accountId: string): Promise<bigint> {
  const acct = await prisma.ledgerAccount.findUniqueOrThrow({ where: { id: accountId } });
  return acct.balancePesewas;
}
