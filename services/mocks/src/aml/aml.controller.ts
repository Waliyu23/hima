import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { parseBody } from '../common/validation';

/** FAKE watchlist entries. These people do not exist. */
const WATCHLIST = [
  { name: 'Esi Nyarko Appiah', list: 'PEP', reason: 'Fake politically exposed person (test)' },
  { name: 'Kwabena Asare Fosu', list: 'SANCTIONS', reason: 'Fake sanctions entry (test)' },
] as const;

const screenSchema = z.object({
  fullName: z.string().min(2),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

function tokens(name: string): string[] {
  return name.toLowerCase().split(/\s+/).filter(Boolean);
}

/**
 * Simulated AML screening (sanctions, PEP, adverse media).
 * A hit means every word of a watchlist name appears in the screened name.
 */
@Controller('aml')
export class AmlController {
  @Post('screen')
  @HttpCode(200)
  screen(@Body() body: unknown) {
    const { fullName } = parseBody(screenSchema, body);
    const words = new Set(tokens(fullName));
    const hits = WATCHLIST.filter((w) => tokens(w.name).every((t) => words.has(t))).map((w) => ({
      list: w.list,
      matchedName: w.name,
      reason: w.reason,
      score: 0.95,
    }));
    return {
      screeningId: randomUUID(),
      decision: hits.length > 0 ? 'POTENTIAL_MATCH' : 'CLEAR',
      hits,
      screenedAt: new Date().toISOString(),
    };
  }
}
