// Written by Claude. Prompt (summary): user wanted shorter shareable URLs for the bikepacking planner via a free
// Cloudflare Worker + KV. POST a URL-hash string (inputs + snapshot) -> content-hash ID; GET the ID -> that string.
const ORIGINS = ['https://ernieclaude.github.io', 'http://localhost:8765'];
const MAX = 16384, ID_RE = /^[A-Za-z0-9_-]{10}$/, Z_RE = /^[A-Za-z0-9_\-%+=&.~*'()!]+$/;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin');
    const cors = { 'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0], 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' };
    const reply = (body, status = 200, extra = {}) => new Response(body, { status, headers: { ...cors, 'Content-Type': 'text/plain', ...extra } });
    if (req.method === 'OPTIONS') return reply(null, 204);
    const path = new URL(req.url).pathname.slice(1);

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
