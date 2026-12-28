# 录屏取证与规则整理

本文件说明复刻版所依据的原始记录：录了什么、从哪里抽取、哪些是官方页面原文、哪些是推断/简化。原始文件都在 `train-party/recording/`，可用 `recording/phase_markers.json` 做时间分界。

## 1. 时间线与两局正式对局

| 阶段 | 时间（Asia/Shanghai） | 帧范围 | 说明 |
|---|---|---|---|
| 排队 / 登录 / 新手教程 | 12:40:53 – 13:11:48 | f_000001 – f_000925 | 按用户确认，全部归为新手教程，只用于理解规则和界面，不计入正式对局数据。 |
| 真正对局 | 13:11:50 – 13:38:51 | f_000926 – f_001843 | 用户亲自玩了两局；第 2 局结算后页面仍停留，录屏到 13:42:32。 |

用户确认于 13:42 左右：「好了，我打了两把，你可以开始尝试复刻了」。阶段标记已更新为两局正式对局（`phase_markers.json`）。

| 房间 room_id | 座位 | 起手牌堆 | 最终结算 | 备注 |
|---|---|---|---|---|
| 46680（第 1 局） | A 银狼、B 开拓者（用户）、C 卡芙卡、D 爻光、E 流萤、F 三月七 | 发完 24 张后 124 | `result.winners = ["B"]`（用户胜） | 用户当盘座位为 B；后续有三月七→长夜月、搭伙、淘汰援助等事件。WS 的 `snapshot` 保存在 `extracted/room_46680_last_snapshot.json`。 |
| 53651（第 2 局） | A 归寂（实际为花火伪装）、B 三月七→长夜月、C 开拓者（用户）、D 卡芙卡、E 火花、F 流萤 | 发完 24 张后 124 | 结算称号 `C: super_gourmand`（用户胜） | 用户固定 C 位；本复刻版默认你也在 C 位。WS 保存在 `extracted/room_53651_last_snapshot.json`。 |

> 说明：录屏工具把长度超过 8000 字符的 WebSocket payload 截断了（830 条），所以后半段的实时 `snapshot` 不全；但帧截图、页面文本时间线、已完整保存的前半段状态迁移和结算包足以还原核心规则。`extracted/` 里保存了成功解析的房间、事件、聊天记录和汇总文本。

## 2. 抽取出来的官方数据

### 2.1 卡牌（13 张）

来自 `recording/assets/fetch/*get_card_box_options.json`（活动接口 `get_card_box_options` 的响应），名称与描述直接采用页面原文：

| 卡牌 | 颜色 | 类型 | 目标 | 效果摘要 |
|---|---|---|---|---|
| 吃 eat | 红 | 基础 | 其他存活角色 | 对方可出【护】，否则失去 1 点小点心。 |
| 挑•吃 selective_eat | 红 | 基础 | 其他存活角色 | 命中后可不造成伤害，改为随机弃置目标至多两张手牌。 |
| 爽•吃 hearty_eat | 红 | 基础 | 其他存活角色 | 失去 1 点；目标没有手牌时改为失去 2 点。 |
| 多•吃 multi_eat | 红 | 基础 | 其他存活角色 | 造成 1 点；命中后可弃 1 张手牌令另一名角色失去 1 点。 |
| 护 guard | 蓝 | 基础（响应） | 自己 | 抵消【吃】或【暴风吸入】。 |
| 糕 cake | 黄 | 基础 | 自己 / 待援助者 | 出牌阶段回复 1 点（未满时）；也可在援助窗口使用。 |
| 萌混过关 cute_escape | 蓝 | 事件（响应） | 自己 | 抵消一个事件卡效果（或另一张萌混过关）。 |
| 吃货对决 foodie_duel | 红 | 事件（单体） | 其他存活角色 | 目标先出【吃】类牌，轮流；不出者失去 1 点。 |
| 敞开肚皮 feast | 黄 | 事件（单体） | 自己 | 本回合【吃】类牌不限次数。 |
| 拿来吧你 grab | 红 | 事件（单体） | 其他存活角色 | 随机获得目标 1 张手牌。 |
| 惊喜盲盒 surprise_box | 黄 | 事件（单体） | 自己 | 摸 2 张牌。 |
| 饼从天降 cookie_shower | 红 | 事件（群体） | 其他所有角色 | 依次打出【吃】类牌，否则失去 1 点。 |
| 暴风吸入 devour_storm | 红 | 事件（群体） | 其他所有角色 | 依次打出【护】，否则失去 1 点。 |

卡面图片来自网络缓存：`card_eat_red`、`card_selective_eat_red`、`card_hearty_eat_red`、`card_multi_eat_red`、`card_guard_blue`、`card_cake_orange`、`card_cute_escape_blue`、`card_foodie_duel_red`、`card_feast_orange`、`card_grab_red`、`card_surprise_box_orange`、`card_cookie_shower_red`、`card_devour_storm_red`。已转码到 `app/public/assets/cards/`。

### 2.2 牌堆规模与起手

- `view.public.deck_count = 124`（开局、发完初始手牌后）。
- 事件 `card.moved / initial_deal`：6 名玩家各获得 4 张初始手牌（24 张）。
- 因此总牌数 = 124 + 24 = **148**；复刻版 `DECK_RECIPE` 按各卡出现频率配齐 148 张，**不是官方原始配牌表**。

### 2.3 角色与技能

- 邀约列表（11 人）：流萤、砂金、丹恒、银狼、刃、卡芙卡、三月七、爻光、星期日、火花、归寂。用户截图 `frames/f_000945.jpg` 为证。
- 初始生命（小点心）来自开局快照：银狼 3、开拓者 4、卡芙卡 4、爻光 3、流萤 4、三月七 4、归寂 3、火花 4、长夜月 4、花火 3；结合角色图鉴与其他技能文本，复刻版对未在快照里直接见到的角色设为：砂金 4、丹恒 3、星期日 3、刃 4（可在 `data.js` 调整）。
- 技能名称、描述和搭伙技来自：
  - `recording/assets/fetch/*get_partners.json`：`skill_ids`、`ally_skill_id`、`current_stars`；
  - 页面 i18n 文件 `recording/assets/fetch/527db07117-m20260902hy5hbqnz7k-zh-cn.json`：`skill_name_*`、`skill_desc_*`、`skill_desc_ally_*`、`card_name_*`、`rule_section_*`、`battle_*` 等 742 条文本；
  - 对局事件流中的 `skill.used` / `skill.resolved` / `player.hp_changed` 记录。
- 完整 i18n 中还有 10 个以上 `rule_section_*` 键，但只有 1~6 有内容，7~10 为空；复刻版规则弹窗综合了这些原文与事件流里实际观察到的行为。

### 2.4 三个实测对局事件样例

- 开局：`第1轮开始 → 归寂摸2张 → 使用【拿来吧你】 → 归寂触发【前方掉骰】翻出【饼从天降】 → 改写为对全场使用的【饼从天降】 → 各角色依次决定萌混过关 / 出吃类牌 / 失去1点`（room 53651，source_seq 39~188）。
- 濒死援助：`爻光等待援助，需要回复1点小点心 → 依次询问所有其他存活角色是否用【糕】援助 → 全部未使用 → 爻光援助失败离场`（room 46680，source_seq 501~525）。
- 搭伙技：`开拓者、流萤搭伙 → 开拓者获得由流萤提供的【搭伙技•点心猎手】`（room 53651，source_seq 30~31）；`卡芙卡、银狼搭伙` 等事件也出现于第一局。
- 对局中特殊：`三月七变身长夜月并发动登场技，依次视为对卡芙卡、火花、流萤使用【吃】`（room 53651，source_seq 976~1016）；`归寂被花火顶替，第 2 轮揭露` 由结算称号「花火审判 / 揭穿了花火」和页面文本「花火」得到印证。

## 3. 美术资源清单（来自 `recording/assets/img`）

- 270 个图片文件，约 22 MB；另有 3 个媒体文件约 4.1 MB、37 个 JS/字体/HTML 文件约 19.2 MB。
- 复刻版实际使用（尽量直接套用官方图，不重绘）：
  - 15 张 Q 版角色头像（活动图鉴的 `hero_avatar_portrait_*`）；
  - 14 张官方 Q 版全身立绘（`hero_fullbody_*`，含花火 / 开拓者男女；经 `scripts/prepare_fullbody.py` 仅裁掉透明留白后转码为 `heroes/full/`），用于大厅、选人、结算与角色图鉴；
  - 13 张官方卡面；战斗 / 大厅 / 选人 / 结算 / 图鉴背景；牌桌椭圆底板；
  - 官方选人底板 `pick_mask` / `pick_frame` / `pick_empty`、官方「开启对局」按钮 `btn-start` / `btn-start-hover`、官方卡背 `card_back`（用作妙妙盒图标、手牌素材与卡背）、搭伙图标 `ally-icon`、弹窗标题装饰条 `title_bar`、结算金光 `result_winner_bg`。
  - 图片全部经 `scripts/prepare_assets.py` / `scripts/prepare_fullbody.py` 转为标准 PNG/JPG 并缩放，位于 `app/public/assets/`。
- 未使用：Spine 动画、全屏角色立绘条（`role_*` 为多帧切片，Playwright 录屏中未全部加载完）、语音、音乐。复刻版以静态头像 + CSS 动效呈现。

## 4. 原始录屏工具（保留在 `train-party/scripts`）

- `recorder.mjs`：Playwright 持久化 profile + Chromium CDP；每 2 秒截图、写 `latest_state.json`；追加 `text_timeline.jsonl`；监听响应体保存到 `recording/assets`；记录 console/pageerror 到 `console.jsonl`；记录 WS 到 `websocket.jsonl`。输出上限导致超长 WS payload 截断（见上）。
- `act.mjs`：通过 CDP 连接与页面做一次性交互（实际游玩由用户完成，仅用于最初扫码登录）。
- `extract_rooms.py` / `event_focus.py` / `event_timeline.py` / `summarize_snapshot.py` / `inspect_locale.py` / `find_in_bundle.py`：从 WS、快照、i18n 和前端 bundle 中抽取房间事件、技能定义、卡牌数据。
- `prepare_assets.py`：把缓存图片按图鉴 URL 匹配转码为复刻版资源。
- `make_contact.py`：生成 `recording/contact_portrait.jpg` 等素材联络表，便于挑选角色头像。

## 5. 复刻版的推断与简化（与 README 一致）

1. **最终对决**：只从录屏标题与用户结算文字确认“最终对决”存在；WS 截断后具体规则无法完整读出。复刻版只在只剩 2 人时标记进入最终对决并提示，**不额外增加任何卡牌伤害**；该状态仅用于界面提示、AI 策略（此时不再因旧搭伙而回避攻击）与结算展示。
2. **响应链**：复刻版对每个受影响角色独立询问是否【萌混过关】，不再用连锁响应抵消另一张【萌混过关】；原版存在该连锁（i18n 与事件流可见）。
3. **复杂角色动作**：未实现银狼两牌变事件卡、爻光增减事件卡目标、三月七重放他人牌、花火娃娃判定与指认投票、归寂被指定时替换的完整细节等；对应角色仍按简化后的实际技能参与并在提示词里被说明。
4. **牌堆配方、部分初始生命、AI 自行搭伙触发概率、无教学局**：均为复刻版设定，不代表官方数值。
5. **AI 对白**：复刻版使用自写提示词与任意 OpenAI 兼容模型；官方活动的提示词与模型不可知，本复刻不宣称逐字逐手等同。
