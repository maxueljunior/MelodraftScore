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
    lead: 'Notavia は無料のオープンソースです。登録も有料プランもありません。',
    facts: {
      price: '価格',
      priceValue: '無料',
      signUp: '登録',
      signUpValue: '不要',
      license: 'ライセンス',
      builtFrom: '元のソフト',
    },
    free: {
      heading: '無料',
      body: ['Notavia は無料です。登録もアカウントも有料プランもありません。アプリを開けば、すぐに書き始められます。'],
    },
    origin: {
      heading: '何から作られているか',
      body: [
        'Notavia は、GPL-3.0 でライセンスされている無料のオープンソース楽譜作成ソフト、MuseScore Studio 4.7.6 のソースコードから作られています。このプロジェクトの変更によって、そのプログラムが WebAssembly でブラウザのタブの中で動きます。',
        'Notavia も GPL-3.0 で提供されます。このライセンスの条件のもとで、使用、研究、共有、変更ができます。保証はありません。',
      ],
    },
    source: {
      heading: '完全なソースコード',
      intro: 'アプリが実行するプログラムをビルドするのに必要なものは、すべてアプリ自身のソースコードのページにあり、アプリと同じサーバーから配布されています。',
      items: [
        'このプロジェクトの変更を適用済みの MuseScore Studio 4.7.6 のコードと、ビルド用スクリプト',
        'このプロジェクトの変更だけをまとめたパッチ',
        'プログラムの土台となるフレームワーク、Qt のソース',
        'THIRD-PARTY-NOTICES.txt：プログラムに含まれるすべてのライブラリ、フォント、音源とそのライセンス',
      ],
      link: '完全なソースコードを入手',
    },
    independent: {
      heading: '独立したプロジェクト',
      body: ['Notavia は独立したプロジェクトで、Muse Group とは提携しておらず、Muse Group の承認も受けていません。'],
    },
    names: {
      heading: '名称',
      body: [
        'Notavia はこのプロジェクトの名前です。MuseScore は MuseScore Limited の商標です。ここではその名前を、Notavia が何から作られているかを伝えるためだけに文中で使っており、MuseScore のロゴは使っていません。',
      ],
    },
    license: 'GNU General Public License v3.0 を読む（英語）',
  },
  privacy: {
    title: 'プライバシー | Notavia',
    description: 'Notavia のウェブサイトにおけるプライバシーの扱い。',
    heading: 'プライバシー',
    body: ['このサイトは Cookie を保存せず、アクセス解析も読み込みません。'],
  },
  footer: {
    free: 'Notavia は無料のオープンソースです。登録も有料プランもありません。',
    origin:
      'Notavia は MuseScore Studio 4.7.6 のソースコードから作られています。そのライセンスは GPL-3.0 で、Notavia も GPL-3.0 で提供されます。',
    affiliation: 'Notavia は独立したプロジェクトで、Muse Group とは提携しておらず、Muse Group の承認も受けていません。',
    trademark: 'MuseScore は MuseScore Limited の商標です。ここでは Notavia が何から作られているかを伝えるためだけに名前を挙げています。',
    source: '完全なソースコード',
    license: 'GNU General Public License v3.0（英語）',
  },
} satisfies Dict;
