# Browser for AI Agent

[English](./README.md) | [中文](./README.zh-CN.md)

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-install-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/cddjomjjojijahpjngcfebapepdecaff)
[![Edge Add-ons](https://img.shields.io/badge/Edge%20Add--ons-install-0078D7?style=for-the-badge&logo=microsoftedge&logoColor=white)](https://microsoftedge.microsoft.com/addons/detail/kgofhkkibnooojbchfppjblmajdcboib)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox%20Add--ons-install-FF7139?style=for-the-badge&logo=firefoxbrowser&logoColor=white)](https://addons.mozilla.org/firefox/addon/browser4agent@xianqiao.wang)
[![GitHub Release](https://img.shields.io/github/v/release/mantou132/browser4agent?style=for-the-badge&logo=github&color=181717)](https://github.com/mantou132/browser4agent/releases/latest)

**让任何 AI Agent 操作你的真实浏览器。** Claude Code、Codex、Cursor、VS Code、Zed、Antigravity 通过本地 MCP 或命令行 Skill，在你已登录的 Chrome、Edge、Firefox 标签页中打开网页、点击、填表、读取内容和执行脚本。将重复的工作流封装成可复用的 Page Tools——AI 时代的油猴脚本。

![Claude Code 通过 browser4agent 操控浏览器](./docs/preview.png)

> ⚠️ 接入这个扩展的 Agent 能做你在浏览器里能做的一切。接入之前请先阅读[安全](#安全)。

## 为什么选择 browser4agent

- **写一次，跨 Agent 复用。** 将经过测试的脚本包装为有名称、参数 Schema 和 URL 匹配规则的页面工具。探索 DOM、编写和调试脚本的时间与 Token 成本只需投入一次，即可由不同用户、Agent 和会话共同复用。[基于快照的实测](./docs/comparison.md#verified-token-benchmarks)中，特定工作流较 Playwright MCP 最高减少了 78% 的工具输出 Token。
- **不挑 Agent，不挑浏览器。** 支持 MCP 的直接接入，不支持的通过命令行 Skill 接入；支持 Chrome、Edge、Firefox，不被厂商绑定，也不用换独立 AI 浏览器。
- **你真实的、已登录的浏览器。** Agent 直接在你的标签页里、用你的登录状态工作，不用在无头浏览器里重新登录。
- **为前端开发者打造。** 页面错误、Cookie、localStorage、截图，以及 Chrome DevTools Protocol，可获取网络响应体、做底层调试（[实战案例](./docs/cases.zh-CN.md)）。
- **本地、私密。** 浏览器和 Agent 直接在你的电脑上通信：不经过云端中转，没有任何遥测。

想看与 Playwright MCP、Chrome DevTools MCP、Claude in Chrome 及独立 AI 浏览器的详细区别，见[方案对比](./docs/comparison.md)（英文）。

## 安装

1. 在浏览器商店安装扩展（[Chrome](https://chromewebstore.google.com/detail/cddjomjjojijahpjngcfebapepdecaff) · [Edge](https://microsoftedge.microsoft.com/addons/detail/kgofhkkibnooojbchfppjblmajdcboib) · [Firefox](https://addons.mozilla.org/firefox/addon/browser4agent@xianqiao.wang)）。
2. 安装 **Native Host / CLI** 并运行 `browser4agent` 完成注册（装完扩展后自动打开的欢迎页也会引导这一步）：

   **macOS / Linux（Homebrew）：**

   ```bash
   brew install mantou132/tap/browser4agent
   browser4agent
   ```

   **Windows（Scoop）：**

   ```powershell
   scoop bucket add mantou132 https://github.com/mantou132/scoop-bucket
   scoop install browser4agent
   browser4agent
   ```

   也可以从 [GitHub Releases](https://github.com/mantou132/browser4agent/releases/latest) 下载对应平台的 Native Host，解压并运行。首次 [WinGet 提交](https://github.com/microsoft/winget-pkgs/pull/498583) 仍在审核中。

   > 二进制没有代码签名。在 macOS 上直接下载的版本如果被 Gatekeeper 拦截，先运行 `xattr -d com.apple.quarantine ./browser4agent`。

3. 在向导中按需为检测到的 Agent 安装 **Skill** 或配置 **MCP**。保持浏览器打开，运行 `browser4agent --tool list_tabs` 验证连接。如果新的 MCP 或 Skill 没有出现在 Agent 中，重启或重新加载 Agent 会话。

<details>
<summary>Flatpak 浏览器（Linux，实验性支持）</summary>

先打开一次 Flatpak 浏览器，再执行：

```sh
browser4agent --setup none --flatpak
```

这会将 Native Host 可执行文件和清单安装到已存在的 Flatpak 浏览器目录（Chrome、Chromium、Edge、Brave、Vivaldi、Firefox），不改变沙箱权限。重启浏览器后运行 `browser4agent --tool list_tabs` 验证连接。沙箱须共享宿主机网络且运行时兼容；若 Firefox 已配置系统 Native Messaging Proxy，则使用普通安装方式。升级 B4A 后重新执行此命令。

</details>

<details>
<summary>手动安装与多浏览器切换说明</summary>

不想走商店的话，到 [latest release](https://github.com/mantou132/browser4agent/releases/latest) 下载 `extension-chrome.zip` 或 `extension-firefox.zip`，解压后加载未打包扩展：

- **Chrome / Edge** —— 打开 `chrome://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」，选解压后的目录。
- **Firefox** —— 打开 `about:debugging`，点击「临时加载附加组件」，选解压目录中的 `manifest.json`。

同一时间只有一个浏览器或配置文件处于激活状态（监听 `127.0.0.1:39271`），其他已打开的浏览器会保持待机并显示灰阶图标。无需关闭当前浏览器，在目标浏览器的扩展弹窗中点击 **「接管」** 即可一键切换控制权。

</details>

## 页面工具（Page Tools）

页面工具是运行在当前标签页上下文中的站点专用脚本。只有当前标签页 URL 匹配工具声明的 `@pattern` 时，Agent 才能发现对应工具，不必读取所有已安装工具的 Schema。工具集将某个站点或工作流的相关工具组织在一起。可以浏览[工具集市场](https://browser4agent.xianqiao.wang/market)，也可以按[贡献指南](https://github.com/mantou132/browser4agent-toolsets#contribute)将自己反复使用的脚本封装为工具。

### 先试用一个页面工具

例如，获取 YouTube 视频字幕：

1. 在扩展的**工具集市场**订阅 **YouTube Tools**，或者运行 `browser4agent --subscribe-toolset "YouTube Tools"`。
2. 在 Browser4Agent 连接的浏览器中打开 YouTube 视频页面。读取字幕时，请保持该标签页可见并处于活动状态。
3. 对 Agent 说：「总结一下这个 YouTube 视频。」

Agent 会调用页面工具并获得结构化字幕数据，不必自己解析整个页面。工具会根据 URL 的 `@pattern` 自动匹配并发现。

### 配套 Skill 与 WebMCP

- **配套 Skill** 用来描述多步骤工作流或领域约束，可以与页面工具组合使用。可以浏览 [browser4agent-toolsets](https://github.com/mantou132/browser4agent-toolsets) 的 `skills/` 目录，或通过 `npx skills add mantou132/browser4agent-toolsets` 安装。Skill 通过 Skills CLI 单独分发，不属于工具集市场。
- **WebMCP**：网站通过 [WebMCP API][webmcp] 暴露的工具也可以被发现和调用。

![Agent 通过 get_transcript 页面工具总结当前标签页里的 YouTube 演讲](./docs/page-tools.png)

## 工作原理

```mermaid
flowchart LR
    Agent["AI Agent<br/>Claude Code · Codex · Cursor 等"]
    MCP["MCP 客户端"]
    Skill["CLI Skill"]
    CLI["browser4agent CLI"]
    Host["Native Host"]
    Extension["浏览器扩展"]
    Browser["Chrome · Edge · Firefox<br/>标签页与页面上下文"]
    Tools["页面工具<br/>站点专属能力"]

    Agent --> MCP -->|"HTTP 127.0.0.1:39271"| Host
    Agent --> Skill --> CLI --> Host
    Host <-->|"Native Messaging"| Extension
    Extension <-->|"浏览器 API"| Browser
    Tools -.->|"运行在页面上下文"| Browser
```

MCP 连接和命令行 Skill 指向同一个本地 Native Host，通过 Native Messaging 与扩展通信。除页面工具外，Agent 还可以读取页面内容、Cookie、localStorage、页面错误和截图，在标签页或后台执行一次性脚本，以及在 Chromium 上调用 CDP 命令。

### 标签页上限

在专用浏览器中，可在 Native Host 启动环境里将 `B4A_MAX_TABS` 设为正整数，默认不限制。扩展在连接 Host 和新建标签页时统计所有窗口的标签页总数。超限时，扩展优先关闭最久未使用的后台页，跳过固定页、各窗口的活动页和刚创建的页面。**用户原有的后台页也可能被关闭。** 建议根据可用资源和页面负载设置上限，所有任务共享这一额度。

## 命令行

完成安装后，`browser4agent` 同时也是一个单次调用的 CLI，把工具调用转发到运行中的 Native Host —— 适合脚本、快速验证或通过 CLI Skill 驱动：

```bash
browser4agent --tool list_tabs
browser4agent --tool read_tab --input '{"tab_id": 123}'
echo '{"tab_id":123}' | browser4agent --tool read_tab --stdin
browser4agent --tool read_tab --help   # 查看工具的入参 schema
browser4agent --subscribe-toolset "Gemini Task Tools"   # 按市场名称或 URL 订阅工具集
```

## 安全

- **最主要的风险是提示词注入。** Agent 读取的页面里可能藏着针对它的指令，而 Agent 拥有你浏览器的能力：Cookie、已登录的会话、在任意标签页执行脚本。请使用执行工具前会征求确认的 Agent，不要让它在无人看管时浏览不可信的内容。
- **内置防护与审计。** 可在扩展设置里按域名或 `URLPattern` 屏蔽敏感站点，阻止 Agent 读取或注入脚本；Agent 操作期间页面会显示运行指示器，设置页也会保留当前会话最近 50 条工具调用记录。
- **页面工具是在你的页面里运行的脚本。** 只订阅你信任的工具集。市场在订阅和更新前会展示每个工具的代码，社区工具集都在公开的 PR 中审核。
- **谁能访问这座桥。** Native Host 只在 `127.0.0.1:39271` 上提供 MCP 服务，并拒绝 `Host` 不是本机回环地址的请求，以防 DNS 重绑定。网页无法调用它：它只接受 `application/json` 请求，这类跨域请求需要 CORS 预检，而它从不放行。以你的用户身份运行的任何程序都能调用它——这和磁盘上的浏览器配置目录是同一个信任边界。

## 从源码构建

```bash
# 浏览器扩展，产物在 extension/dist/<browser>
pnpm -C extension run build --browser=chrome

# Native Host —— 不带参数运行即进入 setup 模式
cargo run
# 非交互 setup：skills | mcp | none
cargo run -- --setup skills
```

将 `extension/dist/<browser>` 按上述「手动安装」方式加载。

## 隐私政策

Browser for AI Agent 仅为提供核心能力（MCP 浏览器自动化）而处理浏览器数据。根据用户请求，扩展可能访问标签页元数据、页面内容、Cookie、localStorage、页面错误、截图和工具集配置。数据只发送给本地的 Native Messaging Host 和用户配置的 MCP 客户端 / AI Agent。我们不会出售用户数据、不会用于广告或其他无关用途。请只连接你信任的 AI Agent，只安装你信任的工具集。

- **没有任何统计或遥测。**
- Native Host 定期下载公开工具集索引，以推荐匹配的工具集。索引在本地缓存，当前站点域名只在本机匹配，不会将标签页 URL 发送到市场。它的本地日志（应用数据目录下的 `logs/browser4agent.YYYY-MM-DD.log`，按天滚动，保留最近 7 天）记录诊断信息。
- 较长的页面快照和工具返回值可能保存在本机应用数据目录的 `pages/` 下。下次保存时会清理超过 24 小时的文件，最多保留 50 个。
- 扩展只会访问工具集市场（浏览、订阅、点赞、发布工具集）和你订阅的工具集 URL，且不携带 Cookie。访问市场时会附带一个安装时本地生成的匿名随机 ID，用于点赞和校验谁可以更新已发布的工具集；市场只保存它的 SHA-256 哈希，并且只针对你发布过的工具集。

想为社区贡献页面工具？请查看[工具集贡献指南](https://github.com/mantou132/browser4agent-toolsets#contribute)。

[webmcp]: https://webmachinelearning.github.io/webmcp/
