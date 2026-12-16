// English is the reference: every other language must have exactly these keys (checked by `astro check`).
// The home page copy is final English from task L5 (every claim checked against the light version,
// docs/LEVE.md and the app itself, in L42). The open-source page and the footer are final from task L6 (the required text of "Regras
// fixas" in docs/LANDING.md). The privacy page and the cookie banner are final from task L7, and translated with
// it, since consent has to be asked in the visitor's language. Everything else translated in L8.
const en = {
  langName: 'English',
  /** The name in the full menu, where room is tight: no region in brackets. */
  langShort: 'English',
  nav: {
    label: 'Main',
    home: 'Home',
    whatItDoes: 'What it does',
    openSource: 'Open source',
    privacy: 'Privacy',
    languages: 'Language',
    skip: 'Skip to what it does',
    menu: 'Menu',
  },
  cta: {
    open: 'Open Notavia',
    note: 'Free · no sign-up',
    // The sticker on the cover, in three lines: verb, name, note.
    stickerVerb: 'Open',
    stickerName: 'Notavia',
    stickerNote: 'free · no sign-up',
  },
  home: {
    title: 'Notavia: the score editor in your browser, free',
    description:
      'Write and edit sheet music in your browser, on a computer, a tablet or a phone. Free and open source, no sign-up, nothing to install.',
    heading: 'A full score editor, in a browser tab.',
    lead: 'Free, no sign-up, nothing to install.',
    edition: 'Free edition',
    origin:
      'Built from the MuseScore Studio 4.7.6 source code, under the GPL-3.0. An independent project, not affiliated with or endorsed by Muse Group.',
    compat: {
      yes: 'Plays on desktop, tablet and phone.',
      phone: 'Phones: tested on an iPhone.',
      note: 'Nothing to install. The first visit downloads about 5 MB, and the sounds about 11 MB more on the first play. After that, it opens from your browser’s cache.',
    },
    pull: 'Pull the app out of the sleeve',
    // The catalogue block on the back of the jacket. Every value is a fact: the version, the price, the license.
    catalog: {
      number: 'Catalogue no.',
      edition: 'Edition',
      editionValue: 'Free',
      signUp: 'Sign-up',
      signUpValue: 'None',
      license: 'License',
    },
    recordAlt:
      'Notavia with “Ode to Joy” open in three windows, the size of a computer, a tablet and a phone: the same engraved score in each, with the menus, the note toolbar and the palettes around it on the computer’s.',
    videoLabel:
      'Notavia playing “Ode to Joy” in windows the size of a computer, a tablet and a phone: in all three the playback cursor runs over the first four bars together.',
    ogImageAlt:
      'The Notavia cover: a cobalt-blue LP jacket printed with the name and a score, the real app sliding out of it, and an orange Open Notavia sticker.',
    play: 'Play the clip',
    pause: 'Pause the clip',
    soundOn: 'Turn sound on',
    soundOff: 'Turn sound off',
    sides: {
      heading: 'What it does',
      intro: 'The engraving, the menus and the shortcuts of the desktop program, in an interface drawn for computer, tablet and phone.',
      a: {
        side: 'Side A',
        title: 'Write',
        tracks: [
          {
            title: 'Note input, the whole of it',
            detail: 'Notes, tuplets, dynamics and articulations, from the keyboard, the palettes or the Properties panel.',
          },
          {
            title: 'Words on the music',
            detail: 'Lyrics, chord symbols and text, and key, time and tempo changes in the middle of the score.',
          },
          {
            title: 'New score, from scratch or a template',
            detail: 'The New score wizard, with the desktop app’s 41 templates in the same eight categories.',
          },
          {
            title: 'Parts',
            detail: 'Make the parts, edit each one, and keep them all in the same file.',
          },
          {
            title: 'Every panel',
            detail: 'Palettes, Properties, Timeline, Piano keyboard, Navigator, History, Selection filter, Master palette and workspaces.',
          },
          {
            title: 'A MIDI keyboard',
            detail: 'Play the notes in from a keyboard plugged into the computer. Not in Safari, which gives pages no MIDI.',
          },
          {
            title: 'A finger, or a pen',
            detail: 'On a tablet or a phone: bigger buttons, touch keys for writing notes, a long press for the right-click menu, and a pen that works like the mouse.',
          },
          {
            title: 'Plugins',
            detail: 'The seven that come with the desktop app, and others you install yourself.',
          },
        ],
      },
      b: {
        side: 'Side B',
        title: 'Hear and share',
        tracks: [
          {
            title: 'Playback',
            detail: 'From the start, a note or a selection, with loop, metronome, count-in and the playback speed.',
          },
          {
            title: 'The mixer',
            detail: 'Volume, pan, mute and solo for each instrument, its sound, the reverb and the level meters.',
          },
          {
            title: 'Your files, on your device',
            detail: 'Opens what the desktop app opens, from .mscz and MusicXML on, and saves back to your device. Nothing is uploaded.',
          },
          {
            title: 'Export',
            detail: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille and LRC.',
          },
          {
            title: 'Audio and video',
            detail: 'MP3, WAV, OGG, FLAC and AAC, and an MP4 video of the score as it plays.',
          },
          {
            title: 'Print',
            detail: 'Through the browser’s print dialog, with the same pages as the desktop app.',
          },
          {
            title: 'Autosave',
            detail: 'A copy stays in your browser every five minutes. If the tab closes before you save, the next visit offers it back.',
          },
          {
            title: 'Seven languages',
            detail: 'The interface comes in English, Portuguese, Spanish, French, German, Japanese and Chinese.',
          },
        ],
      },
    },
    // The paper band across the page between the front and the back (an obi, as on a Japanese pressing). Facts only,
    // each one already said elsewhere on the page.
    obi: ['NTV 4.7.6', 'Free', 'No sign-up', 'Nothing to install', 'Desktop, tablet and phone', 'GPL-3.0'],
    // Side C: the questions people search for, each answer complete in its first sentence. Every fact is one the page
    // already states (checked against the light version in L42). The same text feeds the
    // FAQPage structured data and llms.txt.
    faq: {
      side: 'Side C',
      title: 'Questions',
      items: [
        {
          q: 'What is Notavia?',
          a: 'Notavia is a free score editor that runs in a browser tab, on a computer, a tablet or a phone. It is built from the source code of MuseScore Studio 4.7.6: the same engraving, the same files, the same menus and shortcuts, in an interface of its own.',
        },
        {
          q: 'Is Notavia free?',
          a: 'Yes. Notavia is free and open source, under the GPL-3.0. There is no sign-up, no account and no paid plan.',
        },
        {
          q: 'Do I need to install anything?',
          a: 'No. Notavia opens in the browser. The first visit downloads about 5 MB, and the sounds about 11 MB more on the first play. After that, it opens from your browser’s cache.',
        },
        {
          q: 'Does it work on a Chromebook, a tablet or a phone?',
          a: 'Yes. It works on computers, Chromebooks included, and on tablets and phones, with bigger buttons, touch keys for writing notes and a pen that works like the mouse. The phone it has been tested on is an iPhone.',
        },
        {
          q: 'Does it open MuseScore files?',
          a: 'Yes. Notavia opens what the desktop app opens, from .mscz and MusicXML on, and saves back to your device.',
        },
        {
          q: 'What can I export?',
          a: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille and LRC; audio as MP3, WAV, OGG, FLAC and AAC; and an MP4 video of the score as it plays.',
        },
        {
          q: 'Where are my scores saved?',
          a: 'On your own device: scores open from it and save back to it, and nothing is uploaded. If the tab closes before you save, the next visit offers back the last copy, kept in your browser every five minutes.',
        },
        {
          q: 'What does the browser version leave out?',
          a: 'Muse Sounds and Muse Sampler, VST plugins, Muse Hub, SoundFonts of your own, and MuseScore.com and Audio.com accounts, with their cloud saving and publishing.',
        },
        {
          q: 'Is Notavia MuseScore?',
          a: 'No. Notavia is an independent project built from the source code of MuseScore Studio 4.7.6, which is licensed under the GPL-3.0. It is not affiliated with or endorsed by Muse Group.',
        },
      ],
    },
    notes: {
      heading: 'Liner notes',
      body: [
        'Some computers will not let you install anything: the school’s, the office’s, a Chromebook, a tablet. Notavia is for them. It is a full score editor that runs in a browser tab, and it goes with you to the phone.',
        'It is not a look-alike. Notavia is built from the source code of MuseScore Studio 4.7.6, which is licensed under the GPL-3.0, and Notavia is licensed under the GPL-3.0 too. The notation and the sound come from that program’s own engines; the interface around them is Notavia’s. The complete source code is in the project’s repository on GitHub.',
        'It is free and open source. There is no sign-up and no paid plan. Your scores open from your device and save back to it.',
        'Notavia is an independent project. It is not affiliated with or endorsed by Muse Group.',
      ],
      // Decision of 2026-11-15 ("say it in one line"): what the browser version leaves out, each item checked against the
      // light version (docs/LEVE.md) in L42.
      absent: 'What stays out of the browser: Muse Sounds and Muse Sampler, VST plugins, Muse Hub, SoundFonts of your own, and MuseScore.com and Audio.com accounts, with their cloud saving and publishing.',
      source: 'Get the complete source code',
      more: 'Open source and license',
      // The small print at the foot of the notes. The holder is the one musescore.org names (© MuseScore Ltd).
      trademark: 'MuseScore is a trademark of MuseScore Limited. The name appears here only to say where Notavia comes from.',
    },
    close: {
      heading: 'Nothing to install. Nothing to pay.',
    },
  },
  openSource: {
    title: 'Open source and license | Notavia',
    description:
      'Notavia is free and open source under the GPL-3.0, built from the source code of MuseScore Studio 4.7.6. Where to get the complete source code.',
    heading: 'Open source and license',
    lead: 'Notavia is free and open source. There is no sign-up and no paid plan.',
    facts: {
      price: 'Price',
      priceValue: 'Free',
      signUp: 'Sign-up',
      signUpValue: 'None',
      license: 'License',
      builtFrom: 'Built from',
    },
    free: {
      heading: 'Free',
      body: [
        'Notavia costs nothing. There is no sign-up, no account and no paid plan: you open the app and start writing.',
      ],
    },
    origin: {
      heading: 'Where it comes from',
      body: [
        'Notavia is built from the source code of MuseScore Studio 4.7.6, free and open source music notation software, which is licensed under the GPL-3.0. That program’s notation and sound engines run in a browser tab, with WebAssembly, inside an interface made by this project.',
        'Notavia is licensed under the GPL-3.0 too. You may use, study, share and change it under that license. It comes with no warranty.',
      ],
      absent: 'What stays out of the browser: Muse Sounds and Muse Sampler, VST plugins, Muse Hub, SoundFonts of your own, and MuseScore.com and Audio.com accounts, with their cloud saving and publishing.',
    },
    source: {
      heading: 'The complete source code',
      body: 'The complete source code of Notavia, under the GPL-3.0, is in the project’s repository on GitHub.',
      link: 'Get the complete source code',
    },
    independent: {
      heading: 'Independent',
      body: ['Notavia is an independent project. It is not affiliated with or endorsed by Muse Group.'],
    },
    names: {
      heading: 'Names',
      body: [
        'Notavia is the name of this project. MuseScore is a trademark of MuseScore Limited. Here the name appears only in text, to say where Notavia comes from, and no MuseScore logo is used.',
      ],
    },
    license: 'Read the GNU General Public License v3.0 (in English)',
  },
  // The privacy page has two versions: with Analytics (PUBLIC_GA_ID set) and without it (no banner, no cookies).
  privacy: {
    title: 'Privacy | Notavia',
    description:
      'What the Notavia website records about you: nothing, unless you accept Google Analytics cookies. How to change your choice.',
    // The description of the version without Analytics (no PUBLIC_GA_ID), made only of what that page says.
    descriptionNone:
      'The Notavia website sets no cookies and loads no analytics. There is no sign-up, no form and no advertising.',
    heading: 'Privacy',
    lead: {
      analytics: 'No analytics unless you say yes.',
      none: 'No cookies, no analytics.',
    },
    facts: {
      cookies: 'Cookies',
      cookiesAnalytics: 'If you accept',
      cookiesNone: 'None',
      analytics: 'Analytics',
      analyticsValue: 'Opt-in',
      analyticsNone: 'None',
      signUp: 'Sign-up',
      signUpValue: 'None',
      ads: 'Ads',
      adsValue: 'None',
    },
    choice: {
      heading: 'Your choice',
      body: [
        'On your first visit, a banner asks whether Google Analytics may set cookies. Accept and Decline are the same size, and nothing is loaded from Google before you answer, in any country.',
        'Your answer is kept in your browser’s local storage, not in a cookie, and is not sent anywhere. Change it here or with “Cookie settings” at the foot of every page. Declining after accepting deletes the Analytics cookies from this website.',
      ],
      status: 'Your choice in this browser:',
      granted: 'accepted',
      denied: 'declined',
      none: 'not made yet',
      change: 'Change your choice',
    },
    analytics: {
      heading: 'If you accept',
      body: [
        'This website loads Google Analytics 4, a service of Google. It records the pages you open here and when, the site that sent you, your language, the kind of device and browser, and an approximate location (country and city) that Google works out from your IP address. Google Analytics does not log or store IP addresses.',
        'Advertising is off: Google signals and ad personalization are switched off, and no consent for advertising is given. The numbers only show how many people visit and which pages they read.',
      ],
      cookies: 'The cookies it sets on this website:',
      gaCookie: 'Tells visits from the same browser apart. Expires after 2 years.',
      sessionCookie: 'Keeps the state of the visit. Expires after 2 years.',
      google: 'How Google uses information from sites that use its services',
    },
    declined: {
      heading: 'If you decline',
      body: ['Nothing is loaded from Google and no cookie is set. The website works just the same.'],
    },
    none: {
      heading: 'No cookies',
      body: ['This website sets no cookies and loads no analytics.'],
    },
    rest: {
      heading: 'Nothing else',
      body: [
        'There is no sign-up, no form and no advertising on this website. The fonts and images come from this website itself, not from another company.',
        'This page is about this website. The app it opens works with your scores on your own device: they open from it and save back to it, and nothing is uploaded.',
      ],
    },
    // The person responsible for this website. The name and the address are in src/config.ts.
    contact: {
      heading: 'Contact',
      body: 'Who is responsible for this website, and where to write with any question about privacy here:',
    },
  },
  // The page for an address that does not exist (served with status 404 by the server, never indexed).
  notFound: {
    title: 'Page not found | Notavia',
    description: 'There is no page at this address on the Notavia website. Go back to the home page, or open the app.',
    heading: 'Not on this record',
    lead: 'There is no page at this address. It may have moved, or a letter in it may be off.',
    facts: {
      track: 'Track',
      onRecord: 'On this record',
      onRecordValue: 'No',
    },
    ways: {
      heading: 'Where to go',
      home: 'Back to the home page',
      homeDetail: 'What Notavia is and what it does.',
      appDetail: 'The score editor itself, free and with no sign-up.',
    },
  },
  // The cookie banner, only built when PUBLIC_GA_ID is set.
  consent: {
    label: 'Cookies',
    heading: 'Count this visit?',
    body: 'If you accept, Google Analytics sets cookies to count visits and the pages read. If you decline, nothing loads from Google.',
    accept: 'Accept',
    decline: 'Decline',
    more: 'Privacy',
    settings: 'Cookie settings',
  },
  footer: {
    free: 'Notavia is free and open source. There is no sign-up and no paid plan.',
    origin:
      'Notavia is built from the source code of MuseScore Studio 4.7.6, which is licensed under the GPL-3.0. Notavia is also licensed under the GPL-3.0.',
    affiliation: 'Notavia is an independent project. It is not affiliated with or endorsed by Muse Group.',
    trademark: 'MuseScore is a trademark of MuseScore Limited, named here only to say where Notavia comes from.',
    source: 'Complete source code',
    license: 'GNU General Public License v3.0 (in English)',
  },
};

export default en;
export type Dict = typeof en;
