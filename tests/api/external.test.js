import { generateKeyPairSync } from 'node:crypto';
import request from 'supertest';
import jwt from 'jsonwebtoken';

describe('External identity provider', () => {
  let app;
  let sign;
  beforeAll(async () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const issuer = 'https://identity.example.test';
    const audience = 'journal-test';
    Object.assign(process.env, {
      API_AUTH_MODE: 'external',
      API_JWT_ISSUER: issuer,
      API_JWT_AUDIENCE: audience,
      API_JWT_PUBLIC_KEY: publicKey.export({ type: 'spki', format: 'pem' })
    });
    sign = subject => jwt.sign({}, privateKey, { algorithm: 'RS256', subject, issuer, audience, expiresIn: '5m' });
    ({ default: app } = await import('../../server/api/server.js'));
  });
  it('keeps two signed-in journals separate', async () => {
    const first = 'Bearer ' + sign('first');
    const second = 'Bearer ' + sign('second');
    const created = await request(app).post('/realities').set('Authorization', first).send({id: 'Private reflection'});
    expect(created.status).toBe(201);
    const own = await request(app).get('/realities').set('Authorization', first);
    expect(own.body.entries.map(row => row.id)).toEqual([created.body.id]);
    const other = await request(app).get('/realities').set('Authorization', second);
    expect(other.status).toBe(200);
    expect(other.body.entries).toEqual([]);
    const details = await request(app).get('/realities/' + created.body.id).set('Authorization', second);
    expect(details.status).toBe(404);
  });
});
