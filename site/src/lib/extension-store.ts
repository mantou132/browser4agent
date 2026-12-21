export const SITE_ORIGIN = 'https://browser4agent.xianqiao.wang';
export const REPO_URL = 'https://github.com/mantou132/browser4agent';
export const TOOLSETS_REPO_URL = 'https://github.com/mantou132/browser4agent-toolsets';
export const RELEASES_URL = `${REPO_URL}/releases/latest`;
export const DOWNLOAD_URL = `${RELEASES_URL}/download`;

export const CHROME_EXTENSION_URL = 'https://chromewebstore.google.com/detail/cddjomjjojijahpjngcfebapepdecaff';
export const EDGE_EXTENSION_URL = 'https://microsoftedge.microsoft.com/addons/detail/kgofhkkibnooojbchfppjblmajdcboib';
export const FIREFOX_EXTENSION_URL = 'https://addons.mozilla.org/firefox/addon/browser4agent@xianqiao.wang';

export const STORE_LINKS = [
  {
    name: 'Chrome Web Store',
    browser: 'Chrome',
    url: CHROME_EXTENSION_URL,
    note: 'Manifest V3 · CDP debugger',
  },
  {
    name: 'Edge Add-ons',
    browser: 'Edge',
    url: EDGE_EXTENSION_URL,
    note: 'Manifest V3 · CDP debugger',
  },
  {
    name: 'Firefox Add-ons',
    browser: 'Firefox',
    url: FIREFOX_EXTENSION_URL,
    note: 'Native Firefox extension',
  },
] as const;

/** Send desktop browsers directly to their extension store; mobile/unknown UAs fall back to /install. */
export function extensionStoreUrl(userAgent: string): string | undefined {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent)) return;
  if (/Firefox\/|FxiOS/i.test(userAgent)) return FIREFOX_EXTENSION_URL;
  if (/Edg\//i.test(userAgent)) return EDGE_EXTENSION_URL;
  if (/Chrome\/|Chromium\//i.test(userAgent)) return CHROME_EXTENSION_URL;
}
