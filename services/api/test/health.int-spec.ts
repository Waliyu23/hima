/**
 * Starts the real Nest app against the test database and calls /health over HTTP.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

describe('GET /health (integration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    // Point at a port where nothing listens, so the mocks check is "down" on purpose.
    process.env.MOCKS_BASE_URL = 'http://127.0.0.1:9';
    // Import after setting the variable: the config module reads the environment on import.
    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('reports the database up and the API degraded while mocks are unreachable', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toMatchObject({
      status: 'degraded',
      checks: { database: 'up', mocks: 'down' },
    });
  });

  it('adds a request ID to every response', async () => {
    const res = await request(app.getHttpServer()).get('/health/live').expect(200);
    expect(res.headers['x-request-id']).toMatch(/^[\w-]{8,64}$/);
  });

  it('keeps a caller-supplied request ID for tracing', async () => {
    const res = await request(app.getHttpServer())
      .get('/health/live')
      .set('x-request-id', 'trace-abc-12345')
      .expect(200);
    expect(res.headers['x-request-id']).toBe('trace-abc-12345');
  });
});
