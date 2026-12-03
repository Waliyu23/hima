/**
 * Environment variables the API needs. Checked once at start-up; the API refuses to start if
 * one is missing or wrong. Secrets come only from the environment / .env (never committed).
 */
import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, 'must be a postgresql:// connection string'),
  /** Base URL of the mock outside systems (NIA, GhIPSS, SMS, ...). */
  MOCKS_BASE_URL: z.url().default('http://localhost:4000'),
  /** Optional override for where config/product.yaml lives. */
  PRODUCT_CONFIG_PATH: z.string().optional(),
  /** Print logs as JSON lines (good for Docker and for collecting latency metrics). */
  LOG_JSON: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type Env = z.infer<typeof envSchema>;

/** Used by Nest's ConfigModule to check process.env at start-up. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${problems}`);
  }
  return result.data;
}
