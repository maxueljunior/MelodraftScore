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
    body: [
      'Notavia 免费开源。无需注册，也没有付费方案。',
      '完整源代码（代码、补丁、Qt 源代码和 THIRD-PARTY-NOTICES.txt）位于应用的源代码页面。',
    ],
  },
  privacy: {
    title: '隐私 | Notavia',
    description: 'Notavia 网站如何对待你的隐私。',
    heading: '隐私',
    body: ['本网站不设置 Cookie，也不加载任何分析工具。'],
  },
  footer: {
    origin:
      'Notavia 基于 MuseScore Studio 4.7.6 的源代码构建，该源代码采用 GPL-3.0 许可证。Notavia 同样采用 GPL-3.0 许可证。',
    affiliation: 'Notavia 是一个独立项目，与 Muse Group 没有关联，也未获得 Muse Group 的认可。',
    source: '完整源代码',
    license: 'GNU General Public License v3.0（英文）',
  },
} satisfies Dict;
