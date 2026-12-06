// City on a Hill — Church Center token proxy (Netlify Function)
// Served at /proxy, so existing calls to /proxy?targetUrl=... keep working.

// Only these upstream URLs can be proxied. Add to the list if the site needs more.
const ALLOWED_TARGETS = new Set([
  'https://cityonahill.churchcenter.com/sessions/tokens',
]);

// Only these sites may call the proxy from a browser.
const ALLOWED_ORIGINS = new Set([
  'https://cityonahill.com.au',
  'https://www.cityonahill.com.au',
  'https://cms.cityonahill.com.au',
]);

// Request headers passed through to the upstream. Everything else (cookies, etc.) is dropped.
const FORWARDED_HEADERS = ['content-type', 'accept', 'accept-language', 'authorization'];

const MAX_BODY_BYTES = 100 * 1024;

function corsHeaders(origin) {
  const headers = { Vary: 'Origin', 'X-Robots-Tag': 'noindex, nofollow' };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Accept, Authorization';
    headers['Access-Control-Max-Age'] = '86400';
  }
  return headers;
}

function json(status, body, extraHeaders) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
}

export default async (req) => {
  const origin = req.headers.get('origin');
  const cors = corsHeaders(origin);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  if (!['GET', 'POST'].includes(req.method)) {
    return json(405, { error: 'Method not allowed' }, cors);
  }

  const url = new URL(req.url);
  const targetUrl = url.searchParams.get('targetUrl');
  if (!targetUrl) {
    return json(400, { error: 'Target URL is required' }, cors);
  }

  let target;
  try {
    target = new URL(targetUrl);
  } catch {
    return json(400, { error: 'Invalid target URL' }, cors);
  }

  const targetKey = `${target.protocol}//${target.host}${target.pathname}`;
  if (target.username || target.password || !ALLOWED_TARGETS.has(targetKey)) {
    return json(403, { error: 'Target URL not allowed' }, cors);
  }

  // Rebuild the upstream URL: allowed base + target's own query + any other query params.
  const upstream = new URL(targetKey);
  target.searchParams.forEach((v, k) => upstream.searchParams.append(k, v));
  url.searchParams.forEach((v, k) => {
    if (k !== 'targetUrl') upstream.searchParams.append(k, v);
  });

  const headers = {};
  for (const name of FORWARDED_HEADERS) {
    const value = req.headers.get(name);
    if (value) headers[name] = value;
  }

  let body;
  if (req.method === 'POST') {
    body = await req.text();
    if (body.length > MAX_BODY_BYTES) {
      return json(413, { error: 'Request too large' }, cors);
    }
    // Match the old Express proxy: an empty POST was sent upstream as JSON "{}".
    if (!body) {
      body = '{}';
      headers['content-type'] = 'application/json';
    }
  }

  try {
    const response = await fetch(upstream, {
      method: req.method,
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(10000),
    });

    return new Response(await response.text(), {
      status: response.status,
      headers: {
        'Content-Type': response.headers.get('content-type') || 'application/json',
        ...cors,
      },
    });
  } catch (error) {
    console.error('Proxy request failed:', error.name, error.message);
    return json(502, { error: 'Upstream request failed' }, cors);
  }
};

export const config = { path: '/proxy' };
