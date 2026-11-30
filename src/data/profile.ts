export interface ProfileHonor {
  label: string;
  cert?: {
    id: string;
    title: string;
    subtitle: string;
    org: string;
    year: string;
    accent: string;
  };
}

export const KHALIL_PROFILE = {
  name: '方大同',
  enName: 'KHALIL FONG',
  lifespan: '1983.07.14 — 2025.02.21',
  portraitImg: '/albums/single-because.jpg',
  introLines: [
    ['生于夏威夷，长于上海与广州，', '成名于香港的独立灵魂乐诗人。'],
    ['二十载音乐长河，十张经典大碟，', '以黑框眼镜后的温柔与克制，'],
    ['为华语流行乐坛种下一颗', '永不熄灭的 Neo-Soul 火种。'],
    ['时间等不了人，', '但歌声会永远回留。'],
  ],
  tags: [
    'SOUL / R&B 唱作人',
    '多乐器演奏家（吉他/钢琴/鼓）',
    '赋音乐 FU MUSIC 创始人',
    '童书作家《艾美梦游》',
    '独立音乐制作人',
    '和平与纯粹素食主义者',
  ],
  honors: [
    {
      label: '第 28 届台湾金曲奖 最佳国语男歌手',
      cert: {
        id: 'gma-king',
        title: '最佳国语男歌手',
        subtitle: '《JTW 西游记》',
        org: '第28届金曲奖',
        year: '2017',
        accent: '#e0c66c',
      },
    },
    {
      label: '第 32 届台湾金曲奖 最佳单曲制作人',
      cert: {
        id: 'gma-producer',
        title: '最佳单曲制作人',
        subtitle: '《面面》 · 宅这',
        org: '第32届金曲奖',
        year: '2021',
        accent: '#f28a2e',
      },
    },
    {
      label: '六度入围金曲奖 最佳国语男歌手',
      cert: {
        id: 'gma-6x',
        title: '六度入围歌王',
        subtitle: '未来 · 橙月 · 回到未来 · 危险世界 · JTW',
        org: '金曲奖纪录',
        year: '2008–2017',
        accent: '#e63935',
      },
    },
    {
      label: '叱咤乐坛流行榜 男歌手金奖（最年轻纪录）',
      cert: {
        id: 'crhk-gold',
        title: '叱咤乐坛男歌手金奖',
        subtitle: '同时囊括唱作人金奖与作曲人大奖',
        org: '商业电台 903',
        year: '2008',
        accent: '#59c7bf',
      },
    },
    {
      label: '华语音乐传媒大奖 最佳国语男歌手',
      cert: {
        id: 'cmma-king',
        title: '最佳国语男歌手',
        subtitle: '《15》蓝调灵魂乐代表作',
        org: '华语音乐传媒大奖',
        year: '2012',
        accent: '#a8c2d4',
      },
    },
    {
      label: '中华音乐人交流协会 年度十大专辑与单曲',
      cert: {
        id: 'tma-top10',
        title: '年度十大专辑单曲',
        subtitle: '《橙月》《千纸鹤》《特别的人》',
        org: '中华音乐人交流协会',
        year: '2009–2017',
        accent: '#a9cc68',
      },
    },
    {
      label: '《梦想家 The Dreamer》生命终章典藏',
      cert: {
        id: 'dreamer-2024',
        title: '梦想家 THE DREAMER',
        subtitle: '以病中岁月写给世界的最后情书',
        org: '赋音乐 FU MUSIC',
        year: '2024',
        accent: '#dfd4b4',
      },
    },
  ] as ProfileHonor[],
  timeline: [
    { era: '赋音乐 FU MUSIC', period: '2016–2025' },
    { era: '金牌大风 · 危险世界', period: '2013–2015' },
    { era: '华纳唱片 · 黄金七专', period: '2005–2013' },
    { era: '夏威夷 / 上海 / 广州启蒙', period: '1983–2004' },
  ],
  tributes: [
    { label: '重温《Soulboy》首专', route: '/album/soulboy' },
    { label: '重温《橙月》巅峰', route: '/album/orange-moon' },
    { label: '重温《JTW 西游记》', route: '/album/jtw' },
    { label: '重温终章《梦想家》', route: '/album/the-dreamer' },
  ],
  backStills: [
    { src: '/albums/orange-moon.jpg', alt: '橙月' },
    { src: '/albums/15.jpg', alt: '15' },
    { src: '/albums/the-dreamer.jpg', alt: '梦想家' },
  ],
  sticker: '灵魂乐永不褪色 · FOREVER SOULBOY',
  credits:
    '赋音乐 FU MUSIC 纪念典藏 · 本站为非商业性质中文音乐艺术档案 · 致敬方大同 Khalil Fong (1983.07.14 – 2025.02.21) 留给华语乐坛的十张录音室传奇专辑与无数温柔夜晚 · 愿你在另一个星球继续自由弹琴写歌',
  barcodeDigits: '1983 0714 2025 0221',
};
