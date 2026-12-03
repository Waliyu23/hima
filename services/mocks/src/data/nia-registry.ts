/**
 * FAKE National Identification Authority register. TEST DATA ONLY: these people do not exist.
 *
 * Ghana Card numbers use the real format but start with "99" so they are clearly fake.
 * The first four people match the seeded, already-onboarded users in
 * services/api/prisma/seed-data.ts. The rest have not onboarded yet and cover the
 * onboarding test scenarios.
 *
 * `faceScenario` decides what the mock face match returns for that card:
 *   MATCH       score 0.93 – passes
 *   BORDERLINE  score 0.72 – goes to manual review
 *   NO_MATCH    score 0.28 – fails (as if an impostor's selfie)
 */
export type FaceScenario = 'MATCH' | 'BORDERLINE' | 'NO_MATCH';

export interface NiaRecord {
  ghanaCardNumber: string;
  fullName: string;
  dateOfBirth: string; // YYYY-MM-DD
  gender: 'MALE' | 'FEMALE';
  nationality: 'GHANAIAN' | 'NON_CITIZEN';
  faceScenario: FaceScenario;
  /** What the record is for in tests. */
  note: string;
}

export const NIA_REGISTRY: readonly NiaRecord[] = [
  { ghanaCardNumber: 'GHA-990000001-1', fullName: 'Ama Serwaa Owusu', dateOfBirth: '1994-03-12', gender: 'FEMALE', nationality: 'GHANAIAN', faceScenario: 'MATCH', note: 'seeded user' },
  { ghanaCardNumber: 'GHA-990000002-2', fullName: 'Kofi Mensah Asante', dateOfBirth: '1988-07-05', gender: 'MALE', nationality: 'GHANAIAN', faceScenario: 'MATCH', note: 'seeded user' },
  { ghanaCardNumber: 'GHA-990000003-3', fullName: 'Akosua Adjoa Mensah', dateOfBirth: '1999-11-21', gender: 'FEMALE', nationality: 'GHANAIAN', faceScenario: 'MATCH', note: 'seeded user' },
  { ghanaCardNumber: 'GHA-990000004-4', fullName: 'Yaw Kwarteng Boateng', dateOfBirth: '1979-01-30', gender: 'MALE', nationality: 'GHANAIAN', faceScenario: 'MATCH', note: 'seeded user (tier 2)' },
  { ghanaCardNumber: 'GHA-990000005-5', fullName: 'Abena Konadu Darko', dateOfBirth: '2001-05-09', gender: 'FEMALE', nationality: 'GHANAIAN', faceScenario: 'MATCH', note: 'happy-path onboarding' },
  { ghanaCardNumber: 'GHA-990000006-6', fullName: 'Kwame Osei Nkansah', dateOfBirth: '1992-08-17', gender: 'MALE', nationality: 'GHANAIAN', faceScenario: 'BORDERLINE', note: 'borderline match → manual review' },
  { ghanaCardNumber: 'GHA-990000007-7', fullName: 'Efua Araba Quaye', dateOfBirth: '1985-02-14', gender: 'FEMALE', nationality: 'GHANAIAN', faceScenario: 'NO_MATCH', note: 'face does not match → retry then review' },
  { ghanaCardNumber: 'GHA-990000008-8', fullName: 'Kojo Badu Addo', dateOfBirth: '2010-10-02', gender: 'MALE', nationality: 'GHANAIAN', faceScenario: 'MATCH', note: 'under 18 → must be refused' },
  { ghanaCardNumber: 'GHA-990000009-9', fullName: 'Esi Nyarko Appiah', dateOfBirth: '1970-06-25', gender: 'FEMALE', nationality: 'GHANAIAN', faceScenario: 'MATCH', note: 'on the fake PEP list → AML potential match' },
  { ghanaCardNumber: 'GHA-990000010-0', fullName: 'Aminata Diallo Traore', dateOfBirth: '1990-12-01', gender: 'FEMALE', nationality: 'NON_CITIZEN', faceScenario: 'MATCH', note: 'non-citizen resident card' },
];

export function findNiaRecord(ghanaCardNumber: string): NiaRecord | undefined {
  return NIA_REGISTRY.find((r) => r.ghanaCardNumber === ghanaCardNumber);
}
