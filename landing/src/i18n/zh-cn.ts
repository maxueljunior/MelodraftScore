import en, { type Dict } from './en';

// Provisional copy (task L3). Translation reviewed in L8.
export default {
  langName: '简体中文',
  // Keys added in L5 fall back to English until L8 translates them.
  nav: {
    ...en.nav,
    label: '主菜单',
    home: '首页',
    openSource: '开源',
    privacy: '隐私',
    languages: '语言',
  },
  cta: {
    ...en.cta,
    open: '打开 Notavia',
    note: '免费 · 无需注册',
  },
  home: {
    ...en.home,
    title: 'Notavia：在浏览器中使用的免费乐谱编辑器',
    description: '在浏览器中使用桌面版乐谱编辑器，输入和编辑乐谱。免费开源，无需注册，无需安装。',
    heading: '桌面版乐谱编辑器，在你的浏览器中运行。',
    lead: '免费，无需注册，无需安装。',
  },
  openSource: {
    title: '开源与许可证 | Notavia',
    description: 'Notavia 免费开源，采用 GPL-3.0 许可证，基于 MuseScore Studio 4.7.6 的源代码构建。在哪里获取完整源代码。',
    heading: '开源与许可证',
    lead: 'Notavia 免费开源。无需注册，也没有付费方案。',
    facts: {
      price: '价格',
      priceValue: '免费',
      signUp: '注册',
      signUpValue: '无需',
      license: '许可证',
      builtFrom: '源自',
    },
    free: {
      heading: '免费',
      body: ['Notavia 不收任何费用。无需注册，没有账户，也没有付费方案：打开应用就能开始写谱。'],
    },
    origin: {
      heading: '它从哪里来',
      body: [
        'Notavia 基于 MuseScore Studio 4.7.6 的源代码构建。MuseScore Studio 是自由开源的打谱软件，采用 GPL-3.0 许可证。本项目的修改让这个程序通过 WebAssembly 在浏览器标签页中运行。',
        'Notavia 同样采用 GPL-3.0 许可证。你可以在该许可证的条款下使用、研究、分享和修改它。它不提供任何担保。',
      ],
    },
    source: {
      heading: '完整源代码',
      intro: '构建本应用所运行的程序所需的一切，都在应用自己的源代码页面上，由与应用相同的服务器提供：',
      items: [
        '已应用本项目修改的 MuseScore Studio 4.7.6 代码，以及构建脚本；',
        '只包含本项目修改的补丁；',
        'Qt 的源代码，即构建该程序所用的框架；',
        'THIRD-PARTY-NOTICES.txt：程序中的每个库、字体和音色，以及各自的许可证。',
      ],
      link: '获取完整源代码',
    },
    independent: {
      heading: '独立项目',
      body: ['Notavia 是一个独立项目，与 Muse Group 没有关联，也未获得 Muse Group 的认可。'],
    },
    names: {
      heading: '名称',
      body: [
        'Notavia 是本项目的名称。MuseScore 是 MuseScore Limited 的商标。这里只在文字中使用这个名称，用来说明 Notavia 的来源，不使用任何 MuseScore 标志。',
      ],
    },
    license: '阅读 GNU General Public License v3.0（英文）',
  },
  privacy: {
    title: '隐私 | Notavia',
    description: 'Notavia 网站会记录你的哪些信息：除非你接受 Google Analytics 的 Cookie，否则什么都不记录。以及如何更改你的选择。',
    heading: '隐私',
    lead: {
      analytics: '没有你的同意，就没有统计分析。',
      none: '没有 Cookie，也没有统计分析。',
    },
    facts: {
      cookies: 'Cookie',
      cookiesAnalytics: '仅在你同意后',
      cookiesNone: '无',
      analytics: '统计分析',
      analyticsValue: '需你同意',
      analyticsNone: '无',
      signUp: '注册',
      signUpValue: '无需',
      ads: '广告',
      adsValue: '无',
    },
    choice: {
      heading: '你的选择',
      body: [
        '第一次访问时，横幅会询问 Google Analytics 能否设置 Cookie。“接受”和“拒绝”一样大；在任何国家，你回答之前都不会从 Google 加载任何内容。',
        '你的回答保存在浏览器的本地存储中，而不是 Cookie 里，也不会发送到任何地方。可以在这里或通过每页底部的“Cookie 设置”更改。接受之后再拒绝，会删除本网站上的 Google Analytics Cookie。',
      ],
      status: '你在此浏览器中的选择：',
      granted: '已接受',
      denied: '已拒绝',
      none: '尚未选择',
      change: '更改你的选择',
    },
    analytics: {
      heading: '如果你接受',
      body: [
        '本网站会加载 Google 的服务 Google Analytics 4。它记录你在这里打开的页面及时间、你从哪个网站过来、你的语言、设备和浏览器的类型，以及 Google 根据你的 IP 地址推算出的大致位置（国家和城市）。Google Analytics 不会记录或存储 IP 地址。',
        '广告功能已关闭：Google 信号和广告个性化均已停用，也不授予任何广告方面的同意。这些数字只显示有多少人访问、读了哪些页面。',
      ],
      cookies: '它在本网站设置的 Cookie：',
      gaCookie: '区分来自同一浏览器的访问。2 年后过期。',
      sessionCookie: '保存本次访问的状态。2 年后过期。',
      google: 'Google 如何使用来自使用其服务的网站的信息',
    },
    declined: {
      heading: '如果你拒绝',
      body: [
        '不会从 Google 加载任何内容，也不会设置 Cookie。网站照常使用。',
      ],
    },
    none: {
      heading: '没有 Cookie',
      body: [
        '本网站不设置 Cookie，也不加载任何分析工具。',
      ],
    },
    rest: {
      heading: '别无其他',
      body: [
        '本网站没有注册、没有表单，也没有广告。字体和图片都由本网站自己提供，而不是来自其他公司。',
        '本页说明的是这个网站。它打开的应用在你自己的电脑上处理你的乐谱：乐谱从电脑打开，也保存回电脑。',
      ],
    },
  },
  consent: {
    label: 'Cookie',
    heading: '统计这次访问吗？',
    body: '如果你接受，Google Analytics 会设置 Cookie 来统计访问次数和被阅读的页面。如果你拒绝，就不会从 Google 加载任何内容。',
    accept: '接受',
    decline: '拒绝',
    more: '隐私',
    settings: 'Cookie 设置',
  },
  footer: {
    free: 'Notavia 免费开源。无需注册，也没有付费方案。',
    origin:
      'Notavia 基于 MuseScore Studio 4.7.6 的源代码构建，该源代码采用 GPL-3.0 许可证。Notavia 同样采用 GPL-3.0 许可证。',
    affiliation: 'Notavia 是一个独立项目，与 Muse Group 没有关联，也未获得 Muse Group 的认可。',
    trademark: 'MuseScore 是 MuseScore Limited 的商标，这里提到它只是为了说明 Notavia 的来源。',
    source: '完整源代码',
    license: 'GNU General Public License v3.0（英文）',
  },
} satisfies Dict;
