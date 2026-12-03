/**
 * TEST DATA ONLY. These people do not exist.
 *
 * - Ghana Card numbers use the real format GHA-XXXXXXXXX-X but all start with "99" so they are
 *   easy to recognise as fake.
 * - Phone numbers are in a +233 20 000 0xxx block used only for this prototype. The mock SMS
 *   service never sends real messages.
 * - The same four people also exist in the mock NIA registry
 *   (services/mocks/src/data/nia-registry.ts), along with extra people who have not onboarded
 *   yet, for onboarding tests.
 */

export interface SeedUser {
  phoneNumber: string;
  ghanaCardNumber: string;
  legalName: string;
  displayName: string;
  handle: string;
  dateOfBirth: string; // YYYY-MM-DD
  gender: 'MALE' | 'FEMALE';
  kycTier: 1 | 2 | 3;
  /** Starting balance in pesewas (GH¢1 = 100). */
  openingBalancePesewas: bigint;
}

export const SEED_USERS: SeedUser[] = [
  {
    phoneNumber: '+233200000001',
    ghanaCardNumber: 'GHA-990000001-1',
    legalName: 'Ama Serwaa Owusu',
    displayName: 'Ama Owusu',
    handle: 'ama',
    dateOfBirth: '1994-03-12',
    gender: 'FEMALE',
    kycTier: 1,
    openingBalancePesewas: 150_000n, // GH¢1,500
  },
  {
    phoneNumber: '+233200000002',
    ghanaCardNumber: 'GHA-990000002-2',
    legalName: 'Kofi Mensah Asante',
    displayName: 'Kofi Asante',
    handle: 'kofi',
    dateOfBirth: '1988-07-05',
    gender: 'MALE',
    kycTier: 1,
    openingBalancePesewas: 80_000n, // GH¢800
  },
  {
    phoneNumber: '+233200000003',
    ghanaCardNumber: 'GHA-990000003-3',
    legalName: 'Akosua Adjoa Mensah',
    displayName: 'Akosua Mensah',
    handle: 'akosua',
    dateOfBirth: '1999-11-21',
    gender: 'FEMALE',
    kycTier: 1,
    openingBalancePesewas: 25_000n, // GH¢250
  },
  {
    phoneNumber: '+233200000004',
    ghanaCardNumber: 'GHA-990000004-4',
    legalName: 'Yaw Kwarteng Boateng',
    displayName: 'Yaw Boateng',
    handle: 'yaw',
    dateOfBirth: '1979-01-30',
    gender: 'MALE',
    kycTier: 2,
    openingBalancePesewas: 320_000n, // GH¢3,200
  },
];

/** System ledger accounts the operator needs (codes are stable, seed is safe to re-run). */
export const SYSTEM_ACCOUNTS = [
  { code: 'SYSTEM:TRUST_FLOAT', type: 'TRUST_FLOAT', normalSide: 'DEBIT', allowNegative: false },
  { code: 'SYSTEM:MMI_SETTLEMENT', type: 'MMI_SETTLEMENT', normalSide: 'DEBIT', allowNegative: true },
  { code: 'SYSTEM:GIP_SETTLEMENT', type: 'GIP_SETTLEMENT', normalSide: 'DEBIT', allowNegative: true },
  { code: 'SYSTEM:GHQR_SETTLEMENT', type: 'GHQR_SETTLEMENT', normalSide: 'DEBIT', allowNegative: true },
  { code: 'SYSTEM:CARD_SETTLEMENT', type: 'CARD_SETTLEMENT', normalSide: 'DEBIT', allowNegative: true },
  { code: 'SYSTEM:BILLER_PAYABLE', type: 'BILLER_PAYABLE', normalSide: 'CREDIT', allowNegative: false },
  { code: 'SYSTEM:FEE_INCOME', type: 'FEE_INCOME', normalSide: 'CREDIT', allowNegative: false },
  { code: 'SYSTEM:TAX_PAYABLE', type: 'TAX_PAYABLE', normalSide: 'CREDIT', allowNegative: false },
  { code: 'SYSTEM:SUSPENSE', type: 'SUSPENSE', normalSide: 'DEBIT', allowNegative: true },
] as const;
