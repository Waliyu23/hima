import { z } from 'zod';

const schema = z.object({
  MOCKS_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  /** Base delay added to every mock call, to behave like a real network hop. */
  MOCK_LATENCY_MS: z.coerce.number().int().min(0).default(0),
  /** Extra random delay from 0 up to this value. */
  MOCK_LATENCY_JITTER_MS: z.coerce.number().int().min(0).default(0),
  /** Share of calls (0–1) that fail with a simulated outage. */
  MOCK_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0),
});

export type MockEnv = z.infer<typeof schema>;

/** Read and check the mock settings from the environment. */
export function loadMockEnv(env: NodeJS.ProcessEnv = process.env): MockEnv {
  const result = schema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid mock environment variables:\n${problems.join('\n')}`);
  }
  return result.data;
}

export const MOCK_ENV = Symbol('MOCK_ENV');
