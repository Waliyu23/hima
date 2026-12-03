import { Body, Controller, Get, HttpCode, Injectable, Post, Query } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { ghanaPhone } from '../common/fields';
import { parseBody } from '../common/validation';

export interface SmsMessage {
  messageId: string;
  to: string;
  senderId: string;
  message: string;
  sentAt: string;
}

const MAX_KEPT = 500;

/** Keeps the latest messages in memory. No real SMS is ever sent. */
@Injectable()
export class SmsOutbox {
  private readonly messages: SmsMessage[] = [];

  add(msg: SmsMessage): void {
    this.messages.push(msg);
    if (this.messages.length > MAX_KEPT) this.messages.shift();
  }

  list(to?: string, limit = 20): SmsMessage[] {
    return this.messages
      .filter((m) => !to || m.to === to)
      .slice(-limit)
      .reverse();
  }
}

const sendSchema = z.object({
  to: ghanaPhone,
  message: z.string().min(1).max(480),
  senderId: z.string().max(11).default('HIMA'),
});

/**
 * Simulated SMS gateway (used for OTPs and alerts).
 * During development, read what "was sent" with GET /sms/outbox?to=+233...
 */
@Controller('sms')
export class SmsController {
  constructor(private readonly outbox: SmsOutbox) {}

  @Post('send')
  @HttpCode(200)
  send(@Body() body: unknown) {
    const input = parseBody(sendSchema, body);
    const msg: SmsMessage = { messageId: randomUUID(), ...input, sentAt: new Date().toISOString() };
    this.outbox.add(msg);
    return { messageId: msg.messageId, status: 'DELIVERED' };
  }

  @Get('outbox')
  outboxList(@Query('to') to?: string, @Query('limit') limit?: string) {
    const n = Math.min(Math.max(Number(limit) || 20, 1), 100);
    return { messages: this.outbox.list(to, n) };
  }
}
