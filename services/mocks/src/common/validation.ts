import { BadRequestException } from '@nestjs/common';
import type { z } from 'zod';

/** Check a request body against a zod schema; reply 400 with the problems if it does not fit. */
export function parseBody<S extends z.ZodType>(schema: S, body: unknown): z.infer<S> {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new BadRequestException({
      error: 'INVALID_REQUEST',
      problems: result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
  }
  return result.data;
}
