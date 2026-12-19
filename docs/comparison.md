# How browser4agent Compares

[English](./comparison.md) | [中文](./comparison.zh-CN.md)

People often ask how `browser4agent` differs from Playwright MCP, Chrome DevTools MCP, Claude in Chrome, or standalone AI browsers. Each solves a different problem — and in many developer setups they complement each other.

## At a Glance

| | **browser4agent** | **Playwright MCP** | **Chrome DevTools MCP** | **Claude in Chrome** | **AI Browsers (e.g. Comet)** |
| --- | --- | --- | --- | --- | --- |
| **Core focus** | Your real browser + shareable Page Tools (WebMCP / toolsets) | Cross-browser automation & E2E testing | Deep Chrome diagnostics & performance profiling | Built-in browser agent for Claude users | Standalone browser with bundled assistant |
| **Agent support** | Any MCP client or CLI Skill (Claude Code, Codex, Cursor, Zed, etc.) | Any MCP client / CLI | Any MCP client | Claude only | Built-in assistant only |
| **Browsers** | Chrome, Edge, Firefox | Chromium, Firefox, WebKit, Edge | Chrome / Chrome for Testing | Chrome only | Replaces your browser |
| **Real logged-in sessions** | Yes (native extension) | Optional via Bridge extension (default isolated headless) | Optional via `--autoConnect` | Yes (native extension) | Requires migrating browser |
| **Site-specific Page Tools** | **Yes** (community toolsets + WebMCP + companion Skills) | No (generic snapshots & clicks) | No (generic snapshots & DevTools) | Built-in shortcuts for a few apps | Built-in assistant only |
| **Token cost on long pages** | **Low** (3–5× fewer tokens with page tools; see [benchmarks](./benchmarks.md)) | High (full accessibility snapshots) | Medium–High (snapshots + large tool schema) | Managed by Claude | Managed by browser |

## vs. Playwright MCP

- **Where Playwright MCP wins:** Automated E2E test suites, repeatable assertions, CI pipelines, and testing across WebKit/mobile viewports in clean isolated profiles.
- **Where browser4agent wins:** Daily work in your already-logged-in browser and reading/acting on complex sites (YouTube transcripts, HN/GitHub threads, Feishu, X, Gemini Task, Google Flow) via deterministic **Page Tools** instead of burning tokens on repeated accessibility snapshots.

## vs. Chrome DevTools MCP

- **Where Chrome DevTools MCP wins:** Deep frontend performance and memory diagnostics — Core Web Vitals, Performance traces, Lighthouse audits, and heap snapshot diffs.
- **Where browser4agent wins:** Multi-browser support (Chrome, Edge, Firefox), a much smaller default tool surface, CLI Skill support for non-MCP agents, and **Page Tools + companion Skills** for structured site workflows. (For basic CDP inspection like network bodies or `Performance.getMetrics`, `browser4agent` also exposes `debugger_send_command` on Chromium.)

## vs. Claude in Chrome (and Other Vendor Extensions)

- **Where vendor extensions win:** Zero-config experience if you live exclusively inside one vendor's paid ecosystem and want a side-panel chat UI tied to that vendor's models.
- **Where browser4agent wins:** **Agent- and model-agnostic** — the same browser bridge works with Claude Code, Codex, Cursor, Zed, local agents, or shell scripts. You also get open, user-extensible community toolsets (Tampermonkey-style) rather than waiting for a vendor to add support for a site.

## vs. Standalone AI Browsers

- **Where AI browsers win:** Tight browser-level UI integration and enterprise managed rollouts if a team is willing to switch browsers.
- **Where browser4agent wins:** You keep your existing Chrome, Edge, or Firefox profile, extensions, passwords, and habits — no browser migration and no cloud relay.

## Rule of Thumb

- Writing cross-browser automated tests → **Playwright MCP**
- Profiling LCP, memory leaks, or Lighthouse scores → **Chrome DevTools MCP**
- Letting **any** coding/personal agent work inside your real browser with shareable, low-token site tools → **browser4agent**
