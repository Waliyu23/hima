import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import { ghanaPhone } from '../common/fields';
import { parseBody } from '../common/validation';

/** Which network a Ghana number belongs to, from its prefix (after +233). */
export function networkFor(phone: string): 'MTN' | 'TELECEL' | 'AT' | 'UNKNOWN' {
  const prefix = phone.slice(4, 6);
  if (['24', '25', '53', '54', '55', '59'].includes(prefix)) return 'MTN';
  if (['20', '50'].includes(prefix)) return 'TELECEL';
  if (['26', '27', '56', '57'].includes(prefix)) return 'AT';
  return 'UNKNOWN';
}

const simSwapSchema = z.object({ phoneNumber: ghanaPhone });

/**
 * Simulated mobile network operator services.
 * SIM-swap rule for tests: a number ending in 9 had its SIM swapped 6 hours ago; any other
 * number has no recent swap.
 */
@Controller('mno')
export class MnoController {
  @Post('sim-swap-check')
  @HttpCode(200)
  simSwapCheck(@Body() body: unknown) {
    const { phoneNumber } = parseBody(simSwapSchema, body);
    const recentlySwapped = phoneNumber.endsWith('9');
    return {
      phoneNumber,
      network: networkFor(phoneNumber),
      lastSimSwapAt: recentlySwapped ? new Date(Date.now() - 6 * 3600_000).toISOString() : null,
      hoursSinceSwap: recentlySwapped ? 6 : null,
    };
  }
}
