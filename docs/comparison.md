# How browser4agent Compares

People often ask how `browser4agent` differs from Playwright MCP, Chrome DevTools MCP, Claude in Chrome, or standalone AI browsers. Each solves a different problem — and in many developer setups they complement each other.

## At a Glance

| | **browser4agent** | **Playwright MCP** | **Chrome DevTools MCP** | **Claude in Chrome** | **AI Browsers (e.g. Comet)** |
| --- | --- | --- | --- | --- | --- |
| **Core focus** | Your real browser + shareable Page Tools (WebMCP / toolsets) | Cross-browser automation & E2E testing | Deep Chrome diagnostics & performance profiling | Built-in browser agent for Claude users | Standalone browser with bundled assistant |
| **Agent support** | Any MCP client or CLI Skill (Claude Code, Codex, Cursor, Zed, etc.) | Any MCP client / CLI | Any MCP client | Claude only | Built-in assistant only |
| **Browsers** | Chrome, Edge, Firefox | Chromium, Firefox, WebKit, Edge | Chrome / Chrome for Testing | Chrome only | Replaces your browser |
| **Real logged-in sessions** | Yes (native extension) | Optional via Bridge extension (default isolated headless) | Optional via `--autoConnect` | Yes (native extension) | Requires migrating browser |
| **Site-specific tools** | Community toolsets with a built-in market + WebMCP + companion Skills | [WebMCP + custom scripts](https://github.com/microsoft/playwright/blob/main/docs/src/getting-started-mcp.md#webmcp-tools) | [WebMCP + custom scripts](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/tool-reference.md#webmcp) | Vendor-specific | Vendor-specific |
| **Token output in our snapshot-based tests** | Up to 78% less than Playwright with a matching page tool | Full snapshots in the tested workflow | Full snapshots in the tested workflow | Not measured | Not measured |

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

## Why reuse a Page Tool?

A browser agent that can run JavaScript may reproduce the same result, but writing the script during each task has a cost: exploring the DOM, generating code and debugging retries all take model turns, time and tokens. Page Tools package that work as a tested, named, URL-matched tool with an input schema, spreading the one-time development cost across users, agents and sessions. Site changes may still require maintaining the toolset.

## Rule of Thumb

- Writing cross-browser automated tests → **Playwright MCP**
- Profiling LCP, memory leaks, or Lighthouse scores → **Chrome DevTools MCP**
- Letting **any** coding/personal agent work inside your real browser with shareable, low-token site tools → **browser4agent**

## Verified Token Benchmarks
What an agent gets when it reads a page generically (`read_tab`, screenshots, or another browser MCP server's snapshot) versus calling a page tool from [browser4agent-toolsets](https://github.com/mantou132/browser4agent-toolsets).

The numbers below measure tool-output tokens for specific snapshot-based workflows, not total task cost. They exclude the tokens and time spent finding, writing and debugging scripts. Comparing an already-written equivalent script with a Page Tool would measure execution, not the work of an agent generating that script per task.

Token counts use OpenAI's `o200k_base` tokenizer as a proxy; Claude's counts are typically higher, especially on code. Every number is the text the tool returns to the model, summed over all calls a task needs (including opening the tab and retried errors), and excludes tool definitions.

### Compared with Playwright MCP and Chrome DevTools MCP

Measured on 2026-11-04, Chrome 159 Canary, macOS. Median of 5 runs per task. Scripts and raw data: `browser-mcp-bench` (run `./run.sh`).

- **Playwright MCP 0.0.84**: `browser_navigate` + `browser_snapshot`.
- **Chrome DevTools MCP 1.12.0**: `list_pages` + `navigate_page` + `take_snapshot`.
- Both run headless with `--isolated`.
- **Browser4Agent** runs in the user's own signed-in browser and opens a background tab with `chrome.tabs.create({active: false})`.

"Coverage" checks text snippets from an independent source (HN Algolia API, GitHub API, raw HTML) against the output. Every row below has the same coverage across all three servers.

| Task | Playwright MCP | Chrome DevTools MCP | Browser4Agent | vs. Playwright |
| --- | ---: | ---: | ---: | ---: |
| HN thread, all ~700 comments | 389,996 | 201,548 | **83,918** (`read_tab` + `get_thread`) | −78% |
| HN front page, 30 stories | 13,638 | 10,049 | **3,424** (`list_stories`, toolset known) | −75% |
| GitHub PR, all 188 comments (timeline expanded) | 123,042 | 100,304 | **33,255** (expand script + `get_pull_request`) | −73% |
| Long blog post | 21,214 | 23,734 | **14,822** (`read_tab` + read `contentFile`; no page tool) | −30% |
| GitHub Trending | 8,550 | 8,208 | **7,576** (`read_tab`; no page tool) | −11% |

How each server reads the same page:

- **Playwright's snapshot** prints every HN comment twice: once in the table cell's accessible name and once in its child text node. That is most of the gap to DevTools.
- **The accessibility-tree snapshots and `read_tab` all lose HN's reply nesting.** HN indents replies with spacer images. Only `get_thread` returns an explicit `depth`.
- **Tool definitions loaded into every conversation**: Playwright 3,902 tokens (25 tools); DevTools 6,187 (32 tools); Browser4Agent 2,273 (12 tools) plus 574 for the server instructions.

#### Long pages are saved to a file

`read_tab` and `read_active_tab` return `content` inline only up to 20,000 characters. Longer content is written under the app data directory's `pages/` folder. The result then carries `contentFile` and `contentLength` instead of `content`; pass `inline_content: true` to get it inline anyway. Files older than 24 hours are deleted on the next save, and at most 50 are kept.

This matters most on the first read of a site. The agent calls `read_tab` to discover page tools, and before this change it was also handed the whole page. On the HN thread that made discovery plus `get_thread` cost more than reading the page:

| HN thread, toolset not yet known | Tokens |
| --- | ---: |
| `read_tab` with the page inline, then `get_thread` (before) | 198,772 |
| `read_tab` returning `contentFile`, then `get_thread` (now) | 83,918 |
| `read_tab` with the page inline only (`inline_content: true`) | 116,127 |

Pages under the limit are unchanged. On the HN front page (16.5k characters), discovery plus `list_stories` still costs 11,048 tokens, more than the 7,657 of reading the page.

#### Where Browser4Agent does not win

- **No page tool, no big gap.** The blog post and GitHub Trending go through `read_tab`, which is condensed HTML: 11–30% smaller than Playwright's snapshot and 8–37% smaller than DevTools'.
- **Site-wide patterns add unused tool schemas.** GitHub Tools match all of `https://github.com/*`, so a Trending read also carries ~1.7k tokens of PR, issue and commit tool schemas that do not apply. That is why Trending is 7,576 tokens here and only 5,877 before GitHub Tools existed.
- **GitHub folds long timelines** into "N hidden items / Load more…". Every server, and `get_pull_request` too, sees only the first and last ~25 comments until the page is expanded. `get_pull_request` returns that partial conversation without saying anything was omitted, and its default `limit: 100` also cuts the expanded thread short.
- **The first call on a freshly opened GitHub tab is slow.** The first call (`read_tab`, `execute_script` or `execute_tab_tool`) often hit the 30 s extension timeout before the next one succeeded. One of the 5 cold `get_pull_request` runs failed this way.
- **Timing is not comparable.** Browser4Agent reads a warm, signed-in browser; the other two start from an empty headless profile.

### Summarize a YouTube talk

Measured on 2026-10-05 in Chrome 157 through the `browser4agent` CLI. Screenshot cost is estimated at width × height / 750 tokens per image.

[[1hr Talk] Intro to Large Language Models](https://www.youtube.com/watch?v=zjkBMFhNj_g) — 60 minutes, 1,162 transcript lines.

| Approach | Tokens | Time | Transcript content |
| --- | --- | --- | --- |
| `read_tab` (whole page) | 12,937 | 36 ms | **0 of 20** sampled phrases |
| `get_transcript` | 32,126 | 1.0 s | Complete, timestamped |

The transcript is not in the page until the user opens YouTube's transcript panel, and the caption URLs now require a proof-of-origin token, so a generic read gets the title, description and recommendations — but nothing that was said.

### Summarize a Hacker News thread

[Improper redaction reveals Google Data Center water and electricity usage](https://news.ycombinator.com/item?id=49957068) — about 700 comments. Re-measured on 2026-11-04 (median of 5 runs, toolset already known).

| Approach | Tokens | Comments returned |
| --- | ---: | --- |
| `read_tab` (whole page, `inline_content: true`) | 116,127 | All, without reply nesting |
| `get_thread` (`limit: 5000`) | 82,677 | All 719, with `depth` |
| `get_thread` (default, first 200) | 24,031 | 200 |
| `get_thread` (`max_depth: 0`) | 6,344 | 44 top-level only |

For the same content, the whole thread, `get_thread` is 29% smaller than the page. The 18× gap between the page and `max_depth: 0` reflects a smaller question (top-level comments only), not a cheaper way to read everything. `get_thread` has no offset, so a thread that does not fit in one tool result cannot be paged through.

### Takeaways

- The biggest wins are pages where generic reading **cannot** reach the data: transcripts that load on demand, canvas-rendered editors like Google Docs and Sheets.
- Against the measured snapshot workflows, matching page tools used 73–78% fewer output tokens than Playwright on the tested HN and GitHub tasks. Without one, `read_tab` was still the smallest of the three in these tests, but the difference was much smaller.
- Long pages no longer flood the context on the first read: `read_tab` hands back a file path, so discovering page tools stays cheap.
