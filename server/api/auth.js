import { createPrivateKey, createPublicKey, generateKeyPairSync, scrypt, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import jwt from 'jsonwebtoken';
import { authErrors } from './metrics.js';

const derive = promisify(scrypt);
export const authMode = process.env.API_AUTH_MODE || 'external';
const issuer = process.env.API_JWT_ISSUER || (authMode === 'operator' && 'featherweight-operator');
const audience = process.env.API_JWT_AUDIENCE || (authMode === 'operator' && 'featherweight-api');
const operator = process.env.API_OPERATOR_USER;
const digest = process.env.API_OPERATOR_PASSWORD_HASH || '';
function keyMaterial(name) {
  return process.env[name] || (process.env[name + '_FILE'] && readFileSync(process.env[name + '_FILE'], 'utf8'));
}
let privateKey;
let publicKey;
if (authMode === 'external') {
  const pem = keyMaterial('API_JWT_PUBLIC_KEY');
  if (!pem || !issuer || !audience) throw new Error('Configure the API issuer, audience and RS256 public key.');
  publicKey = createPublicKey(pem);
} else if (authMode === 'operator') {
  if (!operator || !/^s1:[a-f0-9]{32}:[a-f0-9]{64}$/.test(digest)) {
    throw new Error('Operator mode requires API_OPERATOR_USER and a provisioned scrypt password hash.');
  }
  const pem = keyMaterial('API_JWT_PRIVATE_KEY');
  privateKey = pem ? createPrivateKey(pem) : generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  publicKey = createPublicKey(privateKey);
} else {
  throw new Error('API_AUTH_MODE must be external or operator.');
}

export function authMiddleware(req, res, next) {
  if (req.method === 'GET' && req.path === '/health') return next();
  try {
    const token = (req.get('authorization') || '').match(/^Bearer ([^\s]+)$/i)?.[1];
    const claims = jwt.verify(token, publicKey, { algorithms: ['RS256'], issuer, audience });
    if (typeof claims.sub !== 'string' || !claims.sub || !Number.isFinite(claims.exp)) throw new Error('Invalid identity');
    req.user = claims;
    next();
  } catch {
    authErrors.inc();
    res.set('WWW-Authenticate', 'Bearer').status(401).json({ error: 'Authentication required' });
  }
}

export async function loginRoute(req, res) {
  if (authMode !== 'operator') return res.status(405).json({ error: 'Use an access token from the configured issuer.' });
  const { user, password } = req.body || {};
  if (typeof user !== 'string' || typeof password !== 'string' || !password || password.length > 1024) {
    return res.status(400).json({ error: 'A username and password are required' });
  }
  const [, salt, expected] = digest.split(':');
  const actual = await derive(password, Buffer.from(salt, 'hex'), 32);
  if (!timingSafeEqual(Buffer.from(expected, 'hex'), actual) || user !== operator) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = jwt.sign({}, privateKey, { subject: operator, issuer, audience, expiresIn: '1h', algorithm: 'RS256' });
  return res.set('Cache-Control', 'no-store').json({ token });
}
