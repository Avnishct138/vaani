#!/usr/bin/env node
// LIVE check on the deployed teom worker: /vaani route + real NVIDIA call through the proxy.
const { chromium } = await import(process.env.PLAYWRIGHT_PATH || '/usr/local/lib/node_modules/playwright/index.mjs');

const BASE = 'https://teom.avnishchandrathapliyal.workers.dev';
const KEY = process.env.NVAPI_KEY || '';
const shots = '/workspace/vaani/shots/';

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'hi-IN' });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(BASE + '/vaani/', { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
const ok = (n, p, x) => console.log((p ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  — ' + x : ''));

const counts = await page.evaluate(() => ({
  title: document.querySelectorAll('.title').length,
  orbs: document.querySelectorAll('.orb').length,
  rail: document.querySelectorAll('#railLine').length,
  code: document.querySelectorAll('.code pre').length,
  agent: document.querySelectorAll('.teom-agent, #teom-agent, [class*=agent]').length,
}));
ok('live: title ek baar', counts.title === 1);
ok('live: paanch orb', counts.orbs === 5);
ok('live: rail line', counts.rail === 1);
ok('live: code panel', counts.code === 1);
ok('live: NEXI agent inject nahi hua', counts.agent === 0, String(counts.agent));

// real key daal do (browser me, jaise user karega)
await page.evaluate((key) => {
  var c = JSON.parse(localStorage.getItem('vaani.config.v1') || '{}');
  c.provider = 'nvidia';
  c.nvidia = Object.assign({ baseUrl: 'https://integrate.api.nvidia.com/v1', chatModel: 'nvidia/nemotron-3.5-bolt-e4b' }, c.nvidia || {});
  c.nvidia.apiKey = key;
  localStorage.setItem('vaani.config.v1', JSON.stringify(c));
}, KEY);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(900);

// rail hold
const box = await page.locator('#railLine').boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.waitForTimeout(800);
await page.mouse.up();
await page.waitForTimeout(2500);
const cards = await page.locator('.rail-card').count();
ok('live: rail se model cards aaye', cards >= 8, String(cards));
const cats = await page.evaluate(() => Array.from(document.querySelectorAll('.rail-chip')).map((c) => c.textContent).join('|'));
ok('live: श्रेणियाँ', /वीडियो/.test(cats) && /बात/.test(cats), cats);
await page.screenshot({ path: shots + 'live-rail.png' });

// real chat through the live proxy
await page.locator('#railClose').click();
await page.waitForTimeout(400);
await page.fill('#input', 'एक वाक्य में अपना परिचय दो।');
await page.click('#sendBtn');
await page.waitForTimeout(9000);
const answer = await page.evaluate(() => {
  var b = document.querySelectorAll('.msg.is-ai .msg-bubble');
  return b.length ? b[b.length - 1].textContent : '';
});
ok('live: NVIDIA se asal jawab aaya', answer.length > 10 && !/error|invalid|403|404/i.test(answer), answer.slice(0, 120));
await page.screenshot({ path: shots + 'live-chat.png' });

ok('live: koi console error nahi', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
