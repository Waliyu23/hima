/**
 * Loads and checks config/product.yaml (tiers, limits, fees, tax, security settings).
 *
 * Limits and fees come from this file, never from code. If the file is missing a value or has
 * a wrong one, the API refuses to start and says what is wrong.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

/** Every transaction type that can carry a fee or tax. */
export const CHARGEABLE_TYPES = [
  'P2P_TRANSFER',
  'QR_PAYMENT',
  'TOPUP_MMI',
  'TOPUP_GIP',
  'WITHDRAWAL_MMI',
  'WITHDRAWAL_GIP',
  'BILL_PAYMENT',
] as const;
export type ChargeableType = (typeof CHARGEABLE_TYPES)[number];

// Money in config is whole pesewas; we turn it into bigint straight away.
const pesewas = z
  .number()
  .int('must be a whole number of pesewas')
  .nonnegative()
  .refine(Number.isSafeInteger, 'too large')
  .transform((n) => BigInt(n));
const basisPoints = z.number().int().min(0).max(10000);

const tierSchema = z.object({
  tier: z.number().int().min(1).max(3),
  name: z.string().min(1),
  requires: z.array(z.string()).min(1),
  maxBalancePesewas: pesewas,
  dailyTransactionLimitPesewas: pesewas,
});

const feeSchema = z
  .object({
    flatPesewas: pesewas,
    basisPoints,
    minPesewas: pesewas,
    maxPesewas: pesewas,
  })
  .refine((f) => f.maxPesewas === 0n || f.minPesewas <= f.maxPesewas, {
    message: 'minPesewas must not be above maxPesewas',
  });

const taxRuleSchema = z.object({
  code: z.string().regex(/^[A-Z0-9_]+$/),
  description: z.string(),
  enabled: z.boolean(),
  basisPoints,
  appliesTo: z.array(z.enum(CHARGEABLE_TYPES)),
  exemptDailyPesewas: pesewas,
});

export const productConfigSchema = z
  .object({
    currency: z.literal('GHS'),
    tiers: z.array(tierSchema).length(3),
    fees: z.object(
      Object.fromEntries(CHARGEABLE_TYPES.map((t) => [t, feeSchema])) as Record<
        ChargeableType,
        typeof feeSchema
      >,
    ),
    tax: z.object({ rules: z.array(taxRuleSchema) }),
    security: z.object({
      pinLength: z.literal(6),
      maxPinAttempts: z.number().int().min(1).max(10),
      maxActiveDevicesPerUser: z.literal(1),
    }),
    onboarding: z
      .object({
        minimumAgeYears: z.number().int().min(18),
        otpLength: z.number().int().min(4).max(8),
        otpTtlSeconds: z.number().int().positive(),
        maxOtpAttempts: z.number().int().positive(),
        maxFaceMatchAttempts: z.number().int().positive(),
        faceMatchPassScore: z.number().min(0).max(1),
        faceMatchReviewScore: z.number().min(0).max(1),
        consentVersion: z.string().min(1),
      })
      .refine((o) => o.faceMatchReviewScore < o.faceMatchPassScore, {
        message: 'faceMatchReviewScore must be below faceMatchPassScore',
      }),
    transfers: z.object({
      newPayeeWarningPesewas: pesewas,
      newPayeeHoldSeconds: z.number().int().nonnegative(),
    }),
    qr: z.object({
      dynamicQrTtlSeconds: z.number().int().positive(),
      payByShowingRotateSeconds: z.number().int().positive(),
    }),
    idempotency: z.object({
      keyTtlHours: z.number().int().positive(),
    }),
  })
  .superRefine((cfg, ctx) => {
    const tiers = [...cfg.tiers].sort((a, b) => a.tier - b.tier);
    if (tiers.map((t) => t.tier).join() !== '1,2,3') {
      ctx.addIssue({ code: 'custom', path: ['tiers'], message: 'tiers must be exactly 1, 2 and 3' });
      return;
    }
    for (let i = 1; i < tiers.length; i++) {
      if (tiers[i].maxBalancePesewas < tiers[i - 1].maxBalancePesewas) {
        ctx.addIssue({
          code: 'custom',
          path: ['tiers'],
          message: `tier ${tiers[i].tier} balance limit is lower than tier ${tiers[i - 1].tier}`,
        });
      }
      if (tiers[i].dailyTransactionLimitPesewas < tiers[i - 1].dailyTransactionLimitPesewas) {
        ctx.addIssue({
          code: 'custom',
          path: ['tiers'],
          message: `tier ${tiers[i].tier} daily limit is lower than tier ${tiers[i - 1].tier}`,
        });
      }
    }
  });

export type ProductConfig = z.infer<typeof productConfigSchema>;
export type TierConfig = ProductConfig['tiers'][number];

export class ProductConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProductConfigError';
  }
}

/**
 * Default location: config/product.yaml under the folder the API is started from
 * (services/api locally, /app in Docker). Override with PRODUCT_CONFIG_PATH.
 */
export const DEFAULT_PRODUCT_CONFIG_PATH = resolve(process.cwd(), 'config', 'product.yaml');

/** Check an already-parsed object. Throws ProductConfigError listing every problem. */
export function parseProductConfig(raw: unknown): ProductConfig {
  const result = productConfigSchema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    throw new ProductConfigError(`Invalid product config:\n${problems}`);
  }
  return result.data;
}

/** Read and check the YAML file. */
export function loadProductConfig(path: string = DEFAULT_PRODUCT_CONFIG_PATH): ProductConfig {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (err) {
    throw new ProductConfigError(`Cannot read product config at ${path}: ${(err as Error).message}`);
  }
  return parseProductConfig(parseYaml(text));
}

/** Look up one tier's limits. */
export function getTier(config: ProductConfig, tier: number): TierConfig {
  const found = config.tiers.find((t) => t.tier === tier);
  if (!found) throw new ProductConfigError(`No tier ${tier} in product config`);
  return found;
}
