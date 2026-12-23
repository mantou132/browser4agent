import { debuggerDetach, debuggerSendCommand } from '../debugger.js';
import { assertTabAllowed, recordToolCall } from '../shared/access-control.js';
import { MARKET_API } from '../shared/market-origin.js';
import { installLocalToolset, subscribeToolset } from '../shared/tool-store.js';
import {
  executeScript,
  executeScriptInBackground,
  executeTabTool,
  getAllTabs,
  getCookies,
  getErrors,
  getLocalStorage,
  readActiveTab,
  readTab,
  screenshotTab,
} from '../tools.js';
import { clearTabIndicatorIfIdle, withTabIndicator } from './page-indicator.js';
import { touchTab } from './tab-limit.js';

async function resolveAuditTarget(params, tabId) {
  if (typeof params?.url === 'string' && params.url) {
    try {
      return new URL(params.url).hostname || params.url;
    } catch {
      return params.url;
    }
  }
  if (tabId != null) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab?.url) return new URL(tab.url).hostname || `tab #${tabId}`;
    } catch {}
    return `tab #${tabId}`;
  }
  return '';
}

async function resolveActiveTabId() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

export function registerRpcHandlers(peer) {
  // chrome.* API handlers served to the native host
  peer.handle('get_notifications', () => chrome.notifications.getAll());
  peer.handle('query_tab_groups', (p) => chrome.tabGroups.query(p.query || {}));
  peer.handle('search_downloads', (p) => chrome.downloads.search(p.query || {}));
  peer.handle('search_history', (p) => chrome.history.search(p.query || { text: '' }));
  peer.handle('search_bookmarks', (p) => chrome.bookmarks.search(p.query || ''));
  peer.handle('get_top_sites', () => chrome.topSites.get());
  peer.handle('get_browsing_data_settings', () => chrome.browsingData.settings());
  peer.handle('get_recently_closed_sessions', (p) => chrome.sessions.getRecentlyClosed(p.filter || {}));
  peer.handle('get_web_navigation_frames', (p) => chrome.webNavigation.getAllFrames({ tabId: p.tabId }));
  peer.handle('flush_web_request_cache', async () => {
    await chrome.webRequest.handlerBehaviorChanged();
    return true;
  });
  peer.handle('search_web', async (p) => {
    await chrome.search.query(p.query || { text: 'browser4agent', disposition: 'NEW_TAB' });
    return true;
  });
  peer.handle('has_offscreen_document', () => chrome.offscreen.hasDocument());
  peer.handle('save_page_as_mhtml', (p) => chrome.pageCapture.saveAsMHTML({ tabId: p.tabId }));
  peer.handle('get_favicon_url', (p) =>
    chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(p.pageUrl)}&size=${p.size}`),
  );
  peer.handle('open_side_panel', (p) => chrome.sidePanel?.open?.(p || {}));
  peer.handle('write_clipboard', (p) => navigator.clipboard?.writeText?.(p?.text || ''));

  const handleMcpTool = (name, handler, { getTabId, indicate } = {}) => {
    peer.handle(name, async (params, ctx) => {
      const tabId = getTabId ? await getTabId(params) : params?.tabId;
      touchTab(tabId);
      const target = await resolveAuditTarget(params, tabId);
      const shouldIndicate = typeof indicate === 'function' ? indicate(params) : Boolean(indicate);
      const run = async () => {
        if (shouldIndicate && typeof tabId === 'number') {
          await assertTabAllowed(tabId);
          return withTabIndicator(tabId, () => handler(params, tabId, ctx));
        }
        return handler(params, tabId, ctx);
      };
      try {
        const result = await run();
        recordToolCall({ tool: name, target, ok: true }).catch(() => {});
        return result;
      } catch (e) {
        recordToolCall({ tool: name, target, ok: false, error: e?.message || String(e) }).catch(() => {});
        throw e;
      }
    });
  };

  // MCP tool handlers served to the native host
  handleMcpTool('list_tabs', () => getAllTabs());
  handleMcpTool('read_tab', (p) => readTab(p.tabId, { toolsOnly: Boolean(p.toolsOnly) }), {
    indicate: (p) => !p?.toolsOnly,
  });
  handleMcpTool('read_active_tab', (p, tabId) => readActiveTab({ toolsOnly: Boolean(p?.toolsOnly), tabId }), {
    getTabId: resolveActiveTabId,
    indicate: (p) => !p?.toolsOnly,
  });
  handleMcpTool('get_cookies', (p) => getCookies(p.url));
  handleMcpTool('get_errors', (p) => getErrors(p.tabId));
  handleMcpTool('execute_script', (p) => executeScript(p.tabId, p.funcStr, p.args), { indicate: true });
  handleMcpTool(
    'execute_tab_tool',
    (p, _tabId, ctx) =>
      executeTabTool(p.tabId, p.toolsetId, p.toolName, p.args, {
        onKeepAlive: () => ctx.emit({ type: 'keep_alive' }),
      }),
    { indicate: true },
  );
  handleMcpTool('execute_script_in_background', (p) => executeScriptInBackground(p.funcStr, p.args));
  handleMcpTool('get_local_storage', (p) => getLocalStorage(p.tabId));
  handleMcpTool('screenshot_tab', (p) => screenshotTab(p.tabId, p));
  handleMcpTool('debugger_send_command', (p) => debuggerSendCommand(p.tabId, p.method, p.params), { indicate: true });
  handleMcpTool('debugger_detach', async (p) => {
    const res = await debuggerDetach(p.tabId);
    clearTabIndicatorIfIdle(p.tabId);
    return res;
  });
  peer.handle('install_local_toolset', (p) => installLocalToolset(p.content, p.filename));
  peer.handle('subscribe_toolset', (p) => subscribeToolset(p.source));
  peer.handle('fetch_market_index', async () => {
    const res = await fetch(`${MARKET_API}/api/toolsets`);
    if (!res.ok) throw new Error(`Market index fetch failed: ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error('Invalid market index response');
    return data;
  });
}
