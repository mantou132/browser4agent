import { debuggerDetach, debuggerSendCommand } from './debugger.js';
import { assertTabAllowed, recordToolCall } from './shared/access-control.js';
import { trackDevtoolsPort } from './shared/devtools-tracker.js';
import { t } from './shared/i18n.js';
import { loadToolset } from './shared/loader.js';
import { ensureAuthToken } from './shared/market-api.js';
import { RpcPeer } from './shared/rpc.js';
import { getToolConfig, installLocalToolset, persist } from './shared/tool-store.js';
import { getToolsetId } from './shared/toolsets.js';
import {
  executeScript,
  executeScriptInBackground,
  executeTabTool,
  getAllTabs,
  getCookies,
  getErrors,
  getLocalStorage,
  getPageWebmcpTools,
  readActiveTab,
  readTab,
  screenshotTab,
} from './tools.js';

const NATIVE_HOST_NAME = 'browser4agent';
const WELCOME_URL = chrome.runtime.getURL('pages/welcome.html');
const MARKET_URL = chrome.runtime.getURL('pages/market.html');
const COMMON_TOOLSET_URL = chrome.runtime.getURL('toolsets/common.json');
// Raise when the extension starts relying on host capabilities that older
// native hosts don't have; hosts below this version get flagged incompatible.
const MIN_HOST_VERSION = '0.3.0';

const { promise: initialConnectPromise, resolve: resolveInitialConnect } = Promise.withResolvers();

function waitForInitialConnect(timeoutMs = 1500) {
  let timer;
  return Promise.race([
    initialConnectPromise,
    new Promise((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timer));
}

chrome.runtime.onInstalled.addListener((details) => {
  ensureAuthToken();
  if (details.reason === 'install') {
    subscribeCommonToolset().catch((e) => console.error('Failed to subscribe common toolset:', e));
    waitForInitialConnect().then((connected) => {
      if (!connected) chrome.tabs.create({ url: WELCOME_URL });
    });
  }
  if (details.reason === 'update') {
    refreshToolsets((t) => t.type === 'official');
  }
});

async function subscribeCommonToolset() {
  const { meta, tools } = await loadToolset(COMMON_TOOLSET_URL);
  const { toolsets } = await getToolConfig();
  const id = getToolsetId(COMMON_TOOLSET_URL);
  if (toolsets.some((toolset) => toolset.id === id)) return;
  await persist({
    toolsets: [...toolsets, { ...meta, id, url: COMMON_TOOLSET_URL, type: 'official', enabled: true, tools }],
  });
}

async function refreshToolsets(shouldRefresh) {
  const { toolsets } = await getToolConfig();
  const loaded = new Map();
  for (const ts of toolsets.filter(shouldRefresh)) {
    try {
      loaded.set(ts.id, await loadToolset(ts.url));
    } catch (e) {
      console.error(`Failed to refresh toolset ${ts.name}:`, e);
    }
  }
  if (!loaded.size) return;

  // Re-read after the slow fetches so edits made meanwhile (toggles, removals) aren't overwritten.
  const latest = (await getToolConfig()).toolsets;
  let changed = false;
  const next = latest.map((ts) => {
    if (!loaded.has(ts.id)) return ts;
    const { meta, tools } = loaded.get(ts.id);
    const updated = { ...ts, ...meta, tools };
    if (JSON.stringify(updated) === JSON.stringify(ts)) return ts;
    changed = true;
    return updated;
  });
  if (changed) await persist({ toolsets: next });
}

const AUTO_UPDATE_ALARM = 'toolset-auto-update';

const refreshAutoUpdateToolsets = () => refreshToolsets((t) => t.autoUpdate);

// Creating unconditionally would restart the period on every service worker wake-up.
chrome.alarms.get(AUTO_UPDATE_ALARM).then((alarm) => {
  if (!alarm) chrome.alarms.create(AUTO_UPDATE_ALARM, { periodInMinutes: 24 * 60 });
});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === AUTO_UPDATE_ALARM) refreshAutoUpdateToolsets();
});
chrome.runtime.onStartup.addListener(refreshAutoUpdateToolsets);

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
  switch (info.menuItemId) {
    case 'open-welcome':
      chrome.tabs.create({ url: WELCOME_URL });
      break;
    case 'open-market':
      chrome.tabs.create({ url: MARKET_URL });
      break;
  }
});

let port = null;

function sendToHost(msg) {
  if (!port) throw new Error('Native host not connected, cannot send message');
  port.postMessage(msg);
}

const peer = new RpcPeer(sendToHost, 'e');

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

async function resolveAuditTarget(params) {
  if (typeof params?.url === 'string' && params.url) {
    try {
      return new URL(params.url).hostname || params.url;
    } catch {
      return params.url;
    }
  }
  if (params?.tabId != null) {
    try {
      const tab = await chrome.tabs.get(params.tabId);
      if (tab?.url) return new URL(tab.url).hostname || `tab #${params.tabId}`;
    } catch {}
    return `tab #${params.tabId}`;
  }
  return '';
}

function handleMcpTool(name, handler) {
  peer.handle(name, async (params) => {
    const target = await resolveAuditTarget(params);
    try {
      const result = await handler(params);
      recordToolCall({ tool: name, target, ok: true }).catch(() => {});
      return result;
    } catch (e) {
      recordToolCall({ tool: name, target, ok: false, error: e?.message || String(e) }).catch(() => {});
      throw e;
    }
  });
}

// MCP tool handlers served to the native host
handleMcpTool('list_tabs', () => getAllTabs());
handleMcpTool('read_tab', (p) => readTab(p.tabId, { toolsOnly: Boolean(p.toolsOnly) }));
handleMcpTool('read_active_tab', (p) => readActiveTab({ toolsOnly: Boolean(p?.toolsOnly) }));
handleMcpTool('get_cookies', (p) => getCookies(p.url));
handleMcpTool('get_errors', (p) => getErrors(p.tabId));
handleMcpTool('execute_script', (p) => executeScript(p.tabId, p.funcStr, p.args));
handleMcpTool('execute_tab_tool', (p) => executeTabTool(p.tabId, p.toolsetId, p.toolName, p.args));
handleMcpTool('execute_script_in_background', (p) => executeScriptInBackground(p.funcStr, p.args));
handleMcpTool('get_local_storage', (p) => getLocalStorage(p.tabId));
handleMcpTool('screenshot_tab', (p) => screenshotTab(p.tabId, p));
handleMcpTool('debugger_send_command', async (p) => {
  await assertTabAllowed(p.tabId);
  return debuggerSendCommand(p.tabId, p.method, p.params);
});
handleMcpTool('debugger_detach', (p) => debuggerDetach(p.tabId));
peer.handle('install_local_toolset', (p) => installLocalToolset(p.content, p.filename));

function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

const ACTIVE_ICON_PATH = `/${chrome.runtime.getManifest().icons['128'].replace(/^\/+/, '')}`;
let inactiveIconData = null;

async function getInactiveIconData() {
  if (!inactiveIconData) {
    const res = await fetch(chrome.runtime.getURL(ACTIVE_ICON_PATH));
    const bitmap = await createImageBitmap(await res.blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const img = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    const { data } = img;
    for (let i = 0; i < data.length; i += 4) {
      const gray = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      data[i] = gray;
      data[i + 1] = gray;
      data[i + 2] = gray;
      data[i + 3] = Math.round(data[i + 3] * 0.55);
    }
    inactiveIconData = img;
  }
  return inactiveIconData;
}

let hostStatus = 'disconnected';
let hostCompatible = true;

async function syncHostAction() {
  chrome.runtime
    .sendMessage({ type: 'host_status_changed', status: hostStatus, compatible: hostCompatible })
    .catch(() => {});

  try {
    if (hostStatus === 'active') {
      await chrome.action.setIcon({ path: { 128: ACTIVE_ICON_PATH } });
    } else {
      await chrome.action.setIcon({ imageData: { 128: await getInactiveIconData() } });
    }
  } catch (e) {
    console.error('Failed to update action icon:', e);
  }

  if (hostStatus !== 'disconnected' && !hostCompatible) {
    await chrome.action.setBadgeBackgroundColor({ color: '#ef4444' });
    await chrome.action.setBadgeText({ text: '!' });
    chrome.action.setBadgeTextColor?.({ color: '#ffffff' });
    await chrome.action.setTitle({ title: t('hostIncompatTitle') });
    return;
  }

  await chrome.action.setBadgeText({ text: '' });
  const titleKey =
    hostStatus === 'active'
      ? 'actionTitleActive'
      : hostStatus === 'standby'
        ? 'actionTitleStandby'
        : 'actionTitleDisconnected';
  await chrome.action.setTitle({ title: t(titleKey) });
}

async function reportCapabilities() {
  // Firefox exposes getBrowserInfo; Chromium doesn't.
  const isFirefox = typeof chrome.runtime.getBrowserInfo === 'function';
  peer.notify('capabilities', {
    browser: isFirefox ? 'firefox' : 'chromium',
    debuggerAvailable: !isFirefox,
  });
}

peer.onNotify('connected', (params) => {
  console.log('Connected to native host:', NATIVE_HOST_NAME);
  resolveInitialConnect(true);
  const version = params?.version;
  hostCompatible = typeof version === 'string' && compareVersions(version, MIN_HOST_VERSION) >= 0;
  // Older hosts omit `active`; treat them as active for backward compatibility.
  hostStatus = params?.active === false ? 'standby' : 'active';
  syncHostAction().catch((e) => console.error('Failed to sync host status:', e));
  reportCapabilities().catch((e) => console.error('Failed to report capabilities:', e));
});

peer.onNotify('status', (params) => {
  hostStatus = params?.active ? 'active' : 'standby';
  syncHostAction().catch((e) => console.error('Failed to sync host status:', e));
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'get_host_status') {
    if (!port) connectNativeHost();
    sendResponse({ status: hostStatus, compatible: hostCompatible });
    return false;
  }
  if (msg?.type === 'takeover') {
    (async () => {
      if (!port) connectNativeHost();
      if (!port) {
        sendResponse({ ok: false, error: 'Native host not connected', status: hostStatus, compatible: hostCompatible });
        return;
      }
      try {
        const res = await peer.call('takeover', {});
        hostStatus = res?.active ? 'active' : 'standby';
        await syncHostAction();
        sendResponse({ ok: true, status: hostStatus, compatible: hostCompatible });
      } catch (e) {
        sendResponse({
          ok: false,
          error: e?.message || String(e),
          status: hostStatus,
          compatible: hostCompatible,
        });
      }
    })();
    return true;
  }
  if (msg?.type === 'get_webmcp_tools') {
    getPageWebmcpTools(msg.tabId)
      .then((tools) => sendResponse({ tools }))
      .catch(() => sendResponse({ tools: [] }));
    return true;
  }
  if (msg?.type === 'open_tool_runner') {
    (async () => {
      try {
        // ISOLATED-world bridge so the MAIN-world Gem element can invoke background execute_tab_tool.
        await chrome.scripting.executeScript({
          target: { tabId: msg.tabId },
          func: () => {
            if (globalThis.__b4aRunnerBridge) return;
            globalThis.__b4aRunnerBridge = true;
            window.addEventListener('b4a-runner-run', async (e) => {
              const { id, tabId, toolsetId, toolName, args } = e.detail || {};
              let res;
              try {
                res = await chrome.runtime.sendMessage({
                  type: 'execute_tab_tool',
                  tabId,
                  toolsetId,
                  toolName,
                  args,
                });
              } catch (err) {
                res = { ok: false, error: err?.message || String(err) };
              }
              window.dispatchEvent(new CustomEvent('b4a-runner-result', { detail: { id, res } }));
            });
          },
        });
        // Chrome's ISOLATED world lacks `customElements`, so mount the Gem element in MAIN world.
        const [{ result: loaded } = {}] = await chrome.scripting.executeScript({
          target: { tabId: msg.tabId },
          world: 'MAIN',
          func: () => typeof globalThis.__b4aOpenToolRunner === 'function',
        });
        if (!loaded) {
          await chrome.scripting.executeScript({
            target: { tabId: msg.tabId },
            world: 'MAIN',
            files: ['tool-runner.js'],
          });
        }
        await chrome.scripting.executeScript({
          target: { tabId: msg.tabId },
          world: 'MAIN',
          func: (payload) => globalThis.__b4aOpenToolRunner?.(payload),
          args: [{ ...msg.payload, tabId: msg.tabId }],
        });
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, error: e?.message || String(e) });
      }
    })();
    return true;
  }
  if (msg?.type === 'execute_tab_tool') {
    executeTabTool(msg.tabId, msg.toolsetId, msg.toolName, msg.args || {})
      .then((res) => sendResponse({ ok: true, result: res.result }))
      .catch((e) => sendResponse({ ok: false, error: e?.message || String(e) }));
    return true;
  }
  return false;
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name === 'devtools-alive') trackDevtoolsPort(port);
});

function connectNativeHost() {
  try {
    port = chrome.runtime.connectNative(NATIVE_HOST_NAME);

    port.onMessage.addListener((msg) => {
      peer.dispatch(msg);
    });

    port.onDisconnect.addListener(() => {
      const error = chrome.runtime.lastError;
      console.error('Native host disconnected:', error?.message || 'unknown error');
      peer.rejectAll(new Error(error?.message || 'Native host disconnected'));
      port = null;
      hostStatus = 'disconnected';
      hostCompatible = true;
      resolveInitialConnect(false);
      syncHostAction().catch((e) => console.error('Failed to sync host status:', e));
    });
  } catch (e) {
    console.error('Failed to connect to native host:', e);
    port = null;
    hostStatus = 'disconnected';
    resolveInitialConnect(false);
    syncHostAction().catch((err) => console.error('Failed to sync host status:', err));
  }
}

syncHostAction().catch((e) => console.error('Failed to initialize action state:', e));
connectNativeHost();

chrome.alarms.create({ periodInMinutes: 0.1 });
chrome.alarms.onAlarm.addListener(async () => {
  if (!port) connectNativeHost();
});

// https://bugzilla.mozilla.org/show_bug.cgi?id=1995451#c3
chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create({ periodInMinutes: 0.1 });
});
