import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

export type CheckState = 'up' | 'down';

export interface HealthReport {
  /** ok: everything up. degraded: API + database up, mocks down. error: database down. */
  status: 'ok' | 'degraded' | 'error';
  checks: { database: CheckState; mocks: CheckState };
  version: string;
  uptimeSeconds: number;
}

const CHECK_TIMEOUT_MS = 2000;

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async check(): Promise<HealthReport> {
    const [database, mocks] = await Promise.all([this.checkDatabase(), this.checkMocks()]);
    const status = database === 'down' ? 'error' : mocks === 'down' ? 'degraded' : 'ok';
    return {
      status,
      checks: { database, mocks },
      version: process.env.npm_package_version ?? '0.1.0',
      uptimeSeconds: Math.round(process.uptime()),
    };
  }

  private async checkDatabase(): Promise<CheckState> {
    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('database check timed out')), CHECK_TIMEOUT_MS),
        ),
      ]);
      return 'up';
    } catch {
      return 'down';
    }
  }

  private async checkMocks(): Promise<CheckState> {
    try {
      const base = this.config.get('MOCKS_BASE_URL', { infer: true });
      const res = await fetch(new URL('/health', base), {
        signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
      });
      return res.ok ? 'up' : 'down';
    } catch {
      return 'down';
    }
  }
}
