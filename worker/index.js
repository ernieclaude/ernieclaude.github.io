// Written by Claude. Prompt (summary): user wanted shorter shareable URLs for the bikepacking planner via a free
// Cloudflare Worker + KV. POST a URL-hash string (inputs + snapshot) -> content-hash ID; GET the ID -> that string.
// Later the user asked for a Cloudflare cache of BRouter routes shared across browsers: GET /route?lonlats=..&profile=..
// proxies brouter.de and caches successful responses at Cloudflare (Cache API) for 30 days.
const ORIGINS = ['https://ernieclaude.github.io', 'http://localhost:8765'];
const PROFILES = ['trekking', 'fastbike', 'safety', 'gravel', 'mtb'], LL_RE = /^-?\d{1,3}(\.\d{1,6})?,-?\d{1,2}(\.\d{1,6})?(\|-?\d{1,3}(\.\d{1,6})?,-?\d{1,2}(\.\d{1,6})?){1,39}$/;
const MAX = 16384, ID_RE = /^[A-Za-z0-9_-]{10}$/, Z_RE = /^[A-Za-z0-9_\-%+=&.~*'()!]+$/;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin');
    const cors = { 'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0], 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' };
    const reply = (body, status = 200, extra = {}) => new Response(body, { status, headers: { ...cors, 'Content-Type': 'text/plain', ...extra } });
    if (req.method === 'OPTIONS') return reply(null, 204);
    const url = new URL(req.url), path = url.pathname.slice(1);

    if (req.method === 'GET' && path === 'route') {
      const lonlats = url.searchParams.get('lonlats') || '', profile = url.searchParams.get('profile') || '';
      if (origin && !ORIGINS.includes(origin)) return reply('forbidden', 403);
      if (!LL_RE.test(lonlats) || !PROFILES.includes(profile)) return reply('bad route request', 400);
      const key = new Request(`https://route-cache.invalid/${profile}/${lonlats}`);
      let res = await caches.default.match(key);
      if (!res) {
        const up = await fetch(`https://brouter.de/brouter?lonlats=${lonlats}&profile=${profile}&alternativeidx=0&format=geojson`);
        if (!up.ok) return reply(await up.text(), up.status === 200 ? 502 : up.status);
        res = new Response(up.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=2592000' } });
        await caches.default.put(key, res.clone());
      }
      return new Response(res.body, { headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=2592000', 'X-Route-Cache': res.headers.has('Age') || res.headers.get('CF-Cache-Status') ? 'hit' : 'maybe-miss' } });
    }

    if (req.method === 'POST' && path === '') {
      if (origin && !ORIGINS.includes(origin)) return reply('forbidden', 403);
      const z = await req.text();
      if (!z || z.length > MAX || !Z_RE.test(z)) return reply('bad snapshot', 400);
      const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(z)));
      const id = btoa(String.fromCharCode(...h.subarray(0, 8))).replace(/\+/g, '-').replace(/\//g, '_').slice(0, 10);
      if (!(await env.SNAPS.get(id))) await env.SNAPS.put(id, z); // content-addressed: same plan, same id, never overwritten
      return reply(id);
    }
    if (req.method === 'GET' && ID_RE.test(path)) {
      const z = await env.SNAPS.get(path);
      return z ? reply(z, 200, { 'Cache-Control': 'public, max-age=31536000, immutable' }) : reply('not found', 404);
    }
    return reply('not found', 404);
  },
};
