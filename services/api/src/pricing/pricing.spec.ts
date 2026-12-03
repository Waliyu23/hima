import { loadProductConfig, ProductConfig } from '../config/product-config';
import { calculateCharges, calculateFee } from './pricing';

describe('fee and tax engine', () => {
  const config = loadProductConfig();

  /** Copy of the real config with the e-levy switched back on at its old 1% rate. */
  function withOldELevy(exemptDailyPesewas = 0n): ProductConfig {
    return {
      ...config,
      tax: {
        rules: config.tax.rules.map((r) =>
          r.code === 'E_LEVY' ? { ...r, enabled: true, basisPoints: 100, exemptDailyPesewas } : r,
        ),
      },
    };
  }

  it('charges no tax today (no e-levy) and no fee with the current config', () => {
    const charges = calculateCharges(config, 'P2P_TRANSFER', 100_000n);
    expect(charges).toEqual({
      feePesewas: 0n,
      taxes: [],
      totalTaxPesewas: 0n,
      totalDebitPesewas: 100_000n,
    });
  });

  it('can switch a levy on through config alone, without code changes', () => {
    const charges = calculateCharges(withOldELevy(), 'P2P_TRANSFER', 100_000n); // GH¢1,000
    expect(charges.totalTaxPesewas).toBe(1_000n); // 1% = GH¢10
    expect(charges.totalDebitPesewas).toBe(101_000n);
    expect(charges.taxes[0].code).toBe('E_LEVY');
  });

  it('only taxes the types a rule applies to', () => {
    const charges = calculateCharges(withOldELevy(), 'TOPUP_MMI', 100_000n);
    expect(charges.totalTaxPesewas).toBe(0n);
  });

  it('respects a daily exempt allowance', () => {
    const cfg = withOldELevy(10_000n); // first GH¢100 a day is exempt
    expect(calculateCharges(cfg, 'P2P_TRANSFER', 30_000n).totalTaxPesewas).toBe(200n); // 1% of GH¢200
    expect(
      calculateCharges(cfg, 'P2P_TRANSFER', 30_000n, { alreadySentTodayPesewas: 50_000n })
        .totalTaxPesewas,
    ).toBe(300n); // allowance already used up
  });

  it('applies flat + percentage fees within min and max', () => {
    const cfg: ProductConfig = {
      ...config,
      fees: {
        ...config.fees,
        WITHDRAWAL_MMI: { flatPesewas: 50n, basisPoints: 50, minPesewas: 100n, maxPesewas: 1_000n },
      },
    };
    expect(calculateFee(cfg, 'WITHDRAWAL_MMI', 1_000n)).toBe(100n); // 50 + 5 → raised to min 100
    expect(calculateFee(cfg, 'WITHDRAWAL_MMI', 100_000n)).toBe(550n); // 50 + 500
    expect(calculateFee(cfg, 'WITHDRAWAL_MMI', 1_000_000n)).toBe(1_000n); // capped at max
  });
});
