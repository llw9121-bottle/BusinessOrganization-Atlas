# 商业模式 × 组织形态图谱

[English](README.en.md) · **简体中文** · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md)

一个把**商业模式选择**与**组织形态、力量与转型**连接起来的互动图谱。它是对亨利·明茨伯格
《终于看懂组织：七种结构》（Berrett-Koehler，2023）的解读式指南，不能替代原书。

它面向创始人、管理者、顾问和学生，帮助你提出更好的问题：一个组织为什么这样运作？如果换一种
商业模式，又需要改变什么？

- **无需账号、无后端、无统计。** 所有计算都在浏览器本地完成。
- **六种语言。** 英文、简体中文、日语、韩语、西班牙语和法语可即时切换。
- **无需构建。** 使用原生 HTML、CSS 和 ES Modules，本地提供 [Three.js](assets/vendor/three/LICENSE) 和 [Lucide 图标](assets/vendor/lucide/LICENSE)，无需外部 CDN。

[产品优化计划](ROADMAP.md) · 查询版本路线、任务优先级与验收标准。

## 快速导览

图谱共有十个章节，默认打开第一个章节「业务到组织」。

| 章节 | 你可以做什么 |
| --- | --- |
| **01 业务到组织** | 选择客户、价值、经济与边界四个商业模式动作，查看它们偏向哪种组织形态、在哪里产生张力，以及用什么力量制衡。 |
| **02 画布** | 用组织视角逐一走过商业模式的九个模块。 |
| **03 模式** | 探索五种常见模式：解绑、长尾、多边平台、免费、开放。 |
| **04 设计** | 从设计中心（客户、价值、资源或财务）出发，跟随问题把模式落到组织。 |
| **05 案例** | 阅读真实公司案例，并直接跳到匹配的「业务到组织」情境。 |
| **06 结构图谱** | 在菱形图上定位四种基本形态，并查看三种次要形态。 |
| **07 形态** | 深入阅读七种形态：协调机制、权力模式、适用条件、风险与实例。 |
| **08 力量** | 用滑杆调高七种力量，工作台会指出它们偏向的形态以及制衡力量。 |
| **09 变化** | 了解生命周期阶段与常见转型路径。 |
| **10 关于** | 查看来源、范围与方法说明。 |

## 快速开始

只需要 **Node.js 18+** 或 **Python 3** 来提供静态文件服务；无需安装依赖，也无需构建。

```bash
# 推荐：项目自带的零依赖 Node 服务器
npm start
```

```bash
# 备选：Python 静态服务器
python -m http.server 8765 --bind 127.0.0.1
```

打开 <http://127.0.0.1:8765/>。按 `Ctrl+C` 停止服务器。

**为什么需要本地服务器？** 应用使用原生 ES Modules。浏览器出于安全原因会阻止 `file://` 页面加载
模块，所以直接双击 `index.html` 会看到空白或报错页面。通过 HTTP 打开即可正常使用，不需要改动代码。

如果 8765 端口已被占用：

```bash
PORT=9000 npm start
```

Windows PowerShell 中写作：`$env:PORT=9000; npm start`。

## 项目结构

```text
index.html                  语义化结构，也是唯一入口
package.json                仅包含脚本，无运行时依赖
styles/                     按层或按视图拆分的样式表
  fonts.css                 九份本地 WOFF2 字体的 @font-face
  tokens.css                颜色、间距和排版变量
  base.css                  重置、文档默认样式、标题自然换行
  layout.css                页眉、导航、语言选择器、视图外壳
  atlas.css ... overrides.css  各视图样式，保持源码顺序
assets/fonts/               Inter、Noto Sans SC/JP/KR 子集及许可文本
js/
  app.js                    组合根：初始化、语言控制、hash 路由
  core/html.js              HTML 转义与结构图渲染
  i18n/                     语言元数据、翻译字典、t()、本地化标签
  data/                     纯数据：形态、力量、阶段、路径、桥接规则……
  ui/                       每个视图一个模块，各自持有状态并负责渲染
scripts/
  serve.mjs                 零依赖本地静态服务器
  audit.mjs                 结构、安全、可访问性与数据审计
  bridge-browser.mjs        Bridge 桌面、移动触控与降级回归
```

## 架构说明

模块之间是单向依赖：

```text
data  ->  i18n  ->  ui  ->  app.js
```

- **`js/data/`** 是叶子模块，只导出普通对象，不导入任何模块，便于测试、审查和复用。
- **`js/i18n/`** 持有当前语言。翻译键就是界面与数据中使用的英文原文，因此英文无需额外的查找表，
  缺失翻译时会安全回退到英文。
- **`js/ui/`** 每个视图一个模块，各自持有状态并导出 `renderXView()` 与 `initXView()`。跨视图操作
  通过很窄的 API 完成，例如其他视图调用 `applyBridgePreset()`，而不是直接修改桥接状态。
- **`js/app.js`** 是组合根：装配模块、按固定顺序渲染、管理语言选择器，并处理 `#bridge`、
  `#atlas` 等深链。

几个实现细节：

- CSS 按原始层叠顺序引入；`responsive.css` 和 `overrides.css` 必须保持在最后。
- 唯一持久化的值是 `localStorage` 中的语言偏好（键名 `organization-atlas-language`），读写失败
  均有处理。
- 导航使用 `history.replaceState`，切换标签不会污染浏览器历史。
- 标题根据语言和视口宽度自然换行。界面支持减少动态效果的偏好设置。
- 学习工作室提供 Google 搜索引导案例、画布模块关联、商业情境比较和两种组织形态对照。案例与比较状态仅在当前页面访问期间保留。

## 常见任务

**修改文案或领域数据。** 编辑 `js/data/` 中对应的文件，或修改 `index.html` 中的文本。数据文件都是
普通对象，不涉及构建步骤。

**新增或修正翻译。** 找到英文原文（也就是翻译键），把它加到 `js/i18n/translations.js` 中对应语言的
对象里。少量补充可以沿用文件末尾的 `Object.assign(translations.<语言>.strings, { ... })` 写法。

**新增语言。** 在 `js/i18n/languages.js` 添加元数据，添加或赋值 `translations.<语言>` 对象，并在
`index.html` 的 `#language-select` 中增加 `<option>`。

**新增形态或力量。** 更新对应数据模块，补上界面控件，并同步扩展桥接与商业模式档案数据。完成后运行
审计；它会检查这些文件之间的外键一致性。

## 质量检查

```bash
npm run audit
```

审计脚本零依赖，会验证：

- 每个 JavaScript 模块都能解析、只使用相对导入，且导入图无环。
- 页面只有一个外部 module 脚本，没有内联脚本/样式，也没有内联事件处理器或 `style` 属性。
- CSP 为默认拒绝，且不包含 `unsafe-inline` 或 `unsafe-eval`。
- 样式表加载顺序正确；所有 CSS `url()` 目标与 WOFF2 字体都存在且有效。
- 元素 ID 唯一；所有锚点、本地链接和外部 HTTPS 链接安全；外链使用 `noopener noreferrer`。
- JavaScript 引用的每个 DOM ID 都存在于 HTML 中。
- 数据外键一致：形态、档案、结构图、力量、预设、桥接分组、桥接预设、张力规则、模式、阶段、路径、
  画布模块与设计中心。
- 主文本配色在三种背景上都满足 WCAG AA 对比度（4.5:1）。
- 六种语言的 README 均存在。
- 六种组织模型的坐标、尺寸、连线索引、连通性、角色映射与六语言文案完整。

### Bridge 浏览器回归

仅浏览器回归需要 Playwright 和支持 WebGL 2 的本地 Chrome 或 Edge。启动 `npm start` 后，在另一个终端运行：

```bash
# 若环境尚未提供 Playwright，仅为本地测试安装
npm install --no-save --package-lock=false playwright
npm run test:bridge
```

默认连接 `127.0.0.1:8765`，使用 Chrome。端口变更时两个终端都要设置相同的 `PORT`。使用 Edge 时，在测试终端设置 `BROWSER_CHANNEL=msedge`（PowerShell：`$env:BROWSER_CHANNEL='msedge'`）。

回归覆盖五个预设、四项自定义选择、主备切换、保存对比与撤销、六语言、键盘、按需绘制，以及 320/390px 移动模拟和 1440px 桌面画面。测试还会模拟模块加载失败、WebGL 不可用、上下文丢失和强制降级。手工检查 SVG 时打开 `/?fallback=1#bridge`。触控模拟不能代替真机验收。

V1.2 新增节点悬停、点选、触摸和键盘选择回归。切换结构、权力和协作视角时，测试对照业务选项、推荐形态、得分与画面。WebGL 切换模型时用 750 毫秒展示节点与连线的变化；连续切换以最后一次选择为准。系统开启减少动态效果或使用 SVG 时直接显示目标结构。

模型中的汇报与协作关系是教学示例，不表示特定企业的实际组织架构。主要决策角色是定性说明，不参与规则打分。专业型和共同体的连线表示同行协作，不代表直属汇报关系。

## 安全与隐私

- 页面**不发起任何网络请求**，没有后端、统计、Cookie、表单、iframe，也不接收用户内容。
- 唯一持久化的值是 `localStorage` 中的语言选择。
- 外部案例与许可链接只在用户主动点击后打开，并使用 `rel="noopener noreferrer"`。
- 动态 HTML 模板会转义翻译文本；结构性 SVG 仍是可信的静态源码数据。
- CSP 阻止远程资源与所有数据连接。若要公开部署，请在 Web 服务器或 CDN 上补充响应头 CSP 和
  `frame-ancestors 'none'`。

## 字体与许可

页面内置 **Inter** 与 **Noto Sans SC / JP / KR** 的本地 WOFF2 子集，均采用 SIL Open Font
License 1.1 授权。完整署名与许可文本见：

- [`assets/fonts/FONT-LICENSES.txt`](assets/fonts/FONT-LICENSES.txt)

不会从第三方服务器加载任何字体。

## 来源与范围

本界面概括了亨利·明茨伯格《终于看懂组织：七种结构》（Berrett-Koehler，2023）第 2—21 章。它是一份
独立的解读式概览，不复制原书，也不是经过验证的诊断工具。请把每个结果当作假设，再用真实工作、
激励、权力、历史与客户证据去检验。

## 浏览器支持

当前版本的 Chrome、Edge、Firefox 和 Safari。应用需要 ES Modules、
`localStorage` 与现代 CSS；加载完成后可离线使用。

## 开发者

个人主页：[https://longway-li.pages.dev](https://longway-li.pages.dev)
