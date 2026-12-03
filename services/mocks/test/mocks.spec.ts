/**
 * Starts the mock service in memory and calls each simulated system over HTTP.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('mock outside systems', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    process.env.MOCK_LATENCY_MS = '0';
    process.env.MOCK_LATENCY_JITTER_MS = '0';
    process.env.MOCK_FAILURE_RATE = '0';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /health says it is a simulator', async () => {
    const res = await http.get('/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.notice).toMatch(/SIMULATED/);
  });

  describe('NIA IVSP face match', () => {
    const selfieImage = 'ZmFrZS1zZWxmaWUtaW1hZ2UtZGF0YQ==';

    it('matches a genuine person and returns their NIA data', async () => {
      const res = await http
        .post('/nia/ivsp/verify')
        .send({ ghanaCardNumber: 'GHA-990000005-5', selfieImage })
        .expect(200);
      expect(res.body.matchScore).toBeGreaterThanOrEqual(0.8);
      expect(res.body.person).toEqual({
        fullName: 'Abena Konadu Darko',
        dateOfBirth: '2001-05-09',
        gender: 'FEMALE',
        nationality: 'GHANAIAN',
      });
    });

    it('returns a borderline score for the manual-review test card', async () => {
      const res = await http
        .post('/nia/ivsp/verify')
        .send({ ghanaCardNumber: 'GHA-990000006-6', selfieImage })
        .expect(200);
      expect(res.body.matchScore).toBeGreaterThan(0.65);
      expect(res.body.matchScore).toBeLessThan(0.8);
    });

    it('returns no personal data when the face does not match (impostor)', async () => {
      const res = await http
        .post('/nia/ivsp/verify')
        .set('x-mock-face-scenario', 'NO_MATCH')
        .send({ ghanaCardNumber: 'GHA-990000001-1', selfieImage })
        .expect(200);
      expect(res.body.matchScore).toBeLessThan(0.5);
      expect(res.body.person).toBeNull();
    });

    it('replies 404 for an unknown card and 400 for a bad format', async () => {
      await http
        .post('/nia/ivsp/verify')
        .send({ ghanaCardNumber: 'GHA-111111111-1', selfieImage })
        .expect(404);
      const bad = await http
        .post('/nia/ivsp/verify')
        .send({ ghanaCardNumber: 'GHA-1234', selfieImage })
        .expect(400);
      expect(bad.body.problems[0].field).toBe('ghanaCardNumber');
    });
  });

  describe('SMS gateway', () => {
    it('records sent messages in the outbox instead of sending them', async () => {
      await http
        .post('/sms/send')
        .send({ to: '+233200000005', message: 'Your Hima code is 123456' })
        .expect(200);
      const res = await http.get('/sms/outbox').query({ to: '+233200000005' }).expect(200);
      expect(res.body.messages[0].message).toBe('Your Hima code is 123456');
    });
  });

  it('MNO SIM-swap check flags numbers ending in 9 as recently swapped', async () => {
    const swapped = await http.post('/mno/sim-swap-check').send({ phoneNumber: '+233240000009' });
    expect(swapped.body).toMatchObject({ network: 'MTN', hoursSinceSwap: 6 });
    const clean = await http.post('/mno/sim-swap-check').send({ phoneNumber: '+233240000001' });
    expect(clean.body.lastSimSwapAt).toBeNull();
  });

  it('AML screening flags the fake PEP and clears everyone else', async () => {
    const hit = await http.post('/aml/screen').send({ fullName: 'Esi Nyarko Appiah' }).expect(200);
    expect(hit.body.decision).toBe('POTENTIAL_MATCH');
    const clear = await http.post('/aml/screen').send({ fullName: 'Abena Konadu Darko' });
    expect(clear.body.decision).toBe('CLEAR');
  });

  describe('GhIPSS MMI', () => {
    it('looks up the wallet holder name before a transfer', async () => {
      const res = await http
        .post('/ghipss/mmi/name-enquiry')
        .send({ network: 'MTN', msisdn: '+233240000001' })
        .expect(200);
      expect(res.body.accountName).toMatch(/^\w+ \w+$/);
    });

    it('never moves money twice for the same externalRef', async () => {
      const body = {
        externalRef: 'topup-test-0001',
        network: 'MTN',
        msisdn: '+233240000001',
        amountPesewas: 5_000,
      };
      const first = await http.post('/ghipss/mmi/debit-requests').send(body).expect(200);
      const again = await http.post('/ghipss/mmi/debit-requests').send(body).expect(200);
      expect(first.body.replayed).toBe(false);
      expect(again.body.replayed).toBe(true);
      expect(again.body.transactionId).toBe(first.body.transactionId);
    });

    it('refuses an externalRef reused with a different amount (409)', async () => {
      const body = { externalRef: 'topup-test-0002', network: 'MTN', msisdn: '+233240000001' };
      await http.post('/ghipss/mmi/debit-requests').send({ ...body, amountPesewas: 100 }).expect(200);
      await http.post('/ghipss/mmi/debit-requests').send({ ...body, amountPesewas: 999 }).expect(409);
    });

    it('rejects fractional pesewas', async () => {
      await http
        .post('/ghipss/mmi/credits')
        .send({ externalRef: 'wd-test-0001', network: 'AT', msisdn: '+233260000001', amountPesewas: 10.5 })
        .expect(400);
    });

    it('simulates a customer declining the approval prompt', async () => {
      const res = await http.post('/ghipss/mmi/debit-requests').send({
        externalRef: 'topup-test-0003',
        network: 'TELECEL',
        msisdn: '+233200000008',
        amountPesewas: 1_000,
      });
      expect(res.body.result).toMatchObject({ status: 'FAILED', reason: 'CUSTOMER_DECLINED' });
    });
  });

  it('GhIPSS GIP looks up an account name and sends a transfer', async () => {
    const name = await http
      .post('/ghipss/gip/name-enquiry')
      .send({ bankCode: '990101', accountNumber: '0012345678' })
      .expect(200);
    expect(name.body.accountName).toBeTruthy();
    const tx = await http
      .post('/ghipss/gip/transfers')
      .send({ externalRef: 'gip-test-0001', bankCode: '990101', accountNumber: '0012345678', amountPesewas: 20_000 })
      .expect(200);
    expect(tx.body.result.status).toBe('SUCCESSFUL');
  });

  it('card issuer issues a virtual Visa card without exposing the full number', async () => {
    const res = await http
      .post('/card-issuer/cards')
      .send({ customerRef: 'user-1', type: 'VIRTUAL' })
      .expect(201);
    expect(res.body.last4).toMatch(/^\d{4}$/);
    expect(res.body).not.toHaveProperty('pan');
    const frozen = await http
      .patch(`/card-issuer/cards/${res.body.cardId}/status`)
      .send({ status: 'FROZEN' })
      .expect(200);
    expect(frozen.body.status).toBe('FROZEN');
  });

  it('billers validate an account and return a prepaid electricity token', async () => {
    await http.post('/billers/ECG_PREPAID/validate').send({ accountNumber: 'P12345678' }).expect(200);
    const paid = await http
      .post('/billers/ECG_PREPAID/payments')
      .send({ externalRef: 'bill-test-0001', accountNumber: 'P12345678', amountPesewas: 5_000 })
      .expect(200);
    expect(paid.body.result.token).toMatch(/^\d{4}(-\d{4}){4}$/);
  });

  describe('network simulation', () => {
    it('can force a simulated outage on any call', async () => {
      const res = await http
        .post('/aml/screen')
        .set('x-mock-fail', 'true')
        .send({ fullName: 'Ama Owusu' })
        .expect(503);
      expect(res.body.error).toBe('SIMULATED_OUTAGE');
    });

    it('can add a set delay to a call', async () => {
      const started = Date.now();
      await http.get('/billers').set('x-mock-latency-ms', '200').expect(200);
      expect(Date.now() - started).toBeGreaterThanOrEqual(190);
    });
  });
});
