import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RequestLoggingMiddleware } from './common/request-logging.middleware';
import { validateEnv } from './config/env';
import { ProductConfigModule } from './config/product-config.module';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // One .env at the repo root is shared by the API, mocks and Docker Compose.
      // A services/api/.env, if present, wins. Real environment variables win over both.
      envFilePath: ['.env', '../../.env'],
      validate: validateEnv,
    }),
    ProductConfigModule,
    PrismaModule,
    HealthModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestLoggingMiddleware).forRoutes('*path');
  }
}
