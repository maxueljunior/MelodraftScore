import type { Dict } from './en';
import { CATALOG_NUMBER } from '../version.ts';

// Every key translated (task L8): no fallback to English, so `astro check` fails if one is missing.
export default {
  langName: '简体中文',
  langShort: '简体中文',
  nav: {
    label: '主菜单',
    home: '首页',
    whatItDoes: '功能',
    supporters: '谁在用',
    openSource: '开源',
    privacy: '隐私',
    cookies: 'Cookie 政策',
    languages: '语言',
    skip: '跳到“功能”',
    menu: '菜单',
  },
  cta: {
    open: '打开 Melodraft',
    note: '免费 · 无需注册',
    stickerVerb: '打开',
    stickerName: 'Melodraft',
    stickerNote: '免费 · 无需注册',
  },
  home: {
    title: 'Melodraft：免费乐谱编辑器，用 AI 把照片和音频变成乐谱',
    description: '在浏览器中输入和编辑乐谱，还能用 AI 把照片、PDF 或音频变成乐谱。电脑、平板和手机都能用。免费开源，无需注册，无需安装。',
    heading: '功能完整的乐谱编辑器，就在浏览器标签页里。',
    lead: '免费，无需注册，无需安装。',
    edition: '免费版',
    origin:
      '基于 MuseScore Studio 4.7.6 的源代码构建，采用 GPL-3.0 许可证。这是一个独立项目，与 Muse Group 没有关联，也未获得 Muse Group 的认可。',
    compat: {
      yes: '可在电脑、平板和手机上运行。',
      phone: '手机：已在 iPhone 上测试。',
      note: '无需安装。首次访问下载约 5 MB，第一次播放时还要再下载约 11 MB 的音色。之后会从浏览器缓存中打开。',
      /** On the first screen, under the notice: a link to the Convert file insert (task L65). */
      convert: '照片、PDF 或音频，用 AI 变成乐谱',
    },
    pull: '把应用从封套里拉出来',
    catalog: {
      number: '目录号',
      edition: '版本',
      editionValue: '免费',
      signUp: '注册',
      signUpValue: '无需',
      license: '许可证',
    },
    recordAlt:
      'Melodraft 在电脑、平板和手机大小的三个窗口中打开了《欢乐颂》：三个窗口里是同一份乐谱，电脑窗口中还有菜单、音符工具栏和面板。',
    videoLabel:
      'Melodraft 在电脑、平板和手机大小的窗口中播放《欢乐颂》：三个窗口中的播放光标同步走过前四个小节。',
    ogImageAlt:
      'Melodraft 的封面：印着名称和乐谱的钴蓝色唱片封套，真正的应用从中滑出，还有一张橙色的“打开 Melodraft”贴纸。照片、PDF 或音频，用 AI 变成乐谱。',
    play: '播放片段',
    pause: '暂停片段',
    soundOn: '打开声音',
    soundOff: '关闭声音',
    // Who uses Melodraft and approves of it (src/supporters.ts has the names and the links): that, and only what each one
    // says of themselves.
    supporters: {
      // The word joiner (U+2060) keeps 认可 whole where the heading takes two lines (320 px).
      heading: '使用并认\u2060可它的人',
      website: '网站',
      people: {
        alvaro: {
          role: '小提琴演奏者、小提琴教师。',
          approves: '他使用并推荐 Melodraft。',
          body: [
            'Álvaro 拥有音乐学位，并专修高等教育教学。他是 Orquestra Joseense 的成员，也是 Centro Musical Ysaÿe® 的创始人之一。',
            '他主持 La Folia 项目，以在线课程、教学内容和用于音乐学习的数字工具从事音乐教育。他的社交媒体账号共有 9 万多名关注者。',
          ],
          logoAlt: 'La Folia 的标志：黑底金环之中，一个带花饰的金色字母 L，配笔记本和羽毛笔。',
        },
      },
    },
    // The way to the Vitrine (docs/VITRINE.md): the wall where one sees oneself, after "Used and approved by", and the
    // invitation at the end of the guides. The button and the kinds of people are the Vitrine's own words (vitrine/src/i18n).
    vitrine: {
      heading: '在 Vitrine 展示自己',
      lead: 'Vitrine 是 Melodraft 展示音乐人的地方。你会有自己的主页，放上照片、联系方式和你演奏的乐器，让学生和乐队找到你。',
      label: '输入名字，看看效果',
      name: '你的名字',
      placeholder: '你的名字或乐队名',
      kind: '你的身份',
      small: '免费。只有发布的人才需要创建账号，编辑器仍然无需注册。',
      teach: {
        heading: '你教音乐吗？',
        lead: '让在你所在城市或线上找老师的人找到你。在 Melodraft 的 Vitrine 发布，免费。',
      },
    },
    // Convert file (task L63): the insert between “Used and approved by” and the obi. Only what the app does today,
    // checked against leve/src/convertTexts.ts and the band on the app’s Home (leve/src/i18n.ts, cvb…); the small print
    // agrees with privacy.convert. The picture is a drawing made from the app’s own engraving, and says so.
    convert: {
      spine: '转换文件',
      formats: '照片 · PDF · 音频',
      heading: '照片、PDF 或音频，用 AI 变成乐谱。',
      /** The words of the heading printed in cobalt, as they stand in it. */
      ai: '用 AI 变成',
      lead: 'AI 会读取页面或聆听录音，写出音符，并在新标签页中打开乐谱，可直接编辑、播放和导出。它会弄错一些音符，请检查一遍。',
      sourcesLabel: '可以放入的',
      beta: '测试版',
      // D1 to D5, in this order: a photo, a PDF, a piano recording, another instrument or a voice, a tab's sound.
      sources: [
        {
          title: '印刷乐谱的照片',
          detail: '用手机拍下的页面图片。',
          tag: '照片',
          caption: '左边是手机照片里的印刷页面；右边是同样的小节在 Melodraft 中的乐谱。',
        },
        {
          title: 'PDF',
          detail: '下载的或扫描的。',
          tag: 'PDF',
          caption: '左边是扫描的 PDF 页面；右边是同样的小节在 Melodraft 中的乐谱。',
        },
        {
          title: '钢琴录音',
          detail: '最准确，生成钢琴谱。',
          tag: '钢琴',
          caption: '左边是钢琴的声音；右边是 Melodraft 写出的钢琴谱。',
        },
        {
          title: '其他乐器或人声',
          detail: '听到的每件乐器各一行谱表：可供修改的好草稿。',
          tag: '音频',
          caption: '左边是小提琴的声音；右边是一行谱表，Melodraft 为每件乐器各写一行。',
        },
        {
          title: '另一个标签页的声音',
          detail: '录下标签页中播放的声音：仅限电脑上的 Chrome 和 Edge。',
          tag: '标签页',
          caption: '左边是正在播放的标签页的声音；右边是 Melodraft 写出的乐谱。',
        },
      ],
      captionLead: '拖动这条线。',
      drawing: '这是用应用自己的刻谱制作的示意图。',
      drag: '拖动',
      slider: '放入的内容与乐谱之间的分界线',
      value: '{in} {a}%，乐谱 {b}%',
      score: '乐谱',
      youtube: {
        heading: '想用 YouTube 视频？无法粘贴链接。',
        steps: ['选择你已有的音频或视频文件。', '或者在电脑上的 Chrome 或 Edge 中，录制视频标签页的声音。'],
      },
      fine: '照片、PDF 和音频会发送到 Melodraft 的转换服务，不会用来训练 AI。它们在转换后即被删除，除非你选择发送给我们以帮助改进。在电脑上的 Chrome 和 Edge 中，照片和 PDF 也可以直接在浏览器里转换。',
      privacy: '发送了什么，保留多久',
      // The stamp's three lines: it opens the app's Home, where the Convert file band is (DESIGN.md, the One Sticker Rule).
      stamp: { verb: '转换', name: '文件', note: '免费 · 无需账户' },
    },
    sides: {
      heading: '功能',
      intro: '桌面版的排版、菜单和快捷键，配上为电脑、平板和手机设计的界面。',
      a: {
        side: 'A 面',
        title: '写谱',
        tracks: [
          {
            title: '完整的音符输入',
            detail: '音符、连音、力度和演奏法记号，用键盘、面板或属性面板输入。',
          },
          {
            title: '音乐上的文字',
            detail: '歌词、和弦符号和文本，以及在乐谱中途改变调号、拍号和速度。',
          },
          {
            title: '新建乐谱，从空白或模板开始',
            detail: '新建乐谱向导，带有桌面版的 41 个模板，分在同样的八个类别里。',
          },
          {
            title: '分谱',
            detail: '生成分谱，分别编辑，全部保存在同一个文件里。',
          },
          {
            title: '所有面板',
            detail: '面板、属性、时间轴、钢琴键盘、导航器、历史记录、选择过滤器、主面板和工作区。',
          },
          {
            title: 'MIDI 键盘',
            detail: '用连接到电脑的键盘弹奏输入音符。Safari 除外，它不向网页提供 MIDI。',
          },
          {
            title: '用手指，或用笔',
            detail: '在平板和手机上：更大的按钮、用于输入音符的触控按键、长按打开右键菜单，以及像鼠标一样使用的笔。',
          },
          {
            title: '插件',
            detail: '桌面版自带的七个插件，以及你自己安装的插件。',
          },
        ],
      },
      b: {
        side: 'B 面',
        title: '聆听与分享',
        tracks: [
          {
            title: '播放',
            detail: '从头、从某个音符或从选区开始播放，支持循环、节拍器、预备拍和播放速度。',
          },
          {
            title: '混音器',
            detail: '每件乐器的音量、声像、静音和独奏，它的音色，以及混响和电平表。',
          },
          {
            title: '你的文件归你所有',
            detail: '能打开桌面版能打开的文件，从 .mscz 和 MusicXML 开始，并保存回你的设备；也可以选择保存到你自己的 Google Drive 或 OneDrive。打开和保存都不会向我们发送任何内容。',
          },
          {
            title: '导出',
            detail: 'PDF、PNG、SVG、MIDI、MusicXML、MEI、MNX、盲文和 LRC。',
          },
          {
            title: '音频和视频',
            detail: 'MP3、WAV、OGG、FLAC 和 AAC，以及乐谱播放时的 MP4 视频。',
          },
          {
            title: '打印',
            detail: '通过浏览器的打印对话框，页面与桌面版相同。',
          },
          {
            title: '自动保存',
            detail: '每五分钟在浏览器里保留一份副本。如果标签页在保存之前关闭，下次访问时会把它找回来。',
          },
          {
            title: '七种语言',
            detail: '界面提供英语、葡萄牙语、西班牙语、法语、德语、日语和中文。',
          },
        ],
      },
    },
    obi: [CATALOG_NUMBER, '免费', '无需注册', '无需安装', '电脑、平板和手机', 'GPL-3.0'],
    faq: {
      side: 'C 面',
      title: '常见问题',
      items: [
        {
          q: 'Melodraft 是什么？',
          a: 'Melodraft 是一款在浏览器标签页中运行的免费乐谱编辑器，电脑、平板和手机都能用。它基于 MuseScore Studio 4.7.6 的源代码构建：同样的排版、同样的文件、同样的菜单和快捷键，界面则是自己的。',
        },
        {
          q: 'Melodraft 免费吗？',
          a: '是的。Melodraft 免费且开源，采用 GPL-3.0 许可证。无需注册，没有账户，也没有付费方案。只有在 Vitrine（面向音乐人的页面）发布个人资料的人，才需要在那里创建账户。',
        },
        {
          q: '需要安装什么吗？',
          a: '不需要。Melodraft 在浏览器中打开。首次访问下载约 5 MB，第一次播放时还要再下载约 11 MB 的音色。之后会从浏览器缓存中打开。',
        },
        {
          q: '能在 Chromebook、平板或手机上用吗？',
          a: '能。可以在电脑、平板和手机上使用，有更大的按钮、用于输入音符的触控按键，以及像鼠标一样使用的触控笔。它能在 Chromebook 的浏览器 Chrome 中运行，但还没有在 Chromebook 上测试过。测试所用的手机是 iPhone。',
        },
        {
          q: '能打开 MuseScore 文件吗？',
          a: '能。桌面版能打开的文件，Melodraft 都能打开，包括 .mscz 和 MusicXML，并保存回你的设备。',
        },
        {
          q: '能把照片、PDF 或音频变成乐谱吗？',
          a: '能，用的是 AI。Melodraft 有免费的 AI 乐谱转换功能：在应用中，“文件 › Convert file”会读取印刷乐谱的照片或 PDF，或聆听录音，并在新标签页中打开可编辑的乐谱。音频中钢琴最准确；其他乐器和人声得到的是草稿。AI 会弄错一些音符，使用前请检查乐谱。每天的转换次数有上限。',
        },
        {
          q: 'Melodraft 在哪里使用 AI？',
          a: '只用于转换文件。AI 模型读取照片或 PDF，或聆听音频，并写下其中的音符：它们不作曲。编辑、排版和播放都不使用 AI。你转换的文件不会用来训练任何 AI。它们随后会被删除，除非你选择发送给我们以帮助改进。',
        },
        {
          q: '可以导出哪些格式？',
          a: 'PDF、PNG、SVG、MIDI、MusicXML、MEI、MNX、盲文和 LRC；音频可导出 MP3、WAV、OGG、FLAC 和 AAC；还可以导出乐谱播放时的 MP4 视频。',
        },
        {
          q: '我的乐谱保存在哪里？',
          a: '保存在你自己的设备上；也可以选择保存在你自己的 Google Drive 或 OneDrive 中。无论哪种方式，打开和保存都不会向我们发送任何内容。如果在保存前关闭了标签页，下次访问时会提供最近的副本，浏览器每五分钟保留一份。',
        },
        {
          q: '我可以在另一台电脑上打开我的乐谱吗？',
          a: '可以。点击“保存”旁边的箭头，把乐谱保存到你的 Google Drive 或 OneDrive，然后在另一台电脑上，从主页中同名的标签打开。这不是同步：只有你点击“保存”时，更改才会保存到那里。',
        },
        {
          q: '浏览器版少了什么？',
          a: 'Muse Sounds 和 Muse Sampler、VST 插件、Muse Hub、你自己的 SoundFont，以及 MuseScore.com 和 Audio.com 账户，连同它们的云端保存和发布。',
        },
        {
          q: 'Melodraft 就是 MuseScore 吗？',
          a: '不是。Melodraft 是一个独立项目，基于采用 GPL-3.0 许可证的 MuseScore Studio 4.7.6 源代码构建。它与 Muse Group 没有关联，也未获其认可。',
        },
      ],
    },
    notes: {
      heading: '封套文字',
      body: [
        '有些电脑不允许安装任何东西：学校的电脑、办公室的电脑、Chromebook、平板。Melodraft 就是为它们准备的。它是在浏览器标签页里运行的功能完整的乐谱编辑器，在手机上也能随身使用。',
        '它不是仿制品。Melodraft 基于 MuseScore Studio 4.7.6 的源代码构建，该源代码采用 GPL-3.0 许可证，Melodraft 同样采用 GPL-3.0 许可证。记谱和声音来自该程序自身的引擎，外面的界面则是 Melodraft 自己的。完整源代码在本项目的 GitHub 仓库中。',
        '它免费开源。无需注册，也没有付费方案。你的乐谱从你的设备打开，并保存回你的设备，或保存到你自己的 Google Drive 或 OneDrive。',
        'Melodraft 是一个独立项目，与 Muse Group 没有关联，也未获得 Muse Group 的认可。',
      ],
      absent: '浏览器中没有的：Muse Sounds 和 Muse Sampler、VST 插件、Muse Hub、你自己的 SoundFont，以及 MuseScore.com 和 Audio.com 账户，连同它们的云端保存和发布。',
      source: '获取完整源代码',
      more: '开源与许可证',
      trademark: 'MuseScore 是 MuseScore Limited 的商标。这里提到这个名称，只是为了说明 Melodraft 的来源。',
    },
    close: {
      heading: '无需安装。无需付费。',
    },
  },
  openSource: {
    title: '开源与许可证 | Melodraft',
    description: 'Melodraft 免费开源，采用 GPL-3.0 许可证，基于 MuseScore Studio 4.7.6 的源代码构建。在哪里获取完整源代码。',
    heading: '开源与许可证',
    lead: 'Melodraft 免费开源。无需注册，也没有付费方案。',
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
      body: ['Melodraft 不收任何费用。无需注册，没有账户，也没有付费方案：打开应用就能开始写谱。'],
    },
    origin: {
      heading: '它从哪里来',
      body: [
        'Melodraft 基于 MuseScore Studio 4.7.6 的源代码构建。MuseScore Studio 是自由开源的打谱软件，采用 GPL-3.0 许可证。该程序的记谱引擎和声音引擎通过 WebAssembly 在浏览器标签页中运行，外面是本项目制作的界面。',
        'Melodraft 同样采用 GPL-3.0 许可证。你可以在该许可证的条款下使用、研究、分享和修改它。它不提供任何担保。',
      ],
      absent: '浏览器中没有的：Muse Sounds 和 Muse Sampler、VST 插件、Muse Hub、你自己的 SoundFont，以及 MuseScore.com 和 Audio.com 账户，连同它们的云端保存和发布。',
    },
    source: {
      heading: '完整源代码',
      body: 'Melodraft 的完整源代码采用 GPL-3.0 许可证，存放在本项目的 GitHub 仓库中。',
      link: '获取完整源代码',
    },
    independent: {
      heading: '独立项目',
      body: ['Melodraft 是一个独立项目，与 Muse Group 没有关联，也未获得 Muse Group 的认可。'],
    },
    names: {
      heading: '名称',
      body: [
        'Melodraft 是本项目的名称。MuseScore 是 MuseScore Limited 的商标。这里只在文字中使用这个名称，用来说明 Melodraft 的来源，不使用任何 MuseScore 标志。',
      ],
    },
    license: '阅读 GNU General Public License v3.0（英文）',
  },
  // The guide pages (task L41), written for what people search for in this language. Only the facts of en.ts.
  guides: {
    heading: '单曲',
    intro: '一页回答一个问题。',
    plates: {
      scan: {
        label: '一页乐谱的照片，以及由它生成的乐谱，逐小节对照',
        photo: '照片',
        score: '乐谱',
        again: '重新读取',
        previous: '上一小节',
        next: '下一小节',
        bar: '第 {n} 小节，共 {total} 小节',
        captionLead: '在照片或乐谱中选一个小节。',
        caption: '它会在两边同时亮起，和应用里一样。这张印刷页面的照片是模拟的；乐谱是转换功能根据这张图片写出的，没有修改过。',
      },
      audio: {
        label: '一段钢琴录音，以及由它生成的乐谱',
        play: '播放',
        pause: '暂停',
        position: '录音中的位置',
        clock: '{now}，共 {total}',
        captionLead: '点按“播放”：听到哪个音符，就写出哪个音符。',
        caption: '录音是佩措尔德的一首小步舞曲，由应用自带的钢琴演奏；乐谱是转换功能根据这个文件写出的，没有修改过。',
      },
      online: {
        label: '可以试写的五线谱和钢琴',
        hear: '听一听',
        stop: '停止',
        again: '重新开始',
        keys: '钢琴键',
        written: '{note}：第 {n} 个音符，共 {total} 个',
        captionLead: '按琴键，写音符。',
        caption: '按下第一个琴键后，键盘上的 A 到 G 也能用。浅色的音符是《欢乐颂》：可以跟着写，也可以写自己的旋律。点一下就能打开完整的编辑器。',
      },
    },
    pages: {
      scan: {
        title: 'PDF 或照片转乐谱，免费在线识谱 | Melodraft',
        description: '用 AI 把印刷乐谱的 PDF 或照片变成可以编辑、播放并导出为 MusicXML 的乐谱，就在浏览器里。免费，无需注册。',
        heading: 'PDF 或照片转乐谱',
        lead: 'AI 读取印刷的页面并写出音符，随后即可检查、播放和修改。',
        link: '把 PDF 或照片转成乐谱',
        facts: [
          { term: '支持', value: 'PDF、JPG、PNG' },
          { term: '得到', value: '可编辑的乐谱' },
          { term: '价格', value: '免费' },
          { term: '注册', value: '无需' },
        ],
        figure: {
          alt: '转换《致爱丽丝》照片后的 Melodraft：中间是乐谱，旁边的原件面板里是照片，同一小节在两边都有标记。',
          caption: '应用中的画面：乐谱、旁边的原件，以及在两边都标出的同一小节。',
        },
        entries: [
          {
            heading: '如何转换',
            steps: [
              '打开 Melodraft，点按“转换文件”。',
              '点按“选择”，选一个 PDF，或最多 10 张页面照片。在手机上，“拍照”会打开相机。',
              '点按“转换”。乐谱会在新标签页中打开，旁边就是原件。',
            ],
          },
          {
            heading: '对照原件检查',
            body: ['AI 会弄错一些音符。在乐谱或原件中选中一个小节，它会在两边同时标出，很容易找到错处。就地改正，再播放听听结果。'],
          },
          {
            heading: '能识别什么',
            body: [
              '印刷乐谱中的音符和休止符、谱号、调号、拍号、标题和印出的速度。也能识别拉丁字母的歌词，并把每个音节放在对应的音符下方，个别音节可能需要修改。中文歌词目前还不能识别，需要你自己输入。',
              '想拍好照片，请从正上方拍下整页，光线要充足。拍屏幕的效果不如拍纸张。',
            ],
          },
          {
            heading: '文件会去哪里',
            body: [
              '文件会发送到 Melodraft 的转换服务，转换后即被删除，除非你选择发送给我们以帮助改进。它不会用来训练 AI。在电脑上的 Chrome 和 Edge 中，照片和 PDF 也可以直接在浏览器里转换。',
              '无需账户，也无需付费，只有每天的转换次数限制。',
            ],
          },
        ],
        question: {
          q: '怎样把 PDF 转成 MusicXML？',
          a: '转换 PDF，检查乐谱，然后点按“导出”并选择 MusicXML。在同一个窗口里，还可以导出为 MIDI、MP3 或清晰的 PDF。',
        },
      },
      audio: {
        title: '音频转乐谱，AI 免费在线扒谱 | Melodraft',
        description: '用 AI 把钢琴、人声或其他乐器的录音变成可编辑的乐谱，就在浏览器里。支持 MP3、WAV、FLAC 和 M4A。免费，无需注册。',
        heading: '录音转乐谱',
        lead: 'AI 聆听录音并写出音符：一份可以修改、播放和打印的初稿。',
        link: '把音频转成乐谱',
        facts: [
          { term: '支持', value: 'MP3、WAV、FLAC、M4A、AAC 和视频' },
          { term: '时长', value: '最长 10 分钟' },
          { term: '价格', value: '免费' },
          { term: '注册', value: '无需' },
        ],
        figure: {
          alt: 'Melodraft 的音频转乐谱窗口：已选的文件，以及音频里演奏的是什么这个问题的三个答案：钢琴、人声和其他乐器。',
          caption: '应用中的画面：选好文件，说明里面演奏的是什么。',
        },
        entries: [
          {
            heading: '如何转换',
            steps: [
              '打开 Melodraft，点按“转换文件”。',
              '点按“选择”，选一个不超过 10 分钟的 MP3、WAV、FLAC、M4A（iPhone 语音备忘录的格式）或 AAC 文件，或者 MP4、MOV、M4V、WEBM 视频。',
              '说明里面演奏的是什么：“钢琴”“人声”或“其他乐器”，然后点按“转换”。乐谱会在新标签页中打开。',
            ],
          },
          {
            heading: '什么效果最好',
            body: [
              '钢琴最准确，会生成钢琴谱。人声适合一个人独唱、没有伴奏的录音。',
              '其他乐器会各占一行谱表：弦乐、管乐、合唱或乐队。乐器越少，效果越好。',
            ],
          },
          {
            heading: '一份初稿，不是定稿',
            body: [
              '音频转换还是测试版，AI 会弄错一些音符和节奏。乐谱会在功能完整的编辑器中打开：播放它，和录音对照，改正需要改的地方。',
              '确认无误后，可以打印，或导出为 PDF、MusicXML 或 MIDI。',
            ],
          },
          {
            heading: '文件会去哪里',
            body: [
              '文件会发送到 Melodraft 的转换服务，转换后即被删除，除非你选择发送给我们以帮助改进。它不会用来训练 AI。如果是视频，只发送声音：画面留在你的设备上。',
              '无需账户，也无需付费，只有每天的转换次数限制。',
            ],
          },
        ],
        question: {
          q: '能把 YouTube 视频转成乐谱吗？',
          a: '无法粘贴链接。可以选择你已有的音频或视频文件，或者在电脑上的 Chrome 或 Edge 中，用“录制标签页”录下正在播放视频的标签页的声音。',
        },
      },
      online: {
        title: '在线制作乐谱，免费打谱，无需注册 | Melodraft',
        description: '在功能完整的在线打谱软件里写谱：音符、歌词、和弦、分谱和播放，就在浏览器里。免费，无需注册，无需安装。',
        heading: '在线写谱',
        lead: '先在这里试一试，再打开完整的编辑器：免费，无需账户。',
        link: '在线写谱',
        facts: [
          { term: '运行环境', value: '浏览器' },
          { term: '保存为', value: '.mscz' },
          { term: '价格', value: '免费' },
          { term: '注册', value: '无需' },
        ],
        figure: {
          alt: 'Melodraft 在一份新乐谱中输入《欢乐颂》的开头几个音符：时值工具栏、面板，以及带输入光标的五线谱。',
          caption: '同样的开头几个音符，在应用里。',
        },
        entries: [
          {
            heading: '你的第一份乐谱',
            steps: [
              '打开 Melodraft，点按“新建乐谱”。选择一个模板，或自己选乐器。',
              '按 N，选择时值，用 A 到 G 键输入音符。在手机或平板上，点按字母即可。',
              '播放，听听效果。',
            ],
          },
          {
            heading: '功能完整的打谱软件',
            body: [
              '连音、力度记号、歌词、和弦符号、六线谱和分谱，还有播放和混音器。Melodraft 基于 MuseScore Studio 4.7.6 的源代码构建，菜单和快捷键都一样。',
            ],
          },
          {
            heading: '你的音乐归你',
            body: ['你写的内容留在自己的设备上；如果你保存到 Google Drive 或 OneDrive，就留在你自己的账户里：不会发送给我们。可以保存为 .mscz，打印，或导出为 PDF、MusicXML、MIDI 或 MP3。'],
          },
          {
            heading: '任何屏幕都能用',
            body: ['电脑、平板和手机上是同一个编辑器。首次访问下载约 5 MB，第一次播放时还要再下载约 11 MB 的音色。'],
          },
        ],
        question: {
          q: '乐谱数量有限制吗？',
          a: '没有。乐谱就是你自己的文件，在你的设备上，或在你的 Google Drive 或 OneDrive 中，想写多少就写多少。Melodraft 免费且开源，也无需创建账户。',
        },
      },
      mscz: {
        title: '在浏览器中免费打开 .mscz 文件 | Melodraft',
        description: '在线打开 .mscz 乐谱，电脑、平板和手机都能用。查看、播放、编辑，再保存回去。免费，无需注册。',
        // A word joiner inside 打开: the heading never breaks the word in two.
        heading: '用浏览器打⁠开 .mscz 文件',
        lead: '查看乐谱、播放、修改，再保存回去，无需安装任何东西。',
        link: '打开 .mscz 文件',
        facts: [
          { term: '可打开', value: '.mscz' },
          { term: '可保存', value: '.mscz' },
          { term: '价格', value: '免费' },
          { term: '注册', value: '无需' },
        ],
        figure: {
          alt: 'Melodraft 打开了 ode-to-joy.mscz 并正在播放：排好版的乐谱，播放光标位于第一小节末尾，旁边是符号面板。',
          caption: '在 Melodraft 中打开并播放的 .mscz 文件。',
        },
        entries: [
          {
            heading: '如何打开',
            steps: [
              '打开 Melodraft，首先看到的是你的乐谱。',
              '点击“打开其他文件”，选择 .mscz 文件。在电脑上，也可以把文件拖到页面上。',
              '乐谱会像印刷的一样按页显示。点击播放即可聆听，也可以直接开始编辑。',
            ],
          },
          {
            heading: '同样的页面',
            body: [
              '.mscz 文件是由 MuseScore Studio 保存的乐谱。Melodraft 基于 MuseScore Studio 4.7.6 的源代码构建，因此读取文件、排出页面的正是该程序自身的引擎。',
              '旧版本保存的文件也能打开。',
            ],
          },
          {
            heading: '保存回去',
            body: [
              '保存时，会把 .mscz 文件写入你的设备。在电脑上的 Chrome 和 Edge 中，你可以选择保存位置；在其他浏览器中，文件会进入下载文件夹。这样保存不会上传任何内容。',
              '你也可以把乐谱导出为 PDF、MusicXML、MIDI 或音频。',
            ],
          },
          {
            heading: '保存到 Google Drive 或 OneDrive',
            steps: [
              '点击“保存”旁边的箭头，选择 Google Drive 或 OneDrive。',
              '在打开的页面上登录并授权 Melodraft。乐谱会保存到你自己账户中名为 Melodraft 的文件夹。',
              '之后，“保存”会写入同一个文件。在另一台设备上，从主页的 Google Drive 或 OneDrive 标签打开。',
            ],
          },
        ],
        question: {
          q: '打开 .mscz 文件需要安装软件吗？',
          a: '不需要。Melodraft 自己就能在浏览器中打开文件。它没有 Muse Sounds 和 VST 插件，所以用到它们的乐谱会用 Melodraft 自带的音色播放。',
        },
      },
      chromebook: {
        title: 'Chromebook 上的免费在线打谱软件 | Melodraft',
        description: '适用于 Chromebook 的在线打谱软件，功能完整，就在浏览器标签页里。写谱、播放、打印和导出。免费，无需注册，无需安装。',
        heading: 'Chromebook 上的打谱软件',
        lead: '在浏览器标签页中打开：无需安装，也无需创建账户。',
        link: '在 Chromebook 上写谱',
        facts: [
          { term: '运行环境', value: '浏览器' },
          { term: '首次访问', value: '约 5 MB' },
          { term: '价格', value: '免费' },
          { term: '注册', value: '无需' },
        ],
        figure: {
          alt: 'Melodraft 的新建乐谱窗口，显示模板：从通用到管弦乐的八个类别，以及页面预览。',
          caption: '从 41 个模板之一新建乐谱。',
        },
        entries: [
          {
            heading: '无需安装',
            body: [
              '学校或单位的 Chromebook 可能不允许你添加软件。Melodraft 是一个网页：打开就能开始写谱。',
              '首次访问下载约 5 MB，第一次播放时还要再下载约 11 MB 的音色。之后会从浏览器缓存中打开。打开时仍需要联网。',
            ],
          },
          {
            heading: '功能完整的打谱软件',
            body: [
              '音符、连音、力度记号、歌词、和弦符号和分谱，还有播放和混音器。菜单和快捷键来自桌面软件 MuseScore Studio 4.7.6，Melodraft 正是基于它的源代码构建的。',
            ],
          },
          {
            heading: '交作业',
            body: ['把乐谱保存在 Chromebook 上或你的 Google Drive 中，打印出来，或导出为 PDF、MusicXML、MIDI 或 MP3。乐谱不会发送给我们。如果使用学校的 Google 账户，可能需要学校先允许使用 Google Drive。'],
          },
        ],
        question: {
          q: '能在学校管理的 Chromebook 上用吗？',
          a: '只要学校允许浏览器打开这个页面，应该就能用：不需要添加扩展程序，也不需要添加软件。Melodraft 已在电脑上的 Chrome 中检查过，还没有在 Chromebook 上检查过。',
        },
      },
      tablet: {
        title: 'iPad 和平板上的免费打谱软件 | Melodraft',
        description: '在 iPad 或其他平板上，用手指或触控笔写谱。在浏览器中运行的功能完整的打谱软件。免费，无需注册，无需安装。',
        heading: 'iPad 和平板上的打谱软件',
        lead: '用手指或触控笔，在浏览器中写谱。',
        link: '在 iPad 或平板上写谱',
        facts: [
          { term: '输入方式', value: '手指或触控笔' },
          { term: '运行环境', value: '浏览器' },
          { term: '价格', value: '免费' },
          { term: '注册', value: '无需' },
        ],
        figure: {
          alt: 'Melodraft 在横放的 iPad 大小的窗口中输入音符：工具栏下面是一排大按键，有 C 到 B 的音符、休止符和箭头，再往下是乐谱。',
          caption: '在 iPad 大小的窗口中，用触控按键输入音符。',
        },
        entries: [
          {
            heading: '为手指准备的按键',
            body: [
              '先选时值，再点音名，或点五线谱上要放音符的位置。箭头可以把音符上移或下移，还有输入休止符和删除的按键。',
              '在触摸屏上，按钮会更大，长按会打开右键菜单，触控笔的用法和鼠标一样。',
            ],
          },
          {
            heading: '文件留在你手里',
            body: ['从平板上，或从你的 Google Drive 或 OneDrive 中打开 .mscz 或 MusicXML 文件，完成后再保存回去。在 Safari 中，保存到平板的文件会进入下载文件夹。你的乐谱不会发送给我们。'],
          },
          {
            heading: '使用前须知',
            body: [
              'Safari 不向网页提供 MIDI，所以 MIDI 键盘在那里不能用。',
              '测试过 Melodraft 的设备是 iPhone，使用 Safari。平板界面是在电脑浏览器中按 iPad 的大小检查的，还没有在 iPad 上检查过。',
            ],
          },
        ],
        question: {
          q: 'App Store 里有可以下载的应用吗？',
          a: '没有。Melodraft 在浏览器中运行，不需要从商店下载任何东西。打开页面就能开始写谱。',
        },
      },
      export: {
        title: '把乐谱导出为 PDF、MIDI 或 MP3，免费 | Melodraft',
        description: '在浏览器中把 .mscz 或 MusicXML 乐谱转换为 PDF、MIDI、MP3、WAV 等格式。不会上传任何内容。免费，无需注册。',
        heading: '把乐谱导出为 PDF、MIDI 或 MP3',
        lead: '在浏览器标签页中打开乐谱，导出成你需要的格式。',
        link: '导出为 PDF、MIDI 或 MP3',
        facts: [
          { term: '页面', value: 'PDF、PNG、SVG' },
          { term: '声音', value: 'MP3、WAV、MIDI' },
          { term: '价格', value: '免费' },
          { term: '注册', value: '无需' },
        ],
        figure: {
          alt: '乐谱上方的 Melodraft 导出窗口：左边是要导出的分谱，右边是格式（PDF）及其设置。',
          caption: '导出窗口：选择分谱，选择格式。',
        },
        entries: [
          {
            heading: '如何导出',
            steps: [
              '打开 Melodraft，再打开你的乐谱：.mscz、MusicXML、MIDI 等。',
              '点击“导出”，选择格式和分谱。',
              '点击窗口中的“导出…”。文件会保存到你的设备上。',
            ],
          },
          {
            heading: 'PDF，用于纸面',
            body: [
              '可以导出整份乐谱，也可以把每个分谱导出为单独的文件，或把所有分谱放进同一个文件。PNG 和 SVG 会把每一页导出为图片。',
              '想马上打印，就用“打印”：它会打开浏览器的打印对话框。',
            ],
          },
          {
            heading: 'MIDI 和 MusicXML，用于其他软件',
            body: ['MIDI 把音符带到音序器，MusicXML 把乐谱带到其他打谱软件。还有 MEI、MNX、盲文和 LRC。'],
          },
          {
            heading: '音频和视频',
            body: ['MP3、WAV、OGG、FLAC 和 AAC，声音与你在应用里听到的一样，还有乐谱播放时的 MP4 视频。制作视频所需的时间是音乐时长的数倍。'],
          },
        ],
        question: {
          q: '转换时会上传我的乐谱吗？',
          a: '不会。文件在你的浏览器中、在你自己的设备上生成，不会上传任何内容。',
        },
      },
      musicxml: {
        title: '把 MusicXML 转换为可编辑的乐谱，免费 | Melodraft',
        description: '在浏览器中打开 MusicXML 文件（.musicxml、.xml 或 .mxl），得到可以播放、编辑和打印的乐谱。免费，无需注册，无需安装。',
        heading: '把 MusicXML 转换为可编辑的乐谱',
        lead: '在浏览器中打开文件，它就变成一页页乐谱，可以播放，也可以修改。',
        link: '把 MusicXML 转换为乐谱',
        facts: [
          { term: '可打开', value: '.musicxml、.xml、.mxl' },
          { term: '可保存', value: '.mscz' },
          { term: '价格', value: '免费' },
          { term: '注册', value: '无需' },
        ],
        figure: {
          alt: 'Melodraft 打开了 ode-to-joy.musicxml：乐谱中选中了一个小节，旁边的属性面板显示可以修改的内容。',
          caption: '在 Melodraft 中打开的 MusicXML 文件，选中了一个小节。',
        },
        entries: [
          {
            heading: '如何转换',
            steps: [
              '打开 Melodraft，点击“打开其他文件”，选择 .musicxml、.xml 或 .mxl 文件。',
              '修改需要改的地方：音符、调号、拍号、歌词、和弦符号、乐器、分谱和版面。',
              '保存为 .mscz，或导出为 PDF、MIDI、音频，也可以再导出为 MusicXML。',
            ],
          },
          {
            heading: '文件从哪里来',
            body: ['MusicXML 是打谱软件之间交换乐谱所用的格式。如果你的软件能导出这种格式，就可以用这个文件把乐谱带到 Melodraft。'],
          },
          {
            heading: '检查一遍',
            body: ['MusicXML 记录的更多是音符，而不是页面，所以间距和换行可能与原来的软件不同。打印前请检查一下。'],
          },
        ],
        question: {
          q: '能识别 PDF 或乐谱照片吗？',
          a: '能，用的是 AI。在应用中，“文件 › Convert file”可以把 PDF 或印刷乐谱的照片转换为可编辑的乐谱，并在新标签页中打开：请对照原页检查。MusicXML、MIDI 和 .mscz 这类包含音符本身的文件可以直接打开，无需转换。',
        },
      },
    },
  },
  privacy: {
    title: '隐私 | Melodraft',
    description: '只有在你接受 Cookie 后，Melodraft 的网站和应用才会加载 Google Analytics。说明届时会记录什么、文件转换会发送什么，以及如何更改你的选择。',
    descriptionNone: 'Melodraft 网站不设置 Cookie，也不加载任何分析工具。没有注册、没有表单，也没有广告。',
    heading: '隐私',
    lead: {
      analytics: '没有你的同意，就没有统计分析。',
      none: '没有 Cookie，也没有统计分析。',
    },
    facts: {
      cookies: 'Cookie',
      cookiesAnalytics: '1 个，接受后 3 个',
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
        '第一次访问时，横幅会询问 Google Analytics 能否设置 Cookie。“接受”和“拒绝”一样大；在任何国家，你回答之前都不会加载 Google Analytics。',
        '你的回答保存在此浏览器中，对本网站、应用和 Vitrine 都有效。可以在这里、通过每页底部和应用“主页”底部的“Cookie 设置”，或通过 Vitrine 底部的“Cookie”更改。接受之后再拒绝，会停止 Google Analytics 并删除它的 Cookie。',
      ],
    },
    analytics: {
      heading: '如果你接受',
      body: [
        '本网站会加载 Google 的服务 Google Analytics 4。它记录你在这里打开的页面及时间、打开应用或 Vitrine 的点击、你从哪个网站过来、你的语言、设备和浏览器的类型、屏幕大小，以及 Google 根据你的 IP 地址推算出的大致位置（国家和城市）。Google Analytics 不会记录或存储 IP 地址。',
        '应用也会加载它。在应用中，它记录应用被打开、打开的时间和使用时长、用到了哪些功能（新建乐谱、打开或导出的乐谱的格式（如 PDF 或 MusicXML）、播放、内置插件的名称、把文件转换为乐谱），以及同样的设备、语言和位置信息。关于转换，只记录它已开始、完成或失败，文件的类型（图片、PDF、音频文件或标签页录音；是否为钢琴），在哪里转换（转换服务或浏览器），失败的原因（取自固定的列表，例如服务已满或没有找到音乐），以及你给结果的“很好”或“很差”。它还记录支持页面被打开以及从哪里打开（support_open），以及 Pix 代码被复制（巴西葡萄牙语，support_copy）或 Ko-fi 链接被打开（其他语言，support_kofi）；不记录你是否付款，因为应用并不知道。不会向 Google Analytics 发送你乐谱或你转换的文件的任何内容：名称、标题和内容都不会。它还记录导出后出现了 Vitrine 的邀请（vitrine_offer），以及 Vitrine 被打开和从哪里打开（vitrine_open）。在 Vitrine 中，它记录打开的页面类型，以及是否有人发布、送星、分享或打开联系方式；从不记录看了哪个主页或搜索了什么。',
        '广告功能已关闭：Google 信号和广告个性化均已停用，也不授予任何广告方面的同意。这些数字只显示有多少人访问、读了哪些页面、有多少人使用应用，以及用到了应用的哪些功能。',
      ],
      google: 'Google 如何使用来自使用其服务的网站的信息',
    },
    declined: {
      heading: '如果你拒绝',
      body: [
        '不会加载 Google Analytics，也不会设置它的 Cookie；只保存你的回答。网站和应用照常使用。',
      ],
    },
    none: {
      heading: '没有 Cookie',
      body: [
        '本网站不设置 Cookie，也不加载任何分析工具。',
      ],
    },
    convert: {
      heading: '将文件转换为乐谱',
      body: [
        '在应用中，“文件 › Convert file”可以把照片、PDF 或音频文件转换为乐谱。为此，你选择的文件会发送到 Melodraft 的转换服务 convert.melodraft.com：这是一台服务器上的程序，服务器由本网站的负责人向 Hostinger 租用，并由 Cloudflare 传送。读取或聆听它的 AI 就运行在这台服务器上：文件不会发送到其他任何 AI 服务。所有音频都会发送到那里，无论是钢琴还是其他乐器或人声；用“录制标签页”（电脑上的 Chrome 和 Edge）录下的标签页声音也是如此，它会先变成一个音频文件。如果是视频，应用会先在你的设备上取出声音，只发送声音，你选择把文件发送给我们时也是如此：画面不会离开你的设备。只有在电脑上的 Chrome 和 Edge 中，照片或 PDF 才可能直接在浏览器里转换：在这样更快或服务无法接收时会这样做，此时文件不会离开你的设备，除非你像下文所说的那样随反馈一起发送给我们。',
        '你为转换而发送的内容在转换结束时，或在你取消时，就会被删除。它不会用来训练任何 AI。转换得到的乐谱在应用下载后立即删除；如果应用一直没有下载，则在完成 30 分钟后删除。不需要账户，也不需要名字。为了限制每个人每天的转换次数，应用会随文件发送一个在你设备上随机生成的编号，每天更换：它不表明你是谁，也不会把某一天和另一天联系起来。服务只把这个编号和你的 IP 地址保存为打乱后的代码，只在内存中，从不写入磁盘，并在第二天忘掉。它的日志只记录所用的转换程序、文件的页数或秒数、用时和占用的内存：不记录谁发送了什么。',
        '服务还保存每天的总数：有多少台设备使用过，照片、PDF 和音频的转换有多少次开始、完成、失败或被取消以及原因，有多少文件被拒绝以及原因（如果是不支持的格式，还包括文件的扩展名，例如“docx”，但绝不包括文件名），以及排队等了多久。这些只是相加后的数字，不表明任何人的身份；因此所有人都计算在内，包括拒绝 Cookie 的人。',
        '转换之后，应用会询问你的乐谱看起来怎么样。如果你选择“很差”，会出现一个文本框，让你写下哪里出了问题；只有在你按下“提交反馈”时才会发送。这段文字会连同日期（不含时间）、文件类型、所用的转换程序和应用的语言发送到转换服务：不含名字和 IP 地址。只有当你勾选下文所说的选项时，文件和乐谱才会一起发送。这段文字保存在那台服务器上，用于改进转换；每个月的文字会在该月结束 12 个月后删除。请不要写下能看出你是谁的内容。',
        '同一处还可能出现“同时发送文件，帮助我们改进”选项，它一开始总是未勾选的。只有在你勾选并提交时，才会一并发送你转换的文件（如有多页，则为所有页）和转换得到的乐谱，以便我们找出错误的原因并改进转换。文件名不会发送。对于照片和图片，应用会先去掉相机保存在其中的地点、日期和其他数据；PDF 或 MP3、WAV、FLAC 音频则按原样发送，包括其中写有的任何信息；M4A 或 AAC 音频只发送其中的声音。这些文件保存在进行转换的同一台服务器上（向 Hostinger 租用），只有本网站的负责人可以打开，也不会用来训练任何 AI。为了研究错误，它们可能会被复制到负责人的电脑上，该副本遵循同样的期限。请不要发送你无权分享的文件。',
        '文件和乐谱会在 90 天内删除；文字则按上文所说的期限删除。如需提前全部删除，请写信到本页的联系地址，并附上应用在发送后显示的代码。没有代码，我们无法知道哪些文件是你的，因为我们不记录是谁发送的。服务器还会自动制作备份：内容从服务器上删除后，无论是因为期限已到还是应你的要求，备份中仍可能保留它，最长三周。',
        '如果转换没有得到乐谱，或者应用无法接受你选择的文件，说明原因的消息中会有一个链接“告诉我们发生了什么”。只有在你写下内容并按下“提交反馈”时，才会发送。这段文字的发送方式和保存期限与上文所说的相同，只多一项：应用显示的原因，取自固定的列表（例如没有找到音乐或文件过大）。如果查看文件可能有助于找到原因，同一个选项（始终默认不勾选）可让你把文件与文字一起发送，规则相同，期限同样是 90 天；没有乐谱随之发送。因类型或大小而被应用拒绝的文件不会被发送。',
      ],
      host: 'Hostinger 隐私政策',
    },
    cloud: {
      heading: 'Google Drive 和 OneDrive',
      body: [
        '这是可选功能：应用可以打开你自己 Google Drive 或 OneDrive 中的乐谱，也可以保存到那里。在你在应用中选择其中一个之前，不会从它加载任何内容，也不会向它发送任何内容。',
        '你在 Google 或 Microsoft 自己的页面上登录，我们绝不会看到你的密码。在 Google Drive 中，应用只请求访问它创建的文件和你在那里选择的文件（drive.file）。在 OneDrive 中，只请求访问它自己的文件夹：“应用”中的 Melodraft。它看不到你的其他文件。',
        '应用会读取这些乐谱的名称、日期和版本，用来显示列表；也会读取你打开的文件，用来显示乐谱。只有你点击“保存”时，它才会写入乐谱。文件在你的浏览器和你的账户之间直接传输：不经过我们的服务器，我们看不到它，不保存它，也不会分享给任何人。它不会用于广告，也不会用于训练 AI。',
        '授权只保存在你给予授权的那个浏览器标签页中，这样重新加载页面时不会再次询问：Google Drive 约 1 小时，OneDrive 最长 24 小时。关闭标签页或关闭该服务时，授权会提前消失。如果浏览器重新打开已关闭的标签页，在这段时间结束之前，授权可能会随之恢复。你的浏览器会保存你使用的是哪个服务，并随最近的乐谱和自动副本保存乐谱的副本，以及它在那里的标识符、名称、版本和日期。Google Analytics 不会得知你在其中任何一个服务里打开或保存了乐谱。',
        '要停止使用，请在应用中点击“保存”旁边的箭头，打开“使用说明”，并关闭该服务。如果还要取消授权，请在下面的账户页面中移除 Melodraft。你的乐谱会留在你的账户里。',
      ],
      limited: 'Melodraft 对从 Google API 收到的信息的使用，以及向任何其他应用的传输，均遵守 Google API Services User Data Policy，包括其中的“有限使用”（Limited Use）要求。',
      links: {
        googleAccount: '可访问你 Google 账户的应用',
        microsoftAccount: '可访问你 Microsoft 账户的应用',
        google: 'Google 的隐私政策',
        microsoft: 'Microsoft 隐私声明',
      },
    },
    support: {
      heading: '支持 Melodraft',
      body: [
        '除巴西葡萄牙语外，其他语言的首页和应用都可以让你在 Ko-fi 上支持 Melodraft。这里只有一个链接，会在新标签页中打开 Ko-fi：本网站和应用都不加载 Ko-fi 的任何内容。付款在 Ko-fi 和处理付款的公司（PayPal 或 Stripe）那里完成，各自遵循自己的隐私政策。本网站和应用不会为此向你询问任何信息，看不到付款，也不知道是谁付的。',
        '本网站的负责人会从 Ko-fi 收到你的电子邮箱地址、你在那里使用的名字、金额和你写的留言；还会从 PayPal 或 Stripe 收到它们显示的付款信息，例如你的法定姓名、电子邮箱地址、银行卡的地址和部分卡号。你的名字，以及没有设为私密的留言，可能会出现在 Melodraft 的 Ko-fi 公开页面上。这些信息都不经过本网站或应用。',
        '只有巴西葡萄牙语的首页和应用可以让你用 Pix（巴西各银行的即时付款）支持 Melodraft。付款在你的银行里完成：这里只有一个现成的代码，供你复制或用相机扫描。本网站和应用不会为此向你询问任何信息，看不到付款，也不知道是谁付的。',
        '和每一笔 Pix 一样，本网站的负责人会收到你的姓名和金额，以及银行在凭证上显示的其他信息，例如你的税号（CPF）的一部分和你写的留言。这些信息都不经过本网站或应用。',
      ],
      kofi: 'Ko-fi 隐私政策',
    },
    delivery: {
      heading: '网站如何送达你',
      body: [
        '本网站、应用及其转换服务由 Cloudflare 公司负责传送。为了传送并防御攻击，它会收到浏览器访问任何网站时都会发送的信息：你的 IP 地址、你打开的网址，以及浏览器的相关信息。每次访问都是如此。',
        '发送到本页联系地址的邮件也会经过 Cloudflare，由它转发到本网站负责人的邮箱。',
      ],
      policy: 'Cloudflare 隐私政策',
    },
    rest: {
      heading: '别无其他',
      body: [
        '本网站没有注册、没有表单，也没有广告。字体和图片都来自本网站自己的网址。',
        '应用在你自己的设备上处理你的乐谱：乐谱从设备打开，也保存回设备。只有当你把乐谱保存到 Google Drive 或 OneDrive 时，它才会发送到那里。只有在你转换文件时，应用才会向我们的服务发送文件；只有在你选择“很差”之后自己决定发送时，才会把文件及其乐谱发给我们研究；在告诉我们某次转换没有得到乐谱时，也只有你决定发送，才会发送文件本身，如上所述。',
        'Vitrine（vitrine.melodraft.com）是音乐人发布个人资料的独立服务。本网站和应用只提供指向它的链接，不向它发送任何内容。在首页，你可以输入名字看看效果：名字不会离开你的浏览器；如果你点击按钮，Vitrine 会打开并已填好这个名字。只有你在那里发布时才会发送。只有在那里才有账户，也只有发布的人才需要；它保存哪些内容，写在它自己的隐私页面上。',
      ],
    },
    policy: '阅读 Cookie 政策',
    contact: {
      heading: '联系方式',
      body: '本网站的负责人，以及有关本网站隐私问题的联系方式：',
    },
  },
  cookies: {
    title: 'Cookie 政策 | Melodraft',
    description: '逐一说明 Melodraft 网站和应用的 Cookie：由谁设置、有什么用途、保留多久。以及如何接受、拒绝、改变主意和删除。',
    descriptionNone: 'Melodraft 网站不设置 Cookie。应用会在你自己设备的浏览器中保存什么，以及如何删除。',
    heading: 'Cookie 政策',
    lead: {
      analytics: '一个 Cookie 记住你的回答。Google 的两个只有在你接受后才会出现。',
      none: '本网站不设置 Cookie。',
    },
    facts: {
      cookies: 'Cookie',
      none: '无',
      ours: '本网站',
      oursValue: '1 个，你的回答',
      google: 'Google',
      googleValue: '2 个，需你接受',
      ads: '广告用',
      updated: '更新日期',
    },
    choice: {
      heading: '你的选择',
      body: [
        '第一次访问时，横幅会询问你。在任何国家，你回答之前，本网站、应用和 Vitrine 都不会设置 Google Analytics 的 Cookie，也不会从 Google 加载任何内容。“接受”和“拒绝”一样大，都只需点击一次；无论选哪个，一切都照常使用。',
        '你可以随时改变主意，在这里，或通过每页底部和应用“主页”底部的“Cookie 设置”更改。接受之后再拒绝，会立即停止 Google Analytics 并删除它的两个 Cookie。',
      ],
    },
    list: {
      heading: 'Cookie 列表',
      by: '设置者',
      lasts: '保留时间',
      ours: 'Melodraft',
      google: 'Google Analytics',
      consent: {
        purpose: '记住你对横幅的回答，避免每次访问都询问。内容只有“granted”（已接受）或“denied”（已拒绝），没有任何能识别你的信息。',
        lasts: '自你上次访问起 1 年',
      },
      ga: {
        purpose: '一个随机数字，用来区分来自同一浏览器的访问。仅在你接受后设置。',
        lasts: '自你上次访问起 2 年',
      },
      session: {
        purpose: '保存本次访问的状态，以便把其中的页面一起统计。仅在你接受后设置。',
        lasts: '自你上次访问起 2 年',
      },
      after: [
        '这三个 Cookie 对 melodraft.com 及其下属地址有效，因此也用于应用（app.melodraft.com）和 Vitrine（vitrine.melodraft.com）：一个回答，三处有效。应用使用的也是这三个，规则相同；应用还用它们统计用到了哪些功能，但从不统计你乐谱的内容。Vitrine 也使用这三个；它为送星、举报或拥有账号的人设置的其他 Cookie，见它自己的隐私页面。',
        '浏览器可能会缩短这些时间：Chrome 保存 Cookie 不超过 400 天，如果使用 Safari 7 天都没有访问，它可能会删除它们。',
      ],
      privacy: 'Google Analytics 记录什么',
    },
    stored: {
      heading: '保存了，但不是 Cookie',
      body: '浏览器的本地存储中可能保存两样东西：你的回答的副本，以及你亲自选择的语言。在那里，只有本网站的地址可以读取它们，它们也不会发送到任何地方。',
      answer: {
        purpose: '你的回答的副本，在 Cookie 不存在时使用。这个名称来自 Melodraft 还叫 Notavia 的时候。',
        lasts: '直到你或浏览器将其删除',
      },
      language: {
        purpose: '你在菜单或页面底部亲自选择的语言，让首页下次以这种语言打开。只有在你选择了语言时才会保存。',
        lasts: '直到你或浏览器将其删除',
      },
    },
    none: {
      heading: '没有 Cookie',
      body: [
        '本网站不设置 Cookie，也不加载任何分析工具，所以没有什么需要接受或拒绝。它只把浏览器的本地存储用于一件事：如果你在菜单或页面底部亲自选择语言，它会以 melodraft-language 这个名称保存在那里，让首页下次以这种语言打开。只有本网站的地址可以读取它，它不会发送到任何地方，并会一直保留，直到你或浏览器将其删除。',
      ],
      privacy: '阅读隐私页面',
    },
    app: {
      heading: '应用保存什么',
      body: '应用在 app.melodraft.com 打开。如果你接受，它会用 Google Analytics 统计访问和用到的功能（新建乐谱、打开或导出的乐谱的格式、播放、插件、支持页面、复制 Pix 代码、打开 Ko-fi 链接、打开 Vitrine、文件转换、转换的结局以及对结果的“很好”或“很差”）；如果你拒绝，就不会加载 Google Analytics。无论哪种情况，都不会向 Google Analytics 发送你乐谱的任何内容。如果你选择 Google Drive 或 OneDrive，应用会加载该服务所需的内容，你保存到那里的乐谱会直接进入你的账户；它们的登录窗口可能使用自己的 Cookie。“Convert file”会把你选择的文件和下文所说的当天编号发送到 Melodraft 的转换服务，文件在转换后即被删除。如果你对结果选择“很差”，或想告诉我们为什么没有得到乐谱，应用还可以发送你写下的反馈，并且只有在你选择时才发送文件和乐谱（如果有）：隐私页面有更多说明。为了正常工作，应用会在你设备的浏览器中保存以下内容，并且除了这个编号和你保存到 Google Drive 或 OneDrive 的内容，不会发送到任何地方：',
      items: [
        '你最近打开或保存的 10 份乐谱，以及从应用旧地址带来的乐谱：每个文件的副本和第一页的小图。',
        '有未保存更改的乐谱的副本，每 5 分钟一次，可在“偏好设置”中更改。保存或关闭乐谱后，副本就会删除。',
        '对于 Google Drive 或 OneDrive 中的乐谱，与这些副本一起保存：它在哪个服务中，以及它在那里的标识符、名称、版本和日期，这样“保存”才能写入同一个文件。',
        '你使用的是哪个服务（leve.cloud），直到你将其关闭。从不保存你的密码。',
        '使用该服务的授权，只保存在你给予授权的标签页中，也只发送给该服务：直到你关闭标签页或关闭该服务为止，Google Drive 最长约 1 小时，OneDrive 最长 24 小时。同一标签页中还保存那里的哪份乐谱处于打开状态，以便在你重新加载页面时再次打开它。',
        '你的偏好设置、快捷键、面板和工作区。',
        '你安装的插件，以及你授予的对电脑文件和文件夹的访问权限。',
        '声音，以免再次下载。',
        '在电脑上的 Chrome 和 Edge 中，照片和 PDF 的转换程序（如果曾为在那里转换而下载），以免再次下载。',
        '一个随机编号，在你转换文件时生成，每天更换。它随文件发送到转换服务，只用于限制每台设备每天的转换次数。',
        '你关闭了支持 Melodraft 的横条（以免再次出现），以及你在转换后推迟同一请求的日期（以便 90 天内不再出现）。',
        '导出后出现 Vitrine 邀请的日期（以便 90 天内不再出现）。',
      ],
      after: '这些内容会一直保留，直到你或浏览器将其删除：如果使用 Safari 7 天都没有访问，它可能会清除这些内容。请把重要的乐谱作为文件保存到你的设备上。应用“文件”菜单中的“清除最近的文件”会删除最近的乐谱。下一节说明如何全部删除。',
    },
    remove: {
      heading: '如何全部删除',
      how: '每个浏览器都会列出各网站保存的内容，并允许你删除。请查找 melodraft.com：',
      routes: [
        '电脑上的 Chrome：在地址栏输入 chrome://settings/content/all。',
        'iPhone 上的 Safari：设置 › App › Safari 浏览器 › 高级 › 网站数据。',
        '电脑上的 Firefox：在地址栏输入 about:preferences#privacy，找到有关 Cookie 的部分。',
        '其他浏览器：隐私设置。',
      ],
      again: '删除 melodraft.com 的数据后，横幅会在你下次访问时再次询问。',
      app: '请注意：有些浏览器会把网站和应用一起显示在 melodraft.com 下。删除应用的数据，也会删除最近的乐谱和它保存的副本。请先把乐谱作为文件保存到你的设备上。',
    },
    rights: {
      heading: '你的权利',
      body: [
        'Google Analytics 只有在你同意后才会在本网站和应用中运行。你可以随时撤回同意，和当初同意一样简单。这不会删除已经统计的内容。与 Cookie 关联的数据，最迟会在你上次访问后 15 个月由 Google Analytics 自动删除，只保留总数。',
        '欧盟的 GDPR、巴西的 LGPD 等法律允许你询问有哪些关于你的数据，并要求更正或删除。本网站不知道你是谁：要在 Google Analytics 中找到你的访问，我们需要你的 _ga Cookie 中的数字，请写在邮件里。你也可以向所在国家的数据保护机构投诉。',
      ],
    },
    contact: '本网站的负责人，以及有关 Cookie 或你的数据的联系方式：',
  },
  notFound: {
    title: '找不到页面 | Melodraft',
    description: 'Melodraft 网站上没有这个地址的页面。返回首页，或打开应用。',
    heading: '这张唱片里没有这一首',
    lead: '这个地址没有页面。它可能已经移走，或者地址里有个字母写错了。',
    facts: {
      track: '曲目',
      onRecord: '在这张唱片里',
      onRecordValue: '没有',
    },
    ways: {
      heading: '去哪里',
      home: '返回首页',
      homeDetail: 'Melodraft 是什么，能做什么。',
      appDetail: '乐谱编辑器本身，免费，无需注册。',
    },
  },
  consent: {
    label: 'Cookie',
    heading: '统计这次访问吗？',
    body: '如果你接受，Google Analytics 会设置 Cookie 来统计对本网站、应用和 Vitrine 的访问次数、被阅读的页面、打开应用或 Vitrine 的点击，以及应用中用到的功能。如果你拒绝，就不会加载 Google Analytics。',
    accept: '接受',
    decline: '拒绝',
    settings: 'Cookie 设置',
    status: '你在此浏览器中的选择：',
    granted: '已接受',
    denied: '已拒绝',
    none: '尚未选择',
    change: '更改你的选择',
  },
  footer: {
    follow: '关注 Melodraft',
    free: 'Melodraft 免费开源。无需注册，也没有付费方案。',
    origin:
      'Melodraft 基于 MuseScore Studio 4.7.6 的源代码构建，该源代码采用 GPL-3.0 许可证。Melodraft 同样采用 GPL-3.0 许可证。',
    affiliation: 'Melodraft 是一个独立项目，与 Muse Group 没有关联，也未获得 Muse Group 的认可。',
    trademark: 'MuseScore 是 MuseScore Limited 的商标，这里提到它只是为了说明 Melodraft 的来源。',
    source: '完整源代码',
    license: 'GNU General Public License v3.0（英文）',
  },
} satisfies Dict;
