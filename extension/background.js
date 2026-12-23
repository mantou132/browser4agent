import { getHostStatus, peer, setupNativeHost, takeoverHost, waitForInitialConnect } from './bg/native-host.js';
import { clearAllPageIndicators, setupPageIndicator } from './bg/page-indicator.js';
import { registerRpcHandlers } from './bg/rpc-handlers.js';
import { setTabLimit, setupTabLimit } from './bg/tab-limit.js';
import { openToolRunner } from './bg/tool-runner-bridge.js';
import { refreshToolsets, setupToolsetAutoUpdate, subscribeCommonToolset } from './bg/toolsets.js';
import { setupScreencast, stopAllScreencasts } from './screencast.js';
import { trackDevtoolsPort } from './shared/devtools-tracker.js';
import { t } from './shared/i18n.js';
import { ensureAuthToken } from './shared/market-api.js';
import { executeTabTool, getPageWebmcpTools } from './tools.js';

const WELCOME_URL = chrome.runtime.getURL('pages/welcome.html');
const MARKET_URL = chrome.runtime.getURL('pages/market.html');
const SITE_HOST = 'browser4agent.xianqiao.wang';

chrome.runtime.onInstalled.addListener((details) => {
  ensureAuthToken();
  if (details.reason === 'install') {
    subscribeCommonToolset().catch((e) => console.error('Failed to subscribe common toolset:', e));
    waitForInitialConnect().then((connected) => {
      if (!connected) chrome.tabs.create({ url: WELCOME_URL });
    });
  }
  if (details.reason === 'update') {
    refreshToolsets((ts) => ts.type === 'official');
  }
});

chrome.contextMenus.create({
  id: 'open-welcome',
  title: t('contextWelcomePage'),
  contexts: ['action'],
});

chrome.contextMenus.create({
  id: 'open-market',
  title: t('contextToolsetMarket'),
  contexts: ['action'],
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === 'open-welcome') chrome.tabs.create({ url: WELCOME_URL });
  if (info.menuItemId === 'open-market') chrome.tabs.create({ url: MARKET_URL });
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name === 'devtools-alive') trackDevtoolsPort(port);
});

// Intercept /install when the extension is already installed: trigger an immediate
// Native Host reconnect instead of waiting for the reconnect alarm, and focus the welcome page.
chrome.webNavigation.onBeforeNavigate.addListener(
  async ({ tabId, frameId }) => {
    if (frameId !== 0) return;
    getHostStatus();
    try {
      const tabs = await chrome.tabs.query({ url: WELCOME_URL });
      const existing = tabs.find((tab) => tab.id !== tabId);
      if (existing?.id != null) {
        await chrome.tabs.update(existing.id, { active: true });
        await chrome.windows.update(existing.windowId, { focused: true });
        await chrome.tabs.remove(tabId);
      } else {
        await chrome.tabs.update(tabId, { url: WELCOME_URL });
      }
    } catch {
      // Tab may already be closed.
    }
  },
  {
    url: [
      { hostEquals: SITE_HOST, pathEquals: '/install' },
      { hostEquals: SITE_HOST, pathEquals: '/install/' },
    ],
  },
);

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  switch (msg?.type) {
    case 'get_host_status':
      sendResponse(getHostStatus());
      return false;
    case 'takeover':
      takeoverHost().then(sendResponse);
      return true;
    case 'get_webmcp_tools':
      getPageWebmcpTools(msg.tabId)
        .then((tools) => sendResponse({ tools }))
        .catch(() => sendResponse({ tools: [] }));
      return true;
    case 'open_tool_runner':
      openToolRunner(msg.tabId, msg.payload)
        .then(() => sendResponse({ ok: true }))
        .catch((e) => sendResponse({ ok: false, error: e?.message || String(e) }));
      return true;
    case 'execute_tab_tool':
      executeTabTool(msg.tabId, msg.toolsetId, msg.toolName, msg.args || {})
        .then((res) => sendResponse({ ok: true, result: res.result }))
        .catch((e) => sendResponse({ ok: false, error: e?.message || String(e) }));
      return true;
    default:
      return false;
  }
});

registerRpcHandlers(peer);
setupScreencast(peer);
setupTabLimit();
setupPageIndicator();
setupToolsetAutoUpdate();
setupNativeHost({
  onConnected: (params) => setTabLimit(params?.maxTabs),
  onDisconnected: () => {
    clearAllPageIndicators();
    stopAllScreencasts().catch(() => {});
  },
});
