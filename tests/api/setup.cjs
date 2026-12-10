// Every suite starts a fresh in-memory service with disposable test credentials.
const { randomBytes, scryptSync } = require('node:crypto');
const salt = randomBytes(16);
const password = randomBytes(24).toString('hex');
process.env.NODE_ENV = 'test';
process.env.OTEL_SDK_DISABLED = 'true';
process.env.LOG_LEVEL = 'silent';
process.env.STORE_BACKEND = 'memory';
process.env.API_AUTH_MODE = 'operator';
process.env.API_OPERATOR_USER = 'test';
process.env.API_OPERATOR_PASSWORD_HASH = ['s1', salt.toString('hex'), scryptSync(password, salt, 32).toString('hex')].join(':');
process.env.JOURNAL_TEST_PASSWORD = password;
