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
      'デスクトップ版の楽譜作成ソフトを、そのままブラウザで。楽譜の入力と編集ができます。無料のオープンソースで、登録もインストールも不要です。',
    heading: 'デスクトップの楽譜作成ソフトを、ブラウザのタブで。',
    lead: '無料。登録もインストールも不要。',
    edition: '無料版',
    origin:
      'MuseScore Studio 4.7.6 のソースコードから GPL-3.0 で作られた、独立したプロジェクトです。Muse Group とは提携しておらず、承認も受けていません。',
    compat: {
      yes: 'パソコンとタブレットで動きます。',
      no: 'スマホは未対応です。',
      note: 'インストール不要。初回は約 22 MB、初めての再生で音源の約 51 MB をダウンロードします。その後はブラウザのキャッシュから開きます。',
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
      'ブラウザのタブで動く Notavia。「歓喜の歌」を開いたところで、メニュー、音符入力ツールバー、パレット、浄書された楽譜が見え、最初の音符が選択されています。',
    videoLabel: '「歓喜の歌」を再生する Notavia。再生カーソルが最初の 5 小節を進みます。',
    ogImageAlt:
      'Notavia のジャケット：名前と楽譜を刷ったコバルトブルーのレコードジャケットから本物のアプリが出てきて、オレンジ色の「Notavia を開く」ステッカーが貼ってあります。',
    play: 'クリップを再生',
    pause: 'クリップを一時停止',
    soundOn: '音を出す',
    soundOff: '音を消す',
    sides: {
      heading: 'できること',
      intro: 'デスクトップ版と同じプログラムです。同じメニュー、同じ浄書、同じファイル。',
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
            detail: 'タブレットでは、大きめの表示、音符入力用のタッチバー、長押しで右クリックメニュー、そしてマウスと同じように使えるペン。',
          },
        ],
      },
      b: {
        side: 'B面',
        title: '聴く、共有する',
        tracks: [
          {
            title: '再生',
            detail: '最初から、ある音符から、選択範囲から。ループ、メトロノーム、カウントイン、ミキサー、再生速度も。',
          },
          {
            title: '自分の SoundFont',
            detail: '.sf2 と .sf3 のファイルを追加できます。次の訪問のために、ブラウザに保存されます。',
          },
          {
            title: 'ファイルはあなたのパソコンに',
            detail: '.mscz や MusicXML をはじめ、デスクトップ版で開けるファイルを開き、あなたのパソコンに保存します。',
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
            detail: '保存する前にタブが閉じても、次の訪問で楽譜を取り戻せます。',
          },
          {
            title: '71 の言語',
            detail: 'デスクトップ版にあるすべての言語で、画面を表示できます。',
          },
        ],
      },
    },
    workshop: '工房では、より速い独自のエンジンを開発中です。',
    obi: ['NTV 4.7.6', '無料', '登録不要', 'インストール不要', 'パソコンとタブレット', 'GPL-3.0'],
    faq: {
      side: 'C面',
      title: 'よくある質問',
      items: [
        {
          q: 'Notavia とは何ですか？',
          a: 'Notavia は、ブラウザのタブで動く無料の楽譜作成ソフトです。MuseScore Studio 4.7.6 のソースコードから作られたデスクトップのプログラムそのもので、メニューも浄書もファイルも同じです。',
        },
        {
          q: 'Notavia は無料ですか？',
          a: 'はい。Notavia は GPL-3.0 のもとで公開された無料のオープンソースソフトです。登録もアカウントも有料プランもありません。',
        },
        {
          q: '何かインストールする必要がありますか？',
          a: 'いいえ。Notavia はブラウザで開きます。初回は約 22 MB、初めての再生で音源の約 51 MB をダウンロードします。その後はブラウザのキャッシュから開きます。',
        },
        {
          q: 'Chromebook やタブレット、スマホで使えますか？',
          a: 'パソコン（Chromebook を含む）とタブレットで使えます。タブレットでは大きめの画面表示、音符入力用のタッチバー、マウスと同じように使えるペンに対応しています。スマホは未対応です。',
        },
        {
          q: 'MuseScore のファイルを開けますか？',
          a: 'はい。Notavia はデスクトップ版が開けるファイルを開けます。.mscz や MusicXML をはじめ、保存はあなたのパソコンに戻します。',
        },
        {
          q: 'どの形式で書き出せますか？',
          a: 'PDF、PNG、SVG、MIDI、MusicXML、MEI、MNX、点字、LRC。音声は MP3、WAV、OGG、FLAC、AAC。さらに、再生中の楽譜の MP4 動画も書き出せます。',
        },
        {
          q: '楽譜はどこに保存されますか？',
          a: 'あなた自身のパソコンです。楽譜はパソコンから開き、パソコンに保存します。保存前にタブが閉じても、次に開いたときに楽譜を復元できます。',
        },
        {
          q: 'ブラウザ版にないものは何ですか？',
          a: 'プログラムに付随する拡張機能とオンラインサービスです。Muse Sounds と Muse Sampler、VST プラグイン、Muse Hub、MuseScore.com と Audio.com のアカウントです。',
        },
        {
          q: 'Notavia は MuseScore ですか？',
          a: 'いいえ。Notavia は、GPL-3.0 でライセンスされた MuseScore Studio 4.7.6 のソースコードから作られた独立したプロジェクトです。Muse Group との提携や承認はありません。',
        },
      ],
    },
    notes: {
      heading: 'ライナーノーツ',
      body: [
        '何もインストールできないパソコンがあります。学校のパソコン、職場のパソコン、Chromebook、タブレット。Notavia はそのためのものです。デスクトップの楽譜作成ソフトを、プログラムまるごと、ブラウザのタブで動かします。',
        '見た目を似せただけのものではありません。Notavia は、GPL-3.0 でライセンスされている MuseScore Studio 4.7.6 のソースコードから作られており、Notavia も GPL-3.0 で提供されます。完全なソースコード（コード、パッチ、Qt のソース、THIRD-PARTY-NOTICES.txt）⁠は、アプリのソースコードのページにあります。',
        '無料のオープンソースです。登録も有料プランもありません。楽譜はあなたのパソコンから開き、パソコンに保存されます。',
        'Notavia は独立したプロジェクトで、Muse Group とは提携しておらず、Muse Group の承認も受けていません。',
      ],
      absent: 'プログラムに付随する拡張機能とオンラインサービスは、ブラウザ版にはありません。Muse Sounds と Muse Sampler、VST プラグイン、Muse Hub、MuseScore.com と Audio.com のアカウントです。',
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
        'Notavia は、GPL-3.0 でライセンスされている無料のオープンソース楽譜作成ソフト、MuseScore Studio 4.7.6 のソースコードから作られています。このプロジェクトの変更によって、そのプログラムが WebAssembly でブラウザのタブの中で動きます。',
        'Notavia も GPL-3.0 で提供されます。このライセンスの条件のもとで、使用、研究、共有、変更ができます。保証はありません。',
      ],
      absent: 'そのプログラムに付随する拡張機能とオンラインサービスは、ブラウザ版にはありません。Muse Sounds と Muse Sampler、VST プラグイン、Muse Hub、MuseScore.com と Audio.com のアカウントです。',
    },
    source: {
      heading: '完全なソースコード',
      intro: 'アプリが実行するプログラムをビルドするのに必要なものは、すべてアプリ自身のソースコードのページにあり、アプリと同じサーバーから配布されています。',
      items: [
        'このプロジェクトの変更を適用済みの MuseScore Studio 4.7.6 のコードと、ビルド用スクリプト',
        'このプロジェクトの変更だけをまとめたパッチ',
        'プログラムの土台となるフレームワーク、Qt のソース',
        'THIRD-PARTY-NOTICES.txt：プログラムに含まれるすべてのライブラリ、フォント、音源とそのライセンス',
      ],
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
        'このサイトは Google のサービスである Google アナリティクス 4 を読み込みます。ここで開いたページとその日時、どのサイトから来たか、言語、端末とブラウザの種類、そして Google が IP アドレスから推定するおおよその地域（国と都市）を記録します。Google アナリティクスは IP アドレスを記録・保存しません。',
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
        'このページはこのウェブサイトについてのものです。ここから開くアプリは、あなたのパソコンにある楽譜を扱います。楽譜はパソコンから開き、パソコンに保存されます。',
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
