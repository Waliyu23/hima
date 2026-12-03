import {
  applyBasisPoints,
  assertPositive,
  formatCedis,
  InvalidAmountError,
  parseCedis,
  pesewasToJson,
  toPesewas,
} from './money';

describe('money helpers (pesewas as bigint)', () => {
  describe('parseCedis', () => {
    it.each([
      ['0', 0n],
      ['1', 100n],
      ['12.5', 1250n],
      ['12.50', 1250n],
      ['0.01', 1n],
      ['1,250.75', 125075n],
      [' 5000 ', 500000n],
    ])('parses "%s" as %p pesewas', (input, expected) => {
      expect(parseCedis(input)).toBe(expected);
    });

    it.each(['12.505', '-1', 'abc', '', '1.2.3', '1e3', '.50', '12.'])(
      'rejects "%s" instead of rounding or guessing',
      (input) => {
        expect(() => parseCedis(input)).toThrow(InvalidAmountError);
      },
    );

    it('avoids the classic floating-point error (0.1 + 0.2)', () => {
      expect(parseCedis('0.10') + parseCedis('0.20')).toBe(parseCedis('0.30'));
    });
  });

  describe('toPesewas', () => {
    it('accepts whole numbers, bigints and digit strings', () => {
      expect(toPesewas(150)).toBe(150n);
      expect(toPesewas(150n)).toBe(150n);
      expect(toPesewas('150')).toBe(150n);
    });

    it('rejects fractions and unsafe numbers', () => {
      expect(() => toPesewas(1.5)).toThrow(InvalidAmountError);
      expect(() => toPesewas(Number.MAX_SAFE_INTEGER + 2)).toThrow(InvalidAmountError);
      expect(() => toPesewas('1.5')).toThrow(InvalidAmountError);
    });
  });

  describe('formatCedis', () => {
    it.each([
      [0n, 'GH¢ 0.00'],
      [5n, 'GH¢ 0.05'],
      [123450n, 'GH¢ 1,234.50'],
      [10000000n, 'GH¢ 100,000.00'],
      [-500n, '-GH¢ 5.00'],
    ])('formats %p as "%s"', (amount, expected) => {
      expect(formatCedis(amount)).toBe(expected);
    });
  });

  describe('applyBasisPoints', () => {
    it('computes 1% of GH¢100 as GH¢1', () => {
      expect(applyBasisPoints(10000n, 100)).toBe(100n);
    });

    it('rounds half up to the nearest pesewa', () => {
      expect(applyBasisPoints(50n, 100)).toBe(1n); // 0.5 pesewa → 1
      expect(applyBasisPoints(49n, 100)).toBe(0n); // 0.49 pesewa → 0
    });

    it('returns zero for a zero rate', () => {
      expect(applyBasisPoints(123456n, 0)).toBe(0n);
    });

    it('rejects fractional or negative rates', () => {
      expect(() => applyBasisPoints(100n, 1.5)).toThrow(InvalidAmountError);
      expect(() => applyBasisPoints(100n, -1)).toThrow(InvalidAmountError);
    });
  });

  it('assertPositive rejects zero and negative amounts', () => {
    expect(() => assertPositive(0n)).toThrow(InvalidAmountError);
    expect(() => assertPositive(-1n)).toThrow(InvalidAmountError);
    expect(() => assertPositive(1n)).not.toThrow();
  });

  it('pesewasToJson refuses values that would lose precision', () => {
    expect(pesewasToJson(500000n)).toBe(500000);
    expect(() => pesewasToJson(2n ** 60n)).toThrow(InvalidAmountError);
  });
});
