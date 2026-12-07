#!/usr/bin/env node
// Real end-to-end check: our Worker proxy -> NVIDIA, with the user's key.
import worker from '../src/worker.js';

const KEY = process.env.NVAPI_KEY || '';
const env = { PROXY_ALLOWLIST: 'integrate.api.nvidia.com' };
if (!KEY) { console.log('NVAPI_KEY env var chahiye — key repo me nahi hai.'); process.exit(0); }

// 1) model catalogue through the proxy
let res = await worker.fetch(new Request('https://vaani.test/api/proxy', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    url: 'https://integrate.api.nvidia.com/v1/models',
    method: 'GET',
    headers: { authorization: 'Bearer ' + KEY },
  }),
}), env);
const models = await res.json();
console.log('catalogue status', res.status, 'models', (models.data || []).length);

// 2) a real chat through the proxy
res = await worker.fetch(new Request('https://vaani.test/api/proxy', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    url: 'https://integrate.api.nvidia.com/v1/chat/completions',
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + KEY },
    body: { model: 'nvidia/nemotron-3.5-bolt-e4b', messages: [{ role: 'user', content: 'एक वाक्य में अपना परिचय दो।' }], max_tokens: 80 },
  }),
}), env);
const chat = await res.json();
console.log('chat status', res.status);
console.log('answer:', (chat.choices && chat.choices[0] && chat.choices[0].message && chat.choices[0].message.content) || JSON.stringify(chat).slice(0, 200));

// 3) a host outside the allow-list must be refused
res = await worker.fetch(new Request('https://vaani.test/api/proxy', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ url: 'https://evil.example.com/v1/chat/completions', method: 'POST', body: {} }),
}), env);
console.log('blocked host status', res.status, (await res.json()).error);
