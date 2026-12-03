import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import { from, Observable, switchMap } from 'rxjs';
import { MOCK_ENV, type MockEnv } from './mock-env';

/**
 * Makes every mock behave a bit like a real outside system:
 * - waits MOCK_LATENCY_MS plus random jitter before answering
 * - fails a share of calls (MOCK_FAILURE_RATE) with HTTP 503 SIMULATED_OUTAGE
 *
 * Tests and experiments can override per request with headers:
 *   x-mock-latency-ms: 250     exact delay for this call
 *   x-mock-fail: true          force a simulated outage for this call
 * /health is never delayed or failed.
 */
@Injectable()
export class SimulationInterceptor implements NestInterceptor {
  constructor(@Inject(MOCK_ENV) private readonly env: MockEnv) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request>();
    if (req.path === '/health') return next.handle();

    const forcedFail = req.header('x-mock-fail') === 'true';
    const latencyHeader = Number(req.header('x-mock-latency-ms'));
    const delayMs =
      Number.isFinite(latencyHeader) && latencyHeader >= 0
        ? Math.min(latencyHeader, 30_000)
        : this.env.MOCK_LATENCY_MS + Math.floor(Math.random() * (this.env.MOCK_LATENCY_JITTER_MS + 1));

    return from(new Promise((resolve) => setTimeout(resolve, delayMs))).pipe(
      switchMap(() => {
        if (forcedFail || Math.random() < this.env.MOCK_FAILURE_RATE) {
          throw new ServiceUnavailableException({
            error: 'SIMULATED_OUTAGE',
            message: 'The simulated outside system is unavailable. Retry later.',
          });
        }
        return next.handle();
      }),
    );
  }
}
