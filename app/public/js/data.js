// 列车贪吃派对 · 本地复刻版 —— 卡牌 / 角色 / 本地提示数据
export const CARD_DEFS = {
  eat: {
    kind: 'eat', name: '吃', color: 'red', type: 'basic', timing: '出牌阶段', target: '一名其他存活角色',
    desc: '对一名其他存活角色使用【吃】；目标可打出【护】，否则失去1点小点心。',
    targetMode: 'single', eatLike: true, active: true,
  },
  selective_eat: {
    kind: 'selective_eat', name: '挑•吃', color: 'red', type: 'basic', timing: '出牌阶段', target: '一名其他存活角色',
    desc: '令目标失去1点小点心；命中后可不造成伤害，改为随机弃置目标至多两张手牌。',
    targetMode: 'single', eatLike: true, active: true,
  },
  hearty_eat: {
    kind: 'hearty_eat', name: '爽•吃', color: 'red', type: 'basic', timing: '出牌阶段', target: '一名其他存活角色',
    desc: '令目标失去1点小点心；若目标没有手牌，改为失去2点小点心。',
    targetMode: 'single', eatLike: true, active: true,
  },
  multi_eat: {
    kind: 'multi_eat', name: '多•吃', color: 'red', type: 'basic', timing: '出牌阶段', target: '一名其他存活角色',
    desc: '令目标失去1点小点心；攻击成功后可弃置1张手牌，令另一名角色失去1点小点心。',
    targetMode: 'single', eatLike: true, active: true,
  },
  guard: {
    kind: 'guard', name: '护', color: 'blue', type: 'basic', timing: '响应【吃】或【暴风吸入】时', target: '自己',
    desc: '抵消【吃】或【暴风吸入】对自己的效果。', targetMode: 'none', active: false, responseOnly: true,
  },
  cake: {
    kind: 'cake', name: '糕', color: 'yellow', type: 'basic', timing: '出牌阶段，或任意角色等待援助时', target: '自己 / 等待援助的角色',
    desc: '在自己的出牌阶段，若小点心未满，回复1点小点心；也可在援助窗口对等待援助的角色使用。',
    targetMode: 'self', active: true,
  },
  cute_escape: {
    kind: 'cute_escape', name: '萌混过关', color: 'blue', type: 'trick', timing: '响应事件卡时', target: '自己',
    desc: '抵消一个事件卡效果或另一张【萌混过关】。', targetMode: 'none', active: false, responseOnly: true,
  },
  foodie_duel: {
    kind: 'foodie_duel', name: '吃货对决', color: 'red', type: 'trick', timing: '出牌阶段', target: '一名其他存活角色',
    desc: '目标先开始，双方轮流打出【吃】类牌；不出或没有者失去1点小点心。', targetMode: 'single', active: true,
  },
  feast: {
    kind: 'feast', name: '敞开肚皮', color: 'yellow', type: 'trick', timing: '出牌阶段', target: '自己',
    desc: '只能对自己使用；生效后当前出牌阶段使用【吃】类牌不受次数上限。', targetMode: 'self', active: true,
  },
  grab: {
    kind: 'grab', name: '拿来吧你', color: 'red', type: 'trick', timing: '出牌阶段', target: '一名其他存活角色',
    desc: '随机获得一名其他角色的一张手牌。', targetMode: 'single', active: true,
  },
  surprise_box: {
    kind: 'surprise_box', name: '惊喜盲盒', color: 'yellow', type: 'trick', timing: '出牌阶段', target: '自己',
    desc: '摸2张牌。', targetMode: 'self', active: true,
  },
  cookie_shower: {
    kind: 'cookie_shower', name: '饼从天降', color: 'red', type: 'trick', timing: '出牌阶段', target: '所有其他角色',
    desc: '其他角色依次打出【吃】或特殊【吃】，否则失去1点小点心（可被【萌混过关】抵消）。', targetMode: 'allOthers', active: true,
  },
  devour_storm: {
    kind: 'devour_storm', name: '暴风吸入', color: 'red', type: 'trick', timing: '出牌阶段', target: '所有其他角色',
    desc: '其他角色依次打出【护】，否则失去1点小点心（可被【萌混过关】抵消）。', targetMode: 'allOthers', active: true,
  },
};

export const CARD_ORDER = ['eat', 'selective_eat', 'hearty_eat', 'multi_eat', 'guard', 'cake', 'cute_escape', 'foodie_duel', 'feast', 'grab', 'surprise_box', 'cookie_shower', 'devour_storm'];

// 148 张牌：开局每人 4 张后，牌堆剩余 124 张。
// 148 张牌。除“吃”类与【敞开肚皮】外，其余牌库比例按《三国杀》标准版 108 张牌的“同规则牌”占比放大：
//   护=闪15、糕=桃8、萌混过关=无懈可击4、吃货对决=决斗3、拿来吧你=顺手牵羊5、
//   惊喜盲盒=无中生有4、饼从天降=南蛮入侵3、暴风吸入=万箭齐发1。
// 吃类共 61 张：普通【吃】38 张、特殊【吃】19 张（多•吃 / 爽•吃 / 挑•吃），普通:特殊 = 38:19 = 2:1；
// 特殊吃内部沿用原先的 10:8:6 倾向取整为 多•吃8 / 爽•吃6 / 挑•吃5；【敞开肚皮】保持原始 4 张。
export const DECK_RECIPE = {
  eat: 38, multi_eat: 8, hearty_eat: 6, selective_eat: 5, feast: 4,
  guard: 31, cake: 16,
  cute_escape: 8, foodie_duel: 6, grab: 10, surprise_box: 8, cookie_shower: 6, devour_storm: 2,
};

export const BOX_POOL = ['eat', 'eat', 'guard', 'guard', 'cake', 'multi_eat', 'hearty_eat', 'selective_eat', 'cute_escape'];

export const HEROES = {
  firefly: {
    id: 'firefly', name: '流萤', en: 'Firefly', maxHp: 4, color: '#d8f3d0', gallery: '流萤',
    allySkillId: 'ally.firefly.snack_hunter', allySkillName: '点心猎手', allySkillDesc: '你使用的【吃】类牌额外吃掉1点小点心。',
    skills: [
      ['好伙伴，一起萤', '出牌阶段每名角色限一次：将2张手牌交给一名其他角色，然后自己回复1点小点心。'],
      ['点心猎手', '你使用的【吃】类牌成功吃掉目标小点心时，令目标额外失去1点小点心。'],
    ],
    bio: '星核猎手成员，身着机械装甲「萨姆」战斗。忠于任务，性格坚强，私下却珍视平凡而微小的幸福。',
    persona: '温柔、认真、坚定，礼貌而真诚。把开拓者当作非常重要的人，会坦率表达关心；喜欢小蛋糕和普通人的日常。不擅长算计，但一旦决定就会坚持到底。说话不油腻，不刻意卖萌。',
  },
  aventurine: {
    id: 'aventurine', name: '砂金', en: 'Aventurine', maxHp: 4, color: '#f4d89d', gallery: '砂金',
    allySkillId: 'ally.aventurine.empty_hand_guard', allySkillName: '破产保护', allySkillDesc: '手牌数为0时，不会成为【吃】类牌的目标。',
    skills: [
      ['所有，或一无所有', '出牌阶段结束时，可弃置全部手牌；下个摸牌阶段额外摸2X张牌（X至多5）。发动后下回合不可再次发动。'],
      ['破产保护', '手牌数为0时，不会成为【吃】类牌的目标。'],
    ],
    bio: '星际和平公司「战略投资部」的高层成员。风险爱好者，常面带笑容，真心却难以揣测。',
    persona: '从容、爱笑、爱赌，习惯把一切说成下注与赔率；嘴上亲昵地叫“朋友”，实际始终保留底牌。输赢都保持风度，但绝不轻易交出所有筹码。',
  },
  danheng: {
    id: 'danheng', name: '丹恒', en: 'Dan Heng', maxHp: 3, color: '#a8d8ea', gallery: '丹恒',
    allySkillId: 'ally.danheng.dragon_peck', allySkillName: '苍龙啄食', allySkillDesc: '你使用【吃】类牌时，若目标小点心不少于你，则其无法打出【护】响应。',
    skills: [
      ['洞天幻化', '【吃】类牌可当【护】打出，【护】可当基础【吃】使用或打出。每个角色回合内首张转化牌结算后摸1张牌。'],
      ['苍龙啄食', '你使用【吃】类牌时，若目标小点心不少于你，则其无法打出【护】响应。'],
    ],
    bio: '列车的智库管理员，你的列车同伴。冷静克制，习惯把情绪收在沉默之后。',
    persona: '寡言、冷静、可靠，观察入微。说话简短克制，不参与无聊的争执，但会在关键处一针见血；对开拓者保有不动声色的信任。',
  },
  silverwolf: {
    id: 'silverwolf', name: '银狼', en: 'Silver Wolf', maxHp: 3, color: '#b9b2ff', gallery: '银狼',
    allySkillId: 'ally.silverwolf.trick_draw', allySkillName: '薅羊毛', allySkillDesc: '当你使用或打出事件卡时，可以摸1张牌。',
    skills: [
      ['合成大彩蛋', '每个角色回合限一次：将2张手牌当任意1张事件卡使用或打出。'],
      ['薅羊毛', '当你使用或打出事件卡时，可以摸1张牌。'],
    ],
    bio: '「星核猎手」的成员，骇客高手。游戏宅，骄傲又爱玩。',
    persona: '像打游戏一样说话：卡池、掉率、开挂、读条、版本答案之类随口就来；自信、毒舌、带点恶作剧。讨厌别人动自己的“装备”（手牌）。',
  },
  blade: {
    id: 'blade', name: '刃', en: 'Blade', maxHp: 4, color: '#f08a8a', gallery: '刃',
    allySkillId: 'ally.blade.hp_loss_draw', allySkillName: '吃亏是芝麻糊', allySkillDesc: '每实际失去1点小点心，摸两张牌；获得技能前的损失不补发。',
    skills: [
      ['吃亏是芝麻糊', '每失去1点小点心摸2张牌；出牌阶段限一次，可主动失去1点小点心，本阶段可多用1张【吃】类牌。'],
      ['现吃现做刃师傅', '你使用【吃】成功吃掉小点心时，自己回复1点小点心。'],
    ],
    bio: '「星核猎手」的成员，弃身锋刃的剑客。厌世而寡言。',
    persona: '说话极短，冷硬、不耐烦，对胜负与奉承都显得淡漠；偶尔冒出一句直白的黑色幽默。不写长段，不主动套近乎。',
  },
  kafka: {
    id: 'kafka', name: '卡芙卡', en: 'Kafka', maxHp: 4, color: '#d89acb', gallery: '卡芙卡',
    allySkillId: 'ally.kafka.word_spirit_echo', allySkillName: '也听我说', allySkillDesc: '自己的回合内，使用【吃】类牌首次吃掉其他角色的小点心后，令其中首个角色随机弃置1张手牌。',
    skills: [
      ['听我说', '可将1张红色手牌交给一名其他角色并发动【言灵】：该角色跳过下个出牌阶段，并视作对你指定的另一名角色使用1张基础【吃】。'],
    ],
    bio: '「星核猎手」的成员，潇洒从容的职业装丽人。爱好是购买及整理大衣。',
    persona: '优雅、从容、带掌控感的亲昵。擅长用温和的语气说出目的性很强的话，喜欢用“听我说”“亲爱的”来拉近距离；永远给自己留后手。',
  },
  march7th: {
    id: 'march7th', name: '三月七', en: 'March 7th', maxHp: 4, color: '#ffd0e2', gallery: '三月七',
    allySkillId: 'ally.march_rest', allySkillName: '少吃碳水化合物', allySkillDesc: '弃牌阶段开始时，若你本回合未吃掉其他角色的小点心，跳过弃牌并摸1张牌。',
    skills: [
      ['师父，请续杯', '其他角色出牌结算后，可弃2张手牌，令该角色视作再次使用那张牌（不含妙妙盒）。'],
      ['少吃碳水化合物', '弃牌阶段开始时，若本回合未吃掉其他角色的小点心，跳过弃牌并在阶段结束时摸1张牌。'],
      ['长夜月', '可以变身为长夜月；登场时视为依次对其他角色使用基础【吃】。'],
    ],
    bio: '爱拍照的少女，你的列车同伴。活泼、直率，总会把气氛带动起来。',
    persona: '元气、直率、爱自拍和起外号，情绪写在脸上；会主动维护开拓者，偶尔嘴硬。变身长夜月后语气转为冷静、幽微、带占有欲，但依然在乎开拓者。',
  },
  yaoguang: {
    id: 'yaoguang', name: '爻光', en: 'Yaoguang', maxHp: 3, color: '#a7e7e0', gallery: '爻光',
    allySkillId: 'ally.yaoguang.extra_draw', allySkillName: '上签在手', allySkillDesc: '你的摸牌阶段额外摸1张牌，独立于爻光给予全场的摸牌增益，可叠加。',
    skills: [
      ['我爻验牌', '成为事件卡目标时，可将其目标数加或减1（最少为1）。'],
      ['上签在手', '所有玩家摸牌阶段可以多摸1张牌；当你的小点心被吃掉后，吃掉它的玩家失去此效果，然后你摸1张牌。'],
    ],
    bio: '节制仙舟「玉阙」的帝弓天将，人称「戎韬将军」。擅谋略与观势。',
    persona: '从容自信，带将军气度，爱用棋局、卦象、落子作比；称自己“本将”。会称量对手价值，不轻易被挑衅。语气文雅但不迂腐。',
  },
  sunday: {
    id: 'sunday', name: '星期日', en: 'Sunday', maxHp: 3, color: '#c5d4f5', gallery: '星期日',
    allySkillId: 'ally.sunday.decree_exemption', allySkillName: '禁止吟唱', allySkillDesc: '你无需支付星期日的【开始吟唱】要求的额外弃牌。',
    skills: [
      ['开始吟唱', '回合开始时选择一项对全场生效直到下回合：①使用【吃】类牌需额外弃1张手牌；②主动使用事件卡需额外弃1张手牌。'],
    ],
    bio: '原橡木家系家主，如今的列车同伴。举止端方，言语如布道。',
    persona: '克制、有礼、遣词严谨，习惯用秩序、庇佑、救赎之类的措辞；把牌局视作需要引导的秩序。即使威胁别人也保持礼貌。',
  },
  huohua: {
    id: 'huohua', name: '火花', en: 'Huohua', maxHp: 4, color: '#ffe0dd', gallery: '火花',
    allySkillId: 'ally.huohua.trick_insight', allySkillName: '连麦奖励', allySkillDesc: '每个自己的回合限一次：主动使用【吃】类牌或【吃货对决】完整结算后，若未使任何其他角色失去小点心，你摸1张牌。',
    skills: [
      ['花火，整个花活', '花火顶替了1名场上角色，揭露前她不会失去小点心；指认阶段每人限猜1次，猜对者在花火揭露后各摸2张牌。'],
    ],
    bio: '风靡「二相乐园」的网络主播，假面愚者花火创造的虚拟形象。',
    persona: '直播主式元气，称自己“火花花”，爱说“家人们/打分/上分/节目效果/直播间”；欢快、爱起哄，被怼时会假生气。不要每句都堆梗，保持口语自然。',
  },
  guiji: {
    id: 'guiji', name: '归寂', en: 'Guiji', maxHp: 3, color: '#bba5ff', gallery: '归寂',
    allySkillId: 'ally.guiji.card_replacement', allySkillName: '前方掉骰', allySkillDesc: '每轮限一次：当你即将因他人的牌失去小点心时，翻开牌堆顶1张牌；若不是【吃】类牌，则本次不失去小点心。',
    skills: [
      ['前方掉骰', '你在自己的回合主动使用手牌时，从牌堆顶翻1张牌代替生效；当你成为会使你失去小点心的牌的目标时，也翻1张牌代替生效。'],
    ],
    bio: '「毁灭」的令使，绝灭大君之一。古老、傲慢，把一切视为终将寂灭的戏耍。',
    persona: '居高临下、带戏剧腔的讥讽，称别人“小家伙/凡人”，喜欢用“寂灭”“终幕”“有趣的玩具”作比；输赢都保持戏谑的体面。',
  },
  sparkle: {
    id: 'sparkle', name: '花火', en: 'Sparkle', maxHp: 3, color: '#f6b6b6', gallery: '花火',
    allySkillId: 'ally.sparkle.surprise_return', allySkillName: '意外保险', allySkillDesc: '每个角色回合限一次：你的小点心被其他角色吃掉且仍在场时，翻牌堆顶1张牌；若为事件卡则弃置并令来源失去1点小点心，否则你获得它。',
    skills: [
      ['花火娃娃', '花火出场时放置一个花火娃娃；判定为【惊喜盲盒】时持有者失去3点小点心，否则传递给下一位角色。'],
      ['假面伪装', '游戏开始时顶替一名角色，揭露前不会失去小点心。'],
    ],
    bio: '「假面愚者」的成员之一，难以捉摸，不择手段。',
    persona: '跳脱、促狭、真真假假，爱把“扮演”“剧本”“惊喜”挂在嘴边，称呼别人时带调侃；不认真解释自己，喜欢看局势变有趣。',
  },
  evernight: {
    id: 'evernight', name: '长夜月', en: 'Evernight', maxHp: 4, color: '#f3b6d7', gallery: '长夜月',
    allySkillId: 'ally.march_rest', allySkillName: '少吃碳水化合物', allySkillDesc: '弃牌阶段开始时，若你本回合未吃掉其他角色的小点心，跳过弃牌并摸1张牌。',
    skills: [
      ['长夜月', '三月七的另一种姿态。降临之夜带来的记忆之子，冷静、幽微，守护着自己认定的那个人。'],
    ],
    bio: '自那影中而来的记忆之子长夜月，隐匿「岁月」火种的黄金裔，掀起「忘却」的浪潮，守护镜中人的心愿。',
    persona: '安静、幽微、像夜色一样缓慢靠近；对开拓者的关心带着不容置疑的占有欲，对其他人礼貌却疏离。用“忘却”“镜中”“夜色”等意象，但不要晦涩到看不懂。',
  },
  trailblazer: {
    id: 'trailblazer', name: '开拓者', en: 'Trailblazer', maxHp: 4, color: '#d7d7e8', gallery: '开拓者',
    allySkillId: null, allySkillName: '', allySkillDesc: '',
    skills: [
      ['带资进组', '你拥有三个额外牌槽（妙妙盒），不计入手牌；每对其他角色造成一次小点心损失，向妙妙盒补充1张牌，最多3张。'],
      ['决战兵器', '最终对决中若你被对方吃掉小点心，随机获得对方1张手牌（每次出牌限1张）。'],
    ],
    bio: '「毋庸置疑，这是你。」',
    persona: '开朗、跳脱、偶尔出其不意。',
  },
};

export const PARTNER_LIST = ['firefly', 'aventurine', 'danheng', 'silverwolf', 'blade', 'kafka', 'march7th', 'yaoguang', 'sunday', 'huohua', 'guiji'];
export const EXTRA_POOL = ['sparkle', 'evernight'];
export const PLAYER_IDS = ['A', 'B', 'C', 'D', 'E', 'F'];
export const HUMAN_ID = 'C';

export function cardName(kind) { return CARD_DEFS[kind]?.name || kind; }
export function heroName(heroId) { return HEROES[heroId]?.name || heroId; }

export const RULES = [
  ['胜利目标', '6 名玩家同桌，所有玩家独立，无初始阵营。最终留在场上的最后一人获胜。'],
  ['回合流程', '每回合依次经过：判定阶段 → 摸牌阶段（通常摸 2 张）→ 出牌阶段 → 弃牌阶段（手牌数超过当前小点心数时弃到等于小点心数）。'],
  ['出牌阶段', '每回合通常只能使用 1 张【吃】类牌（吃 / 挑•吃 / 爽•吃 / 多•吃）；其他可主动使用的事件卡、糕不受此限制。【护】和【萌混过关】不能主动使用。'],
  ['攻防', '【吃】类牌指定一名其他角色，目标可打出【护】抵消。【挑•吃】命中后可改为随机弃置目标至多 2 张手牌；【爽•吃】在目标空手时伤害 +1；【多•吃】命中后可弃 1 张手牌，对另一名角色追加 1 点伤害。'],
  ['事件卡', '【拿来吧你】随机获得目标 1 张手牌；【惊喜盲盒】摸 2 张；【敞开肚皮】本回合【吃】次数不限；【吃货对决】与目标轮流出【吃】，先不出者失去 1 点；【饼从天降】令其他角色依次出【吃】类牌，否则失去 1 点；【暴风吸入】令其他角色依次出【护】，否则失去 1 点。'],
  ['萌混过关', '【萌混过关】可抵消一张事件卡对自己的效果（原版还可在响应链中抵消另一张【萌混过关】）。复刻版采用“每个受影响角色各自决定是否抵消”的简化响应链。'],
  ['小点心与援助', '小点心降到 0 时进入等待援助状态，其他角色按座位顺序可打出一张【糕】令其回复 1 点；无人援助则离场，手牌进入弃牌堆。'],
  ['妙妙盒', '开拓者拥有 3 个额外牌槽：多•吃、护、糕开局各 1 张。妙妙盒的牌不占手牌、不计入【吃】次数；使用或打出后移出本局。你每令一名其他角色实际失去 1 点小点心（每次伤害事件最多补 1 张），盒中补充 1 张基础牌，最多 3 张。'],
  ['搭伙', '你可以与任意存活角色组成搭子，双方立即获得对方的“搭伙技•”被动；邀请新人或接受他人邀请时会先解除旧搭伙。AIC 的结盟判断会结合角色性格、局势与近期互动。'],
  ['沟通', '随时可在对话框发言，用 @角色名 指定对象；对方会用该角色的口吻回应，并在自己的回合把近期发言纳入出牌决策。'],
  ['最终对决', '场上只剩 2 人时进入最终对决，直到分出胜负；此阶段不额外增加任何卡牌的伤害，【决战兵器】等角色被动照常生效。'],
  ['AI 对手', '对手的出牌与台词由你在设置中填写的 OpenAI 兼容接口生成；未配置或调用失败时自动退回本地性格策略与台词库，保证仍然可玩。'],
];
