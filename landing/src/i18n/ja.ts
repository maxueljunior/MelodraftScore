import type { Dict } from './en';

// Every key translated (task L8): no fallback to English, so `astro check` fails if one is missing.
// A Latin word (or a number) and the particle after it are joined by a no-break space, and a word joiner (U+2060) sits
// between the closing paren and the は after it (task L36), so no line starts with a particle ("Melodraft / も").
export default {
  langName: '日本語',
  langShort: '日本語',
  nav: {
    label: 'メイン',
    home: 'ホーム',
    whatItDoes: 'できること',
    supporters: '使っている人',
    openSource: 'オープンソース',
    privacy: 'プライバシー',
    cookies: 'Cookie ポリシー',
    languages: '言語',
    skip: '「できること」へ移動',
    menu: 'メニュー',
  },
  cta: {
    open: 'Melodraft を開く',
    note: '無料・登録不要',
    stickerVerb: '開く',
    stickerName: 'Melodraft',
    stickerNote: '無料・登録不要',
  },
  home: {
    title: 'Melodraft：無料の楽譜作成ソフト。写真や音声も AI で楽譜に',
    description:
      'ブラウザで楽譜の入力と編集ができ、写真・PDF・音声も AI で楽譜に変換できます。パソコンでも、タブレットでも、スマホでも。無料のオープンソースで、登録もインストールも不要です。',
    heading: '本格的な楽譜作成ソフトを、ブラウザのタブで。',
    lead: '無料。登録もインストールも不要。',
    edition: '無料版',
    origin:
      'MuseScore Studio 4.7.6 のソースコードから GPL-3.0 で作られた、独立したプロジェクトです。Muse Group とは提携しておらず、承認も受けていません。',
    compat: {
      yes: 'パソコン、タブレット、スマホ対応。',
      phone: 'スマホは iPhone で確認済みです。',
      note: 'インストール不要。初回は約 5 MB、初めての再生で音源の約 11 MB をダウンロードします。その後はブラウザのキャッシュから開きます。',
      /** On the first screen, under the notice: a link to the Convert file insert (task L65). */
      convert: '写真・PDF・音声を AI で楽譜に',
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
      'パソコン、タブレット、スマホの大きさの 3 つのウィンドウで「歓喜の歌」を開いた Melodraft。どれにも同じ楽譜が表示され、パソコンの画面ではメニュー、音符のツールバー、パレットが楽譜を囲んでいます。',
    videoLabel:
      'パソコン、タブレット、スマホの大きさのウィンドウで「歓喜の歌」を再生する Melodraft。3 つの画面で再生カーソルがそろって最初の 4 小節を進みます。',
    ogImageAlt:
      'Melodraft のジャケット：名前と楽譜を刷ったコバルトブルーのレコードジャケットから本物のアプリが出てきて、オレンジ色の「Melodraft を開く」ステッカーが貼ってあります。写真・PDF・音声を AI で楽譜に。',
    play: 'クリップを再生',
    pause: 'クリップを一時停止',
    soundOn: '音を出す',
    soundOff: '音を消す',
    // Who uses Melodraft and approves of it (src/supporters.ts has the names and the links): that, and only what each one
    // says of themselves.
    supporters: {
      heading: '使って、すすめている人',
      website: 'ウェブサイト',
      people: {
        alvaro: {
          role: 'バイオリン奏者、バイオリン講師。',
          approves: 'Melodraft を使い、すすめています。',
          body: [
            'Álvaro は音楽の学位を持ち、高等教育の教授法を専門に修めました。Orquestra Joseense の一員で、Centro Musical Ysaÿe® の創設者の一人です。',
            'La Folia プロジェクトを率い、オンラインレッスン、教材の制作、音楽学習のためのデジタルツールの開発を通して音楽教育に取り組んでいます。その活動には、SNS で 9 万人を超えるフォロワーがいます。',
          ],
          logoAlt: 'La Folia のロゴ。黒地に金の輪、その中に装飾された金色の L の文字とノートと羽根ペン。',
        },
      },
    },
    // Convert file (task L63): the insert between “Used and approved by” and the obi. Only what the app does today,
    // checked against leve/src/convertTexts.ts and the band on the app’s Home (leve/src/i18n.ts, cvb…); the small print
    // agrees with privacy.convert. The picture is a drawing made from the app’s own engraving, and says so.
    convert: {
      spine: 'ファイルを変換',
      formats: '写真・PDF・音声',
      heading: '写真・PDF・音声を AI で楽譜に。',
      /** The words of the heading printed in cobalt, as they stand in it. */
      ai: 'AI で',
      lead: 'AI がページを読み取るか、録音を聞き取って音符を書き起こし、新しいタブで楽譜を開きます。そのまま編集、再生、書き出しができます。間違える音符もあるので、見直してください。',
      sourcesLabel: '入れられるもの',
      beta: 'ベータ版',
      // D1 to D5, in this order: a photo, a PDF, a piano recording, another instrument or a voice, a tab's sound.
      sources: [
        {
          title: '印刷された楽譜の写真',
          detail: 'スマホで撮った、ページの画像。',
          tag: '写真',
          caption: '左は、スマホの写真に写った印刷のページ。右は、同じ小節を Melodraft\u00a0の楽譜にしたもの。',
        },
        {
          title: 'PDF',
          detail: 'ダウンロードしたものでも、スキャンしたものでも。',
          tag: 'PDF',
          caption: '左は、スキャンした PDF\u00a0のページ。右は、同じ小節を Melodraft\u00a0の楽譜にしたもの。',
        },
        {
          title: 'ピアノの録音',
          detail: '最も正確です。ピアノの楽譜になります。',
          tag: 'ピアノ',
          caption: '左は、ピアノの音。右は、Melodraft\u00a0が書くピアノの楽譜。',
        },
        {
          title: 'ほかの楽器、または声',
          detail: '聞こえた楽器ごとに 1\u00a0段の譜表。見直すためのよい下書きになります。',
          tag: '音声',
          caption: '左は、ヴァイオリンの音。右は、Melodraft\u00a0が楽器ごとに書く 1\u00a0段の譜表。',
        },
        {
          title: 'ほかのタブの音',
          detail: 'タブで流れている音を録音します。パソコンの Chrome\u00a0と Edge\u00a0だけです。',
          tag: 'タブ',
          caption: '左は、再生中のタブの音。右は、Melodraft\u00a0が書く楽譜。',
        },
      ],
      captionLead: '線をドラッグしてください。',
      drawing: 'アプリ自身の浄書から作った図です。',
      drag: 'ドラッグ',
      slider: '入れたものと楽譜の境目の線',
      value: '{in} {a}%、楽譜 {b}%',
      score: '楽譜',
      youtube: {
        heading: 'YouTube\u00a0の動画から？ リンクは貼り付けられません。',
        steps: ['手元にある音声ファイルを選んでください。', 'または、動画のタブの音を録音してください（パソコンの Chrome\u00a0または Edge）。'],
      },
      fine: '写真、PDF、音声は Melodraft\u00a0の変換サービスに送られ、変換後に削除されます。AI の学習には使いません。パソコンの Chrome\u00a0と Edge\u00a0では、写真と PDF\u00a0をブラウザーの中で変換することもできます。',
      privacy: '送られるものと、その保存期間',
      // The stamp's three lines: it opens the app's Home, where the Convert file band is (DESIGN.md, the One Sticker Rule).
      stamp: { verb: '変換', name: 'ファイル', note: '無料・アカウント不要' },
    },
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
            detail: '.mscz や MusicXML をはじめ、デスクトップ版で開けるファイルを開き、あなたの端末に保存します。開くときも保存するときも、何も送信されません。',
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
    obi: ['MLD 4.7.6', '無料', '登録不要', 'インストール不要', 'パソコン・タブレット・スマホ', 'GPL-3.0'],
    faq: {
      side: 'C面',
      title: 'よくある質問',
      items: [
        {
          q: 'Melodraft とは何ですか？',
          a: 'Melodraft は、パソコン、タブレット、スマホのブラウザのタブで動く無料の楽譜作成ソフトです。MuseScore Studio 4.7.6 のソースコードから作られ、浄書もファイルもメニューもショートカットも同じで、画面は独自のものです。',
        },
        {
          q: 'Melodraft は無料ですか？',
          a: 'はい。Melodraft は GPL-3.0 のもとで公開された無料のオープンソースソフトです。登録もアカウントも有料プランもありません。',
        },
        {
          q: '何かインストールする必要がありますか？',
          a: 'いいえ。Melodraft はブラウザで開きます。初回は約 5 MB、初めての再生で音源の約 11 MB をダウンロードします。その後はブラウザのキャッシュから開きます。',
        },
        {
          q: 'Chromebook やタブレット、スマホで使えますか？',
          a: 'はい。パソコンとタブレット、スマホで使えます。大きめのボタン、音符を書くためのタッチキー、マウスと同じように使えるペンに対応しています。Chromebook のブラウザである Chrome で動きますが、Chromebook ではまだ確認していません。スマホは iPhone で確認しています。',
        },
        {
          q: 'MuseScore のファイルを開けますか？',
          a: 'はい。Melodraft はデスクトップ版が開けるファイルを開けます。.mscz や MusicXML をはじめ、保存はあなたの端末に戻します。',
        },
        {
          q: '写真や PDF、音声を楽譜に変換できますか？',
          a: 'はい、AI で変換できます。Melodraft には無料の AI 楽譜変換があります。アプリの「ファイル › Convert file」が、印刷された楽譜の写真や PDF を読み取るか、録音を聞き取って、編集できる楽譜を新しいタブで開きます。音声ではピアノが最も正確で、ほかの楽器や声は下書きになります。AI は音符を間違えることもあるので、使う前に楽譜を見直してください。1 日に変換できる回数には上限があります。',
        },
        {
          q: 'Melodraft はどこで AI を使っていますか？',
          a: 'ファイルの変換だけです。AI モデルが写真や PDF を読み取るか、音声を聞き取って、そこにある音符を書き起こします。作曲はしません。編集、浄書、再生には AI を使っていません。変換したファイルはその後に削除され、AI の学習には使われません。',
        },
        {
          q: 'どの形式で書き出せますか？',
          a: 'PDF、PNG、SVG、MIDI、MusicXML、MEI、MNX、点字、LRC。音声は MP3、WAV、OGG、FLAC、AAC。さらに、再生中の楽譜の MP4 動画も書き出せます。',
        },
        {
          q: '楽譜はどこに保存されますか？',
          a: 'あなた自身の端末です。楽譜は端末から開き、端末に保存します。開くときも保存するときも、何も送信されません。保存前にタブが閉じても、次に開いたときに、5 分ごとにブラウザに残るコピーから復元できます。',
        },
        {
          q: 'ブラウザ版にないものは何ですか？',
          a: 'Muse Sounds と Muse Sampler、VST プラグイン、Muse Hub、自分の SoundFont、そして MuseScore.com と Audio.com のアカウントと、そのクラウド保存と公開です。',
        },
        {
          q: 'Melodraft は MuseScore ですか？',
          a: 'いいえ。Melodraft は、GPL-3.0 でライセンスされた MuseScore Studio 4.7.6 のソースコードから作られた独立したプロジェクトです。Muse Group との提携や承認はありません。',
        },
      ],
    },
    notes: {
      heading: 'ライナーノーツ',
      body: [
        '何もインストールできないパソコンがあります。学校のパソコン、職場のパソコン、Chromebook、タブレット。Melodraft はそのためのものです。ブラウザのタブで動く本格的な楽譜作成ソフトで、スマホでも使えます。',
        '見た目を似せただけのものではありません。Melodraft は、GPL-3.0 でライセンスされている MuseScore Studio 4.7.6 のソースコードから作られており、Melodraft も GPL-3.0 で提供されます。楽譜の浄書と音は、そのプログラム自身のエンジンによるもので、それを包む画面は Melodraft のものです。完全なソースコードは、GitHub にあるプロジェクトのリポジトリで公開しています。',
        '無料のオープンソースです。登録も有料プランもありません。楽譜はあなたの端末から開き、端末に保存されます。',
        'Melodraft は独立したプロジェクトで、Muse Group とは提携しておらず、Muse Group の承認も受けていません。',
      ],
      absent: 'ブラウザ版にないものは、Muse Sounds と Muse Sampler、VST プラグイン、Muse Hub、自分の SoundFont、そして MuseScore.com と Audio.com のアカウントと、そのクラウド保存と公開です。',
      source: '完全なソースコードを入手',
      more: 'オープンソースとライセンス',
      trademark: 'MuseScore は MuseScore Limited の商標です。ここでは Melodraft が何から作られているかを伝えるためだけに、その名前を挙げています。',
    },
    close: {
      heading: 'インストール不要。支払いも不要。',
    },
  },
  openSource: {
    title: 'オープンソースとライセンス | Melodraft',
    description:
      'Melodraft は GPL-3.0 の無料オープンソースで、MuseScore Studio 4.7.6 のソースコードから作られています。完全なソースコードの入手先。',
    heading: 'オープンソースとライセンス',
    lead: 'Melodraft は無料のオープンソースです。登録も有料プランもありません。',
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
      body: ['Melodraft は無料です。登録もアカウントも有料プランもありません。アプリを開けば、すぐに書き始められます。'],
    },
    origin: {
      heading: '何から作られているか',
      body: [
        'Melodraft は、GPL-3.0 でライセンスされている無料のオープンソース楽譜作成ソフト、MuseScore Studio 4.7.6 のソースコードから作られています。そのプログラムの浄書エンジンと音のエンジンが、このプロジェクトの作った画面の中で、WebAssembly を使ってブラウザのタブで動きます。',
        'Melodraft も GPL-3.0 で提供されます。このライセンスの条件のもとで、使用、研究、共有、変更ができます。保証はありません。',
      ],
      absent: 'ブラウザ版にないものは、Muse Sounds と Muse Sampler、VST プラグイン、Muse Hub、自分の SoundFont、そして MuseScore.com と Audio.com のアカウントと、そのクラウド保存と公開です。',
    },
    source: {
      heading: '完全なソースコード',
      body: 'Melodraft の完全なソースコードは、GPL-3.0 のもとで、GitHub にあるプロジェクトのリポジトリで公開しています。',
      link: '完全なソースコードを入手',
    },
    independent: {
      heading: '独立したプロジェクト',
      body: ['Melodraft は独立したプロジェクトで、Muse Group とは提携しておらず、Muse Group の承認も受けていません。'],
    },
    names: {
      heading: '名称',
      body: [
        'Melodraft はこのプロジェクトの名前です。MuseScore は MuseScore Limited の商標です。ここではその名前を、Melodraft が何から作られているかを伝えるためだけに文中で使っており、MuseScore のロゴは使っていません。',
      ],
    },
    license: 'GNU General Public License v3.0 を読む（英語）',
  },
  // The guide pages (task L41), written for what people search for in this language. Only the facts of en.ts.
  guides: {
    heading: 'シングル',
    intro: '1 ページに、質問をひとつ。',
    pages: {
      mscz: {
        title: '.mscz ファイルをブラウザで開く（無料） | Melodraft',
        description:
          '.mscz の楽譜を、パソコンでもタブレットでもスマホでも、ブラウザのタブで開けます。読む、再生する、編集する、また保存する。無料、登録不要。',
        heading: '.mscz ファイルをブラウザで開く',
        lead: '楽譜を読み、再生し、書き直して、また保存。インストールは不要です。',
        link: '.mscz ファイルを開く',
        facts: [
          { term: '開く形式', value: '.mscz' },
          { term: '保存形式', value: '.mscz' },
          { term: '価格', value: '無料' },
          { term: '登録', value: '不要' },
        ],
        figure: {
          alt: 'ode-to-joy.mscz を開いて再生している Melodraft。浄書された楽譜の最初の小節の終わりに再生カーソルがあり、横にパレットが並んでいます。',
          caption: 'Melodraft で開いて再生中の .mscz ファイル。',
        },
        entries: [
          {
            heading: '開き方',
            steps: [
              'Melodraft を開きます。最初に、あなたの楽譜の画面が表示されます。',
              '「他のファイルを開く…」を押して、.mscz ファイルを選びます。パソコンでは、ページにドロップしても開けます。',
              '楽譜が、印刷したときと同じページの形で表示されます。再生して聴くことも、すぐに編集を始めることもできます。',
            ],
          },
          {
            heading: '同じページのまま',
            body: [
              '.mscz は、MuseScore Studio が保存する楽譜のファイルです。Melodraft は MuseScore Studio 4.7.6 のソースコードから作られているので、ファイルを読み、ページを組むのは、そのプログラム自身のエンジンです。',
              '古いバージョンで保存されたファイルも開けます。',
            ],
          },
          {
            heading: 'もう一度保存する',
            body: [
              '保存すると、.mscz ファイルがあなたの端末に書き込まれます。パソコンの Chrome と Edge では保存先を選べます。ほかのブラウザでは、ダウンロードに入ります。何も送信されません。',
              '楽譜を PDF、MusicXML、MIDI、オーディオに書き出すこともできます。',
            ],
          },
        ],
        question: {
          q: '.mscz ファイルを開くのに、ソフトのインストールは必要ですか？',
          a: 'いいえ。Melodraft だけで、ブラウザの中でファイルを開けます。Muse Sounds と VST プラグインはないので、それらを使った楽譜は Melodraft の音で再生されます。',
        },
      },
      chromebook: {
        title: 'Chromebook で使える無料の楽譜作成ソフト | Melodraft',
        description:
          'Chromebook のブラウザのタブで動く、本格的な楽譜作成ソフトです。楽譜の入力、再生、印刷、書き出しができます。無料、登録もインストールも不要。',
        heading: 'Chromebook で使える楽譜作成ソフト',
        lead: 'ブラウザのタブで開きます。インストールもアカウントも不要です。',
        link: 'Chromebook で楽譜を作る',
        facts: [
          { term: '動作環境', value: 'ブラウザ' },
          { term: '初回の容量', value: '約 5 MB' },
          { term: '価格', value: '無料' },
          { term: '登録', value: '不要' },
        ],
        figure: {
          alt: 'テンプレートを表示した Melodraft の新規スコアのウィンドウ。一般からオーケストラまでの 8 つのカテゴリーと、ページのプレビュー。',
          caption: '41 のテンプレートのひとつから作る、新しい楽譜。',
        },
        entries: [
          {
            heading: 'インストール不要',
            body: [
              '学校や職場の Chromebook では、ソフトを追加できないことがあります。Melodraft はウェブページです。開けば、すぐに書き始められます。',
              '初回は約 5 MB、初めての再生で音源の約 11 MB をダウンロードします。その後はブラウザのキャッシュから開きます。開くときには、ネット接続が必要です。',
            ],
          },
          {
            heading: '本格的な楽譜作成',
            body: [
              '音符、連符、強弱記号、歌詞、コードネーム、パート譜、そして再生とミキサー。メニューとショートカットは、デスクトップソフト MuseScore Studio 4.7.6 のものです。Melodraft はそのソースコードから作られています。',
              '楽譜作成が初めてなら、約 5 分のガイドがあります。アプリの中で、最初の楽譜作りを案内します。',
            ],
          },
          {
            heading: '課題の提出に',
            body: [
              '楽譜を Chromebook に保存し、印刷し、PDF、MusicXML、MIDI、MP3 に書き出せます。何も送信されません。',
            ],
          },
        ],
        question: {
          q: '学校が管理する Chromebook でも使えますか？',
          a: '学校の設定でブラウザからこのページを開ければ、使えるはずです。追加する拡張機能もソフトもありません。Melodraft はパソコンの Chrome で確認していますが、Chromebook ではまだ確認していません。',
        },
      },
      tablet: {
        title: 'iPad・タブレットで使える無料の楽譜作成ソフト | Melodraft',
        description:
          'iPad などのタブレットで、指やペンを使って楽譜を作れます。ブラウザで動く本格的な楽譜作成ソフト。無料、登録もインストールも不要。',
        heading: 'iPad とタブレットで使える楽譜作成ソフト',
        lead: '指でもペンでも、ブラウザの中で書けます。',
        link: 'iPad やタブレットで楽譜を作る',
        facts: [
          { term: '入力', value: '指またはペン' },
          { term: '動作環境', value: 'ブラウザ' },
          { term: '価格', value: '無料' },
          { term: '登録', value: '不要' },
        ],
        figure: {
          alt: '横向きの iPad の大きさで音符を入力している Melodraft。ツールバーの下に、ドからシまでの音、休符、矢印の大きなキーが並び、その下に楽譜があります。',
          caption: 'iPad の大きさの画面で、タッチキーを使って音符を入力。',
        },
        entries: [
          {
            heading: '指のためのキー',
            body: [
              '音の長さを選び、音名のキーか、五線の上の入れたい場所をタップします。矢印で音を上下に動かせます。休符のキーと、削除のキーもあります。',
              'タッチ画面ではボタンが大きくなり、長押しで右クリックメニューが開きます。ペンはマウスと同じように使えます。',
            ],
          },
          {
            heading: 'ファイルは手元に',
            body: [
              'タブレットにある .mscz や MusicXML のファイルを開き、終わったら保存します。Safari では、保存したファイルはダウンロードに入ります。何も送信されません。',
            ],
          },
          {
            heading: '始める前に',
            body: [
              'Safari はウェブページに MIDI を使わせないので、MIDI キーボードは使えません。',
              'Melodraft を試した端末は iPhone で、ブラウザは Safari です。タブレットの画面は、パソコンのブラウザを iPad の大きさにして確認したもので、iPad ではまだ確認していません。',
            ],
          },
        ],
        question: {
          q: 'App Store からダウンロードするアプリはありますか？',
          a: 'いいえ。Melodraft はブラウザで動くので、ストアからダウンロードするものはありません。ページを開けば、すぐに書き始められます。',
        },
      },
      export: {
        title: '楽譜を PDF・MIDI・MP3 に書き出す（無料） | Melodraft',
        description:
          '.mscz や MusicXML の楽譜を、ブラウザの中で PDF、MIDI、MP3、WAV などに変換できます。何も送信されません。無料、登録不要。',
        heading: '楽譜を PDF、MIDI、MP3 に書き出す',
        lead: 'ブラウザのタブで楽譜を開き、必要な形式で取り出せます。',
        link: 'PDF、MIDI、MP3 に書き出す',
        facts: [
          { term: 'ページ', value: 'PDF、PNG、SVG' },
          { term: '音', value: 'MP3、WAV、MIDI' },
          { term: '価格', value: '無料' },
          { term: '登録', value: '不要' },
        ],
        figure: {
          alt: '楽譜の上に開いた Melodraft の書き出しウィンドウ。左に書き出すパート譜、右に形式（PDF）⁠とその設定。',
          caption: '書き出しのウィンドウ。パート譜と形式を選びます。',
        },
        entries: [
          {
            heading: '書き出し方',
            steps: [
              'Melodraft を開き、次に楽譜を開きます。.mscz、MusicXML、MIDI などに対応しています。',
              '「エクスポート」を押して、形式とパート譜を選びます。',
              'ウィンドウの「エクスポート…」を押します。ファイルはあなたの端末に保存されます。',
            ],
          },
          {
            heading: '紙には PDF',
            body: [
              '楽譜全体を書き出すことも、パート譜をそれぞれ別のファイルに、またはすべてひとつのファイルに書き出すこともできます。PNG と SVG では、各ページが画像になります。',
              'すぐに印刷するなら、「印刷」を使います。ブラウザの印刷ダイアログが開きます。',
            ],
          },
          {
            heading: 'ほかのソフトには MIDI と MusicXML',
            body: [
              'MIDI なら音符をシーケンサーへ、MusicXML なら楽譜をほかの楽譜作成ソフトへ渡せます。MEI、MNX、点字、LRC もあります。',
            ],
          },
          {
            heading: 'オーディオとビデオ',
            body: [
              'アプリで聴こえるのと同じ音で、MP3、WAV、OGG、FLAC、AAC に。楽譜が再生される様子の MP4 ビデオも作れます。ビデオの作成には、音楽の長さの数倍の時間がかかります。',
            ],
          },
        ],
        question: {
          q: '変換のために楽譜が送信されますか？',
          a: 'いいえ。ファイルはあなたの端末の、ブラウザの中で作られ、何も送信されません。',
        },
      },
      musicxml: {
        title: 'MusicXML を編集できる楽譜に変換（無料） | Melodraft',
        description:
          'MusicXML ファイル（.musicxml、.xml、.mxl）⁠をブラウザで開くと、再生、編集、印刷ができる楽譜になります。無料、登録もインストールも不要。',
        heading: 'MusicXML を編集できる楽譜に変換',
        lead: 'ブラウザのタブでファイルを開けば、すぐに再生も編集もできる楽譜になります。',
        link: 'MusicXML を楽譜に変換',
        facts: [
          { term: '開く形式', value: '.musicxml、.xml、.mxl' },
          { term: '保存形式', value: '.mscz' },
          { term: '価格', value: '無料' },
          { term: '登録', value: '不要' },
        ],
        figure: {
          alt: 'ode-to-joy.musicxml を開いた Melodraft。楽譜の 1 小節が選択され、横のプロパティパネルに、変更できる項目が表示されています。',
          caption: 'Melodraft で開いた MusicXML ファイル。1 小節を選択中。',
        },
        entries: [
          {
            heading: '変換のしかた',
            steps: [
              'Melodraft を開き、「他のファイルを開く…」を押して、.musicxml、.xml、.mxl のどれかのファイルを選びます。',
              '必要なところを直します。音符、調、拍子、歌詞、コードネーム、楽器、パート譜、レイアウト。',
              '.mscz で保存するか、PDF、MIDI、オーディオ、または再び MusicXML に書き出します。',
            ],
          },
          {
            heading: 'ファイルはどこから',
            body: [
              'MusicXML は、楽譜作成ソフトどうしで楽譜を受け渡すための形式です。お使いのソフトで書き出せるなら、そのファイルで楽譜を Melodraft に移せます。',
            ],
          },
          {
            heading: '仕上がりを確認',
            body: [
              'MusicXML が伝えるのは、ページの見た目よりも音符の内容です。そのため、間隔や改行が元のソフトと違うことがあります。印刷する前に確認してください。',
            ],
          },
        ],
        question: {
          q: 'PDF や楽譜の写真を読み取れますか？',
          a: 'はい、AI で読み取れます。アプリの「ファイル › Convert file」で、PDF\u00a0や印刷された楽譜の写真を、編集できる楽譜に変換できます。楽譜は新しいタブで開くので、元のページと見比べてください。MusicXML、MIDI、.mscz のように音符そのものが入ったファイルは、変換しなくてもそのまま開けます。',
        },
      },
    },
  },
  privacy: {
    title: 'プライバシー | Melodraft',
    description: 'Melodraft のサイトとアプリは、Cookie に同意した場合だけ Google アナリティクスを読み込みます。そのとき記録される内容、ファイルの変換で送られるもの、選択の変え方を説明します。',
    descriptionNone: 'Melodraft のウェブサイトは Cookie を保存せず、アクセス解析も読み込みません。登録もフォームも広告もありません。',
    heading: 'プライバシー',
    lead: {
      analytics: '同意がなければ、アクセス解析はしません。',
      none: 'Cookie もアクセス解析もありません。',
    },
    facts: {
      cookies: 'Cookie',
      cookiesAnalytics: '1 個、同意すると 3 個',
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
        '初めて訪れたとき、Google アナリティクスが Cookie を保存してよいかをバナーで尋ねます。「同意する」と「拒否する」は同じ大きさで、どの国でも、答える前に Google から何かを読み込むことはありません。',
        '答えはこのブラウザに保存され、このサイトとアプリの両方で有効です。このページか、各ページとアプリのホームの下にある「Cookie の設定」から変更できます。同意した後に拒否すると、Google アナリティクスを止め、その Cookie を削除します。',
      ],
    },
    analytics: {
      heading: '同意した場合',
      body: [
        'このサイトは Google のサービスである Google アナリティクス 4 を読み込みます。ここで開いたページとその日時、アプリを開くクリック、どのサイトから来たか、言語、端末とブラウザの種類、画面の大きさ、そして Google が IP アドレスから推定するおおよその地域（国と都市）⁠を記録します。Google アナリティクスは IP アドレスを記録・保存しません。',
        'アプリも Google アナリティクスを読み込みます。そこで記録するのは、アプリが開かれたこと、その日時と使った時間、使われた機能（新しい楽譜、開いた楽譜や書き出した楽譜の形式（PDF や MusicXML など）、再生、組み込みプラグインの名前、ガイドの開始と完了、ファイルの楽譜への変換）、そして同じ端末・言語・地域の情報です。変換について記録するのは、始まったこと、終わったこと、失敗したこと、ファイルの種類（画像、PDF、オーディオファイル、タブの録音。ピアノかどうか）、変換した場所（変換サービスかブラウザ）、決まった一覧から選ばれる失敗の理由（サービスの混雑、音楽が見つからない、など）、そして結果につけた「良い」か「悪い」だけです。楽譜についても、変換するファイルについても、名前もタイトルも内容も、何も Google に送信しません。',
        '広告機能はオフです。Google シグナルと広告のパーソナライズは無効にしてあり、広告への同意も与えません。数字からわかるのは、何人が訪れ、どのページが読まれ、何人がアプリを使い、どの機能が使われたかだけです。',
      ],
      google: 'Google のサービスを使うサイトの情報を Google がどう使うか',
    },
    declined: {
      heading: '拒否した場合',
      body: [
        'Google からは何も読み込まず、Google の Cookie も保存しません。保存するのはあなたの答えだけです。サイトもアプリもそのまま使えます。',
      ],
    },
    none: {
      heading: 'Cookie なし',
      body: [
        'このサイトは Cookie を保存せず、アクセス解析も読み込みません。',
      ],
    },
    convert: {
      heading: 'ファイルをスコアに変換',
      body: [
        'アプリの「ファイル › Convert file」は、写真、PDF、オーディオファイルを楽譜に変換します。そのため、選んだファイルは convert.melodraft.com にある Melodraft の変換サービスに送られます。このサイトの責任者が Hostinger から借りているサーバー上のプログラムで、Cloudflare を通して届きます。読み取りや聞き取りをする AI も同じサーバーで動き、ファイルがほかの AI サービスに送られることはありません。オーディオは、ピアノでもほかの楽器や声でも、すべてそこに送られます。「タブを録音」（パソコンの Chrome と Edge）⁠で録音したタブの音も、オーディオファイルにしてから送られます。写真や PDF をブラウザー自身で変換できるのは、パソコンの Chrome と Edge だけです。そのほうが速いときや、サービスが受け付けられないときにそうなり、その場合ファイルは端末から出ません。',
        '送ったものは、変換が終わった時点か、あなたが取り消した時点で削除されます。AI の学習には使いません。できあがった楽譜は、アプリがダウンロードした時点で削除され、ダウンロードされなければ、できあがってから 30 分後に削除されます。アカウントも名前も要りません。1 人が 1 日に変換できる回数を制限するため、アプリはファイルと一緒に、あなたの端末でランダムに作った番号を送ります。番号は毎日別のものに替わり、あなたが誰かを示すことも、ある日と次の日を結びつけることもありません。サービスはこの番号と IP アドレスを読めない符号に変えてメモリーにだけ保持し（ディスクには書きません）、翌日には忘れます。ログに残るのは変換方式、ファイルのページ数か秒数、かかった時間、使ったメモリーだけで、誰が何を送ったかは残りません。',
        'サービスは 1 日ごとの合計も残します。使った端末の数、写真・PDF・オーディオの変換が始まった数、終わった数、失敗した数、取り消された数とその理由、受け付けなかったファイルの数、順番を待った時間です。合計した数字だけで、誰のものかはわかりません。そのため、Cookie を拒否した人も含めて全員を数えます。',
        '変換のあと、アプリは「スコアの見え方はいかがですか？」とたずねます。「悪い」と答えると、うまくいかなかった点を書く欄が出ます。書いた文章は「フィードバックを送信」を押したときだけ送られます。変換サービスに送られるのはその文章と、日付（時刻は含みません）、ファイルの種類、使われた変換方式、アプリの言語だけで、名前、IP アドレス、ファイル、楽譜は送られません。文章は変換をよくするためにそのサーバーに保存され、各月の分はその月の終わりから 12 か月後に削除されます。あなたが誰かわかることは書かないでください。',
      ],
      host: 'Hostinger のプライバシーポリシー',
    },
    delivery: {
      heading: 'サイトが届くしくみ',
      body: [
        'このサイトとアプリ、そしてアプリの変換サービスは、Cloudflare という会社が配信しています。同社は、配信と攻撃からの保護のために、どのサイトを開くときにもブラウザーが送る情報を受け取ります。IP アドレス、開いたアドレス、ブラウザーの種類などです。これはアクセスのたびに行われます。',
      ],
      policy: 'Cloudflare のプライバシーポリシー',
    },
    rest: {
      heading: 'ほかには何も',
      body: [
        'このサイトには登録もフォームも広告もありません。フォントと画像は、このサイト自身のアドレスから届きます。',
        'アプリは、あなたの端末にある楽譜を扱います。楽譜は端末から開き、端末に保存され、送信されることはありません。アプリがファイルを送るのは、上で説明したとおり、ファイルを変換するときだけです。',
      ],
    },
    policy: 'Cookie ポリシーを読む',
    contact: {
      heading: 'お問い合わせ',
      body: 'このサイトの責任者と、このサイトのプライバシーについての質問の送り先：',
    },
  },
  cookies: {
    title: 'Cookie ポリシー | Melodraft',
    description: 'Melodraft のサイトとアプリの Cookie をひとつずつ説明します：誰が保存し、何に使い、いつまで残るか。同意、拒否、変更、削除の方法も。',
    descriptionNone: 'Melodraft のウェブサイトは Cookie を保存しません。アプリがあなたの端末のブラウザに保存するものと、その削除方法を説明します。',
    heading: 'Cookie ポリシー',
    lead: {
      analytics: 'あなたの答えを覚える Cookie が 1 つ。Google の Cookie は、同意した場合だけです。',
      none: 'このサイトは Cookie を保存しません。',
    },
    facts: {
      cookies: 'Cookie',
      none: 'なし',
      ours: '当サイト',
      oursValue: '1 個（あなたの答え）',
      google: 'Google',
      googleValue: '2 個（同意した場合）',
      ads: '広告用',
      updated: '更新日',
    },
    choice: {
      heading: 'あなたの選択',
      body: [
        '初めて訪れたとき、バナーで尋ねます。どの国でも、答える前にこのサイトやアプリが Cookie を保存したり、Google から何かを読み込んだりすることはありません。「同意する」と「拒否する」は同じ大きさで、どちらも 1 クリックです。どちらを選んでも、すべて同じように使えます。',
        '選択はいつでも、このページか、各ページとアプリのホームの下にある「Cookie の設定」から変更できます。同意した後に拒否すると、すぐに Google アナリティクスを止め、その 2 つの Cookie を削除します。',
      ],
    },
    list: {
      heading: 'Cookie の一覧',
      by: '保存元',
      lasts: '期間',
      ours: 'Melodraft',
      google: 'Google アナリティクス',
      consent: {
        purpose: 'バナーへの答えを覚え、訪れるたびに尋ねないようにします。中身は「granted」（同意）か「denied」（拒否）だけで、あなたを特定するものは含みません。',
        lasts: '最後の訪問から 1 年',
      },
      ga: {
        purpose: '同じブラウザからの訪問を見分けるためのランダムな番号です。同意した場合のみ。',
        lasts: '最後の訪問から 2 年',
      },
      session: {
        purpose: '訪問の状態を保持し、その間に開いたページをまとめて数えます。同意した場合のみ。',
        lasts: '最後の訪問から 2 年',
      },
      after: [
        '3 つとも melodraft.com とその下のアドレスで有効なため、アプリ（app.melodraft.com）でも使われ、ひとつの答えが両方に効きます。アプリが使うのも同じ 3 つで、決まりも同じです。アプリではそれらで、どの機能が使われたかも数えますが、楽譜の内容は数えません。',
        'ブラウザがこの期間を短くすることがあります。Chrome は Cookie を 400 日より長く保存せず、Safari は訪問のないまま 7 日間使うと削除することがあります。',
      ],
      privacy: 'Google アナリティクスが記録すること',
    },
    stored: {
      heading: 'Cookie ではない保存データ',
      body: 'ブラウザのローカルストレージには、2 つのものが保存されることがあります。あなたの答えの控えと、あなたが自分で選んだ言語です。そこではこのサイトのアドレスだけが読むことができ、どこにも送られません。',
      answer: {
        purpose: '答えの控えで、Cookie がないときに使います。この名前は、Melodraft が Notavia と呼ばれていた頃のものです。',
        lasts: 'あなたかブラウザが削除するまで',
      },
      language: {
        purpose: 'メニューやページ下部であなたが自分で選んだ言語です。次回からトップページがその言語で開くようにします。言語を選んだときだけ保存されます。',
        lasts: 'あなたかブラウザが削除するまで',
      },
    },
    none: {
      heading: 'Cookie なし',
      body: [
        'このサイトは Cookie を保存せず、アクセス解析も読み込まないため、同意や拒否の必要はありません。ブラウザのローカルストレージは 1 つのことにだけ使います。メニューやページ下部で言語を自分で選ぶと、次回からトップページがその言語で開くように、melodraft-language という名前でそこに保存します。読むことができるのはこのサイトのアドレスだけで、どこにも送られず、あなたかブラウザが削除するまで残ります。',
      ],
      privacy: 'プライバシーのページを読む',
    },
    app: {
      heading: 'アプリが保存するもの',
      body: 'アプリは app.melodraft.com で開きます。同意すると、訪問と使われた機能（新しい楽譜、開いた楽譜や書き出した楽譜の形式、再生、プラグイン、ガイド、ファイルの変換とその結末、結果につけた「良い」か「悪い」）を数えるために Google アナリティクスを使います。拒否すると、Google からは何も読み込みません。どちらの場合も、楽譜については何も送信しません。「Convert file」は選んだファイルと、下で説明するその日の番号だけを Melodraft の変換サービスに送り、サービスは変換後にファイルを削除します。詳しくはプライバシーのページにあります。動作のために、アプリは次のものをあなたの端末のブラウザに保存しますが、その番号のほかは、どこにも送信しません。',
      items: [
        '最近開いた、または保存した楽譜 10 点までと、アプリの古いアドレスから移した楽譜：各ファイルのコピーと、最初のページの小さな画像。',
        '保存していない変更がある楽譜のコピー（5 分ごと。環境設定で変更できます）。楽譜を保存するか閉じると消えます。',
        '環境設定、ショートカット、パレット、ワークスペース。',
        'インストールしたプラグインと、あなたが許可したパソコンのファイルやフォルダーへのアクセス。',
        '音源。もう一度ダウンロードしないためです。',
        'パソコンの Chrome と Edge では、写真と PDF の変換プログラム（そこで変換するためにダウンロードした場合）。もう一度ダウンロードしないためです。',
        'ランダムな番号。ファイルを変換するときに作られ、毎日別のものに替わります。1 台の端末が 1 日に変換できる回数を制限するためだけに、ファイルと一緒に変換サービスへ送られます。',
      ],
      after: 'どれも、あなたかブラウザが削除するまで残ります。Safari は、訪問のないまま 7 日間使うと削除することがあります。大切な楽譜は、ファイルとして端末に保存してください。アプリの「ファイル」メニューにある「最近のファイルを消去」で、最近の楽譜を削除できます。すべてを削除する方法は、次の項目で説明します。',
    },
    remove: {
      heading: 'すべて削除するには',
      how: 'どのブラウザでも、各サイトが保存しているものを確認し、削除できます。melodraft.com を探してください。',
      routes: [
        'パソコンの Chrome：アドレスバーに chrome://settings/content/all と入力します。',
        'iPhone の Safari：設定 › アプリ › Safari › 詳細 › Webサイトデータ。',
        'パソコンの Firefox：アドレスバーに about:preferences#privacy と入力し、Cookie の項目を探します。',
        'そのほかのブラウザ：プライバシー設定。',
      ],
      again: 'melodraft.com のデータを削除すると、次の訪問でバナーがもう一度尋ねます。',
      app: 'ご注意：ブラウザによっては、サイトとアプリが melodraft.com としてまとめて表示されます。アプリのデータを削除すると、最近の楽譜とアプリが保存したコピーも消えます。先に、楽譜をファイルとして端末に保存してください。',
    },
    rights: {
      heading: 'あなたの権利',
      body: [
        'このサイトとアプリで Google アナリティクスが動くのは、あなたが同意した場合だけです。同意は、したときと同じくらい簡単に、いつでも取り消せます。取り消しても、すでに数えられた分は消えません。Cookie に結びついたデータは、最後の訪問から遅くとも 15 か月で Google アナリティクスが自動で削除し、合計の数字だけが残ります。',
        'EU の GDPR やブラジルの LGPD などの法律により、自分についてどんなデータがあるかを尋ね、訂正や削除を求めることができます。このサイトはあなたが誰かを知りません。Google アナリティクスであなたの訪問を探すには _ga の Cookie にある番号が必要ですので、メッセージに書いてください。お住まいの国のデータ保護機関に申し立てることもできます。',
      ],
    },
    contact: 'このサイトの責任者と、Cookie やあなたのデータについての連絡先：',
  },
  notFound: {
    title: 'ページが見つかりません | Melodraft',
    description: 'Melodraft のサイトに、このアドレスのページはありません。ホームに戻るか、アプリを開いてください。',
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
      homeDetail: 'Melodraft とは何か、何ができるか。',
      appDetail: '楽譜作成ソフトそのもの。無料で、登録も不要です。',
    },
  },
  consent: {
    label: 'Cookie',
    heading: 'この訪問を数えてもいいですか？',
    body: '同意すると、Google アナリティクスがこのサイトとアプリの訪問数、読まれたページ、アプリを開くクリック、アプリで使われた機能を数えるために Cookie を保存します。拒否すると、Google からは何も読み込みません。',
    accept: '同意する',
    decline: '拒否する',
    settings: 'Cookie の設定',
    status: 'このブラウザでの選択：',
    granted: '同意済み',
    denied: '拒否済み',
    none: 'まだ選択していません',
    change: '選択を変更する',
  },
  footer: {
    follow: 'Melodraft をフォロー',
    free: 'Melodraft は無料のオープンソースです。登録も有料プランもありません。',
    origin:
      'Melodraft は MuseScore Studio 4.7.6 のソースコードから作られています。そのライセンスは GPL-3.0 で、Melodraft も GPL-3.0 で提供されます。',
    affiliation: 'Melodraft は独立したプロジェクトで、Muse Group とは提携しておらず、Muse Group の承認も受けていません。',
    trademark: 'MuseScore は MuseScore Limited の商標です。ここでは Melodraft が何から作られているかを伝えるためだけに名前を挙げています。',
    source: '完全なソースコード',
    license: 'GNU General Public License v3.0（英語）',
  },
} satisfies Dict;
