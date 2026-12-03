import { ConflictException, Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';

export interface StoredTransaction<T> {
  transactionId: string;
  externalRef: string;
  createdAt: string;
  result: T;
}

/**
 * In-memory store that makes the mock rails idempotent, like the real ones should be:
 * sending the same externalRef again returns the first result instead of moving money twice.
 * Reusing an externalRef with a different request is refused (HTTP 409).
 * Data is lost when the mock service restarts; that is fine for a simulator.
 */
@Injectable()
export class IdempotentStore {
  private readonly items = new Map<string, { hash: string; tx: StoredTransaction<unknown> }>();

  /** Returns [transaction, replayed]. */
  run<T>(
    rail: string,
    externalRef: string,
    request: unknown,
    execute: () => T,
  ): [StoredTransaction<T>, boolean] {
    const key = `${rail}:${externalRef}`;
    const hash = createHash('sha256').update(JSON.stringify(request)).digest('hex');
    const existing = this.items.get(key);
    if (existing) {
      if (existing.hash !== hash) {
        throw new ConflictException({
          error: 'EXTERNAL_REF_REUSED',
          message: `externalRef ${externalRef} was already used with a different request`,
        });
      }
      return [existing.tx as StoredTransaction<T>, true];
    }
    const tx: StoredTransaction<T> = {
      transactionId: randomUUID(),
      externalRef,
      createdAt: new Date().toISOString(),
      result: execute(),
    };
    this.items.set(key, { hash, tx });
    return [tx, false];
  }

  find<T>(rail: string, externalRef: string): StoredTransaction<T> | undefined {
    return this.items.get(`${rail}:${externalRef}`)?.tx as StoredTransaction<T> | undefined;
  }
}

/** Small deterministic number from a string, so fake answers are stable between runs. */
export function stableHash(input: string): number {
  return createHash('sha256').update(input).digest().readUInt32BE(0);
}
