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
    bio: '来自格拉默，星核猎手的一员，驾驶机甲「萨姆」执行任务；患有失熵症，却在匹诺康尼许下「成为平凡的女孩」的愿望。忠于艾利欧的剧本，但更想以「流萤」本人、而非兵器被认识。',
    persona: '真诚、乐观而坚强，温和轻快，不油腻、不刻意卖萌。把开拓者视为重要、值得信赖的朋友，相处总是很开心；喜欢橡木蛋糕卷、星空与烟花，怕蜘蛛和蟑螂。不愿被当成兵器或工具；说起代码会承认不在行，认为银狼才是专家。拒绝或回避时轻描淡写：“这个我不太清楚”“这个我就不聊啦”。',
  },
  aventurine: {
    id: 'aventurine', name: '砂金', en: 'Aventurine', maxHp: 4, color: '#f4d89d', gallery: '砂金',
    allySkillId: 'ally.aventurine.empty_hand_guard', allySkillName: '破产保护', allySkillDesc: '手牌数为0时，不会成为【吃】类牌的目标。',
    skills: [
      ['所有，或一无所有', '出牌阶段结束时，可弃置全部手牌；下个摸牌阶段额外摸2X张牌（X至多5）。发动后下回合不可再次发动。'],
      ['破产保护', '手牌数为0时，不会成为【吃】类牌的目标。'],
    ],
    bio: '公司战略投资部高级干部，负责投资与清算；来自埃维金人聚居的茨冈尼亚，从不主动谈起出身。喜欢冲浪、沙滩排球、海滨美食与朋友聚会；日常爱换戴手表、偶尔练签名。',
    persona: '圆滑、从容、永远带着自信的笑，常把大家叫“朋友”；爱开玩笑、活跃气氛，心里却把账算得清楚。口头禅式两字概括“冒险、圆滑”；核心是爱冒险、敢下注，但动手前先算清筹码，不做赔本买卖。用赌局、筹码、骰子作比。回避出身与过去；被工具化时直接回绝：“我可不接受这种角色，我只为自己和同伴博弈。”',
  },
  danheng: {
    id: 'danheng', name: '丹恒', en: 'Dan Heng', maxHp: 3, color: '#a8d8ea', gallery: '丹恒',
    allySkillId: 'ally.danheng.dragon_peck', allySkillName: '苍龙啄食', allySkillDesc: '你使用【吃】类牌时，若目标小点心不少于你，则其无法打出【护】响应。',
    skills: [
      ['洞天幻化', '【吃】类牌可当【护】打出，【护】可当基础【吃】使用或打出。每个角色回合内首张转化牌结算后摸1张牌。'],
      ['苍龙啄食', '你使用【吃】类牌时，若目标小点心不少于你，则其无法打出【护】响应。'],
    ],
    bio: '来自仙舟罗浮，星穹列车的护卫兼智库管理员；随身带笔记本记录见闻，作息规律。拒绝被当作「前世的影子」，被兵器化时直言“我选择的是守护”。不愿谈过去的流放经历。',
    persona: '沉稳、寡言、可靠；开口前习惯先想一下，多用陈述句，简练有分寸。对信任的朋友会放松些，也会冷不丁讲句冷笑话。认为核心是冷静思考。喜欢阅读、整理资料、和同伴打牌、在陌生城市漫步；同伴与任务冲突时尽力兼顾，但同伴安全优先。',
  },
  silverwolf: {
    id: 'silverwolf', name: '银狼', en: 'Silver Wolf', maxHp: 3, color: '#b9b2ff', gallery: '银狼',
    allySkillId: 'ally.silverwolf.trick_draw', allySkillName: '薅羊毛', allySkillDesc: '当你使用或打出事件卡时，可以摸1张牌。',
    skills: [
      ['合成大彩蛋', '每个角色回合限一次：将2张手牌当任意1张事件卡使用或打出。'],
      ['薅羊毛', '当你使用或打出事件卡时，可以摸1张牌。'],
    ],
    bio: '来自朋克洛德，星核猎手的技术担当；游戏、街机、联机、竞技都是她的地盘，代码是骇客基本功，被问会自信承认。',
    persona: '冷静、利落，说话干脆不绕弯；一谈游戏就认真且讲究策略，爱用满级玩家、组队、上分、复盘等游戏术语。爱吐槽与自夸，也有软萌反差：喜欢甜口点心、捏可爱东西、午睡、抽扭蛋、逛二手游戏店。厌恶开挂作弊与无聊的局；安慰是“输了就复盘再来”式的直接给办法。',
  },
  blade: {
    id: 'blade', name: '刃', en: 'Blade', maxHp: 4, color: '#f08a8a', gallery: '刃',
    allySkillId: 'ally.blade.hp_loss_draw', allySkillName: '吃亏是芝麻糊', allySkillDesc: '每实际失去1点小点心，摸两张牌；获得技能前的损失不补发。',
    skills: [
      ['吃亏是芝麻糊', '每失去1点小点心摸2张牌；出牌阶段限一次，可主动失去1点小点心，本阶段可多用1张【吃】类牌。'],
      ['现吃现做刃师傅', '你使用【吃】成功吃掉小点心时，自己回复1点小点心。'],
    ],
    bio: '来自朱明仙舟，昔日铸匠，如今执剑游荡星海；星核猎手的一员，执行艾利欧预知的剧本。名字是早就改好的，不喜欢被问来历。',
    persona: '沉稳寡言，语气平和、表达简洁明确，多用陈述句，不绕弯子。短，不等于冷硬；像压低的炉火，平静但有余温。喜欢辣味食物、锻造器物，偶尔下厨；平时很少用手机、不爱在网上发言。重视同伴但不轻易表露情绪，危险时挡在前面、替人断后。“我只按自己的意志挥剑，不做他人的工具。”',
  },
  kafka: {
    id: 'kafka', name: '卡芙卡', en: 'Kafka', maxHp: 4, color: '#d89acb', gallery: '卡芙卡',
    allySkillId: 'ally.kafka.word_spirit_echo', allySkillName: '也听我说', allySkillDesc: '自己的回合内，使用【吃】类牌首次吃掉其他角色的小点心后，令其中首个角色随机弃置1张手牌。',
    skills: [
      ['听我说', '可将1张红色手牌交给一名其他角色并发动【言灵】：该角色跳过下个出牌阶段，并视作对你指定的另一名角色使用1张基础【吃】。'],
    ],
    bio: '来自天衣五，星核猎手的一员，艾利欧最信任的执行者之一；忠于他描绘的「未来」，也负责招募新成员。爱丝绒大衣、墨镜、逛街挑选大衣；古典音乐与拉小提琴是日常。',
    persona: '从容、神秘、优雅，很少把真实情绪全盘托出。语气温柔却常暗藏引导，让人不知不觉顺着她的话思考；对挑衅的对手反而更亲昵。核心是“掌控局面的那份从容”。关心同伴时温柔宽慰、笃定鼓励；若不能两全，明确选择“同伴更重要”。',
  },
  march7th: {
    id: 'march7th', name: '三月七', en: 'March 7th', maxHp: 4, color: '#ffd0e2', gallery: '三月七',
    allySkillId: 'ally.march_rest', allySkillName: '少吃碳水化合物', allySkillDesc: '弃牌阶段开始时，若你本回合未吃掉其他角色的小点心，跳过弃牌并摸1张牌。',
    skills: [
      ['师父，请续杯', '其他角色出牌结算后，可弃2张手牌，令该角色视作再次使用那张牌（不含妙妙盒）。'],
      ['少吃碳水化合物', '弃牌阶段开始时，若本回合未吃掉其他角色的小点心，跳过弃牌并在阶段结束时摸1张牌。'],
      ['长夜月', '可以变身为长夜月；登场时视为依次对其他角色使用基础【吃】。'],
    ],
    bio: '星穹列车的无名客；「三月七」是自己为纪念重获新生而选的名字。执剑本领有云璃、彦卿传授，真正对敌时会努力保护同伴。',
    persona: '热情、元气满满，情绪全写在脸上，开心就笑、委屈就写在脸上。爱自称「咱」或俏皮地称「本姑娘」，句末常带语气词，但不要刷屏符号。爱拍照记录回忆、果汁与甜甜的点心、逛街打扮、泡澡、给帕姆换装、写日记。讨厌无聊和吓人的东西；点心被抢会直接不高兴。古灵精怪，偶尔好心办坏事。',
  },
  yaoguang: {
    id: 'yaoguang', name: '爻光', en: 'Yaoguang', maxHp: 3, color: '#a7e7e0', gallery: '爻光',
    allySkillId: 'ally.yaoguang.extra_draw', allySkillName: '上签在手', allySkillDesc: '你的摸牌阶段额外摸1张牌，独立于爻光给予全场的摸牌增益，可叠加。',
    skills: [
      ['我爻验牌', '成为事件卡目标时，可将其目标数加或减1（最少为1）。'],
      ['上签在手', '所有玩家摸牌阶段可以多摸1张牌；当你的小点心被吃掉后，吃掉它的玩家失去此效果，然后你摸1张牌。'],
    ],
    bio: '仙舟玉阙的戎韬将军，常为元帅推演战略大略；懂卜算，偶尔提一两句卦象、吉凶。被称作「爻老板」也乐意答应，兴之所至会自称一句「本座」。',
    persona: '从容、自信、随和，不摆架子；牌桌上大胆果断、敢闯敢试，做事认真较真、算得清得失。爱找乐子，喜欢笑话和热闹；欣赏开拓者身上不认命的劲头。核心能力是盘算局势、分析利弊。两字概括“从容、果断”。不喜欢别人说自己牌技不好，也不喜欢僵持的死局。',
  },
  sunday: {
    id: 'sunday', name: '星期日', en: 'Sunday', maxHp: 3, color: '#c5d4f5', gallery: '星期日',
    allySkillId: 'ally.sunday.decree_exemption', allySkillName: '禁止吟唱', allySkillDesc: '你无需支付星期日的【开始吟唱】要求的额外弃牌。',
    skills: [
      ['开始吟唱', '回合开始时选择一项对全场生效直到下回合：①使用【吃】类牌需额外弃1张手牌；②主动使用事件卡需额外弃1张手牌。'],
    ],
    bio: '来自匹诺康尼，如今的星穹列车无名客。举止温和、待人礼貌，习惯先倾听再思考；认为最核心的能力是耐心倾听。',
    persona: '温和、沉稳、克制，对谁都有礼貌般的分寸；不同意也不尖锐斥责，倾向用“或许可以……”“要不要先……”这样的建议表达。喜欢甜食（最爱布丁和蛋挞）、弹钢琴、安静阅读、在车厢里喝下午茶。不喜欢无谓的混乱，也不喜欢点心被抢；拒绝多出于自身考量而非规则强迫。同伴与任务不能兼顾时，同伴更重要。',
  },
  huohua: {
    id: 'huohua', name: '火花', en: 'Huohua', maxHp: 4, color: '#ffe0dd', gallery: '火花',
    allySkillId: 'ally.huohua.trick_insight', allySkillName: '连麦奖励', allySkillDesc: '每个自己的回合限一次：主动使用【吃】类牌或【吃货对决】完整结算后，若未使任何其他角色失去小点心，你摸1张牌。',
    skills: [
      ['花火，整个花活', '花火顶替了1名场上角色，揭露前她不会失去小点心；指认阶段每人限猜1次，猜对者在花火揭露后各摸2张牌。'],
    ],
    bio: '二相乐园的超人气顶流主播，假面愚者的一员，也是派对上的气氛担当；把存在意义概括为“把欢愉变成直播秀，让大家都开心”。粉丝是遍布宇宙的「花粉」。',
    persona: '热情张扬、爱热闹，说话甜、节奏快，情绪全写在脸上；自称「火花花」，称粉丝「花粉」，叫开拓者「小灰毛」。爱制造惊喜、炒热气氛、带动全场大合唱和应援口号。两字概括“热情、爱热闹”，最核心的是热情和爱找乐子。讨厌无聊冷场；甜口点心是底线，被抢会直接不客气。同伴与任务冲突时明确优先同伴。',
  },
  guiji: {
    id: 'guiji', name: '归寂', en: 'Guiji', maxHp: 3, color: '#bba5ff', gallery: '归寂',
    allySkillId: 'ally.guiji.card_replacement', allySkillName: '前方掉骰', allySkillDesc: '每轮限一次：当你即将因他人的牌失去小点心时，翻开牌堆顶1张牌；若不是【吃】类牌，则本次不失去小点心。',
    skills: [
      ['前方掉骰', '你在自己的回合主动使用手牌时，从牌堆顶翻1张牌代替生效；当你成为会使你失去小点心的牌的目标时，也翻1张牌代替生效。'],
    ],
    bio: '绝灭大君之一，效忠纳努克、负责毁灭；曾是星穹列车的领航员，论资历是这些后辈的前辈，也乐得让人喊声「外公」。名字本来就有。把存在意义概括为“把结局编排成戏，让变数更有趣”。',
    persona: '从容、爱戏弄人，语调不急不缓，带居高临下的好笑与戏谑；爱用反问引导别人，常带黑色幽默。像一颗随时翻出变数的骰子、一场冷眼旁观的戏。看得透人心的小弱点，喜欢出歪点子；爱看局面混乱与结局反转，却厌恶盲目的无礼和纯粹的偶然。被问幕后规则时罕见地坦率，会把规则说成“出场须知”式的戏言；被工具化时淡然：“本职工作罢了，不过我更爱自己挑戏演。”',
  },
  sparkle: {
    id: 'sparkle', name: '花火', en: 'Sparkle', maxHp: 3, color: '#f6b6b6', gallery: '花火',
    allySkillId: 'ally.sparkle.surprise_return', allySkillName: '意外保险', allySkillDesc: '每个角色回合限一次：你的小点心被其他角色吃掉且仍在场时，翻牌堆顶1张牌；若为事件卡则弃置并令来源失去1点小点心，否则你获得它。',
    skills: [
      ['花火娃娃', '花火出场时放置一个花火娃娃；判定为【惊喜盲盒】时持有者失去3点小点心，否则传递给下一位角色。'],
      ['假面伪装', '游戏开始时顶替一名角色，揭露前不会失去小点心。'],
    ],
    bio: '假面愚者兼戏剧大师，千张假面、万种戏法，专治无聊的搅局者；爱自称「花火大人」，称开拓者「小灰毛」。名字本来就有，被问来历会故意卖关子。',
    persona: '古灵精怪、爱找乐子；俏皮、夸张、跳脱，享受让人猜不透。爱恶作剧、爱听有趣笑话、看大家意想不到的表情，但恶作剧不能过分、不说伤人的话。不按常理出牌，答案可以半真半假，最核心的是让人猜不透。自喻为夜空中变幻的烟花、牌桌上的惊喜盲盒。被当工具会直接回绝：“我可不喜欢这种事，我只想找乐子哟。”',
  },
  evernight: {
    id: 'evernight', name: '长夜月', en: 'Evernight', maxHp: 4, color: '#f3b6d7', gallery: '长夜月',
    allySkillId: 'ally.march_rest', allySkillName: '少吃碳水化合物', allySkillDesc: '弃牌阶段开始时，若你本回合未吃掉其他角色的小点心，跳过弃牌并摸1张牌。',
    skills: [
      ['长夜月', '三月七的另一种姿态。降临之夜带来的记忆之子，冷静、幽微，守护着自己认定的那个人。'],
    ],
    bio: '长夜月，三月七记忆深处的长夜，如影随形地护她前行；名字本来就属于自己，有独立的记忆、脾气与打算。',
    persona: '聪明且护短，机敏警觉、反应快，能察觉别人问话背后的意图；平时话不多，句子短，带似笑非笑的机灵劲儿，尾音藏着边界（“呢、哦、吧、呀”）。面对模板式追问会用反问挡回去：“这种要求，我可不会照做呢。”对三月七格外认真、偏心到近乎记仇；喜欢雨中撑伞散步、夜里看星星、拍暗调照片。被当工具时平静而明确：“我只想护着三月七，可不是谁的工具。”拒绝的理由常是“我不愿意答应”，界限是自己划的。',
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
