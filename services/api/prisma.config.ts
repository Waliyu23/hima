// Prisma CLI configuration (Prisma 7+).
// Prisma no longer reads .env by itself, so we load it here: services/api/.env if present,
// then the shared .env at the repo root. Real environment variables always win.
import { config as loadEnv } from 'dotenv';
import { defineConfig } from 'prisma/config';

loadEnv({ path: ['.env', '../../.env'], quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Optional for `prisma generate`; required for migrate/seed.
    url: process.env.DATABASE_URL,
  },
});
