import { Body, Controller, Get, HttpCode, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { randomInt, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { parseBody } from '../common/validation';

interface Card {
  cardId: string;
  customerRef: string;
  network: 'VISA';
  type: 'VIRTUAL';
  last4: string;
  expiryMonth: number;
  expiryYear: number;
  status: 'ACTIVE' | 'FROZEN' | 'CANCELLED';
  createdAt: string;
}

const issueSchema = z.object({ customerRef: z.string().min(1).max(64), type: z.literal('VIRTUAL') });
const statusSchema = z.object({ status: z.enum(['ACTIVE', 'FROZEN', 'CANCELLED']) });

/**
 * Simulated card issuer-processor (sponsor bank holding the Visa BIN — a design assumption).
 * Skeleton for Phase 6: issue a virtual card and change its status. The full card number is
 * never returned; only the last 4 digits.
 */
@Controller('card-issuer/cards')
export class CardIssuerController {
  private readonly cards = new Map<string, Card>();

  @Post()
  @HttpCode(201)
  issue(@Body() body: unknown) {
    const { customerRef, type } = parseBody(issueSchema, body);
    const now = new Date();
    const card: Card = {
      cardId: randomUUID(),
      customerRef,
      network: 'VISA',
      type,
      last4: String(randomInt(0, 10_000)).padStart(4, '0'),
      expiryMonth: now.getUTCMonth() + 1,
      expiryYear: now.getUTCFullYear() + 3,
      status: 'ACTIVE',
      createdAt: now.toISOString(),
    };
    this.cards.set(card.cardId, card);
    return card;
  }

  @Get(':cardId')
  get(@Param('cardId') cardId: string) {
    const card = this.cards.get(cardId);
    if (!card) throw new NotFoundException({ error: 'CARD_NOT_FOUND' });
    return card;
  }

  @Patch(':cardId/status')
  setStatus(@Param('cardId') cardId: string, @Body() body: unknown) {
    const card = this.get(cardId);
    if (card.status === 'CANCELLED') return card; // a cancelled card stays cancelled
    card.status = parseBody(statusSchema, body).status;
    return card;
  }
}
