import rawTracks from './trackPreviews.json';

export interface AlbumTrack {
  disc: number;
  num: number;
  name: string;
  duration: string;
  previewUrl?: string;
}

export type AlbumSlide =
  | {
      type: 'cover-art';
      src: string;
      aspect: string;
      caption: string;
      badge?: string;
      interactiveGrid?: '3x3';
    }
  | { type: 'tracklist' }
  | { type: 'tape-deck'; aspect: string; caption: string }
  | { type: 'lyric-frame'; lyric: string; song: string; aspect: string }
  | { type: 'copy'; kicker: string; lead: string; paragraphs: string[]; low?: boolean };

export interface AlbumData {
  index: string;
  slug: string;
  title: string;
  enTitle: string;
  year: string;
  releaseDate: string;
  label: string;
  genreLine: string;
  honors: string[];
  accent: string;
  shortDesc: string;
  headline: string;
  summary: string;
  featuredSong: string;
  lyricQuote: string;
  coverImg: string;
  tracks: AlbumTrack[];
  slides: AlbumSlide[];
  nextSlug: string;
}

const tracksMap = rawTracks as Record<string, AlbumTrack[]>;

function getTracks(slug: string): AlbumTrack[] {
  return tracksMap[slug] ?? [];
}

export const ALBUMS: AlbumData[] = [
  {
    index: '001',
    slug: 'soulboy',
    title: 'Soulboy',
    enTitle: 'DEBUT STUDIO ALBUM',
    year: '2005',
    releaseDate: '2005.11.18',
    label: '华纳唱片 Warner Music',
    genreLine: 'NEO-SOUL · 华语灵魂乐破晓之作',
    honors: ['叱咤乐坛生力军男歌手银奖', 'IFPI 香港唱片销量大奖新人'],
    accent: '#d9b566',
    shortDesc: '「春风一吹想起谁」——二十二岁的黑框眼镜少年，推开华语灵魂乐的门',
    headline: '二十二岁的白帽少年，推开华语灵魂乐的门',
    summary:
      '2005 年 11 月，方大同推出首张个人创作大碟《Soulboy》。没有炫技式的嘶吼，只有清澈克制的假音、细腻的木吉他切分与纯正的 Neo-Soul 律动，从《春风吹》到《南音》，华语流行自此多了一种温润而自由的呼吸。',
    featuredSong: '春风吹',
    lyricQuote: '「吹红了桃花，吹绿了柳树，你在路上总会安慰谁。」',
    coverImg: '/albums/soulboy.jpg',
    tracks: getTracks('soulboy'),
    slides: [
      {
        type: 'cover-art',
        src: '/albums/soulboy.jpg',
        aspect: '1/1',
        caption: '《Soulboy》2005 首张个人专辑官方原版封面',
        badge: '001 · 2005 ORIGINAL COVER',
      },
      {
        type: 'copy',
        kicker: '[01 · 初声破晓]',
        lead: '把 Stevie Wonder 的灵魂装进华语旋律。',
        paragraphs: [
          '生于夏威夷、成长于上海与广州、扎根香港的多元背景，让方大同天然拥有跨越语种的律动嗅觉。',
          '专辑几乎全由他亲自谱曲编排与演奏多件乐器，《妹妹》《每天每天》《我们能不能》在二十年后听来依然鲜活耐听。',
        ],
      },
      { type: 'tracklist' },
      {
        type: 'tape-deck',
        aspect: '4/3',
        caption: '模拟母带实时音轨与双盘磁带机可视化',
      },
      {
        type: 'copy',
        kicker: '[02 · 听觉印记]',
        lead: '《春风吹》与《南音》的两种温柔。',
        paragraphs: [
          '《春风吹》以轻快随性的民谣灵魂律动叩开心门；而《南音》则以二胡与 R&B 对话，致敬盲人音乐家阿炳，展露他日后贯通中西的伏笔。',
        ],
        low: true,
      },
      {
        type: 'lyric-frame',
        lyric: '春风一吹想起谁\n有所谓 无所谓\n只要不后悔',
        song: '《春风吹》 · SOULBOY (2005)',
        aspect: '4/3',
      },
    ],
    nextSlug: 'this-love',
  },
  {
    index: '002',
    slug: 'this-love',
    title: '爱爱爱',
    enTitle: 'THIS LOVE',
    year: '2006',
    releaseDate: '2006.12.29',
    label: '华纳唱片 Warner Music',
    genreLine: 'SOUL · R&B · 港乐光影浪漫经典',
    honors: ['华语音乐传媒大奖最佳 R&B 专辑', '叱咤乐坛唱作人铜奖'],
    accent: '#e0422b',
    shortDesc: '「爱还是会期待，我爱故我在」——从《苏丽珍》的旗袍光影到《四人游》的温柔试探',
    headline: '在旧胶片光影里，写尽人间万种爱恋',
    summary:
      '第二张专辑《爱爱爱》让更多人记住了方大同的名字。同名主打《爱爱爱》以精巧复古的节拍探讨爱的各种形态，《苏丽珍》致敬电影《花样年华》，与薛凯琪对唱的《四人游》则成为华语合唱史上最灵动克制的青春记忆。',
    featuredSong: '四人游',
    lyricQuote: '「有一天翻开辞海找不到爱，花不开，树不摆，还是更畅快，我爱故我在。」',
    coverImg: '/albums/this-love.jpg',
    tracks: getTracks('this-love'),
    slides: [
      {
        type: 'cover-art',
        src: '/albums/this-love.jpg',
        aspect: '1/1',
        caption: '《爱爱爱 This Love》2006 官方原版专辑封面',
        badge: '002 · THIS LOVE (2006)',
      },
      {
        type: 'copy',
        kicker: '[01 · 爱的群像]',
        lead: '不是苦情歌，是跳着舞谈论爱。',
        paragraphs: [
          '不同于彼时华语乐坛盛行的伤痛芭乐，方大同用轻盈的蓝调切分和复古和声书写《爱爱爱》《歌手与情人》《手拖手》。',
          '周耀辉、林夕等词人的诗意笔触，与他松弛自如的真假音转换撞出极度迷人的化学反应。',
        ],
      },
      { type: 'tracklist' },
      {
        type: 'cover-art',
        src: '/albums/live-thislove.jpg',
        aspect: '1/1',
        caption: '《This Love Live 2007》现场演出官方记录封面',
        badge: 'LIVE ARCHIVE · 2007',
      },
      {
        type: 'copy',
        kicker: '[02 · 花样年华]',
        lead: '每一首歌都像一段王家卫的慢镜头。',
        paragraphs: [
          '《苏丽珍》里低吟的弦乐与复古鼓点仿佛把人拉回六十年代香港的昏黄长廊；而《四人游》的轻声呢喃，把暗恋里的小心翼翼留在了永恒的夏夜。',
        ],
        low: true,
      },
      {
        type: 'lyric-frame',
        lyric: '有一天翻开辞海找不到爱\n花不开 树不摆 还是更畅快\n爱 还是会期待 还是觉得孤单太失败\n我爱故我在',
        song: '《爱爱爱》 · THIS LOVE (2006)',
        aspect: '4/3',
      },
    ],
    nextSlug: 'wonderland',
  },
  {
    index: '003',
    slug: 'wonderland',
    title: '未来',
    enTitle: 'WONDERLAND',
    year: '2007',
    releaseDate: '2007.12.28',
    label: '华纳唱片 Warner Music',
    genreLine: 'R&B · FUNK · 一首《Love Song》响彻华语乐坛',
    honors: ['第 19 届金曲奖最佳国语男歌手入围', '叱咤乐坛男歌手金奖前夜代表作'],
    accent: '#28e0b9',
    shortDesc: '「我写了这首歌，是一首简单的」——《Love Song》与灵魂乌托邦',
    headline: '一首简单的《Love Song》，唱进了整代人的青春',
    summary:
      '《未来 Wonderland》是方大同首次入围台湾金曲奖最佳国语男歌手的里程碑之作。开篇《Love Song》以一把木吉他与最诚恳的独白击中无数听众，整张专辑在 Funk、Soul 与流行旋律之间取得了惊人的平衡。',
    featuredSong: 'Love Song',
    lyricQuote: '「我写了这首歌，是一首简单的，不复杂也不难唱的那一种歌。」',
    coverImg: '/albums/wonderland.jpg',
    tracks: getTracks('wonderland'),
    slides: [
      {
        type: 'cover-art',
        src: '/albums/wonderland.jpg',
        aspect: '1/1',
        caption: '《未来 Wonderland》2007 官方原版专辑封面',
        badge: '003 · WONDERLAND (2007)',
      },
      {
        type: 'copy',
        kicker: '[01 · 简单最浪漫]',
        lead: '无需繁复辞藻，真挚自有千钧之力。',
        paragraphs: [
          '《Love Song》几乎没有华丽雕饰，却因真诚的编曲律动与丝滑转音，成为华语 R&B 传唱度最高的殿堂级作品之一。',
          '紧随其后的《够不够》《暖》《公园》与《简单最浪漫》，一步步勾勒出他心中和平、环保与充满爱意的「未来」。',
        ],
      },
      { type: 'tracklist' },
      {
        type: 'cover-art',
        src: '/albums/single-lovesong.jpg',
        aspect: '1/1',
        caption: '《Love Song》官方电台单曲封面',
        badge: 'SINGLE · LOVE SONG',
      },
      {
        type: 'cover-art',
        src: '/albums/live-wonderland.jpg',
        aspect: '1/1',
        caption: '《Wonderland Live 2008》香港演唱会实录封面',
        badge: 'CONCERT LIVE · 2008',
      },
      {
        type: 'lyric-frame',
        lyric: '我写了这首歌 是一首简单的\n不复杂也不难唱的那一种歌\n这不是那种 只剩下那钢琴的歌\n也不是那种 不能只是朋友的歌',
        song: '《Love Song》 · WONDERLAND (2007)',
        aspect: '4/3',
      },
    ],
    nextSlug: 'orange-moon',
  },
  {
    index: '004',
    slug: 'orange-moon',
    title: '橙月',
    enTitle: 'ORANGE MOON',
    year: '2008',
    releaseDate: '2008.12.19',
    label: '华纳唱片 Warner Music',
    genreLine: 'NEO-SOUL · 华语 R&B 最温润如玉的巅峰经典',
    honors: ['第 20 届金曲奖最佳国语男歌手入围', '叱咤乐坛男歌手金奖 / 唱作人金奖'],
    accent: '#f28a2e',
    shortDesc: '一轮永不落下的橙色月亮——《三人游》《黑白》《如果爱》《小小虫》',
    headline: '一轮永不落下的橙月，照亮最温柔的黄金年代',
    summary:
      '如果只用一张唱片定义方大同的浪漫气质，无数乐迷会毫不犹豫地选出《橙月 Orange Moon》。暖金色的柔焦光晕里，收录了《Singalongsong》《小小虫》《1234567》《黑白》《如果爱》《三人游》《每个人都会》——几乎首首皆是传世金曲。',
    featuredSong: '黑白',
    lyricQuote: '「一人留，两人疚，三人游，悄悄的远远的或许舍不得。」',
    coverImg: '/albums/orange-moon.jpg',
    tracks: getTracks('orange-moon'),
    slides: [
      {
        type: 'cover-art',
        src: '/albums/orange-moon.jpg',
        aspect: '1/1',
        caption: '《橙月 Orange Moon》2008 官方原版专辑封面',
        badge: '004 · ORANGE MOON (2008)',
      },
      {
        type: 'copy',
        kicker: '[01 · 橙色月光]',
        lead: '浪漫到了极致，却从不流于甜腻。',
        paragraphs: [
          '同年他以史上最年轻男歌手之姿横扫香港叱咤乐坛男歌手金奖、唱作人金奖与作曲人大奖，证明纯正灵魂乐同样能征服大众耳朵。',
          '《橙月》全碟像一场黄昏到深夜的温柔漫步：从《Singalongsong》的轻声哼唱，到《三人游》的克制成全，再到《每个人都会》的大爱拥抱。',
        ],
      },
      { type: 'tracklist' },
      {
        type: 'tape-deck',
        aspect: '4/3',
        caption: '《橙月》模拟黑胶与磁带实时音频频谱示波器',
      },
      {
        type: 'copy',
        kicker: '[02 · 三人游与黑白]',
        lead: '华语乐坛最克制也最动人的深情。',
        paragraphs: [
          '《三人游》里没有怨怼，只有「有些话你选择不对他说，你说某种脆弱我才感同身受」的绅士体贴；《黑白》则像一帧经典的黑白老电影，百听不厌。',
        ],
        low: true,
      },
      {
        type: 'lyric-frame',
        lyric: '一人留 两人疚 三人游\n悄悄的 远远的 或许舍不得\n默默的 静静的 或许很值得\n至少我们中还有人能快乐 这样就已足够了',
        song: '《三人游》 · ORANGE MOON (2008)',
        aspect: '4/3',
      },
    ],
    nextSlug: 'timeless',
  },
  {
    index: '005',
    slug: 'timeless',
    title: '可啦思刻',
    enTitle: 'TIMELESS',
    year: '2009',
    releaseDate: '2009.08.11',
    label: '华纳唱片 Warner Music',
    genreLine: 'SOUL COVERS · 跨越时代的经典灵魂重塑',
    honors: ['年度销量冠军翻唱神专', '《红豆》成为现象级翻唱标杆'],
    accent: '#a8c2d4',
    shortDesc: '以灵魂乐之手拂去时光尘埃——《红豆》《Nothing’s Gonna Change My Love For You》',
    headline: '向经典致敬，把记忆里的老歌染上大同底色',
    summary:
      '《Timeless 可啦思刻》是方大同以纯粹音乐人之姿完成的一张翻唱经典。无论是重新解构王菲的《红豆》、张惠妹的《记得》，还是致敬 Michael Jackson 的《Bad》与 Stevie Wonder 的《You Are the Sunshine of My Life》，每一首都被注入了全新的灵魂生命力。',
    featuredSong: '红豆',
    lyricQuote: '「有时候，有时候，我会相信一切有尽头，相聚离开，都有时候。」',
    coverImg: '/albums/timeless.jpg',
    tracks: getTracks('timeless'),
    slides: [
      {
        type: 'cover-art',
        src: '/albums/timeless.jpg',
        aspect: '1/1',
        caption: '《可啦思刻 Timeless》2009 官方原版专辑封面',
        badge: '005 · TIMELESS (2009)',
      },
      {
        type: 'copy',
        kicker: '[01 · 永恒重塑]',
        lead: '翻唱的最高境界，是让原作多了一种平行宇宙。',
        paragraphs: [
          '方大同版《红豆》放慢了呼吸，用空心吉他、温暖贝斯线与克制的假音，把原作的疏离清冷化为秋夜微醺的温柔叹息。',
          '从《La Bamba》到《Moon River》，他用一张九首歌的纯白唱片，展示了自己深不可测的编曲功力与音乐品位。',
        ],
      },
      { type: 'tracklist' },
      {
        type: 'tape-deck',
        aspect: '4/3',
        caption: 'Timeless 模拟盘带频谱与磁带转速实时视图',
      },
      {
        type: 'lyric-frame',
        lyric: '可是我 有时候\n宁愿选择留恋不放手\n等到风景都看透\n也许你会陪我看细水长流',
        song: '《红豆》 · TIMELESS (2009)',
        aspect: '4/3',
      },
    ],
    nextSlug: '15',
  },
  {
    index: '006',
    slug: '15',
    title: '15',
    enTitle: 'FIFTEEN',
    year: '2011',
    releaseDate: '2011.04.21',
    label: '华纳唱片 Warner Music',
    genreLine: 'BLUES · SOUL · ROCK · 致敬十五岁初握电吉他的自己',
    honors: ['第 23 届金曲奖最佳作曲/编曲入围', '华语音乐传媒大奖最佳国语男歌手'],
    accent: '#c4bfb4',
    shortDesc: '剥去浮华，让蓝调电吉他推弦与《因为你》《好不容易》正面碰撞',
    headline: '回到 15 岁拿起第一把吉他的那个午后',
    summary:
      '经历高强度工作与气胸休养后，方大同交出了极具突破性的《15》。专辑以他 15 岁开始学吉他为题，大幅强化蓝调摇滚与现场乐队编制——《Gotta Make A Change》的粗粝、《因为你》的灵动、《昙花》的禅意与压轴七分钟史诗《好不容易》，构成了他最具生命张力的篇章。',
    featuredSong: '因为你',
    lyricQuote: '「因为爱的只有你，我已换了自己，我意识到好不容易，好不容易，好不容易爱到你。」',
    coverImg: '/albums/15.jpg',
    tracks: getTracks('15'),
    slides: [
      {
        type: 'cover-art',
        src: '/albums/15.jpg',
        aspect: '1/1',
        caption: '《15》2011 黑白厂房吉他官方原版专辑封面',
        badge: '006 · 15 (2011)',
      },
      {
        type: 'copy',
        kicker: '[01 · 回归吉他]',
        lead: '不插电的温柔之外，还有滚烫的蓝调灵魂。',
        paragraphs: [
          '黑白封面上，他站在阳光倾泻的旧厂房窗前，身旁是 Marshall 音箱、架子鼓与电钢琴，一把吉他串起了全碟的筋骨。',
          '《张永成》跨界融合咏春武学与蓝调吉他，《自以为》与徐佳莹斗嘴默契十足，《好不容易》更成为无数婚礼与告白的挚爱之歌。',
        ],
      },
      { type: 'tracklist' },
      {
        type: 'cover-art',
        src: '/albums/single-because.jpg',
        aspect: '1/1',
        caption: '《因为你》官方单曲封面（Moog 合成器与木吉他）',
        badge: 'SINGLE · 因为你',
      },
      {
        type: 'cover-art',
        src: '/albums/live-15.jpg',
        aspect: '1/1',
        caption: '《15 Live in Hong Kong 2011》红馆演唱会实录',
        badge: 'HONG KONG LIVE · 2011',
      },
      {
        type: 'lyric-frame',
        lyric: '我在这里 带着你 很值得 一直我会爱着你\n心服的 心不舍 一切都不可思议\n因为爱的只有你 我已换了自己 我意识到\n好不容易 好不容易 好不容易 爱到你',
        song: '《好不容易》 · 15 (2011)',
        aspect: '4/3',
      },
    ],
    nextSlug: 'back-to-wonderland',
  },
  {
    index: '007',
    slug: 'back-to-wonderland',
    title: '回到未来',
    enTitle: 'BACK TO WONDERLAND',
    year: '2012',
    releaseDate: '2012.12.12',
    label: '华纳唱片 Warner Music',
    genreLine: 'RETRO SOUL · FUNK · 跨越时空的复古音乐剧场',
    honors: ['第 24 届金曲奖最佳国语男歌手入围', '《千纸鹤》获中华音乐人交流协会年度十大单曲'],
    accent: '#59c7bf',
    shortDesc: '用旧时光的模拟温热写给未来——《千纸鹤》《BB88》《爱立刻》《关于爱的定义》',
    headline: '向过往黄金年代借一点光，照见未来的路',
    summary:
      '《回到未来 Back to Wonderland》呼应五年前的《未来》，也是方大同在华纳时期的最后一张全创作录音室大碟。既有俏皮复古的《BB88》、轻快如风的《爱立刻》，也有诗意入骨的《千纸鹤》与温暖沉静的《关于爱的定义》。',
    featuredSong: '麦恩莉',
    lyricQuote: '「千纸鹤，故事还温热，随性的我们唱起歌，我走过牧笛声轻吹着，那爱情走到这，微笑不争了。」',
    coverImg: '/albums/back-to-wonderland.jpg',
    tracks: getTracks('back-to-wonderland'),
    slides: [
      {
        type: 'cover-art',
        src: '/albums/back-to-wonderland.jpg',
        aspect: '1000/928',
        caption: '《回到未来 Back to Wonderland》2012 九宫格官方原版封面',
        badge: '007 · BACK TO WONDERLAND (2012)',
        interactiveGrid: '3x3',
      },
      {
        type: 'copy',
        kicker: '[01 · 时光折纸]',
        lead: '既有 Funk 的幽默，也有宋词般的婉约。',
        paragraphs: [
          '方文山作词的《千纸鹤》把中国风写进了醇厚的 R&B 骨架之中，淡雅克制而不落俗套；《关于爱的定义》则娓娓道来他历经成长后的爱情观。',
        ],
      },
      { type: 'tracklist' },
      {
        type: 'cover-art',
        src: '/albums/single-bb88.jpg',
        aspect: '1/1',
        caption: '《BB88》复古趣味单曲官方封面',
        badge: 'SINGLE · BB88',
      },
      {
        type: 'cover-art',
        src: '/albums/collection.jpg',
        aspect: '1/1',
        caption: '《The Soulboy Collection》华纳时期精选回顾',
        badge: 'COLLECTION · 2013',
      },
      {
        type: 'lyric-frame',
        lyric: '要等多久 痴心像个小孩多久\n每天都在期待\n有时候 转一个弯的幸福\n才是最真的幸福',
        song: '《关于爱的定义》 · BACK TO WONDERLAND (2012)',
        aspect: '4/3',
      },
    ],
    nextSlug: 'dangerous-world',
  },
  {
    index: '008',
    slug: 'dangerous-world',
    title: '危险世界',
    enTitle: 'DANGEROUS WORLD',
    year: '2014',
    releaseDate: '2014.04.11',
    label: '金牌大风 Gold Typhoon',
    genreLine: 'CINEMATIC SOUL · HIP-HOP · 三百音轨的听觉科幻电影',
    honors: ['第 26 届金曲奖最佳国语男歌手入围', '《危险世界》获最佳单曲制作人入围'],
    accent: '#5ea8b8',
    shortDesc: '「我们是对方特别的人」——三百五十四条音轨织就的天马行空',
    headline: '三百条音轨的科幻史诗，与一首《特别的人》',
    summary:
      '加盟新东家后的《危险世界》，是方大同最具电影视野和实验野心的概念巨制。同名曲《危险世界》叠录高达 354 条音轨气势恢宏，既有《小方》对童年的幽默自述，更有传唱大江南北、令无数人动容落泪的《特别的人》。',
    featuredSong: '特别的人',
    lyricQuote: '「我们是对方特别的人，奋不顾身，难舍难分，不是一般人的认真。」',
    coverImg: '/albums/dangerous-world.jpg',
    tracks: getTracks('dangerous-world'),
    slides: [
      {
        type: 'cover-art',
        src: '/albums/dangerous-world.jpg',
        aspect: '1/1',
        caption: '《危险世界 Dangerous World》2014 官方原版封面',
        badge: '008 · DANGEROUS WORLD (2014)',
      },
      {
        type: 'copy',
        kicker: '[01 · 电影级制作]',
        lead: '戴上防毒面具，在喧嚣世界守护内心净土。',
        paragraphs: [
          '全碟打破流派边界，将 Hip-Hop、电子合成器、交响弦乐与经典 R&B 熔于一炉，打造出如科幻电影配乐般层次丰沛的声场。',
          '而在宏大架构深处，一首极简深情的《特别的人》用最朴素的钢琴与弦乐，唱出了成年人世界里最珍贵的相遇。',
        ],
      },
      { type: 'tracklist' },
      {
        type: 'cover-art',
        src: '/albums/itunes-session.jpg',
        aspect: '1/1',
        caption: '《iTunes Session》2014 录音室现场精选 EP',
        badge: 'ITUNES SESSION · 2014',
      },
      {
        type: 'tape-deck',
        aspect: '4/3',
        caption: '354 条音轨母带动态示波器与磁带回放',
      },
      {
        type: 'lyric-frame',
        lyric: '爱一个人或许要慷慨\n若只想要被爱 最后没有了对白\n我们是对方特别的人',
        song: '《特别的人》 · DANGEROUS WORLD (2014)',
        aspect: '4/3',
      },
    ],
    nextSlug: 'jtw',
  },
  {
    index: '009',
    slug: 'jtw',
    title: 'JTW 西游记',
    enTitle: 'JOURNEY TO THE WEST',
    year: '2016',
    releaseDate: '2016.09.28',
    label: '赋音乐 FU MUSIC',
    genreLine: 'DOUBLE ALBUM · 黑碟摩登 × 金碟经典 · 金曲歌王封神之作',
    honors: ['第 28 届金曲奖最佳国语男歌手（歌王）', '入围年度专辑 / 最佳国语专辑 / 最佳专辑制作人'],
    accent: '#e0c66c',
    shortDesc: '创立「赋音乐」首张双碟二十一曲巨作——黑金并济，加冕金曲歌王',
    headline: '十一年音乐西行，黑金双碟加冕金曲歌王',
    summary:
      '2016 年，方大同创立独立音乐厂牌「赋音乐 FU MUSIC」，倾尽十一年积淀推出双碟 21 首鸿篇巨制《JTW 西游记》。黑碟前卫实验（《悟空》《Flow》《很不低调》），金碟回归经典温暖（《无所谓》《味道》《听》），最终在 2017 年第 28 届台湾金曲奖一举摘下最佳国语男歌手桂冠。',
    featuredSong: '放不过自己',
    lyricQuote: '「我们遇见，也不管你说什么语言，没有局限，歌声漫延，我用音乐来谈天。」',
    coverImg: '/albums/jtw.jpg',
    tracks: getTracks('jtw'),
    slides: [
      {
        type: 'cover-art',
        src: '/albums/jtw.jpg',
        aspect: '1/1',
        caption: '《JTW 西游记》2016 黑金阴阳双碟官方原版封面',
        badge: '009 · JTW 西游记 (2016) · 金曲歌王',
      },
      {
        type: 'copy',
        kicker: '[01 · 黑金双碟]',
        lead: '把东方底蕴与西方灵魂织成一整座宇宙。',
        paragraphs: [
          '黑碟汇集王力宏、Zion.T、Crush 等亚洲顶尖音乐人，《悟空》的电子禅意与《Flow》的畅快律动令人拍案叫绝。',
          '金碟则与张靓颖对唱《无所谓》，用《听》《放不过自己》回归纯粹深情。六度入围后，这座金曲歌王奖杯实至名归。',
        ],
      },
      { type: 'tracklist' },
      {
        type: 'cover-art',
        src: '/albums/single-wukong.jpg',
        aspect: '1/1',
        caption: '《悟空》先行主打单曲官方封面',
        badge: 'BLACK DISC · 悟空',
      },
      {
        type: 'cover-art',
        src: '/albums/single-flow.jpg',
        aspect: '1/1',
        caption: '《Flow (feat. 王力宏)》单曲官方封面',
        badge: 'COLLAB · FLOW',
      },
      {
        type: 'lyric-frame',
        lyric: '我们遇见 也不管你说什么语言\n没有局限 歌声漫延\n我用音乐来谈天 你再多听一遍',
        song: '《听》 · JTW 西游记 (2016)',
        aspect: '4/3',
      },
    ],
    nextSlug: 'the-dreamer',
  },
  {
    index: '010',
    slug: 'the-dreamer',
    title: '梦想家',
    enTitle: 'THE DREAMER',
    year: '2024',
    releaseDate: '2024.10.18',
    label: '赋音乐 FU MUSIC',
    genreLine: 'FINAL STUDIO ALBUM · 病榻之上以生命刻录的最后情书',
    honors: ['2024 年度华语乐坛最动人回归之作', '《才二十三》听哭无数华语乐迷'],
    accent: '#a9cc68',
    shortDesc: '「时间等不了人，岁月眨眼就过了」——病中录制的终章，温柔而坦然的告别',
    headline: '在生命最艰难的岁月里，依然做一名梦想家',
    summary:
      '阔别八年，2024 年 10 月方大同带着第十张个人录音室专辑《梦想家 The Dreamer》归来。他在病榻之上分阶段录完这十首歌，声音虽因病痛略显沙哑，却盛满了前所未有的澄澈、幽默与生命重量。《才二十三》《回留》《江湖中人》成为他留给世界最温柔的绝响。',
    featuredSong: '才二十三',
    lyricQuote: '「岁月眨眼就过了，瞬间就那样默默的，上一次看才二十三，现在的日子没有那么简单。」',
    coverImg: '/albums/the-dreamer.jpg',
    tracks: getTracks('the-dreamer'),
    slides: [
      {
        type: 'cover-art',
        src: '/albums/the-dreamer.jpg',
        aspect: '1/1',
        caption: '《梦想家 The Dreamer》2024 官方原版专辑封面',
        badge: '010 · THE DREAMER (2024)',
      },
      {
        type: 'copy',
        kicker: '[01 · 病中绝唱]',
        lead: '即便声音不再完美，灵魂比任何时候都明亮。',
        paragraphs: [
          '他称这是一张「病中专项」专辑——在身体极度虚弱的日子里，音乐依然是他对抗痛苦的唯一光亮。',
          '整张唱片没有丝毫怨天尤人，反而用《我不是农人》自嘲、用《才二十三》感慨光阴流转、用《回留》轻轻拥抱所爱之人。',
        ],
      },
      { type: 'tracklist' },
      {
        type: 'cover-art',
        src: '/albums/single-23.jpg',
        aspect: '1/1',
        caption: '《才二十三》先行单曲官方手绘日晷封面',
        badge: 'SINGLE · 才二十三',
      },
      {
        type: 'cover-art',
        src: '/albums/single-notafarmer.jpg',
        aspect: '1/1',
        caption: '《我不是农人 Not A Farmer》单曲官方封面',
        badge: 'SINGLE · 我不是农人',
      },
      {
        type: 'copy',
        kicker: '[02 · 永不落幕]',
        lead: '2025 年 2 月 21 日，他去了另一个星球继续写歌。',
        paragraphs: [
          '「以积极的态度面对顽疾 5 年，方大同于 2025 年 2 月 21 日早晨，平静而安详地离开了这个世界，前往生命旅程的另外一个领域。」',
          '但只要按下播放键，磁带继续转动，他便永远年轻，永远在春风里、橙月下与我们重逢。',
        ],
        low: true,
      },
      {
        type: 'lyric-frame',
        lyric: '岁月 眨眼就过了\n瞬间 就那样默默的\n上一次看 才二十三\n现在的日子没有那么简单',
        song: '《才二十三》 · THE DREAMER (2024)',
        aspect: '4/3',
      },
    ],
    nextSlug: 'soulboy',
  },
];

export function getAlbumBySlug(slug: string): AlbumData | undefined {
  return ALBUMS.find((a) => a.slug === slug);
}

const FEATURED_TRACK_ALIASES: Record<string, string[]> = {
  'soulboy': ['春風吹', '春风吹'],
  'this-love': ['四人遊', '四人游'],
  'wonderland': ['love song'],
  'orange-moon': ['黑白'],
  'timeless': ['紅豆', '红豆'],
  '15': ['因為你', '因为你'],
  'back-to-wonderland': ['麥恩莉', '麦恩莉'],
  'dangerous-world': ['特別的人', '特别的人'],
  'jtw': ['放不過自己', '放不过自己'],
  'the-dreamer': ['才二十三'],
};

/**
 * Single source of truth resolving each album's user-chosen flagship track.
 */
export function getFeaturedTrack(album: AlbumData): AlbumTrack | undefined {
  const keys = FEATURED_TRACK_ALIASES[album.slug] ?? [album.featuredSong];
  const hit = album.tracks.find((t) =>
    keys.some((k) => t.name.toLowerCase().includes(k.toLowerCase()))
  );
  return hit ?? album.tracks.find((t) => Boolean(t.previewUrl)) ?? album.tracks[0];
}
