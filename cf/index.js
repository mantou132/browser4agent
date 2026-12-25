/**
 * Toolset 市场 Cloudflare Worker
 *
 * 单个 KV namespace `MARKET_KV`，key 是 toolset name，value 是下表 JSON：
 *
 *   字段          类型               说明
 *   ----------   ----------------   ------------------------------------------------
 *   name         string             主键，与 KV key 相同；PUT 不可改
 *   description  string
 *   icon         string             emoji 或 URL
 *   author       { name, email }    展示用，不参与鉴权，可任意修改
 *   tools        Tool[]             工具数组；列表接口返回 toolsCount 和 hosts 替代它
 *   installCount number             /install 自增，PUT 不覆盖
 *   likeCount    number             /like POST 自增、DELETE 自减（>=0）
 *   ownerHash    string             创建者 token 的 SHA-256 hex；服务端内部字段，
 *                                   响应里被剥掉；空值表示历史数据，首个带 token 的
 *                                   PUT/DELETE 会写入并锁定 owner
 *
 * 鉴权：所有写操作（POST/PUT/DELETE）只接受 GitHub Actions 的 MARKET_TOKEN
 *   （其 SHA-256 hash 配置为 `GITHUB_OWNER_HASH`），暂时禁止扩展内直接提交；
 *   /like 仍接受任意扩展用户 token。服务端只存 hash。
 */
import { parseToolsetJs, ValidationError } from 'toolset-parser';

const route = (method, pathname, handler) => ({ method, pattern: new URLPattern({ pathname }), handler });

const readToolset = async (env, name) => {
  if (isReservedName(name)) return null;
  const raw = await env.MARKET_KV.get(name, 'json');
  return (
    raw && {
      name: raw.name,
      description: raw.description || '',
      icon: raw.icon || '',
      author: { name: raw.author?.name || '', email: raw.author?.email || '' },
      tools: Array.isArray(raw.tools) ? raw.tools : [],
      installCount: Number(raw.installCount) || 0,
      likeCount: Number(raw.likeCount) || 0,
      ownerHash: raw.ownerHash || '',
    }
  );
};

const sanitizeInput = (input = {}) => ({
  name: typeof input.name === 'string' ? input.name : '',
  description: typeof input.description === 'string' ? input.description : '',
  icon: typeof input.icon === 'string' ? input.icon : '',
  author: {
    name: typeof input.author?.name === 'string' ? input.author.name : '',
    email: typeof input.author?.email === 'string' ? input.author.email : '',
  },
  tools: Array.isArray(input.tools) ? input.tools : [],
});

const TOOLSET_NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,79}$/u;
const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_ICON_LENGTH = 2048;
const MAX_AUTHOR_NAME_LENGTH = 100;
const MAX_AUTHOR_EMAIL_LENGTH = 200;
const MAX_TOOLS = 100;

const validateInput = (input) => {
  if (!TOOLSET_NAME_RE.test(input.name) || input.name !== input.name.trim()) {
    return 'invalid toolset name';
  }
  if (input.description.length > MAX_DESCRIPTION_LENGTH) return 'description too long';
  if (input.icon.length > MAX_ICON_LENGTH) return 'icon too long';
  if (input.author.name.length > MAX_AUTHOR_NAME_LENGTH) return 'author name too long';
  if (input.author.email.length > MAX_AUTHOR_EMAIL_LENGTH) return 'author email too long';
  if (input.tools.length > MAX_TOOLS) return 'too many tools';
  if (input.tools.some((tool) => !tool || typeof tool !== 'object' || typeof tool.name !== 'string' || !tool.name)) {
    return 'each tool must have a name';
  }
  return '';
};

const serialize = ({ ownerHash: _ownerHash, ...rest } = {}) => rest;
const PATTERN_HOST_RE = /^[a-z*{}?+-]+:\/\/(?:[^/@]*@)?([^/?#:]+)/i;
const extractHosts = (tools) =>
  [
    ...new Set(
      tools
        .map((t) => PATTERN_HOST_RE.exec(typeof t?.pattern === 'string' ? t.pattern.trim() : '')?.[1]?.toLowerCase())
        .filter((h) => h && /[a-z0-9]/.test(h)),
    ),
  ].sort();

const serializeSummary = (toolset) => {
  const { tools, ...rest } = serialize(toolset);
  return { ...rest, toolsCount: tools.length, hosts: extractHosts(tools) };
};

const KV_METADATA_LIMIT = 1024;
const INDEX_KEY = '_index';
const encoder = new TextEncoder();

const isReservedName = (name) => name === INDEX_KEY;

const putToolset = (env, stored) => {
  const summary = serializeSummary(stored);
  const options =
    encoder.encode(JSON.stringify(summary)).byteLength <= KV_METADATA_LIMIT ? { metadata: summary } : undefined;
  return env.MARKET_KV.put(stored.name, JSON.stringify(stored), options);
};

// Build the single `_index` KV key from all toolset entries (only needed once
// on cold migration or if `_index` is missing).
const rebuildIndex = async (env) => {
  const { keys } = await env.MARKET_KV.list();
  const toolsets = (
    await Promise.all(
      keys
        .filter(({ name }) => !isReservedName(name))
        .map(async ({ name, metadata }) => {
          if (metadata && typeof metadata === 'object' && 'name' in metadata && Array.isArray(metadata.hosts)) {
            return metadata;
          }
          const t = await readToolset(env, name);
          return t ? serializeSummary(t) : null;
        }),
    )
  ).filter(Boolean);
  await env.MARKET_KV.put(INDEX_KEY, JSON.stringify(toolsets));
  return toolsets;
};

const readIndex = async (env) => {
  const cached = await env.MARKET_KV.get(INDEX_KEY, 'json');
  if (Array.isArray(cached)) return cached;
  return rebuildIndex(env);
};

const upsertIndexEntry = async (env, stored) => {
  const summary = serializeSummary(stored);
  const existing = await env.MARKET_KV.get(INDEX_KEY, 'json');
  const list = Array.isArray(existing)
    ? [...existing.filter((item) => item?.name !== summary.name), summary]
    : await rebuildIndex(env);
  await env.MARKET_KV.put(INDEX_KEY, JSON.stringify(list));
  listCache = null;
};

const removeIndexEntry = async (env, name) => {
  const existing = await env.MARKET_KV.get(INDEX_KEY, 'json');
  const list = Array.isArray(existing) ? existing.filter((item) => item?.name !== name) : await rebuildIndex(env);
  await env.MARKET_KV.put(INDEX_KEY, JSON.stringify(list));
  listCache = null;
};

const sha256Hex = async (text) => {
  const buf = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
};

const auth = (handler) => async (req, env, params) => {
  const match = /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') || '');
  if (!match) return Response.json({ error: 'auth token required' }, { status: 401 });
  const hash = await sha256Hex(match[1].trim());
  return handler(hash, req, env, params);
};

const isGithubOwner = (env, hash) => Boolean(env.GITHUB_OWNER_HASH) && hash === env.GITHUB_OWNER_HASH;

const githubAuth = (handler) =>
  auth(async (hash, req, env, params) => {
    if (!isGithubOwner(env, hash)) {
      return Response.json({ error: 'only submissions via GitHub are accepted' }, { status: 403 });
    }
    return handler(hash, req, env, params);
  });

// Per-isolate cache in front of the single `_index` KV key to reduce KV reads
// (the Cache API is a no-op on `*.workers.dev`).
const LIST_CACHE_TTL = 60_000;
let listCache = null;

const router = [
  route('GET', '/api/toolsets', async (_req, env) => {
    if (listCache && listCache.expires > Date.now()) return Response.json(listCache.toolsets);
    const toolsets = await readIndex(env);
    listCache = { toolsets, expires: Date.now() + LIST_CACHE_TTL };
    return Response.json(toolsets);
  }),

  route(
    'POST',
    '/api/toolsets',
    githubAuth(async (hash, req, env) => {
      const input = sanitizeInput(await req.json());
      if (!input.name || isReservedName(input.name)) {
        return Response.json({ error: 'invalid toolset name' }, { status: 400 });
      }
      const error = validateInput(input);
      if (error) return Response.json({ error }, { status: 400 });
      if (await env.MARKET_KV.get(input.name)) {
        return Response.json({ error: 'toolset already exists' }, { status: 409 });
      }
      const stored = { ...input, installCount: 0, likeCount: 0, ownerHash: hash };
      await putToolset(env, stored);
      await upsertIndexEntry(env, stored);
      return Response.json(serialize(stored), { status: 201 });
    }),
  ),

  route('POST', '/api/toolsets/parse', async (req) => {
    const { content, filename } = await req.json();
    if (typeof content !== 'string') return Response.json({ error: 'content is required' }, { status: 400 });
    try {
      return Response.json(parseToolsetJs(content, filename || 'toolset.ts'));
    } catch (err) {
      if (err instanceof ValidationError) return Response.json({ error: err.message }, { status: 400 });
      return Response.json({ error: 'Failed to parse content' }, { status: 400 });
    }
  }),

  route(
    'POST',
    '/api/toolsets/:encodeName/like',
    auth(async (_hash, _req, env, params) => {
      const name = decodeURIComponent(params.encodeName);
      const existing = await readToolset(env, name);
      if (!existing) return Response.json({ error: 'not found' }, { status: 404 });
      const stored = { ...existing, likeCount: existing.likeCount + 1 };
      await putToolset(env, stored);
      await upsertIndexEntry(env, stored).catch((err) => console.error('Failed to update _index on like', name, err));
      return Response.json({ likeCount: stored.likeCount });
    }),
  ),

  route(
    'DELETE',
    '/api/toolsets/:encodeName/like',
    auth(async (_hash, _req, env, params) => {
      const name = decodeURIComponent(params.encodeName);
      const existing = await readToolset(env, name);
      if (!existing) return Response.json({ error: 'not found' }, { status: 404 });
      const stored = { ...existing, likeCount: Math.max(0, existing.likeCount - 1) };
      await putToolset(env, stored);
      await upsertIndexEntry(env, stored).catch((err) => console.error('Failed to update _index on unlike', name, err));
      return Response.json({ likeCount: stored.likeCount });
    }),
  ),

  route('GET', '/api/toolsets/:encodeName', async (_req, env, params) => {
    const toolset = await readToolset(env, decodeURIComponent(params.encodeName));
    if (!toolset) return Response.json({ error: 'not found' }, { status: 404 });
    return Response.json(serialize(toolset));
  }),

  route('POST', '/api/toolsets/:encodeName/install', async (_req, env, params) => {
    const name = decodeURIComponent(params.encodeName);
    const existing = await readToolset(env, name);
    if (!existing) return Response.json({ error: 'not found' }, { status: 404 });
    const stored = { ...existing, installCount: existing.installCount + 1 };
    try {
      await putToolset(env, stored);
      await upsertIndexEntry(env, stored);
    } catch (err) {
      // KV write quota / per-key rate limit must not block installs; the count is best-effort.
      console.error('Failed to bump installCount', name, err);
    }
    return Response.json(serialize(stored));
  }),

  route(
    'PUT',
    '/api/toolsets/:encodeName',
    githubAuth(async (hash, req, env, params) => {
      const name = decodeURIComponent(params.encodeName);
      const existing = await readToolset(env, name);
      if (!existing) return Response.json({ error: 'not found' }, { status: 404 });
      if (existing.ownerHash && existing.ownerHash !== hash) {
        return Response.json({ error: 'forbidden' }, { status: 403 });
      }
      const input = sanitizeInput(await req.json());
      if (input.name !== existing.name) {
        return Response.json({ error: 'toolset name must match' }, { status: 400 });
      }
      const error = validateInput(input);
      if (error) return Response.json({ error }, { status: 400 });
      const stored = {
        ...input,
        installCount: existing.installCount,
        likeCount: existing.likeCount,
        ownerHash: hash,
      };
      await putToolset(env, stored);
      await upsertIndexEntry(env, stored);
      return Response.json(serialize(stored), { status: 201 });
    }),
  ),

  route(
    'DELETE',
    '/api/toolsets/:encodeName',
    githubAuth(async (hash, _req, env, params) => {
      const name = decodeURIComponent(params.encodeName);
      const existing = await readToolset(env, name);
      if (!existing) return Response.json({ error: 'not found' }, { status: 404 });
      if (existing.ownerHash && existing.ownerHash !== hash) {
        return Response.json({ error: 'forbidden' }, { status: 403 });
      }
      await env.MARKET_KV.delete(name);
      await removeIndexEntry(env, name);
      return Response.json({ deleted: true });
    }),
  ),
];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function withCors(res) {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);
    const matches = router.map((r) => ({ route: r, result: r.pattern.exec(url.href) })).filter((m) => m.result);
    if (!matches.length) return withCors(Response.json({ error: 'not found' }, { status: 404 }));
    const matched = matches.find((m) => m.route.method === request.method);
    if (!matched) return withCors(Response.json({ error: 'method not allowed' }, { status: 405 }));
    return withCors(await matched.route.handler(request, env, matched.result.pathname.groups));
  },
};
