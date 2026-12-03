import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AmlController } from './aml/aml.controller';
import { BillersController } from './billers/billers.controller';
import { CardIssuerController } from './card-issuer/card-issuer.controller';
import { IdempotentStore } from './common/idempotent-store';
import { loadMockEnv, MOCK_ENV } from './common/mock-env';
import { SimulationInterceptor } from './common/simulation.interceptor';
import { GhqrController, GipController, MmiController } from './ghipss/ghipss.controllers';
import { HealthController } from './health.controller';
import { MnoController } from './mno/mno.controller';
import { NiaController } from './nia/nia.controller';
import { SmsController, SmsOutbox } from './sms/sms.controller';

@Module({
  controllers: [
    HealthController,
    NiaController,
    MnoController,
    SmsController,
    AmlController,
    MmiController,
    GipController,
    GhqrController,
    CardIssuerController,
    BillersController,
  ],
  providers: [
    { provide: MOCK_ENV, useFactory: () => loadMockEnv() },
    { provide: APP_INTERCEPTOR, useClass: SimulationInterceptor },
    IdempotentStore,
    SmsOutbox,
  ],
})
export class AppModule {}
