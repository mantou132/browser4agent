export const SITE_ORIGIN = 'https://browser4agent.xianqiao.wang';
export const REPO_URL = 'https://github.com/mantou132/browser4agent';
export const TOOLSETS_REPO_URL = 'https://github.com/mantou132/browser4agent-toolsets';
export const RELEASES_URL = `${REPO_URL}/releases/latest`;
export const DOWNLOAD_URL = `${RELEASES_URL}/download`;
export const MARKET_API = 'https://browser4agent-market.709922234.workers.dev';

export const STORE_LINKS = [
  {
    name: 'Chrome Web Store',
    browser: 'Chrome',
    url: 'https://chromewebstore.google.com/detail/cddjomjjojijahpjngcfebapepdecaff',
    note: 'Manifest V3 · CDP debugger supported',
  },
  {
    name: 'Edge Add-ons',
    browser: 'Edge',
    url: 'https://microsoftedge.microsoft.com/addons/detail/kgofhkkibnooojbchfppjblmajdcboib',
    note: 'Manifest V3 · CDP debugger supported',
  },
  {
    name: 'Firefox Add-ons',
    browser: 'Firefox',
    url: 'https://addons.mozilla.org/firefox/addon/browser4agent@xianqiao.wang',
    note: 'Native Firefox extension · No Chromium required',
  },
] as const;

export const INSTALL_PLATFORMS = [
  {
    id: 'macos',
    name: 'macOS',
    manager: 'Homebrew',
    command: 'brew install mantou132/tap/browser4agent\nbrowser4agent',
    downloads: [
      { label: 'Apple Silicon (arm64)', url: `${DOWNLOAD_URL}/browser4agent-aarch64-apple-darwin.tar.gz` },
      { label: 'Intel (x86_64)', url: `${DOWNLOAD_URL}/browser4agent-x86_64-apple-darwin.tar.gz` },
    ],
    note: 'Binaries are unsigned. If downloaded directly and blocked by Gatekeeper, run xattr -d com.apple.quarantine ./browser4agent first.',
  },
  {
    id: 'windows',
    name: 'Windows',
    manager: 'WinGet / Scoop',
    command: 'winget install --id Mantou.Browser4Agent --exact\nbrowser4agent',
    altCommand:
      'scoop bucket add mantou132 https://github.com/mantou132/scoop-bucket\nscoop install browser4agent\nbrowser4agent',
    downloads: [
      { label: 'x86_64', url: `${DOWNLOAD_URL}/browser4agent-x86_64-pc-windows-msvc.zip` },
      { label: 'ARM64', url: `${DOWNLOAD_URL}/browser4agent-aarch64-pc-windows-msvc.zip` },
    ],
    note: 'Run browser4agent once after installing to register the Native Messaging Host and configure MCP or CLI Skill.',
  },
  {
    id: 'linux',
    name: 'Linux',
    manager: 'Homebrew / Cargo',
    command: 'brew install mantou132/tap/browser4agent\nbrowser4agent',
    altCommand: 'cargo install browser4agent\nbrowser4agent',
    downloads: [
      { label: 'x86_64', url: `${DOWNLOAD_URL}/browser4agent-x86_64-unknown-linux-gnu.tar.gz` },
      { label: 'ARM64', url: `${DOWNLOAD_URL}/browser4agent-aarch64-unknown-linux-gnu.tar.gz` },
    ],
    note: 'Also available on crates.io via cargo install browser4agent.',
  },
] as const;

export const BENCHMARKS = [
  {
    task: 'Hacker News (~700 comments)',
    b4a: 83918,
    devtools: 201548,
    playwright: 389996,
    reduction: '-78%',
    note: 'All 719 comments with reply depth preserved via get_thread',
  },
  {
    task: 'GitHub PR (188 comments)',
    b4a: 33255,
    devtools: 100304,
    playwright: 123042,
    reduction: '-73%',
    note: 'Full PR conversation and review threads structured in one call',
  },
  {
    task: 'HN Front Page (30 stories)',
    b4a: 3424,
    devtools: 10049,
    playwright: 13638,
    reduction: '-75%',
    note: 'Clean JSON array of titles, scores, URLs, and comment counts',
  },
] as const;

export const FEATURES = [
  {
    title: 'Page Tools: Tampermonkey for AI',
    description:
      'Site-specific scripts return structured JSON instead of dumping raw DOM trees or screenshots. Extract a 60-minute YouTube transcript (1,162 timestamped lines) in ~1 second.',
  },
  {
    title: 'Your Real Logged-in Browser',
    description:
      'Works directly inside your active Chrome, Edge, or Firefox tabs and sessions. No headless browser relaunch, no repeated logins, no bot-detection loops.',
  },
  {
    title: 'Any Agent via MCP or CLI Skill',
    description:
      'Connects to Claude Code, Cursor, Codex, VS Code, Zed, and Antigravity over local Streamable HTTP MCP (127.0.0.1:39271/mcp) or a lightweight CLI Skill.',
  },
  {
    title: '100% Local & Auditable',
    description:
      'Native Messaging bridge runs solely on localhost with zero cloud relay and zero telemetry. Every Page Tool shows its full source code before you subscribe.',
  },
] as const;
