import type { Dict } from './en';

// Every key translated (task L8): no fallback to English, so `astro check` fails if one is missing.
// A Latin word (or a number) and the particle after it are joined by a no-break space, and a word joiner (U+2060) sits
// between the closing paren and the は after it (task L36), so no line starts with a particle ("Notavia / も").
export default {
  langName: '日本語',
  langShort: '日本語',
  nav: {
    label: 'メイン',
    home: 'ホーム',
    whatItDoes: 'できること',
    openSource: 'オープンソース',
    privacy: 'プライバシー',
    languages: '言語',
    skip: '「できること」へ移動',
    menu: 'メニュー',
  },
  cta: {
    open: 'Notavia を開く',
    note: '無料・登録不要',
    stickerVerb: '開く',
    stickerName: 'Notavia',
    stickerNote: '無料・登録不要',
  },
  home: {
    title: 'Notavia：ブラウザで使える無料の楽譜作成ソフト',
    description:
      'ブラウザで楽譜の入力と編集ができます。パソコンでも、タブレットでも、スマホでも。無料のオープンソースで、登録もインストールも不要です。',
    heading: '本格的な楽譜作成ソフトを、ブラウザのタブで。',
    lead: '無料。登録もインストールも不要。',
    edition: '無料版',
    origin:
      'MuseScore Studio 4.7.6 のソースコードから GPL-3.0 で作られた、独立したプロジェクトです。Muse Group とは提携しておらず、承認も受けていません。',
    compat: {
      yes: 'パソコン、タブレット、スマホ対応。',
      phone: 'スマホは iPhone で確認済みです。',
      note: 'インストール不要。初回は約 5 MB、初めての再生で音源の約 11 MB をダウンロードします。その後はブラウザのキャッシュから開きます。',
    },
    pull: 'アプリをジャケットから引き出す',
    catalog: {
      number: 'カタログ番号',
      edition: '版',
      editionValue: '無料',
      signUp: '登録',
      signUpValue: '不要',
      license: 'ライセンス',
    },
    recordAlt:
      'パソコン、タブレット、スマホの大きさの 3 つのウィンドウで「歓喜の歌」を開いた Notavia。どれにも同じ楽譜が表示され、パソコンの画面ではメニュー、音符のツールバー、パレットが楽譜を囲んでいます。',
    videoLabel:
      'パソコン、タブレット、スマホの大きさのウィンドウで「歓喜の歌」を再生する Notavia。3 つの画面で再生カーソルがそろって最初の 4 小節を進みます。',
    ogImageAlt:
      'Notavia のジャケット：名前と楽譜を刷ったコバルトブルーのレコードジャケットから本物のアプリが出てきて、オレンジ色の「Notavia を開く」ステッカーが貼ってあります。',
    play: 'クリップを再生',
    pause: 'クリップを一時停止',
    soundOn: '音を出す',
    soundOff: '音を消す',
    sides: {
      heading: 'できること',
      intro: 'デスクトップ版の浄書、メニュー、ショートカットを、パソコン、タブレット、スマホのために作った画面で。',
      a: {
        side: 'A面',
        title: '書く',
        tracks: [
          {
            title: '音符入力のすべて',
            detail: '音符、連符、強弱記号、アーティキュレーションを、キーボード、パレット、プロパティパネルから。',
          },
          {
            title: '音楽に言葉を',
            detail: '歌詞、コードネーム、テキスト、そして楽譜の途中での調・拍子・テンポの変更。',
          },
          {
            title: '新しい楽譜を、白紙からもテンプレートからも',
            detail: '新規スコアのウィザードと、デスクトップ版と同じ 8 つのカテゴリーに分かれた 41 のテンプレート。',
          },
          {
            title: 'パート譜',
            detail: 'パート譜を作り、それぞれを編集し、すべてを同じファイルにまとめておけます。',
          },
          {
            title: 'すべてのパネル',
            detail: 'パレット、プロパティ、タイムライン、ピアノキーボード、ナビゲーター、履歴、選択フィルター、マスターパレット、ワークスペース。',
          },
          {
            title: 'MIDI キーボード',
            detail: 'パソコンにつないだキーボードを弾いて音符を入力できます。ページに MIDI を使わせない Safari では使えません。',
          },
          {
            title: '指でも、ペンでも',
            detail: 'タブレットとスマホでは、大きめのボタン、音符を書くためのタッチキー、長押しで右クリックメニュー、そしてマウスと同じように使えるペン。',
          },
          {
            title: 'プラグイン',
            detail: 'デスクトップ版に付属する 7 つのプラグインと、自分でインストールするプラグイン。',
          },
        ],
      },
      b: {
        side: 'B面',
        title: '聴く、共有する',
        tracks: [
          {
            title: '再生',
            detail: '最初から、ある音符から、選択範囲から。ループ、メトロノーム、カウントイン、再生速度も。',
          },
          {
            title: 'ミキサー',
            detail: '楽器ごとの音量、パン、ミュート、ソロ、音色、そしてリバーブとレベルメーター。',
          },
          {
            title: 'ファイルはあなたの端末に',
            detail: '.mscz や MusicXML をはじめ、デスクトップ版で開けるファイルを開き、あなたの端末に保存します。何も送信されません。',
          },
          {
            title: '書き出し',
            detail: 'PDF、PNG、SVG、MIDI、MusicXML、MEI、MNX、点字、LRC。',
          },
          {
            title: 'オーディオとビデオ',
            detail: 'MP3、WAV、OGG、FLAC、AAC、そして楽譜が再生される様子の MP4 ビデオ。',
          },
          {
            title: '印刷',
            detail: 'ブラウザの印刷ダイアログから、デスクトップ版と同じページで。',
          },
          {
            title: '自動保存',
            detail: '5 分ごとにコピーがブラウザに残ります。保存する前にタブが閉じても、次の訪問でそのコピーから取り戻せます。',
          },
          {
            title: '7 つの言語',
            detail: '画面は、英語、ポルトガル語、スペイン語、フランス語、ドイツ語、日本語、中国語で表示できます。',
          },
        ],
      },
    },
    obi: ['NTV 4.7.6', '無料', '登録不要', 'インストール不要', 'パソコン・タブレット・スマホ', 'GPL-3.0'],
    faq: {
      side: 'C面',
      title: 'よくある質問',
      items: [
        {
          q: 'Notavia とは何ですか？',
          a: 'Notavia は、パソコン、タブレット、スマホのブラウザのタブで動く無料の楽譜作成ソフトです。MuseScore Studio 4.7.6 のソースコードから作られ、浄書もファイルもメニューもショートカットも同じで、画面は独自のものです。',
        },
        {
          q: 'Notavia は無料ですか？',
          a: 'はい。Notavia は GPL-3.0 のもとで公開された無料のオープンソースソフトです。登録もアカウントも有料プランもありません。',
        },
        {
          q: '何かインストールする必要がありますか？',
          a: 'いいえ。Notavia はブラウザで開きます。初回は約 5 MB、初めての再生で音源の約 11 MB をダウンロードします。その後はブラウザのキャッシュから開きます。',
        },
        {
          q: 'Chromebook やタブレット、スマホで使えますか？',
          a: 'はい。パソコン（Chromebook を含む）⁠とタブレット、スマホで使えます。大きめのボタン、音符を書くためのタッチキー、マウスと同じように使えるペンに対応しています。スマホは iPhone で確認しています。',
        },
        {
          q: 'MuseScore のファイルを開けますか？',
          a: 'はい。Notavia はデスクトップ版が開けるファイルを開けます。.mscz や MusicXML をはじめ、保存はあなたの端末に戻します。',
        },
        {
          q: 'どの形式で書き出せますか？',
          a: 'PDF、PNG、SVG、MIDI、MusicXML、MEI、MNX、点字、LRC。音声は MP3、WAV、OGG、FLAC、AAC。さらに、再生中の楽譜の MP4 動画も書き出せます。',
        },
        {
          q: '楽譜はどこに保存されますか？',
          a: 'あなた自身の端末です。楽譜は端末から開き、端末に保存し、何も送信されません。保存前にタブが閉じても、次に開いたときに、5 分ごとにブラウザに残るコピーから復元できます。',
        },
        {
          q: 'ブラウザ版にないものは何ですか？',
          a: 'Muse Sounds と Muse Sampler、VST プラグイン、Muse Hub、自分の SoundFont、そして MuseScore.com と Audio.com のアカウントと、そのクラウド保存と公開です。',
        },
        {
          q: 'Notavia は MuseScore ですか？',
          a: 'いいえ。Notavia は、GPL-3.0 でライセンスされた MuseScore Studio 4.7.6 のソースコードから作られた独立したプロジェクトです。Muse Group との提携や承認はありません。',
        },
      ],
    },
    notes: {
      heading: 'ライナーノーツ',
      body: [
        '何もインストールできないパソコンがあります。学校のパソコン、職場のパソコン、Chromebook、タブレット。Notavia はそのためのものです。ブラウザのタブで動く本格的な楽譜作成ソフトで、スマホでも使えます。',
        '見た目を似せただけのものではありません。Notavia は、GPL-3.0 でライセンスされている MuseScore Studio 4.7.6 のソースコードから作られており、Notavia も GPL-3.0 で提供されます。楽譜の浄書と音は、そのプログラム自身のエンジンによるもので、それを包む画面は Notavia のものです。完全なソースコードは、GitHub にあるプロジェクトのリポジトリで公開しています。',
        '無料のオープンソースです。登録も有料プランもありません。楽譜はあなたの端末から開き、端末に保存されます。',
        'Notavia は独立したプロジェクトで、Muse Group とは提携しておらず、Muse Group の承認も受けていません。',
      ],
      absent: 'ブラウザ版にないものは、Muse Sounds と Muse Sampler、VST プラグイン、Muse Hub、自分の SoundFont、そして MuseScore.com と Audio.com のアカウントと、そのクラウド保存と公開です。',
      source: '完全なソースコードを入手',
      more: 'オープンソースとライセンス',
      trademark: 'MuseScore は MuseScore Limited の商標です。ここでは Notavia が何から作られているかを伝えるためだけに、その名前を挙げています。',
    },
    close: {
      heading: 'インストール不要。支払いも不要。',
    },
  },
  openSource: {
    title: 'オープンソースとライセンス | Notavia',
    description:
      'Notavia は GPL-3.0 の無料オープンソースで、MuseScore Studio 4.7.6 のソースコードから作られています。完全なソースコードの入手先。',
    heading: 'オープンソースとライセンス',
    lead: 'Notavia は無料のオープンソースです。登録も有料プランもありません。',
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
      body: ['Notavia は無料です。登録もアカウントも有料プランもありません。アプリを開けば、すぐに書き始められます。'],
    },
    origin: {
      heading: '何から作られているか',
      body: [
        'Notavia は、GPL-3.0 でライセンスされている無料のオープンソース楽譜作成ソフト、MuseScore Studio 4.7.6 のソースコードから作られています。そのプログラムの浄書エンジンと音のエンジンが、このプロジェクトの作った画面の中で、WebAssembly を使ってブラウザのタブで動きます。',
        'Notavia も GPL-3.0 で提供されます。このライセンスの条件のもとで、使用、研究、共有、変更ができます。保証はありません。',
      ],
      absent: 'ブラウザ版にないものは、Muse Sounds と Muse Sampler、VST プラグイン、Muse Hub、自分の SoundFont、そして MuseScore.com と Audio.com のアカウントと、そのクラウド保存と公開です。',
    },
    source: {
      heading: '完全なソースコード',
      body: 'Notavia の完全なソースコードは、GPL-3.0 のもとで、GitHub にあるプロジェクトのリポジトリで公開しています。',
      link: '完全なソースコードを入手',
    },
    independent: {
      heading: '独立したプロジェクト',
      body: ['Notavia は独立したプロジェクトで、Muse Group とは提携しておらず、Muse Group の承認も受けていません。'],
    },
    names: {
      heading: '名称',
      body: [
        'Notavia はこのプロジェクトの名前です。MuseScore は MuseScore Limited の商標です。ここではその名前を、Notavia が何から作られているかを伝えるためだけに文中で使っており、MuseScore のロゴは使っていません。',
      ],
    },
    license: 'GNU General Public License v3.0 を読む（英語）',
  },
  privacy: {
    title: 'プライバシー | Notavia',
    description: 'Notavia のウェブサイトが記録すること：Google アナリティクスの Cookie に同意しない限り、何もありません。選択の変え方も説明します。',
    descriptionNone: 'Notavia のウェブサイトは Cookie を保存せず、アクセス解析も読み込みません。登録もフォームも広告もありません。',
    heading: 'プライバシー',
    lead: {
      analytics: '同意がなければ、アクセス解析はしません。',
      none: 'Cookie もアクセス解析もありません。',
    },
    facts: {
      cookies: 'Cookie',
      cookiesAnalytics: '同意した場合のみ',
      cookiesNone: 'なし',
      analytics: 'アクセス解析',
      analyticsValue: '同意制',
      analyticsNone: 'なし',
      signUp: '登録',
      signUpValue: '不要',
      ads: '広告',
      adsValue: 'なし',
    },
    choice: {
      heading: 'あなたの選択',
      body: [
        '初めて訪れたとき、Google アナリティクスが Cookie を保存してよいかをバナーで尋ねます。「同意する」と「拒否する」は同じ大きさで、どの国でも、答える前に Google から何かを読み込むことはありません。',
        '答えは Cookie ではなくブラウザのローカルストレージに保存され、どこにも送られません。このページか、各ページの下にある「Cookie の設定」から変更できます。同意した後に拒否すると、このサイトの Google アナリティクスの Cookie を削除します。',
      ],
      status: 'このブラウザでの選択：',
      granted: '同意済み',
      denied: '拒否済み',
      none: 'まだ選択していません',
      change: '選択を変更する',
    },
    analytics: {
      heading: '同意した場合',
      body: [
        'このサイトは Google のサービスである Google アナリティクス 4 を読み込みます。ここで開いたページとその日時、どのサイトから来たか、言語、端末とブラウザの種類、そして Google が IP アドレスから推定するおおよその地域（国と都市）⁠を記録します。Google アナリティクスは IP アドレスを記録・保存しません。',
        '広告機能はオフです。Google シグナルと広告のパーソナライズは無効にしてあり、広告への同意も与えません。数字からわかるのは、何人が訪れ、どのページが読まれたかだけです。',
      ],
      cookies: 'このサイトで保存される Cookie：',
      gaCookie: '同じブラウザからの訪問を見分けます。有効期限は 2 年。',
      sessionCookie: '訪問の状態を保持します。有効期限は 2 年。',
      google: 'Google のサービスを使うサイトの情報を Google がどう使うか',
    },
    declined: {
      heading: '拒否した場合',
      body: [
        'Google からは何も読み込まず、Cookie も保存しません。サイトはそのまま使えます。',
      ],
    },
    none: {
      heading: 'Cookie なし',
      body: [
        'このサイトは Cookie を保存せず、アクセス解析も読み込みません。',
      ],
    },
    rest: {
      heading: 'ほかには何も',
      body: [
        'このサイトには登録もフォームも広告もありません。フォントと画像はほかの会社からではなく、このサイト自身から届きます。',
        'このページはこのウェブサイトについてのものです。ここから開くアプリは、あなたの端末にある楽譜を扱います。楽譜は端末から開き、端末に保存され、何も送信されません。',
      ],
    },
    contact: {
      heading: 'お問い合わせ',
      body: 'このサイトの責任者と、このサイトのプライバシーについての質問の送り先：',
    },
  },
  notFound: {
    title: 'ページが見つかりません | Notavia',
    description: 'Notavia のサイトに、このアドレスのページはありません。ホームに戻るか、アプリを開いてください。',
    heading: 'このレコードには入っていません',
    lead: 'このアドレスにページはありません。移動したか、アドレスの文字が違っているのかもしれません。',
    facts: {
      track: 'トラック',
      onRecord: 'このレコードに',
      onRecordValue: 'なし',
    },
    ways: {
      heading: 'ここから',
      home: 'ホームに戻る',
      homeDetail: 'Notavia とは何か、何ができるか。',
      appDetail: '楽譜作成ソフトそのもの。無料で、登録も不要です。',
    },
  },
  consent: {
    label: 'Cookie',
    heading: 'この訪問を数えてもいいですか？',
    body: '同意すると、Google アナリティクスが訪問数と読まれたページを数えるために Cookie を保存します。拒否すると、Google からは何も読み込みません。',
    accept: '同意する',
    decline: '拒否する',
    more: 'プライバシー',
    settings: 'Cookie の設定',
  },
  footer: {
    free: 'Notavia は無料のオープンソースです。登録も有料プランもありません。',
    origin:
      'Notavia は MuseScore Studio 4.7.6 のソースコードから作られています。そのライセンスは GPL-3.0 で、Notavia も GPL-3.0 で提供されます。',
    affiliation: 'Notavia は独立したプロジェクトで、Muse Group とは提携しておらず、Muse Group の承認も受けていません。',
    trademark: 'MuseScore は MuseScore Limited の商標です。ここでは Notavia が何から作られているかを伝えるためだけに名前を挙げています。',
    source: '完全なソースコード',
    license: 'GNU General Public License v3.0（英語）',
  },
} satisfies Dict;
