export const MARKET_API = 'https://browser4agent-market.709922234.workers.dev';

const LIST_CACHE_TTL_MS = 60_000;
const HIDDEN_TOOLSETS = new Set(['Example Page Tools']);

export interface ToolsetAuthor {
  name: string;
  email: string;
}

export interface ToolsetSummary {
  name: string;
  description: string;
  icon: string;
  author: ToolsetAuthor;
  installCount: number;
  likeCount: number;
  toolsCount: number;
  hosts: string[];
}

export interface ToolDefinition {
  name: string;
  description?: string;
  pattern?: string;
  inputSchema?: {
    type?: string;
    properties?: Record<
      string,
      {
        type?: string;
        description?: string;
        enum?: string[];
        default?: unknown;
      }
    >;
    required?: string[];
  };
  execute?: string;
}

export interface ToolsetDetail {
  name: string;
  description: string;
  icon: string;
  author: ToolsetAuthor;
  installCount: number;
  likeCount: number;
  tools: ToolDefinition[];
}

let listCache: { expiresAt: number; data: ToolsetSummary[] } | null = null;

export function getToolsetApiUrl(name: string): string {
  return `${MARKET_API}/api/toolsets/${encodeURIComponent(name)}`;
}

/** Fetch public toolsets sorted by install count, with a 60s in-memory cache. */
export async function fetchToolsetList(): Promise<ToolsetSummary[]> {
  if (listCache && Date.now() < listCache.expiresAt) {
    return listCache.data;
  }
  try {
    const res = await fetch(`${MARKET_API}/api/toolsets`);
    if (!res.ok) return listCache?.data ?? [];
    const raw = (await res.json()) as unknown;
    if (!Array.isArray(raw)) return listCache?.data ?? [];
    const data = (raw as ToolsetSummary[])
      .filter((ts) => !HIDDEN_TOOLSETS.has(ts.name))
      .toSorted((a, b) => b.installCount - a.installCount || a.name.localeCompare(b.name));
    listCache = { expiresAt: Date.now() + LIST_CACHE_TTL_MS, data };
    return data;
  } catch {
    return listCache?.data ?? [];
  }
}

export async function fetchToolsetDetail(name: string): Promise<ToolsetDetail | null> {
  try {
    const res = await fetch(getToolsetApiUrl(name));
    if (!res.ok) return null;
    const data = (await res.json()) as ToolsetDetail;
    return data && typeof data.name === 'string' ? data : null;
  } catch {
    return null;
  }
}
