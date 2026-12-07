/**
 * वाणी — standalone Worker.
 *
 * दो काम:
 *   1. साइट की फ़ाइलें देना (public/ → ASSETS binding)
 *   2. /api/proxy — provider कॉल्स के लिए पास-थ्रू।
 *      Gemini browser से सीधे चलता है, पर OpenAI-कॉम्पैटिबल और NVIDIA
 *      CORS बंद रखते हैं — इसलिए यह proxy अनुमति-सूची (PROXY_ALLOWLIST)
 *      के भीतर ही आगे भेजता है।
 *
 * कुंजी यहाँ सहेजी नहीं जाती — हर अनुरोध में आती है और आगे ही भेज दी जाती है।
 */
const DEFAULT_ALLOW = [
  'api.openai.com',
  'api.xkiro.com',
  'integrate.api.nvidia.com',
  'generativelanguage.googleapis.com',
  'api.anthropic.com',
];

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

function allowList(env) {
  const raw = (env.PROXY_ALLOWLIST || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const list = raw.length ? raw : DEFAULT_ALLOW;
  return new Set(list);
}

async function handleProxy(request, env) {
  if (request.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_json' }, 400);
  }
  const target = String(body.url || '');
  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    return json({ error: 'bad_url' }, 400);
  }
  if (parsed.protocol !== 'https:') return json({ error: 'https_only' }, 400);
  if (!allowList(env).has(parsed.hostname.toLowerCase())) {
    return json({ error: 'host_not_allowed', host: parsed.hostname }, 403);
  }

  const headers = {};
  const src = body.headers || {};
  for (const [k, v] of Object.entries(src)) {
    const key = k.toLowerCase();
    if (key === 'host' || key === 'content-length') continue;
    headers[key] = String(v);
  }

  const method = (body.method || 'POST').toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';
  const upstream = await fetch(parsed.toString(), {
    method,
    headers,
    body: hasBody ? (typeof body.body === 'string' ? body.body : JSON.stringify(body.body || {})) : undefined,
  });

  const outHeaders = new Headers();
  const ct = upstream.headers.get('content-type');
  outHeaders.set('content-type', ct || 'application/json; charset=utf-8');
  outHeaders.set('cache-control', 'no-store');
  return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/proxy') return handleProxy(request, env);
    if (url.pathname === '/api/health') {
      return json({ ok: true, name: 'vaani', allow: [...allowList(env)] });
    }
    return env.ASSETS.fetch(request);
  },
};
