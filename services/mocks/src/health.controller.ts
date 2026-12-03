import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  health() {
    return {
      status: 'ok',
      service: 'hima-mocks',
      notice: 'SIMULATED outside systems with test data only. No real money moves.',
    };
  }
}
