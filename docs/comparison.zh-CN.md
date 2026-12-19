# 与其他浏览器 Agent / MCP 方案的对比

[English](./comparison.md) | [中文](./comparison.zh-CN.md)

经常有人问 `browser4agent` 和 Playwright MCP、Chrome DevTools MCP、Claude in Chrome 或独立 AI 浏览器有什么区别。它们各自的定位不同，很多开发者甚至会组合使用。

## 一览对比

| | **browser4agent** | **Playwright MCP** | **Chrome DevTools MCP** | **Claude in Chrome** | **独立 AI 浏览器（如 Comet）** |
| --- | --- | --- | --- | --- | --- |
| **核心定位** | 真实浏览器 + 可共享的页面工具（工具集 / WebMCP） | 跨浏览器自动化与 E2E 测试 | Chrome 深度性能与内存诊断 | Claude 专属浏览器扩展 | 自带助手的独立浏览器 |
| **支持的 Agent** | 任意 MCP 客户端或 CLI Skill（Claude Code、Codex、Cursor、Zed 等） | 任意 MCP 客户端 / CLI | 任意 MCP 客户端 | 仅限 Claude | 仅限内置助手 |
| **支持的浏览器** | Chrome、Edge、Firefox | Chromium、Firefox、WebKit、Edge | 仅 Chrome / Chrome for Testing | 仅 Chrome | 需要更换浏览器 |
| **复用真实登录态** | 原生支持（扩展直连） | 可选 Bridge 扩展（默认隔离无头） | 可选 `--autoConnect` | 原生支持 | 需要迁移浏览器 |
| **站点专属页面工具** | **支持**（社区工具集 + WebMCP + 配套 Skill） | 不支持（通用快照与点击） | 不支持（通用快照与 DevTools） | 仅内置少数官方应用 | 仅限内置能力 |
| **长页面 Token 开销** | **低**（有页面工具时省 3–5 倍，见[实测数据](./benchmarks.md)） | 高（完整无障碍树快照） | 中高（快照 + 庞大工具定义） | 由 Claude 内部管理 | 由浏览器内部管理 |

## 对比 Playwright MCP

- **Playwright MCP 更适合**：自动化 E2E 测试、可重复断言、CI 回归测试，以及在干净隔离环境里跨 WebKit / 移动端视口验证页面。
- **browser4agent 更适合**：直接在你日常已登录的浏览器里干活，并用确定性的**页面工具**直接读写复杂站点（YouTube 字幕、HN/GitHub 讨论、飞书、X、Gemini Task、Google Flow），不用靠反复截快照和猜元素烧 token。

## 对比 Chrome DevTools MCP

- **Chrome DevTools MCP 更适合**：前端深度性能与内存排障——Core Web Vitals、Performance Trace、Lighthouse 审计、Heap Snapshot 对比。
- **browser4agent 更适合**：多浏览器支持（Chrome / Edge / Firefox）、更轻量的工具定义、支持用 CLI Skill 接入非 MCP Agent，以及通过**页面工具 + 配套 Skill** 完成站点级结构化工作流（在 Chromium 上同样支持通过 `debugger_send_command` 调用底层 CDP）。

## 对比 Claude in Chrome（及其他厂商官方扩展）

- **厂商扩展更适合**：只用单一厂商付费套餐、希望开箱即用侧边栏对话体验的用户。
- **browser4agent 更适合**：**不绑定任何模型或 Agent**——同一座本地浏览器桥可以同时给 Claude Code、Codex、Cursor、Zed、本地自建 Agent 或 Shell 脚本用；同时社区可以像写油猴脚本一样给任意网站扩展工具，不用等厂商适配。

## 对比独立 AI 浏览器

- **独立 AI 浏览器更适合**：愿意更换主力浏览器、需要整套内置 AI 浏览器 UI 或企业统一管控的团队。
- **browser4agent 更适合**：保留你现有的 Chrome、Edge 或 Firefox 配置、扩展、密码和使用习惯，不迁移浏览器，也不经过任何云端中转。

## 怎么选

- 写跨浏览器自动化测试 → **Playwright MCP**
- 查页面性能瓶颈、内存泄漏、Lighthouse → **Chrome DevTools MCP**
- 让**任意**本地 Agent 直接在你的真实浏览器里干活，并用油猴式页面工具大幅省 token → **browser4agent**
