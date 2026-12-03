import { readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import {
  DEFAULT_PRODUCT_CONFIG_PATH,
  getTier,
  loadProductConfig,
  parseProductConfig,
  ProductConfigError,
} from './product-config';

/** A fresh, editable copy of the real config file for "what if" tests. */
function rawConfig(): any {
  return parseYaml(readFileSync(DEFAULT_PRODUCT_CONFIG_PATH, 'utf8'));
}

describe('product config (config/product.yaml)', () => {
  const config = loadProductConfig();

  it('has the tier limits agreed in CLAUDE.md (pesewas)', () => {
    expect(getTier(config, 1)).toMatchObject({
      maxBalancePesewas: 500_000n, // GH¢5,000
      dailyTransactionLimitPesewas: 200_000n, // GH¢2,000
    });
    expect(getTier(config, 2)).toMatchObject({
      maxBalancePesewas: 2_000_000n, // GH¢20,000
      dailyTransactionLimitPesewas: 500_000n, // GH¢5,000
    });
    expect(getTier(config, 3)).toMatchObject({
      maxBalancePesewas: 10_000_000n, // GH¢100,000
      dailyTransactionLimitPesewas: 2_500_000n, // GH¢25,000
    });
  });

  it('has no unverified tier: every tier requires Ghana Card, NIA face match and liveness', () => {
    for (const tier of config.tiers) {
      expect(tier.requires).toEqual(
        expect.arrayContaining(['GHANA_CARD', 'NIA_FACE_MATCH', 'LIVENESS']),
      );
    }
  });

  it('keeps the e-levy switched off at zero (repealed 2 April 2025)', () => {
    const eLevy = config.tax.rules.find((r) => r.code === 'E_LEVY');
    expect(eLevy).toBeDefined();
    expect(eLevy!.enabled).toBe(false);
    expect(eLevy!.basisPoints).toBe(0);
  });

  it('locks after 3 wrong PINs and allows one active device', () => {
    expect(config.security.maxPinAttempts).toBe(3);
    expect(config.security.maxActiveDevicesPerUser).toBe(1);
  });

  it('rejects a fractional money value', () => {
    const raw = rawConfig();
    raw.tiers[0].maxBalancePesewas = 5000.5;
    expect(() => parseProductConfig(raw)).toThrow(/whole number of pesewas/);
  });

  it('rejects a missing tier', () => {
    const raw = rawConfig();
    raw.tiers = raw.tiers.slice(0, 2);
    expect(() => parseProductConfig(raw)).toThrow(ProductConfigError);
  });

  it('rejects tiers whose limits go down as the tier goes up', () => {
    const raw = rawConfig();
    raw.tiers[1].dailyTransactionLimitPesewas = 100;
    expect(() => parseProductConfig(raw)).toThrow(/daily limit is lower/);
  });

  it('rejects a review score at or above the pass score', () => {
    const raw = rawConfig();
    raw.onboarding.faceMatchReviewScore = 0.9;
    expect(() => parseProductConfig(raw)).toThrow(/faceMatchReviewScore/);
  });

  it('gives a clear error when the file is missing', () => {
    expect(() => loadProductConfig('does-not-exist.yaml')).toThrow(/Cannot read product config/);
  });
});
