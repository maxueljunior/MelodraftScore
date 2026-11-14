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
    description: 'Notavia 网站如何对待你的隐私。',
    heading: '隐私',
    body: ['本网站不设置 Cookie，也不加载任何分析工具。'],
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
