import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

const base = new URL(process.env.JOURNAL_BASE_URL || 'http://127.0.0.1:3080');
const user = process.env.JOURNAL_USER;
const password = process.env.JOURNAL_PASSWORD;
if (!user || !password) throw new Error('Set JOURNAL_USER and JOURNAL_PASSWORD for a disposable operator account.');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
try {
  const page = await browser.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.pathname.startsWith('/api/')) requests.push([url.pathname, response.status()]);
  });
  await page.route('**/*', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
  async function signIn() {
    await page.getByLabel('Username').fill(user);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('heading', { name: 'Field notes' }).waitFor();
  }

  const title = 'Journal check ' + randomUUID();
  const reflection = 'I am curious and excited about how tonight’s rehearsal will sound.';
  await page.goto(base.href);
  await signIn();
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByLabel('Reflection', { exact: true }).fill(reflection);
  await page.getByRole('button', { name: 'Read emotional cues' }).click();
  await page.getByText('Keyword reading: curiosity', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Save entry' }).click();
  await page.getByRole('heading', { name: title, exact: true }).waitFor();
  await page.getByText('Encoded sequence', { exact: true }).click();
  const sequence = await page.locator('article code').innerText();
  assert.ok(sequence.length > 0);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn();
  await page.getByRole('button', { name: title, exact: true }).click();
  await page.getByText(reflection, { exact: true }).waitFor();
  await page.getByText('Encoded sequence', { exact: true }).click();
  assert.equal(await page.locator('article code').innerText(), sequence);
  assert.deepEqual(errors, []);
  for (const [path, status] of [['/api/login', 200], ['/api/core/context', 200], ['/api/realities', 201]]) {
    assert.ok(requests.some(([seen, code]) => seen === path && code === status), 'Missing response for ' + path);
  }
  console.log('PASS: sign in, classify reflection, encode and save, sign out, sign in, reopen text and identical sequence.');
} finally {
  await browser.close();
}
