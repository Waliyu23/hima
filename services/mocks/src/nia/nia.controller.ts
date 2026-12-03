import { Body, Controller, HttpCode, NotFoundException, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { ghanaCardNumber } from '../common/fields';
import { parseBody } from '../common/validation';
import { FaceScenario, findNiaRecord } from '../data/nia-registry';

const SCENARIO_SCORES: Record<FaceScenario, number> = {
  MATCH: 0.93,
  BORDERLINE: 0.72,
  NO_MATCH: 0.28,
};

/** Below this score the mock returns no personal data, so an impostor learns nothing. */
const MIN_SCORE_TO_RETURN_DATA = 0.6;

const verifySchema = z.object({
  ghanaCardNumber,
  /** The live selfie (base64). The mock does not look at the image itself. */
  selfieImage: z.string().min(16, 'selfieImage is required'),
});

/**
 * Simulated NIA Identity Verification System Platform (IVSP).
 *
 * The real IVSP compares the live selfie against the NIA biometric register. This mock returns
 * a match score decided by the card's test scenario (see data/nia-registry.ts). Hima's API
 * decides pass / review / fail from the score using its own thresholds.
 *
 * Header x-mock-face-scenario: MATCH | BORDERLINE | NO_MATCH overrides the scenario, e.g. to
 * simulate an impostor presenting someone else's card in FAR/FRR experiments.
 */
@Controller('nia/ivsp')
export class NiaController {
  @Post('verify')
  @HttpCode(200)
  verify(@Body() body: unknown, @Req() req: Request) {
    const input = parseBody(verifySchema, body);
    const record = findNiaRecord(input.ghanaCardNumber);
    if (!record) {
      throw new NotFoundException({
        error: 'CARD_NOT_FOUND',
        message: 'No record for this Ghana Card number',
      });
    }

    const override = req.header('x-mock-face-scenario');
    const scenario: FaceScenario =
      override === 'MATCH' || override === 'BORDERLINE' || override === 'NO_MATCH'
        ? override
        : record.faceScenario;
    const matchScore = SCENARIO_SCORES[scenario];

    return {
      requestId: randomUUID(),
      ghanaCardNumber: record.ghanaCardNumber,
      matchScore,
      person:
        matchScore >= MIN_SCORE_TO_RETURN_DATA
          ? {
              fullName: record.fullName,
              dateOfBirth: record.dateOfBirth,
              gender: record.gender,
              nationality: record.nationality,
            }
          : null,
      checkedAt: new Date().toISOString(),
    };
  }
}
