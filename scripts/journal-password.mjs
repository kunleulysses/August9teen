// Read a password from stdin so it is never passed as a command-line argument.
import { randomBytes, scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
const password = readFileSync(0, 'utf8').replace(/\r?\n$/, '');
if (!password || password.length > 1024) throw new Error('Supply a password of 1 to 1024 characters on standard input.');
const salt = randomBytes(16);
console.log(['s1', salt.toString('hex'), scryptSync(password, salt, 32).toString('hex')].join(':'));
