import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { ConsoleLogger, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadMockEnv } from './common/mock-env';

async function bootstrap(): Promise<void> {
  // Local development: read the shared .env at the repo root (Docker passes variables directly).
  for (const file of ['.env', '../../.env']) {
    if (existsSync(file)) {
      process.loadEnvFile(file);
      break;
    }
  }
  const env = loadMockEnv();
  const app = await NestFactory.create(AppModule, {
    logger: new ConsoleLogger({ prefix: 'hima-mocks', json: process.env.LOG_JSON === 'true' }),
  });
  app.enableShutdownHooks();
  await app.listen(env.MOCKS_PORT, '0.0.0.0');
  Logger.log(
    `Mock outside systems on port ${env.MOCKS_PORT} (latency ${env.MOCK_LATENCY_MS}+${env.MOCK_LATENCY_JITTER_MS} ms, failure rate ${env.MOCK_FAILURE_RATE})`,
    'Bootstrap',
  );
}

void bootstrap();
