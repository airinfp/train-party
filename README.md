# 列车贪吃派对 · 本地复刻项目

本地可玩的同人复刻版：规则引擎与 AI 对手逻辑自己实现，开始界面、选人界面、伙伴列表、图鉴、规则、对局响应条与美术尽量按官方前端与原始素材还原。

> 非官方产品，仅供本地学习和交流。对局规则本地运算；接入 OpenAI 兼容大模型后由模型扮演角色出牌、对话、回应搭伙，未配置 Key 时自动使用本地性格策略。

## 快速开始

双击 [`启动游戏.bat`](启动游戏.bat)，或：

```powershell
cd train-party\app
node server.mjs
# 打开 http://127.0.0.1:4173
```

只依赖 Node.js 内置模块；不需要 `npm install`。AI 与 API 设置入口在大厅右上角「AI」或对局顶部「AI 设置」，可填 API 地址、Key、模型名，关闭 LLM 也能完整游玩。

## 已实现

- **对局规则**：6 人牌桌、13 张卡牌、完整回合/响应/濒死援助/搭伙/最终结算；最终对决不再额外加伤害。
- **出牌节奏**：规则层硬限制 `PLAY_INTERVAL_MS = 3000`，任意主动出牌/主动技能后必须等满 3 秒；人类、本地算法、LLM 同一执行入口，`?pace=0` 只关闭 AI 展示延时，不绕过规则硬间隔。正常 AI 展示节奏约 4.4 秒一手。
- **三国杀同规则牌库比例**：148 张。普通【吃】38 张、特殊【吃】19 张（多•吃8 / 爽•吃6 / 挑•吃5），普通:特殊 = 2:1；【敞开肚皮】4 张；护31、糕16、萌混过关8、吃货对决6、拿来吧你10、惊喜盲盒8、饼从天降6、暴风吸入2。
- **原版角色行为**：三月七在只剩最后 1 点小点心时立即变身为长夜月并发动登场技；对敌方牌的响应采用牌桌内原版式决策条（不出 / 出，多张回应牌在条内选小卡）；鼠标悬停其他角色显示其原版技能；邀请搭伙有官方搭伙图标飞行、落点光环和成功丝带动画。
- **聊天 @ 与必答**：输入 `@` 弹出存活角色候选，可选中或一次点名多人；接入 LLM 时提示词要求被 @ 的角色必须回答，失败自动重试一次，仍异常则本地口吻兜底。
- **伙伴列表 / 图鉴 / 规则**：内容取自官方 locale 与实测录屏整理，12 位角色简介/技能/搭伙技、13 张牌完整字段、原版规则原文排版。
- **官方风格开始界面与选人**：大厅使用官方公开页面 WebGL 主视觉纯净抓取和官方切图按钮；按官方响应式根字号公式排版，多种分辨率无错位。邀请伙伴使用官方高清头像原件，已邀槽位立绘不重叠。底图残留 UI 已清除。
- **对局与出牌动画**：官方卡面飞行、光晕、落点、命中震动、伤害/回复跳字、【护】【萌混过关】【吃】响应小卡与「最终对决」横幅；修复牌在桌面上反复弹动的问题。

详细功能、AI 设置与测试说明见 [`app/README.md`](app/README.md)；角色提示词见 [`docs/AI_PROMPTS.md`](docs/AI_PROMPTS.md)；规则取证与素材来源见 [`docs/RECORDING_AND_RULES.md`](docs/RECORDING_AND_RULES.md)。

## 目录

```
train-party/
├─ 启动游戏.bat
├─ app/
│  ├─ server.mjs              静态站点 + /api/llm 代理 + /api/config
│  ├─ public/
│  │  ├─ index.html / styles.css
│  │  ├─ js/                  engine.js 规则、bot.js 本地策略、ai.js LLM、official.js 原版文案、app.js 界面
│  │  └─ assets/              heroes/ Q版头像与全身立绘、cards/ 卡面、ui/ 官方切图、ui/official/ 开始界面素材、bg/ 背景
│  └─ tests/                  规则、节奏、牌库比例、变身、决策条、LLM mock、浏览器 E2E 与多分辨率测试
├─ docs/                      AI 提示词、录屏取证与规则来源
├─ scripts/                   取证整理、素材裁剪与全立绘转换脚本
└─ shots/                     实机运行截图（大厅、选人、图鉴、规则、响应条、搭伙动画、技能浮层、适配截图等）
```

## 素材说明

`app/public/assets/` 中收录了项目实际使用的全部游戏美术成品：官方角色 Q 版头像与全身立绘、13 张卡面、牌桌、背景、开始界面大厅主视觉（窄屏/宽屏官方纯洁画面）、官方面板/按钮原图、邀请伙伴底图等。原始录屏取证目录（约 600MB，含账号画面）和本机浏览器 `profile/` 不随仓库发布，已在 `.gitignore` 排除；运行游戏不需要它们。

## 测试

```powershell
cd train-party\app
node tests/rules.mjs
node tests/cooldown.mjs
node tests/cooldown-browser.mjs
node tests/pacing.mjs
node tests/deck-ratio.mjs
node tests/march-transform.mjs
node tests/decision-ui.mjs
node tests/mention-chat.mjs
node tests/start-ui.mjs
node tests/sim.mjs 10
node tests/features.mjs
node tests/llm-mock.mjs
node tests/viewports.mjs
node tests/ui.mjs
```

浏览器测试需要本机已安装 Playwright Chromium；游戏本身不依赖 Playwright。
