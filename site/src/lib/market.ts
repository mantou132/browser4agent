export const MARKET_API = 'https://browser4agent-market.709922234.workers.dev';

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

export function getToolsetApiUrl(name: string): string {
  return `${MARKET_API}/api/toolsets/${encodeURIComponent(name)}`;
}

export async function fetchToolsetList(): Promise<ToolsetSummary[]> {
  try {
    const res = await fetch(`${MARKET_API}/api/toolsets`);
    if (!res.ok) return [];
    const data = (await res.json()) as unknown;
    return Array.isArray(data) ? (data as ToolsetSummary[]) : [];
  } catch {
    return [];
  }
}

export function getFeaturedToolsets(list: ToolsetSummary[], limit = 6): ToolsetSummary[] {
  return list
    .filter((ts) => ts.name !== 'Example Page Tools')
    .toSorted((a, b) => b.installCount - a.installCount || b.toolsCount - a.toolsCount)
    .slice(0, limit);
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
