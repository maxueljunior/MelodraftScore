// English is the reference: every other language must have exactly these keys (checked by `astro check`).
// The home page copy is final English from task L5 (every claim checked against the "Estado" section of
// docs/PARIDADE.md). The open-source page and the footer are final from task L6 (the required text of "Regras
// fixas" in docs/LANDING.md); the privacy copy is still provisional (L7). Translations: L8.
const en = {
  langName: 'English',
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
      'Write and edit sheet music in your browser with the desktop score editor. Free and open source, no sign-up, nothing to install.',
    heading: 'The desktop score editor, in a browser tab.',
    lead: 'Free, no sign-up, nothing to install.',
    edition: 'Free edition',
    origin:
      'Built from the MuseScore Studio 4.7.6 source code, under the GPL-3.0. An independent project, not affiliated with or endorsed by Muse Group.',
    compat: {
      yes: 'Plays on desktop and tablet.',
      no: 'Phones: not yet.',
      note: 'Nothing to install. The first visit downloads about 22 MB, and the sounds about 51 MB more on the first play. After that, it opens from your browser’s cache.',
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
      'Notavia in a browser tab with “Ode to Joy” open: the menus, the note input toolbar, the palettes and the engraved score, with the first note selected.',
    videoLabel: 'Notavia playing “Ode to Joy”: the playback cursor runs over the first five bars. No sound.',
    play: 'Play the clip',
    pause: 'Pause the clip',
    sides: {
      heading: 'What it does',
      intro: 'The same program as the desktop app: the same menus, the same engraving, the same files.',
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
            detail: 'On a tablet: a bigger interface, a touch bar for note input, a long press for the right-click menu, and a pen that works like the mouse.',
          },
        ],
      },
      b: {
        side: 'Side B',
        title: 'Hear and share',
        tracks: [
          {
            title: 'Playback',
            detail: 'From the start, a note or a selection, with loop, metronome, count-in, the mixer and the playback speed.',
          },
          {
            title: 'Your own SoundFonts',
            detail: 'Add .sf2 and .sf3 files. They stay in your browser for the next visit.',
          },
          {
            title: 'Your files, on your computer',
            detail: 'Opens what the desktop app opens, from .mscz and MusicXML on, and saves back to your computer.',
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
            detail: 'If the tab closes before you save, the next visit offers your score back.',
          },
          {
            title: 'Seventy-one languages',
            detail: 'The interface comes in every language the desktop app has.',
          },
        ],
      },
    },
    workshop: 'In the workshop: a faster engine of our own. Work in progress.',
    notes: {
      heading: 'Liner notes',
      body: [
        'Some computers will not let you install anything: the school’s, the office’s, a Chromebook, a tablet. Notavia is for them. It is the desktop score editor, the whole program, running in a browser tab.',
        'It is not a look-alike. Notavia is built from the source code of MuseScore Studio 4.7.6, which is licensed under the GPL-3.0, and Notavia is licensed under the GPL-3.0 too. The complete source code (the code, the patch, the Qt sources and THIRD-PARTY-NOTICES.txt) is on the app’s source page.',
        'It is free and open source. There is no sign-up and no paid plan. Your scores open from your computer and save back to it.',
        'Notavia is an independent project. It is not affiliated with or endorsed by Muse Group.',
      ],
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
        'Notavia is built from the source code of MuseScore Studio 4.7.6, free and open source music notation software, which is licensed under the GPL-3.0. This project’s changes make that program run in a browser tab, with WebAssembly.',
        'Notavia is licensed under the GPL-3.0 too. You may use, study, share and change it under that license. It comes with no warranty.',
      ],
    },
    source: {
      heading: 'The complete source code',
      intro: 'Everything needed to build the program that the app runs is on the app’s own source page, served by the same server as the app:',
      items: [
        'the code of MuseScore Studio 4.7.6 with this project’s changes applied, and the build scripts;',
        'the patch, with only this project’s changes;',
        'the sources of Qt, the framework the program is built with;',
        'THIRD-PARTY-NOTICES.txt: every library, font and sound in the program, with its license.',
      ],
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
  privacy: {
    title: 'Privacy | Notavia',
    description: 'How the Notavia website handles your privacy.',
    heading: 'Privacy',
    body: ['This website does not set cookies and does not load analytics.'],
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
