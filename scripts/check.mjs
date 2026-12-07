#!/usr/bin/env node
/**
 * वाणी — local check (liquid glass build).
 * Static server + Playwright: mobile (390x844 @2x) and desktop renders,
 * element counts, console errors, keys-window round trip, SDF panel.
 */
const { chromium } = await import(process.env.PLAYWRIGHT_PATH || '/usr/local/lib/node_modules/playwright/index.mjs');
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const PORT = 8792;
const root = new URL('../public/', import.meta.url).pathname;
const shots = new URL('../shots/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', root], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));

const report = { consoleErrors: [], checks: [] };
const ok = (name, pass, extra) => {
  report.checks.push({ name, pass: !!pass, extra: extra || '' });
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (extra ? '  — ' + extra : ''));
};

const browser = await chromium.launch();

/* ── mobile ─────────────────────────────────────────── */
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'hi-IN' });
const page = await ctx.newPage();
// The bad-key test deliberately provokes a 400 from the provider — that is
// the app's own error path working, not a broken page.
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) report.consoleErrors.push('mobile: ' + m.text()); });
page.on('pageerror', (e) => report.consoleErrors.push('mobile pageerror: ' + e.message));

await page.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'networkidle' });
await page.waitForTimeout(900);

const c = await page.evaluate(() => ({
  title: document.querySelectorAll('.title').length,
  orbs: document.querySelectorAll('.orb').length,
  orbKeys: document.querySelectorAll('#orbKeys').length,
  orbSign: document.querySelectorAll('#orbSign').length,
  modePill: document.querySelectorAll('#modePill').length,
  composer: document.querySelectorAll('#composer').length,
  code: document.querySelectorAll('.code pre').length,
  codeFile: (document.getElementById('codeFile') || {}).textContent,
  canvas: !!document.getElementById('sceneCanvas'),
  dupeIds: (() => {
    const seen = {}, dupes = [];
    document.querySelectorAll('[id]').forEach((n) => { if (seen[n.id]) dupes.push(n.id); seen[n.id] = 1; });
    return dupes;
  })(),
  overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
}));
ok('मोबाइल: बड़ा टाइटल एक बार', c.title === 1);
ok('मोबाइल: पाँच गोल बटन', c.orbs === 5);
ok('मोबाइल: कुंजी बटन एक', c.orbKeys === 1);
ok('मोबाइल: Google बटन एक', c.orbSign === 1);
ok('मोबाइल: बड़ी पिल एक', c.modePill === 1);
ok('मोबाइल: कोड-पैनल मौजूद', c.code === 1);
ok('मोबाइल: पैनल में असली SDF फ़ाइल दिखी', c.codeFile === 'talk.js', c.codeFile);
ok('मोबाइल: SDF कैनवास मौजूद', c.canvas);
ok('मोबाइल: कोई duplicate id नहीं', c.dupeIds.length === 0, JSON.stringify(c.dupeIds));
ok('मोबाइल: ओवरफ़्लो-एक्स नहीं', !c.overflowX);
await page.screenshot({ path: shots + 'mobile-home.png' });

/* the code panel must show highlighted source lines */
const panel = await page.evaluate(() => {
  const pre = document.getElementById('codeBody');
  return { lines: pre.querySelectorAll('.ln').length, html: pre.innerHTML.slice(0, 60) };
});
ok('कोड-पैनल: लाइन नंबर + सिंटैक्स रंग', panel.lines > 6 && /tok-/.test(panel.html), JSON.stringify(panel));

/* keys window (popup) */
const popupPromise = ctx.waitForEvent('page');
await page.click('#orbKeys');
const keys = await popupPromise;
await keys.waitForLoadState('networkidle');
ok('कुंजी विंडो अलग window में खुली', keys.url().includes('keys.html'), keys.url());
await keys.fill('#geminiKey', 'AIzaTESTKEY123');
await keys.fill('#fbProjectId', 'demo-project');
await keys.click('#saveBtn');
await keys.waitForTimeout(500);
const saved = await page.evaluate(() => ({
  stored: localStorage.getItem('vaani.config.v1'),
  providerState: document.getElementById('providerState').textContent,
}));
ok('कुंजी localStorage में सहेजी गई', !!(saved.stored && saved.stored.includes('AIzaTESTKEY123')));
ok('मुख्य विंडो में कुंजी-स्थिति बदली', saved.providerState === 'तैयार', saved.providerState);
await keys.screenshot({ path: shots + 'keys-window.png' });

/* ── the model rail (vertical line → hold → drawer) ──── */
const MOCK_MODELS = { data: [
  { id: 'nvidia/nemotron-3.5-bolt-e4b', owned_by: 'nvidia', model_type: 'llm', context_window: 131072 },
  { id: 'nvidia/nemotron-3.5-super-vl-120b-a12b', owned_by: 'nvidia', model_type: 'vlm' },
  { id: 'nvidia/cosmos-reason2-8b', owned_by: 'nvidia' },
  { id: 'nvidia/embed-qa-4', owned_by: 'nvidia' },
  { id: 'nvidia/nemotron-3.5-content-safety', owned_by: 'nvidia' },
  { id: 'google/gemma-3-4b-it', owned_by: 'google' },
  { id: 'mistralai/mistral-large-4-1t-a52b', owned_by: 'mistralai' },
  { id: 'bigcode/starcoder2-15b', owned_by: 'bigcode' },
] };
await page.route('**/api/proxy', (route) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_MODELS),
}));

ok('रेल: खड़ी लकीर मौजूद', (await page.locator('#railLine').count()) === 1);

// hold the line open
const box = await page.locator('#railLine').boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.waitForTimeout(750);
await page.mouse.up();
await page.waitForTimeout(700);
const drawerOpen = await page.evaluate(() => {
  const d = document.getElementById('railDrawer');
  return !d.hidden && d.classList.contains('is-open');
});
ok('रेल: लकीर दबाए रखने पर ड्रॉअर खुला', drawerOpen);
await page.waitForTimeout(1200);

const cards = await page.locator('.rail-card').count();
ok('रेल: मॉडल कार्ड दिखे', cards >= 8, String(cards));
const cats = await page.locator('.rail-chip').count();
ok('रेल: श्रेणी चिप्स (बात/वीडियो/…) दिखीं', cats >= 4, String(cats));
const catLabels = await page.evaluate(() => Array.from(document.querySelectorAll('.rail-chip')).map((c) => c.textContent).join('|'));
ok('रेल: श्रेणियों में वीडियो और एम्बेडिंग शामिल', /वीडियो/.test(catLabels) && /एम्बेडिंग/.test(catLabels), catLabels);
await page.screenshot({ path: shots + 'mobile-rail.png' });

// long-press a card → details + usage
const cardBox = await page.locator('.rail-card').first().boundingBox();
await page.mouse.move(cardBox.x + 40, cardBox.y + 20);
await page.mouse.down();
await page.waitForTimeout(700);
await page.mouse.up();
await page.waitForTimeout(400);
const detailOpen = await page.locator('.rail-card.is-open').count();
const detailText = await page.locator('.rail-detail').first().innerText().catch(() => '');
ok('रेल: मॉडल पर दबाए रखने से जानकारी खुली', detailOpen >= 1, detailText.slice(0, 90));
ok('रेल: जानकारी में उपयोग दिखा', /उपयोग/.test(detailText), detailText.slice(0, 90));

// pick the model → provider becomes NVIDIA
await page.locator('.rail-pick').first().click();
await page.waitForTimeout(500);
const picked = await page.evaluate(() => ({
  provider: document.getElementById('providerName').textContent,
  value: document.getElementById('modeValue').textContent,
}));
ok('रेल: "इसे चुनें" से NVIDIA provider चुना', picked.provider === 'NVIDIA', picked.provider);
ok('रेल: चुना मॉडल पिल पर आया', /nemotron/.test(picked.value), picked.value);

/* वापस जेमिनी पर — बाकी जाँच उसी provider पर */
await page.evaluate(() => {
  var c = JSON.parse(localStorage.getItem('vaani.config.v1') || '{}');
  c.provider = 'gemini';
  localStorage.setItem('vaani.config.v1', JSON.stringify(c));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(700);

/* chat error path with a fake key */
await page.fill('#input', 'नमस्ते, एक वाक्य में परिचय दो।');
await page.click('#sendBtn');
await page.waitForTimeout(4500);
const errText = await page.evaluate(() => {
  const b = document.querySelectorAll('.msg-bubble');
  return b.length ? b[b.length - 1].textContent : '';
});
ok('बातचीत: गलत कुंजी पर साफ़ त्रुटि दिखी', errText.length > 4 && errText.length < 400, errText.slice(0, 100));
await page.screenshot({ path: shots + 'mobile-chat.png' });

/* art mode via the big pill → the SDF panel must switch to art.js */
await page.click('#modePill');
await page.waitForTimeout(700);
const artState = await page.evaluate(() => ({
  file: document.getElementById('codeFile').textContent,
  value: document.getElementById('modeValue').textContent,
  hero: document.getElementById('heroSub').textContent,
}));
ok('चित्र मोड: पैनल अब art.js दिखा रहा है', artState.file === 'art.js', artState.file);
ok('चित्र मोड: पिल का मान बदला', artState.value === 'gemini-2.5-flash-image', artState.value);
await page.screenshot({ path: shots + 'mobile-art.png' });
await ctx.close();

/* ── desktop ────────────────────────────────────────── */
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, locale: 'hi-IN' });
const page2 = await ctx2.newPage();
page2.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) report.consoleErrors.push('desktop: ' + m.text()); });
page2.on('pageerror', (e) => report.consoleErrors.push('desktop pageerror: ' + e.message));
await page2.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'networkidle' });
await page2.waitForTimeout(900);
const d = await page2.evaluate(() => ({
  orbs: document.querySelectorAll('.orb').length,
  orbKeys: document.querySelectorAll('#orbKeys').length,
  code: document.querySelectorAll('.code pre').length,
  overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
}));
ok('डेस्कटॉप: पाँच गोल बटन', d.orbs === 5);
ok('डेस्कटॉप: कुंजी बटन एक', d.orbKeys === 1);
ok('डेस्कटॉप: कोड-पैनल एक', d.code === 1);
ok('डेस्कटॉप: ओवरफ़्लो-एक्स नहीं', !d.overflowX);
await page2.screenshot({ path: shots + 'desktop-home.png' });
await ctx2.close();

await browser.close();
server.kill();

ok('कोई console error नहीं', report.consoleErrors.length === 0, report.consoleErrors.slice(0, 5).join(' | '));

const failed = report.checks.filter((c) => !c.pass);
console.log('\n' + (report.checks.length - failed.length) + '/' + report.checks.length + ' checks passed');
if (failed.length) { console.log('FAILED: ' + failed.map((f) => f.name).join(', ')); process.exit(1); }
