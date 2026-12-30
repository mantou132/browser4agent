# Agent Rules

1. 遇到没有明确的事情不要自由发挥，应该询问确定
2. 始终根据目的站在全局视角下考虑问题，如果有更简洁的方案应该提出来
3. 项目结构或入口有变化时，要同步更新本文件，避免后续 Agent 重新摸索
4. 只处理有实际依据的场景；不为不会发生的情况增加防御逻辑或不必要的复杂度

# 项目结构

这个仓库有 3 部分：

1. `src/` 是 Rust Native Host + MCP Server
2. `extension/` 是浏览器扩展，基于 Gem + duoyun-ui
3. `site/` 是 Gemkit 官网，页面在 `site/src/pages/`，导航在 `site/src/elements/site-nav.ts`，客户端入口在 `site/src/app.client.ts`

## 运行路径

1. 浏览器扩展首次安装后自动订阅内置 `common` 工具集，并打开 `extension/pages/welcome.html`
2. 扩展后台在 `extension/background.js` 里连接本地 Native Host
3. Rust 程序在 `src/main.rs` 里判断运行模式
4. Setup 模式（无参数，或 `--setup <skills|mcp|none>` 非交互）：
  1. `src/native_message_setup.rs` 负责安装 Native Messaging Host
  2. `src/mcp_setup.rs` 尝试给 Codex / Claude / VS Code / Cursor / Zed / Antigravity 配 MCP
  3. `src/skill_setup.rs` 为检测到的 agent 安装 SKILL
  4. `src/main.rs` 在安装 Native Messaging Host 后让用户选择安装 MCP 或 Skills；带 `--setup` 时跳过选择（参数在 `src/cli.rs` 解析）
5. MCP 模式：
  1. `src/native_host.rs` 负责本地消息循环和 MCP HTTP 服务，支持 Active / Standby 双状态：首个绑定 `127.0.0.1:39271` 的实例为 Active，其余实例以 Standby 常驻并通过 `POST /yield`（拒绝带 `Origin` 头）+ `takeover` RPC 显式接管，原 Active 退出后 Standby 约 5 秒内自动接管；连接后发送的 `connected` 通知携带 `version`（`CARGO_PKG_VERSION`）与 `active`，状态变更时推送 `status` 通知。`extension/background.js` 的 `syncHostAction` 据此检查 `MIN_HOST_VERSION` 兼容性（不兼容显示 `!` 徽标）并以彩色/灰阶图标区分激活与待机/未连接；扩展收到 `connected` 后回发 `capabilities` 通知（浏览器内核、debugger 可用性）
  2. `src/mcp_server.rs` MCP 服务端；按上报能力过滤工具列表（`CHROMIUM_ONLY_TOOLS`，能力未上报视为不可用）
6. CLI 模式：
  1. `src/cli.rs` 解析 `--tool` / `--input`（或 stdin JSON）、`--install-toolset <path>`（本地私有工具集安装/更新，经 `POST /toolsets/install` 转发到扩展 `install_local_toolset`），以及 `--subscribe-toolset <name|url>`（按 Market 名称或 URL 订阅工具集，经 `POST /toolsets/subscribe` 转发到扩展 `subscribe_toolset`）
  2. 转发单次工具调用到后台 MCP HTTP 服务 `127.0.0.1:39271/mcp`，打印结果后退出

## 目录职责

- `extension/bg/`：扩展后台子模块（Native Host 连接与状态栏图标、RPC 处理器注册、标签页 LRU 上限、页面操作发光边框指示、工具集自动更新、Tool Runner 注入），由 `extension/background.js` 组装
- `extension/pages/`：欢迎页（welcome）、市场页（market）等独立页面
- `extension/devtools/`：DevTools 页面入口，维护 `devtools-alive` 连接以支持 `read_tab` 探测 DevTools 开启状态
- `extension/options/`：扩展设置页
- `extension/popup/`：工具弹窗
- `extension/shared/`：扩展侧公共状态、工具集加载、市场 API、帮助函数
- `extension/_locales/`：扩展 i18n 文案，默认 `zh_CN`，同时维护英文 `en`
- `extension/public/toolsets/`：内置工具集
- `extension/read-content-hacks/`：特定站点的读取补丁
- `cf/`：扩展中的工具集市场后端；社区工具集在独立仓库 `mantou132/browser4agent-toolsets`，合并到 main 后由其 Actions 用 `MARKET_TOKEN` 发布到市场
- `toolset-parser/`：工具集解析器
- `docs/`：实战案例与故障排查文档

## 关键文件

- `extension/extension.config.mjs`：扩展构建配置和 Gem SWC 插件
- `extension/theme.js`：duoyun-ui 全局主题
- `extension/tailwind.css`：扩展全局 Tailwind 主题和基础样式
- `extension/shared/i18n.js`：扩展侧 `t()` 翻译帮助函数和页面语言/标题同步
- `extension/shared/rpc.js`：对称双工 RPC 对端（`call` / `handle` / `notify`），用于 Native Host 链路
- `extension/shared/devtools-tracker.js`：追踪开着 DevTools 的 tab（devtools 页经 `devtools-alive` 端口上报，断开即关闭），`read_tab` 结果据此标注 `devtoolsOpen`
- `extension/shared/storage-keys.js`：扩展全部 `chrome.storage.local` 键的集中注册表；显式列出旧工具键与带功能前缀/schema 版本的新键，并检查重复 value，禁止在功能模块中散落裸字符串键
- `extension/shared/market-origin.js`：市场 API 域名与已知历史域名列表；工具集 ID 计算前统一归一到固定的旧 `workers.dev` 字符串（`toMarketIdUrl`），请求前统一改写为当前域名（`toMarketFetchUrl`），换域名只需追加列表、无需迁移本地数据
- `extension/shared/tool-store.js`：工具集、工具启用状态和收藏状态的共享 Store，并负责与 `chrome.storage.local` 双向同步
- `extension/tools.js`：MCP 工具实现（`executeTabTool` 通过 ISOLATED-world `b4a-keep-alive` 桥向页面工具注入 `{ keepAlive }` 回调，配合 `src/peer.rs` 的 idle-timeout 续期支持长耗时页面工具）
- `extension/sandbox-globals.js`：execute_script_in_background 沙箱的全局安装函数（经 Function.toString() 注入 QuickJS，必须保持自包含，且在 extension.config.mjs 中排除 swc 转译）：`chrome`/`browser`/`debuggerEvents` 统一经单一 `__invoke` 桥、定时器（主函数返回即丢弃未触发的）、console 捕获（随结果以 `logs` 返回）、queueMicrotask、基础 URL/URLSearchParams
- `extension/debugger.js`：CDP 调试会话，per-tab 事件 ring buffer 桥接 chrome.debugger 的 push 和 MCP 的 pull；快照以惰性函数暴露为 execute_script_in_background QuickJS 里的全局 `debuggerEvents()`，脚本调用时才序列化；attach 状态经 storage.session 在 SW 重启后恢复。MCP 侧只有 `debugger_send_command`（自动 attach）和 `debugger_detach` 两个工具（Chromium only，见 `CHROMIUM_ONLY_TOOLS`）
- `extension/screencast.js` + `src/screencast.rs`：面向本地客户端（如 AgentDeck）的 Chromium CDP `Page.startScreencast` 实时推流与快速点击服务，通过 `GET /screencast`（长度前缀二进制帧流）与 `POST /screencast/input` 提供（均拒绝带 `Origin` 头，不暴露到 `/mcp` 工具列表），连接断开自动停止推流并按引用计数释放 CDP attach
- `src/app_data.rs`：统一解析并创建 `browser4agent` 的跨平台本地应用数据目录；程序日志放在 `logs/`，长页面快照放在 `pages/`，市场工具集索引缓存放在 `market-index.json`
- `src/market_index.rs`：市场工具集索引的 24h 本地缓存与纯本地 hostname 匹配（Native Host 直接请求 Market 后台刷新，绝不向远端发送访问域名）；在 `read_tab` / `read_active_tab` 无站点专用工具时按需注入 `availableMarketToolsets` 提示并在 Native Host 进程内按 host 去重
- `src/page_store.rs`：`read_tab` / `read_active_tab` 的 content 超过 20,000 字符时写入 `pages/` 并返回 `contentFile`/`contentLength`（`inline_content: true` 可强制内联）；其他工具返回 JSON 超过 20,000 字符时写入 `pages/result-*.json` 并返回 `resultFile`/`resultLength`；每次写入时删除 24 小时前的文件并最多保留 50 个
- `src/native_messaging.rs`：Native Messaging 基础消息读写
- `src/peer.rs`：与扩展的双工消息协议（`{ id, method, params }` 请求、`{ id, result | error }` 响应、`{ id, event }` 流事件、无 id 通知），两端对称的 `call` / `handle` / `notify` API
- `src/logger.rs`：基于 `tracing` + `tracing-appender` 按天滚动写入 `logs/browser4agent.YYYY-MM-DD.log`（保留最近 7 天，默认 `info`，支持 `RUST_LOG`）的 Native Host 日志
- `src/cli.rs`：命令行单次工具调用入口
- `src/skill.md`：Skill 模板内容，内容应该和 MCP server 的描述语义上同步

## 常用命令

- `pnpm --dir extension build --browser=chrome`：构建扩展，输出到 `extension/dist/chrome`（本地加载的就是这个目录）；不带 `--browser` 会按 Chromium 默认构建到 `dist/chromium`，产物缺少 background，不能用
- `pnpm --dir extension test`：跑扩展测试（node 内置 test runner，当前覆盖 execute_script_in_background 沙箱）
- `pnpm --dir extension dev`：开发模式
- `pnpm lint`：格式化 JS/TS/HTML
- `cargo build --release`：构建 Native Host
- `cargo test`：运行 Native Host 的 Rust 测试

## 发布

- 修改 Cargo.toml, Cargo.lock, extension/manifest.json 版本号
- Commit & Tag vX.X.X & Push 触发 Actions

## 维护要求

- 改入口、目录职责、运行路径、构建方式时，优先同步更新这里
- 如果新增页面、模块或目录，先判断是否需要补到“目录职责”和“关键文件”
- 这里不写细节实现，只写后续 Agent 需要的导航信息

# 前端开发

使用 [`@mantou/gem`](https://gemjs.org/) 框架，[`duoyun-ui`](https://duoyun-ui.gemjs.org/) UI 库，使用了自动导入插件，不需要再导入 `@mantou/gem` 成员和 `duoyun-ui` 元素。用 ECMAScript 最新的规范写，样式尽量使用 TailwindCSS（注意：ShadowDOM 元素内不能使用；Preflight 已启用，`patches/tailwindcss.patch` 用 `:not(:state(gem-element))` 把 gem 元素排除在重置之外）。

## Gem Element Development

Files in `elements` folder are for Gem elements. One file contains one or more elements. Filename is the prefix-less element name. Gem elements extend GemElement or its derived classes.

### Gem Syntax Example

```ts
// 如果需要全局状态，就可以创建一个 Store
// 也许是从其他模块中导入的
const store = createStore({
  globalCount: 1,
  text: '',
});

// 一个更新 Store 的函数，Store 即是个数据对象，也可以用来更新内容
// 一般和 Store 的定义写在模块中，也可能没有这样的函数，因为可以直接调用 `store({})` 更新
const addCount = () => store({ globalCount: store.globalCount + 1 });

// 创建一个给元素实例用的主题
// 当元素的样式基于元素的属性时使用这种方法
// 这是个特殊的主题，在应用到元素时他也是个装饰器，作用是用来反应元素属性的变化来更改主题值
const elementTheme = createDecoratorTheme({ color: 'red' });

// 用 `css` 创建 Gem 元素可挂载的样式表，可以使用 CSS 嵌套语法
// 只有元素通过 `@shadow` 定义成了 Shadow DOM，CSS 中才能使用 `:host`
// 否则使用 `:scope`，请注意区分它们的使用方法而不是简单的替换
// 不要在模板内写内联样式，以这种方式定义的样式可以共享，而且和 DOM 分离
// 如果项目定义了主题，CSS 规则值可以从主题读取
const style = css`
  :scope {
    display: block;
    color: ${theme.textColor};
  }
`;

// 复杂的元素，可以使用这个方案编写样式表，在模板中用 `style1.header` 来引用类名
const style1 = css({
  // `$` 表示 `:host` 或 `:scope`
  $: `
    font-size: small;
  `,
  content: `
    font-size: 24px;
    color: ${elementTheme.color};
  `,
});

// 自定义元素标签名，使用统一的 `dy` 命名空间
@customElement('dy-test')
// 将创建的样式表挂载到元素上，使用多次就可以挂载多个样式表
@adoptedStyle(style)
@adoptedStyle(style1)
// 将全局 store 链接到元素上，store 更新时驱动元素更新，使用多次就可以链接多个 store
@connectStore(store)
// 默认是 Light DOM，只有使用了 `@shadow()` 才是 Shadow DOM，参数是 `ShadowRootInit`
@shadow()
// 一般不需要使用，只有该元素的内容需要能被外部样式化时才使用
@light({ penetrable: true })
// 指定元素渲染不会阻塞主线程，如果这个元素需要一次渲染很多个实例，可以使用
@async()
// 用来指定元素的 ARIA 属性，加强元素的可访问性
@aria({ role: 'region' })
// 这里的元素类名，`Duoyun` 是 `dy` 的全称，后面要加 `Element`，类似原生 HTML 元素类名
class DuoyunTestElement extends GemElement {
  // 定义元素的 part，使用静态字段可以让外部引用 part 名称，不需要设置初始值，状态器会提供一个同名初始值
  static @part img: string;
  // 定义元素的 slot，和 `@part` 一样的原则
  static @slot content: string;
  // 指定一个称为 `src` 的 Attribute，当没有赋值时默认解析成空字符串
  @attribute src: string;
  // 指定一个称为 `count` 的 Attribute，但解析成数字，当没有赋值时默认解析成 `0`
  @numattribute count: number;
  // 指定一个称为 `show` 的 Attribute，但解析成布尔值，当没有赋值时默认解析成 `false`
  @boolattribute show: boolean;
  // 当 Attribute 不能表示的属性时用 Property 表示，由于用户可以不传递属性，所以总要处理为空的情况，更改时会触发元素重新渲染
  @property data?: {};
  // 定义了一个 `display-content` 事件，直接调用触发，参数是自定义事件的 `detail` 属性
  // 只需要指定类型，类型中的参数是自定义事件的 `detail` 属性，`this.displayContent(true)` 触发
  // 很多时候传递数据，就使用 `null` 占位
  // `@globalemitter` 可以穿透 ShadowDOM 进行冒泡
  @emitter displayContent: Emitter<boolean>;
  // 定义 CSS 状态，仅仅是用来供外部 CSS 选择器使用，例如 `dy-test:state(open)`
  // 修改方法：`this.open = true`，没有特别的限制
  @state open: boolean;

  // 创建一个 { value?: HTMLImageElement } 对象，用来访问 DOM
  #imgRef = createRef<HTMLImageElement>();
  // 创建一个内部状态对象，`this.#state({ ... })` 来更新状态
  // 元素内部不应该更新元素的 Attribute/Property，就像原生元素一样
  // 注意和 CSS 状态 `@state` 无关
  #state = createState({ internalCount: 1 });

  // Attribute 不要赋初始值，因为 DOM 序列化会多出以内容，如果需要默认值，可以定义一个 `getter`
  // Property 可以赋初始值，但也可以同样用 `getter`
  get #src() {
    return this.src || 'test';
  }

  // 一些复杂计算可以使用 `@memo`，他的参数是一个函数，参数是当前实例，返回一个依赖数组
  // 在元素每次渲染前执行，只有依赖数组有更改时才会执行函数内容
  // 基于 `@memo` 实现了 `@willMount`
  @memo((i) => [i.src])
  get #text() {
    return i.src.repeat(10);
  }

  // 每次渲染后的副作用，参数和 `@memo` 一样，没有参数时每次都执行
  // 返回的函数会作为清理函数，在下次调用前执行
  // 类似 React 的 `useLayoutEffect`
  // 基于 `@effect` 实现了 `@mounted` `@unmounted`
  @effect()
  #print = () => {
    console.log('updated');
    return () => console.log('clear');
  }

  // `@template` 指定模板渲染函数，参数是一个条件函数，可以为不同条件指定不同渲染内容
  // 不提供条件函数时直接认为满足条件
  @template()
  #content = () => {
    const imgProps = { dataTest: 1 };
    // 模板语法基于 lit-html，添加了 Vue 的 `v-if` 语法、Ref 语法和剩余属性语法
    // 必要时候使用 `classMap` `styleMap` `partMap` `exportPartsMap`
    return html`
      <img ${this.#imgRef} ${imgProps} src=${this.#src} part=${DuoyunTestElement.part} />
      <div class=${classMap({ div: true })} v-if=${this.show}>Show</div>
      <div v-else class=${style1.content} style=${styleMap({ fontSize: '10px' })}>None</div>
    `;
  }

  // 当元素更新后，会根据依赖是否变化重新计算主题，不提供依赖函数则每次更新都更新主题
  @elementTheme((i) => [i.show])
  #updateTheme = () => ({ color: this.show ? 'red' : 'blue' });

  // 渲染出错时的后备内容，只有可能会渲染出错时才需要提供后备模板内容
  @fallback()
  #errorContent = (err) => {
    return html`Error: ${err}`;
  }

  // Gem 元素使用 ES 装饰器定义特性，装饰器本身就完整的表示了意义，所以不需要额外写自定义元素声明
  // Gem 元素不要使用生命周期函数，应该使用各种装饰器装饰普通函数，生命周期已经弃用了!!!
  // 应该尽量使用 ES 私有字段（`#aaa`）来替代类方法，这样没有 `this` 指向的问题
}

```

### Gem Best Practices

- [other](packages/gem/docs/en/004-blog/001-create-standard-element.md)
