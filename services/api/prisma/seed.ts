/**
 * Fills the database with fake test data: system ledger accounts and four verified users with
 * active wallets and opening balances. Safe to run more than once: existing rows are kept and
 * opening balances are only posted once.
 *
 * Run: npm run db:seed   (from the repo root or services/api)
 */
import { config as loadEnv } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { assertBalanced } from '../src/ledger/journal-rules';
import { formatCedis } from '../src/common/money';
import { SEED_USERS, SYSTEM_ACCOUNTS } from './seed-data';

loadEnv({ path: ['.env', '../../.env'], quiet: true });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env first.');
  process.exit(1);
}
if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed test data with NODE_ENV=production.');
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

async function main(): Promise<void> {
  for (const acct of SYSTEM_ACCOUNTS) {
    await prisma.ledgerAccount.upsert({
      where: { code: acct.code },
      update: {},
      create: { ...acct },
    });
  }
  const trustFloat = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { code: 'SYSTEM:TRUST_FLOAT' },
  });

  for (const person of SEED_USERS) {
    await prisma.$transaction(async (tx) => {
      const verifiedAt = new Date('2026-12-01T09:00:00Z');
      const user = await tx.user.upsert({
        where: { phoneNumber: person.phoneNumber },
        update: {},
        create: {
          phoneNumber: person.phoneNumber,
          ghanaCardNumber: person.ghanaCardNumber,
          legalName: person.legalName,
          displayName: person.displayName,
          handle: person.handle,
          dateOfBirth: new Date(`${person.dateOfBirth}T00:00:00Z`),
          gender: person.gender,
          status: 'ACTIVE',
          kycTier: person.kycTier,
          kycVerifiedAt: verifiedAt,
          consentAcceptedAt: verifiedAt,
          consentVersion: '2026-12-v1',
          kycChecks: {
            create: [
              { type: 'LIVENESS', result: 'PASS', score: 0.97, provider: 'seed' },
              { type: 'NIA_FACE_MATCH', result: 'PASS', score: 0.93, provider: 'seed' },
              { type: 'AML_SCREENING', result: 'PASS', provider: 'seed' },
            ],
          },
        },
      });

      const account = await tx.ledgerAccount.upsert({
        where: { code: `WALLET:${user.id}` },
        update: {},
        create: { code: `WALLET:${user.id}`, type: 'USER_WALLET', normalSide: 'CREDIT' },
      });

      await tx.wallet.upsert({
        where: { userId: user.id },
        update: {},
        create: {
          userId: user.id,
          ledgerAccountId: account.id,
          status: 'ACTIVE',
          activatedAt: verifiedAt,
        },
      });

      const reference = `SEED-OPENING-${person.handle.toUpperCase()}`;
      const alreadyFunded = await tx.journal.findUnique({ where: { reference } });
      if (!alreadyFunded && person.openingBalancePesewas > 0n) {
        // Money enters e-money only when it is backed by the trust account:
        // debit the trust float (asset ↑), credit the user's wallet (what we owe them ↑).
        const lines = [
          { accountId: trustFloat.id, side: 'DEBIT' as const, amountPesewas: person.openingBalancePesewas },
          { accountId: account.id, side: 'CREDIT' as const, amountPesewas: person.openingBalancePesewas },
        ];
        assertBalanced(lines);
        await tx.journal.create({
          data: {
            reference,
            type: 'OPENING_BALANCE',
            description: 'Test data opening balance',
            initiatedBy: 'seed',
            entries: { create: lines },
          },
        });
        await tx.auditLog.create({
          data: {
            actorType: 'SYSTEM',
            actorId: 'seed',
            action: 'ledger.opening_balance',
            entityType: 'wallet',
            entityId: account.id,
            metadata: { amountPesewas: person.openingBalancePesewas.toString() },
          },
        });
      }
    });
  }

  const wallets = await prisma.wallet.findMany({
    include: { user: true, ledgerAccount: true },
    orderBy: { createdAt: 'asc' },
  });
  console.log('Seeded test wallets:');
  for (const w of wallets) {
    console.log(
      `  ${w.user.displayName?.padEnd(15)} ${w.user.phoneNumber}  ${w.user.ghanaCardNumber}  tier ${w.user.kycTier}  ${formatCedis(w.ledgerAccount.balancePesewas)}`,
    );
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
