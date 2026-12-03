/**
 * Proves the database enforces "identity first" and device-binding rules.
 */
import type { PrismaClient } from '../src/generated/prisma/client';
import {
  createTestPrisma,
  createVerifiedUser,
  createWalletAccount,
  testGhanaCard,
  testPhone,
} from './helpers';

describe('identity and device rules (enforced by PostgreSQL)', () => {
  let prisma: PrismaClient;

  beforeAll(() => {
    prisma = createTestPrisma();
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('identity first: no unverified tier', () => {
    it('refuses to mark a user ACTIVE before KYC is verified', async () => {
      await expect(
        prisma.user.create({ data: { phoneNumber: testPhone(), status: 'ACTIVE' } }),
      ).rejects.toThrow(/users_active_requires_verified_kyc/);
    });

    it('refuses to create an ACTIVE wallet for an unverified user', async () => {
      const user = await prisma.user.create({ data: { phoneNumber: testPhone() } });
      const account = await createWalletAccount(prisma);
      await expect(
        prisma.wallet.create({
          data: { userId: user.id, ledgerAccountId: account.id, status: 'ACTIVE' },
        }),
      ).rejects.toThrow(/identity is not verified/);
    });

    it('refuses to activate a pending wallet until KYC passes, then allows it', async () => {
      const user = await prisma.user.create({ data: { phoneNumber: testPhone() } });
      const account = await createWalletAccount(prisma);
      const wallet = await prisma.wallet.create({
        data: { userId: user.id, ledgerAccountId: account.id },
      });
      expect(wallet.status).toBe('PENDING_ACTIVATION');

      await expect(
        prisma.wallet.update({ where: { id: wallet.id }, data: { status: 'ACTIVE' } }),
      ).rejects.toThrow(/identity is not verified/);

      await prisma.user.update({
        where: { id: user.id },
        data: {
          ghanaCardNumber: testGhanaCard(),
          kycTier: 1,
          kycVerifiedAt: new Date(),
          status: 'ACTIVE',
        },
      });
      const activated = await prisma.wallet.update({
        where: { id: wallet.id },
        data: { status: 'ACTIVE', activatedAt: new Date() },
      });
      expect(activated.status).toBe('ACTIVE');
    });

    it('allows only one wallet per Ghana Card', async () => {
      const card = testGhanaCard();
      await prisma.user.create({ data: { phoneNumber: testPhone(), ghanaCardNumber: card } });
      await expect(
        prisma.user.create({ data: { phoneNumber: testPhone(), ghanaCardNumber: card } }),
      ).rejects.toThrow(/Unique constraint|ghana_card_number/);
    });

    it.each(['GHA-12345678-9', 'GHA-1234567890-1', 'gha-123456789-1', '123456789'])(
      'rejects badly formatted Ghana Card number %s',
      async (bad) => {
        await expect(
          prisma.user.create({ data: { phoneNumber: testPhone(), ghanaCardNumber: bad } }),
        ).rejects.toThrow(/users_ghana_card_format/);
      },
    );

    it.each(['0240000000', '+23324000000', '+2332400000000', '+234240000000'])(
      'rejects phone number %s that is not +233 and 9 digits',
      async (bad) => {
        await expect(prisma.user.create({ data: { phoneNumber: bad } })).rejects.toThrow(
          /users_phone_e164_ghana/,
        );
      },
    );

    it('only accepts KYC tiers 1 to 3', async () => {
      await expect(
        prisma.user.create({ data: { phoneNumber: testPhone(), kycTier: 4 } }),
      ).rejects.toThrow(/users_kyc_tier_range/);
    });
  });

  describe('device binding', () => {
    it('allows only one ACTIVE device per user', async () => {
      const user = await createVerifiedUser(prisma);
      await prisma.device.create({
        data: { userId: user.id, deviceId: 'phone-a', platform: 'android' },
      });
      await expect(
        prisma.device.create({ data: { userId: user.id, deviceId: 'phone-b', platform: 'android' } }),
      ).rejects.toThrow(/Unique constraint|devices_one_active_per_user/);
    });

    it('allows binding a new device once the old one is revoked', async () => {
      const user = await createVerifiedUser(prisma);
      const first = await prisma.device.create({
        data: { userId: user.id, deviceId: 'phone-a', platform: 'android' },
      });
      await prisma.device.update({
        where: { id: first.id },
        data: { status: 'REVOKED', revokedAt: new Date(), revokedReason: 'new phone' },
      });
      const second = await prisma.device.create({
        data: { userId: user.id, deviceId: 'phone-b', platform: 'android' },
      });
      expect(second.status).toBe('ACTIVE');
    });
  });
});
