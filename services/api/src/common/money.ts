/**
 * Money helpers. All amounts are whole pesewas held as `bigint` (GH¢1 = 100 pesewas).
 *
 * Why bigint and not number: a JavaScript `number` is a floating-point value, so 0.1 + 0.2 is
 * not exactly 0.3. Keeping money as whole pesewas in `bigint` makes every sum exact, and
 * PostgreSQL stores it in a BIGINT column. Floats are never used for money anywhere in Hima.
 */

export type Pesewas = bigint;

export const PESEWAS_PER_CEDI = 100n;
export const CEDI_SYMBOL = 'GH¢';

/** Thrown when a value cannot be a money amount. */
export class InvalidAmountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidAmountError';
  }
}

/**
 * Turn a cedi amount typed by a person ("12", "12.5", "12.50", "1,250.00") into pesewas.
 * Rejects more than 2 decimal places, negative values and anything that is not a number,
 * instead of silently rounding.
 */
export function parseCedis(input: string): Pesewas {
  const cleaned = input.trim().replace(/,/g, '');
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) {
    throw new InvalidAmountError(`"${input}" is not a valid GH¢ amount (use up to 2 decimal places)`);
  }
  const [, cedis, fraction = ''] = match;
  return BigInt(cedis) * PESEWAS_PER_CEDI + BigInt(fraction.padEnd(2, '0'));
}

/**
 * Accept an amount that is already in pesewas (from JSON, the database or config) and check it
 * is a whole number. Strings must be digits only; numbers must be safe integers.
 */
export function toPesewas(value: bigint | number | string): Pesewas {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) {
      throw new InvalidAmountError(`${value} is not a whole number of pesewas`);
    }
    return BigInt(value);
  }
  if (!/^-?\d+$/.test(value.trim())) {
    throw new InvalidAmountError(`"${value}" is not a whole number of pesewas`);
  }
  return BigInt(value.trim());
}

/** Check an amount is strictly positive (what every payment amount must be). */
export function assertPositive(amount: Pesewas, what = 'amount'): void {
  if (amount <= 0n) {
    throw new InvalidAmountError(`${what} must be greater than zero`);
  }
}

/** Format pesewas for people: 123450n → "GH¢ 1,234.50"; -500n → "-GH¢ 5.00". */
export function formatCedis(amount: Pesewas): string {
  const negative = amount < 0n;
  const abs = negative ? -amount : amount;
  const cedis = (abs / PESEWAS_PER_CEDI).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const pesewas = (abs % PESEWAS_PER_CEDI).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${CEDI_SYMBOL} ${cedis}.${pesewas}`;
}

/**
 * Apply a rate in basis points (100 bp = 1%) to an amount, rounding half up to the nearest
 * pesewa. Used for fees and taxes. Integer maths only.
 */
export function applyBasisPoints(amount: Pesewas, basisPoints: number): Pesewas {
  if (!Number.isInteger(basisPoints) || basisPoints < 0) {
    throw new InvalidAmountError(`basis points must be a whole number ≥ 0, got ${basisPoints}`);
  }
  if (amount < 0n) {
    throw new InvalidAmountError('cannot apply a rate to a negative amount');
  }
  const product = amount * BigInt(basisPoints);
  return (product + 5000n) / 10000n; // + half of 10 000 rounds half up
}

/**
 * Convert pesewas to a plain JSON number for API responses. Safe up to about
 * 90 trillion cedis; beyond that it throws rather than lose precision.
 */
export function pesewasToJson(amount: Pesewas): number {
  const n = Number(amount);
  if (!Number.isSafeInteger(n)) {
    throw new InvalidAmountError(`${amount} pesewas is too large to send as a JSON number`);
  }
  return n;
}
