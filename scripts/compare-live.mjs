#!/usr/bin/env node
// Deploy-safety check: local dry-run bundle vs the LIVE teom bundle.
import { readFileSync } from 'node:fs';

const ACC = '025e2ea3d7af9e91d215fcb435ce2392';
const TOKEN = process.env.CLOUDFLARE_API_TOKEN;

const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACC}/workers/scripts/teom`, {
  headers: { Authorization: `Bearer ${TOKEN}` },
});
const buf = Buffer.from(await res.arrayBuffer());
const text = buf.toString('binary');

// multipart: the script part is named worker.js; cut on the real boundary
const boundary = text.slice(0, text.indexOf('\r\n'));
const head = 'name="worker.js"';
const at = text.indexOf(head);
let live = '';
if (at >= 0) {
  const bodyStart = text.indexOf('\r\n\r\n', at);
  const bodyEnd = text.indexOf(boundary, bodyStart);
  live = text.slice(bodyStart + 4, bodyEnd);
}
if (!live) { console.log('live worker.js part not found; heads:'); console.log(text.slice(0, 800)); process.exit(2); }

const strip = (s) => s.replace(/^\r\n/, '').replace(/\/\/#[^\n]*sourceMappingURL[^\n]*\n?/g, '').trim();
const local = strip(readFileSync('/workspace/vaani/.dryrun/worker.js', 'utf8'));
const liveClean = strip(Buffer.from(live, 'binary').toString('utf8'));

console.log('local bytes', local.length, 'live bytes', liveClean.length);
console.log('identical:', local === liveClean);
if (local !== liveClean) {
  let i = 0;
  while (i < Math.min(local.length, liveClean.length) && local[i] === liveClean[i]) i++;
  console.log('first difference at', i);
  console.log('local :', JSON.stringify(local.slice(Math.max(0, i - 80), i + 120)));
  console.log('live  :', JSON.stringify(liveClean.slice(Math.max(0, i - 80), i + 120)));
}
