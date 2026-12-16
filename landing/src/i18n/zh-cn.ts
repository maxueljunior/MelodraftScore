import type { Dict } from './en';

// Every key translated (task L8): no fallback to English, so `astro check` fails if one is missing.
export default {
  langName: '简体中文',
  langShort: '简体中文',
  nav: {
    label: '主菜单',
    home: '首页',
    whatItDoes: '功能',
    openSource: '开源',
    privacy: '隐私',
    languages: '语言',
    skip: '跳到“功能”',
    menu: '菜单',
  },
  cta: {
    open: '打开 Notavia',
    note: '免费 · 无需注册',
    stickerVerb: '打开',
    stickerName: 'Notavia',
    stickerNote: '免费 · 无需注册',
  },
  home: {
    title: 'Notavia：在浏览器中使用的免费乐谱编辑器',
    description: '在浏览器中输入和编辑乐谱，电脑、平板和手机都能用。免费开源，无需注册，无需安装。',
    heading: '功能完整的乐谱编辑器，就在浏览器标签页里。',
    lead: '免费，无需注册，无需安装。',
    edition: '免费版',
    origin:
      '基于 MuseScore Studio 4.7.6 的源代码构建，采用 GPL-3.0 许可证。这是一个独立项目，与 Muse Group 没有关联，也未获得 Muse Group 的认可。',
    compat: {
      yes: '可在电脑、平板和手机上运行。',
      phone: '手机：已在 iPhone 上测试。',
      note: '无需安装。首次访问下载约 5 MB，第一次播放时还要再下载约 11 MB 的音色。之后会从浏览器缓存中打开。',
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
      'Notavia 在电脑、平板和手机大小的三个窗口中打开了《欢乐颂》：三个窗口里是同一份乐谱，电脑窗口中还有菜单、音符工具栏和面板。',
    videoLabel:
      'Notavia 在电脑、平板和手机大小的窗口中播放《欢乐颂》：三个窗口中的播放光标同步走过前四个小节。',
    ogImageAlt:
      'Notavia 的封面：印着名称和乐谱的钴蓝色唱片封套，真正的应用从中滑出，还有一张橙色的“打开 Notavia”贴纸。',
    play: '播放片段',
    pause: '暂停片段',
    soundOn: '打开声音',
    soundOff: '关闭声音',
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
            title: '你的文件，在你的设备上',
            detail: '能打开桌面版能打开的文件，从 .mscz 和 MusicXML 开始，并保存回你的设备。不会上传任何内容。',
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
    obi: ['NTV 4.7.6', '免费', '无需注册', '无需安装', '电脑、平板和手机', 'GPL-3.0'],
    faq: {
      side: 'C 面',
      title: '常见问题',
      items: [
        {
          q: 'Notavia 是什么？',
          a: 'Notavia 是一款在浏览器标签页中运行的免费乐谱编辑器，电脑、平板和手机都能用。它基于 MuseScore Studio 4.7.6 的源代码构建：同样的排版、同样的文件、同样的菜单和快捷键，界面则是自己的。',
        },
        {
          q: 'Notavia 免费吗？',
          a: '是的。Notavia 免费且开源，采用 GPL-3.0 许可证。无需注册，没有账户，也没有付费方案。',
        },
        {
          q: '需要安装什么吗？',
          a: '不需要。Notavia 在浏览器中打开。首次访问下载约 5 MB，第一次播放时还要再下载约 11 MB 的音色。之后会从浏览器缓存中打开。',
        },
        {
          q: '能在 Chromebook、平板或手机上用吗？',
          a: '能。可以在电脑（包括 Chromebook）、平板和手机上使用，有更大的按钮、用于输入音符的触控按键，以及像鼠标一样使用的触控笔。测试所用的手机是 iPhone。',
        },
        {
          q: '能打开 MuseScore 文件吗？',
          a: '能。桌面版能打开的文件，Notavia 都能打开，包括 .mscz 和 MusicXML，并保存回你的设备。',
        },
        {
          q: '可以导出哪些格式？',
          a: 'PDF、PNG、SVG、MIDI、MusicXML、MEI、MNX、盲文和 LRC；音频可导出 MP3、WAV、OGG、FLAC 和 AAC；还可以导出乐谱播放时的 MP4 视频。',
        },
        {
          q: '我的乐谱保存在哪里？',
          a: '保存在你自己的设备上：乐谱从设备打开，也保存回设备，不会上传任何内容。如果在保存前关闭了标签页，下次访问时会提供最近的副本，浏览器每五分钟保留一份。',
        },
        {
          q: '浏览器版少了什么？',
          a: 'Muse Sounds 和 Muse Sampler、VST 插件、Muse Hub、你自己的 SoundFont，以及 MuseScore.com 和 Audio.com 账户，连同它们的云端保存和发布。',
        },
        {
          q: 'Notavia 就是 MuseScore 吗？',
          a: '不是。Notavia 是一个独立项目，基于采用 GPL-3.0 许可证的 MuseScore Studio 4.7.6 源代码构建。它与 Muse Group 没有关联，也未获其认可。',
        },
      ],
    },
    notes: {
      heading: '封套文字',
      body: [
        '有些电脑不允许安装任何东西：学校的电脑、办公室的电脑、Chromebook、平板。Notavia 就是为它们准备的。它是在浏览器标签页里运行的功能完整的乐谱编辑器，在手机上也能随身使用。',
        '它不是仿制品。Notavia 基于 MuseScore Studio 4.7.6 的源代码构建，该源代码采用 GPL-3.0 许可证，Notavia 同样采用 GPL-3.0 许可证。记谱和声音来自该程序自身的引擎，外面的界面则是 Notavia 自己的。完整源代码在本项目的 GitHub 仓库中。',
        '它免费开源。无需注册，也没有付费方案。你的乐谱从你的设备打开，并保存回你的设备。',
        'Notavia 是一个独立项目，与 Muse Group 没有关联，也未获得 Muse Group 的认可。',
      ],
      absent: '浏览器中没有的：Muse Sounds 和 Muse Sampler、VST 插件、Muse Hub、你自己的 SoundFont，以及 MuseScore.com 和 Audio.com 账户，连同它们的云端保存和发布。',
      source: '获取完整源代码',
      more: '开源与许可证',
      trademark: 'MuseScore 是 MuseScore Limited 的商标。这里提到这个名称，只是为了说明 Notavia 的来源。',
    },
    close: {
      heading: '无需安装。无需付费。',
    },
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
        'Notavia 基于 MuseScore Studio 4.7.6 的源代码构建。MuseScore Studio 是自由开源的打谱软件，采用 GPL-3.0 许可证。该程序的记谱引擎和声音引擎通过 WebAssembly 在浏览器标签页中运行，外面是本项目制作的界面。',
        'Notavia 同样采用 GPL-3.0 许可证。你可以在该许可证的条款下使用、研究、分享和修改它。它不提供任何担保。',
      ],
      absent: '浏览器中没有的：Muse Sounds 和 Muse Sampler、VST 插件、Muse Hub、你自己的 SoundFont，以及 MuseScore.com 和 Audio.com 账户，连同它们的云端保存和发布。',
    },
    source: {
      heading: '完整源代码',
      body: 'Notavia 的完整源代码采用 GPL-3.0 许可证，存放在本项目的 GitHub 仓库中。',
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
    descriptionNone: 'Notavia 网站不设置 Cookie，也不加载任何分析工具。没有注册、没有表单，也没有广告。',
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
        '本页说明的是这个网站。它打开的应用在你自己的设备上处理你的乐谱：乐谱从设备打开，也保存回设备，不会上传任何内容。',
      ],
    },
    contact: {
      heading: '联系方式',
      body: '本网站的负责人，以及有关本网站隐私问题的联系方式：',
    },
  },
  notFound: {
    title: '找不到页面 | Notavia',
    description: 'Notavia 网站上没有这个地址的页面。返回首页，或打开应用。',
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
      homeDetail: 'Notavia 是什么，能做什么。',
      appDetail: '乐谱编辑器本身，免费，无需注册。',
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
