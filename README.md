# Browser for AI Agent

[English](./README.md) | [中文](./README.zh-CN.md)

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-install-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/cddjomjjojijahpjngcfebapepdecaff)
[![Edge Add-ons](https://img.shields.io/badge/Edge%20Add--ons-install-0078D7?style=for-the-badge&logo=microsoftedge&logoColor=white)](https://microsoftedge.microsoft.com/addons/detail/kgofhkkibnooojbchfppjblmajdcboib)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox%20Add--ons-install-FF7139?style=for-the-badge&logo=firefoxbrowser&logoColor=white)](https://addons.mozilla.org/firefox/addon/browser4agent@xianqiao.wang)
[![GitHub Release](https://img.shields.io/github/v/release/mantou132/browser4agent?style=for-the-badge&logo=github&color=181717)](https://github.com/mantou132/browser4agent/releases/latest)

**Let any AI agent control your real browser.** Claude Code, Codex, Cursor, VS Code, Zed and Antigravity can navigate, click, fill forms, read content and run scripts in your logged-in Chrome, Edge or Firefox tabs via local MCP or CLI Skill. Package repeated workflows as reusable Page Tools — Tampermonkey for the AI era.

![Claude Code driving the browser via browser4agent](./docs/preview.png)

> ⚠️ An agent connected to this extension can do what you can do in your browser. Read [Security](#security) before connecting one.

## Why browser4agent

- **Write once, reuse across agents.** A Page Tool wraps a tested script with a name, input schema and URL pattern. Share it to spread the one-time cost of exploring the DOM, writing and debugging scripts across users, agents and sessions, rather than spending time and tokens on that work again. Our [snapshot-based benchmarks](./docs/comparison.md#verified-token-benchmarks) measured up to 78% fewer tool-output tokens than Playwright MCP on selected workflows.
- **Any agent, any browser.** Works with MCP clients out of the box and via the CLI Skill for agents without MCP; supports Chrome, Edge and Firefox with no vendor lock-in or separate AI browser.
- **Your real, logged-in browser.** Agents work directly in your open tabs and existing sessions — no re-authenticating in a headless browser.
- **Built for web developers.** Inspect page errors, cookies, localStorage and screenshots, with Chrome DevTools Protocol access for network bodies and low-level debugging ([case studies](./docs/cases.md)).
- **Local and private.** The Native Host and browser extension communicate directly on your machine — no cloud relay and no telemetry.

See [How browser4agent compares](./docs/comparison.md) for a side-by-side breakdown against Playwright MCP, Chrome DevTools MCP, Claude in Chrome and AI browsers.

## Install

1. Install the extension from your browser's store ([Chrome](https://chromewebstore.google.com/detail/cddjomjjojijahpjngcfebapepdecaff) · [Edge](https://microsoftedge.microsoft.com/addons/detail/kgofhkkibnooojbchfppjblmajdcboib) · [Firefox](https://addons.mozilla.org/firefox/addon/browser4agent@xianqiao.wang)).
2. Install the Native Host / CLI and run `browser4agent` once to register it (the welcome page opened after installing the extension also walks through this):

   **macOS / Linux (Homebrew):**

   ```bash
   brew install mantou132/tap/browser4agent
   browser4agent
   ```

   **Windows (Scoop):**

   ```powershell
   scoop bucket add mantou132 https://github.com/mantou132/scoop-bucket
   scoop install browser4agent
   browser4agent
   ```

   Or download the matching Native Host binary from [GitHub Releases](https://github.com/mantou132/browser4agent/releases/latest), extract it, and run it. The initial [WinGet submission](https://github.com/microsoft/winget-pkgs/pull/498583) is still pending.

   > The binaries are not code-signed. If you download one directly on macOS and Gatekeeper blocks it, run `xattr -d com.apple.quarantine ./browser4agent` first.

3. In the setup prompt, optionally configure MCP or install the CLI Skill for your agent. Keep the browser open, then run `browser4agent --tool list_tabs` to verify the connection. Restart or reload your agent session if its new MCP server or Skill does not appear.

<details>
<summary>Flatpak browsers (Linux, experimental)</summary>

Open the Flatpak browser once, then run:

```sh
browser4agent --setup none --flatpak
```

This copies the Native Host binary and registers its manifest in supported existing Flatpak app directories (Chrome, Chromium, Edge, Brave, Vivaldi, Firefox). No sandbox permissions are changed. Restart the browser and run `browser4agent --tool list_tabs`. The sandbox must share the host network and have a compatible runtime; Firefox configured to use a system Native Messaging Proxy instead uses the normal host setup. Rerun this command after upgrading the binary.

</details>

<details>
<summary>Manual extension install and multi-browser notes</summary>

Prefer not to use a store? Download `extension-chrome.zip` or `extension-firefox.zip` from the [latest release](https://github.com/mantou132/browser4agent/releases/latest), unzip, then load it unpacked:

- **Chrome / Edge** — open `chrome://extensions`, enable *Developer mode*, click *Load unpacked*, choose the unzipped folder.
- **Firefox** — open `about:debugging`, click *Load Temporary Add-on*, choose `manifest.json` inside the unzipped folder.

Only one browser or profile is active at a time (on `127.0.0.1:39271`); other open browsers stay in standby with a dimmed toolbar icon. Click **Take over** in the extension popup to switch control to another browser or profile without closing the current one.

</details>

## Page tools

Page Tools are site-specific scripts that run in the context of the current tab. Each tool is offered only when the tab matches its URL pattern, so the agent sees a small, relevant schema rather than every installed tool. A toolset groups related tools for a site or workflow. Browse the [Toolset Market](https://browser4agent.xianqiao.wang/market), or package your own repeated scripts using the [contribution guide](https://github.com/mantou132/browser4agent-toolsets#contribute).

### Try a Page Tool

For example, to get a YouTube video's transcript:

1. Subscribe to **YouTube Tools** in the extension's **Toolset Market**, or run `browser4agent --subscribe-toolset "YouTube Tools"`.
2. Open a YouTube watch page in the browser connected to browser4agent. Keep that tab visible and active while the transcript is read.
3. Ask your agent: "Summarize this YouTube video."

The agent can call the page tool and receive structured transcript data instead of having to inspect the whole page. Tools are discovered automatically on pages whose URLs match their `@pattern`.

### Companion Skills and WebMCP

- **Companion Skills** describe multi-step workflows or domain-specific guardrails that complement page tools. Browse the `skills/` directory in [browser4agent-toolsets](https://github.com/mantou132/browser4agent-toolsets), or install one with `npx skills add mantou132/browser4agent-toolsets`. Skills are distributed through the Skills CLI, separately from the Toolset Market.
- **WebMCP** tools exposed by a site through the [WebMCP API][webmcp] can also be discovered and called.

![An agent summarizing the YouTube talk in the current tab with the get_transcript page tool](./docs/page-tools.png)

## How it works

```mermaid
flowchart LR
    Agent["AI agent<br/>Claude Code · Codex · Cursor · etc."]
    MCP["MCP client"]
    Skill["CLI Skill"]
    CLI["browser4agent CLI"]
    Host["Native Host"]
    Extension["Browser extension"]
    Browser["Chrome · Edge · Firefox<br/>Tabs and page context"]
    Tools["Page tools<br/>Site-specific capabilities"]

    Agent --> MCP -->|"HTTP 127.0.0.1:39271"| Host
    Agent --> Skill --> CLI --> Host
    Host <-->|"Native Messaging"| Extension
    Extension <-->|"Browser APIs"| Browser
    Tools -.->|"Run in page context"| Browser
```

The MCP connection and CLI Skill reach the same local Native Host, which talks to the extension over Native Messaging. Beyond page tools, agents can read page content, cookies, localStorage, errors and screenshots, run one-off tab or background scripts, and send Chromium CDP commands.

### Tab limits

For a dedicated browser, set `B4A_MAX_TABS` to a positive integer in the Native Host's startup environment. The default is unlimited. The extension counts tabs across all windows when the host connects and whenever a tab opens. If over the limit, it closes the least recently used background tabs first, skipping pinned tabs, active tabs and the newly opened tab. This can close user tabs. Choose the limit based on available resources and page load. All tasks share it.

## CLI

The `browser4agent` CLI forwards a single tool call to the running Native Host. It is useful for shell scripts, quick checks, or agents using the CLI Skill:

```bash
browser4agent --tool list_tabs
browser4agent --tool read_tab --input '{"tab_id": 123}'
echo '{"tab_id":123}' | browser4agent --tool read_tab --stdin
browser4agent --tool read_tab --help   # inspect a tool's input schema
browser4agent --subscribe-toolset "Gemini Task Tools"   # subscribe by market name or URL
```

## Security

- **Prompt injection is the main risk.** Pages the agent reads can contain instructions aimed at it, and the agent holds your browser's powers: cookies, logged-in sessions and scripts in any tab. Use an agent that asks before running tools, and don't let it browse untrusted content unattended.
- **Built-in guardrails.** You can block sensitive domains or `URLPattern`s in extension settings so agents cannot read or script those tabs. Active tabs show an in-page indicator while an agent is operating them, and extension settings keep a session log of the 50 most recent tool calls.
- **Page tools are scripts that run in your pages.** Only subscribe to toolsets you trust. The market shows every tool's code before you subscribe or update, and community toolsets are reviewed in public pull requests.
- **Who can reach the bridge.** The Native Host serves MCP on `127.0.0.1:39271` only and rejects requests whose `Host` isn't loopback, which blocks DNS rebinding. Web pages can't call it: it accepts only `application/json` requests, which need a CORS preflight it never grants. Any program running as your user can call it — the same trust boundary as your browser profile on disk.

## Build from source

```bash
# Browser extension, output in extension/dist/<browser>
pnpm -C extension run build --browser=chrome

# Native Host — running the binary with no arguments enters setup mode
cargo run
# Non-interactive setup: skills | mcp | none
cargo run -- --setup skills
```

Load `extension/dist/<browser>` via *Load unpacked* (see the manual install notes above).

## Privacy policy

Browser for AI Agent processes browser data only to provide its core features — MCP browser automation. Depending on the user's request, the extension may access tab metadata, page content, cookies, localStorage, page errors, screenshots, and toolset configuration. Data is sent only to the local Native Messaging Host and the user-configured MCP client / AI agent. We do not sell user data, use it for advertising, or use it for unrelated purposes. Only connect AI agents you trust, and only install toolsets you trust.

- **No analytics or telemetry.**
- The Native Host periodically downloads the public toolset index to suggest matching toolsets. It caches that index locally and matches the current hostname on the machine; tab URLs are not sent to the market. Its local logs (`logs/browser4agent.YYYY-MM-DD.log` in the app data directory, rotated daily, keeping the last 7 days) record diagnostic information.
- Long page snapshots and large tool results may be saved in the local app data `pages/` directory. Files older than 24 hours are pruned on the next save, and at most 50 are retained.
- The extension contacts only the toolset market (listing, subscribing, liking and publishing toolsets) and the URLs of toolsets you subscribe to, without cookies. Market requests carry an anonymous random ID generated on install, used for likes and to verify who may update a published toolset; the market stores only its SHA-256 hash, and only for toolsets you publish.

[webmcp]: https://webmachinelearning.github.io/webmcp/

Want to contribute a Page Tool? See the [community contribution guide](https://github.com/mantou132/browser4agent-toolsets#contribute).

---

MCP Registry: `mcp-name: io.github.mantou132/browser4agent`
