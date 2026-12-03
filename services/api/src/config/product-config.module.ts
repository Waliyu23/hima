import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from './env';
import { loadProductConfig, ProductConfig } from './product-config';

/** Injection token for the checked product config (tiers, limits, fees, tax). */
export const PRODUCT_CONFIG = Symbol('PRODUCT_CONFIG');
export type { ProductConfig };

@Global()
@Module({
  providers: [
    {
      provide: PRODUCT_CONFIG,
      inject: [ConfigService],
      useFactory: (env: ConfigService<Env, true>): ProductConfig =>
        loadProductConfig(env.get('PRODUCT_CONFIG_PATH', { infer: true }) ?? undefined),
    },
  ],
  exports: [PRODUCT_CONFIG],
})
export class ProductConfigModule {}
