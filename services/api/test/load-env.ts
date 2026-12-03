// Loads .env for integration tests (services/api/.env first, then the repo root .env).
// In CI, DATABASE_URL comes from the workflow instead.
import { config } from 'dotenv';

config({ path: ['.env', '../../.env'], quiet: true });
