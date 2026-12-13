import { t } from '../shared/i18n.js';
import { RpcPeer } from '../shared/rpc.js';

const NATIVE_HOST_NAME = 'browser4agent';
// Raise when the extension starts relying on host capabilities that older
// native hosts don't have; hosts below this version get flagged incompatible.
const MIN_HOST_VERSION = '0.3.0';
const ACTIVE_ICON_URL = chrome.runtime.getURL(chrome.runtime.getManifest().icons['128']);
const RECONNECT_ALARM = 'native-host-reconnect';

let port = null;
let hostStatus = 'disconnected';
let hostCompatible = true;
let inactiveIconData = null;
let onDisconnectedCallback = null;

const { promise: initialConnectPromise, resolve: resolveInitialConnect } = Promise.withResolvers();

export const peer = new RpcPeer((msg) => {
  if (!port) throw new Error('Native host not connected, cannot send message');
  port.postMessage(msg);
}, 'e');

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

async function getInactiveIconData() {
  if (!inactiveIconData) {
    const res = await fetch(ACTIVE_ICON_URL);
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

async function syncHostAction() {
  chrome.runtime
    .sendMessage({ type: 'host_status_changed', status: hostStatus, compatible: hostCompatible })
    .catch(() => {});

  try {
    if (hostStatus === 'active') {
      await chrome.action.setIcon({ path: { 128: ACTIVE_ICON_URL } });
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

function reportCapabilities() {
  // Firefox exposes getBrowserInfo; Chromium doesn't.
  const isFirefox = typeof chrome.runtime.getBrowserInfo === 'function';
  peer.notify('capabilities', {
    browser: isFirefox ? 'firefox' : 'chromium',
    debuggerAvailable: !isFirefox,
  });
}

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
      onDisconnectedCallback?.();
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

export function waitForInitialConnect(timeoutMs = 1500) {
  let timer;
  return Promise.race([
    initialConnectPromise,
    new Promise((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timer));
}

export function getHostStatus() {
  if (!port) connectNativeHost();
  return { status: hostStatus, compatible: hostCompatible };
}

export async function takeoverHost() {
  if (!port) connectNativeHost();
  if (!port) {
    return { ok: false, error: 'Native host not connected', status: hostStatus, compatible: hostCompatible };
  }
  try {
    const res = await peer.call('takeover', {});
    hostStatus = res?.active ? 'active' : 'standby';
    await syncHostAction();
    return { ok: true, status: hostStatus, compatible: hostCompatible };
  } catch (e) {
    return {
      ok: false,
      error: e?.message || String(e),
      status: hostStatus,
      compatible: hostCompatible,
    };
  }
}

export function setupNativeHost({ onConnected, onDisconnected } = {}) {
  onDisconnectedCallback = onDisconnected ?? null;
  peer.onNotify('connected', (params) => {
    console.log('Connected to native host:', NATIVE_HOST_NAME);
    resolveInitialConnect(true);
    const version = params?.version;
    hostCompatible = typeof version === 'string' && compareVersions(version, MIN_HOST_VERSION) >= 0;
    // Older hosts omit `active`; treat them as active for backward compatibility.
    hostStatus = params?.active === false ? 'standby' : 'active';
    onConnected?.(params);
    syncHostAction().catch((e) => console.error('Failed to sync host status:', e));
    reportCapabilities();
  });

  peer.onNotify('status', (params) => {
    hostStatus = params?.active ? 'active' : 'standby';
    syncHostAction().catch((e) => console.error('Failed to sync host status:', e));
  });

  syncHostAction().catch((e) => console.error('Failed to initialize action state:', e));
  connectNativeHost();

  chrome.alarms.create(RECONNECT_ALARM, { periodInMinutes: 0.1 });
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === RECONNECT_ALARM && !port) connectNativeHost();
  });

  // https://bugzilla.mozilla.org/show_bug.cgi?id=1995451#c3
  chrome.runtime.onStartup.addListener(() => {
    chrome.alarms.create(RECONNECT_ALARM, { periodInMinutes: 0.1 });
  });
}
