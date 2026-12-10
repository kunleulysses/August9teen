import '../../shared/secretBootstrap.js';
import 'express-async-errors';
import '../common/tracing.js';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import logger from '../common/logger.js';
import config from '../common/config.js';
import { generateId } from '../common/id.js';
import routes from './routes/index.js';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yamljs';
import { authMiddleware, loginRoute, authMode } from './auth.js';
import { register as metricsRegister } from './metrics.js';

const app = express();

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"]
    }
  }
}));

// global rate limiter (for all routes)
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, rate limit exceeded' },
  })
);

// Per-route rate limiters
const loginLimiter = rateLimit({ windowMs: 15*60*1000, max:10, message:{error:'Too many logins'} });
const createLimiter = rateLimit({ windowMs: 15*60*1000, max:30, message:{error:'Rate limit'} });

app.use((req, res, next) => {
  req.id = generateId();
  req.startTime = Date.now();
  logger.info({ reqId: req.id, method: req.method, url: req.url }, 'Request start');
  res.on('finish', () => {
    logger.info({ reqId: req.id, status: res.statusCode, duration: Date.now() - req.startTime }, 'Request finish');
  });
  next();
});

app.use(express.json());

const openApiDocument = YAML.load(new URL('./openapi.yaml', import.meta.url).pathname);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));

// Auth routes and middleware
app.get('/auth/method', (_req, res) => res.json({ mode: authMode }));
app.post('/login', loginLimiter, loginRoute);
app.use(authMiddleware);
app.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.get('/core/status', async (_req, res) => {
  try {
    const base = new URL(process.env.CORE_URL || 'http://127.0.0.1:5005');
    const result = await fetch(new URL('/status', base), { signal: AbortSignal.timeout(3000), redirect: 'error' });
    if (!result.ok) throw new Error('unavailable');
    const core = await result.json();
    if (typeof core.ready !== 'boolean') throw new Error('unknown status');
    res.json({ ready: core.ready, service: 'featherweight-core', mode: String(core.mode || 'unknown') });
  } catch {
    res.status(503).json({ error: 'Core status unavailable' });
  }
});

app.post('/core/context', async (req, res) => {
  const text = req.body?.text;
  if (typeof text !== 'string' || !text.trim() || text.length > 4000) return res.status(400).json({ error: 'Enter 1 to 4000 characters' });
  try {
    const endpoint = new URL('/context', process.env.CORE_URL || 'http://127.0.0.1:5005');
    const result = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }), signal: AbortSignal.timeout(5000), redirect: 'error' });
    if (!result.ok) throw new Error('unavailable');
    const value = await result.json();
    if (typeof value.primaryEmotion !== 'string') throw new Error('invalid response');
    res.json({ method: 'keyword', primaryEmotion: value.primaryEmotion });
  } catch {
    res.status(503).json({ error: 'Core analysis unavailable' });
  }
});

// Apply createLimiter specifically to /realities
app.post('/realities', createLimiter);

// Mount all other routes
app.use(routes);

app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', metricsRegister.contentType);
  res.end(await metricsRegister.metrics());
});

app.get('/health', (req, res) => {
  if (config.NODE_ENV !== 'production') {
    logger.debug({ uptime: process.uptime(), memory: process.memoryUsage() }, 'Health metrics');
  }
  res.json({ status: 'ok', backend: config.STORE_BACKEND });
});

app.use((err, req, res, next) => {
  logger.error({ reqId: req.id, err }, 'Unhandled error');
  if (err && err.validation) {
    res.status(400).json({ error: 'validation', details: err.details });
  } else {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(config.PORT, process.env.HOST, () => {
    logger.info(`API listening on port ${config.PORT}`);
  });
}

export default app;
