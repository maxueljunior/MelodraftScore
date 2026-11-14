import en, { type Dict } from './en';

// Provisional copy (task L3). Translation reviewed in L8.
export default {
  langName: '日本語',
  // Keys added in L5 fall back to English until L8 translates them.
  nav: {
    ...en.nav,
    label: 'メイン',
    home: 'ホーム',
    openSource: 'オープンソース',
    privacy: 'プライバシー',
    languages: '言語',
  },
  cta: {
    ...en.cta,
    open: 'Notavia を開く',
    note: '無料・登録不要',
  },
  home: {
    ...en.home,
    title: 'Notavia：ブラウザで使える無料の楽譜作成ソフト',
    description:
      'デスクトップ版の楽譜作成ソフトを、そのままブラウザで。楽譜の入力と編集ができます。無料のオープンソースで、登録もインストールも不要です。',
    heading: 'デスクトップの楽譜作成ソフトを、ブラウザで。',
    lead: '無料。登録もインストールも不要。',
  },
  openSource: {
    title: 'オープンソースとライセンス | Notavia',
    description:
      'Notavia は GPL-3.0 の無料オープンソースで、MuseScore Studio 4.7.6 のソースコードから作られています。完全なソースコードの入手先。',
    heading: 'オープンソースとライセンス',
    body: [
      'Notavia は無料のオープンソースです。登録も有料プランもありません。',
      '完全なソースコード（コード、パッチ、Qt のソース、THIRD-PARTY-NOTICES.txt）は、アプリのソースコードのページにあります。',
    ],
  },
  privacy: {
    title: 'プライバシー | Notavia',
    description: 'Notavia のウェブサイトにおけるプライバシーの扱い。',
    heading: 'プライバシー',
    body: ['このサイトは Cookie を保存せず、アクセス解析も読み込みません。'],
  },
  footer: {
    origin:
      'Notavia は MuseScore Studio 4.7.6 のソースコードから作られています。そのライセンスは GPL-3.0 で、Notavia も GPL-3.0 で提供されます。',
    affiliation: 'Notavia は独立したプロジェクトで、Muse Group とは提携しておらず、Muse Group の承認も受けていません。',
    source: '完全なソースコード',
    license: 'GNU General Public License v3.0（英語）',
  },
} satisfies Dict;
