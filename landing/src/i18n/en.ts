// English is the reference: every other language must have exactly these keys (checked by `astro check`).
// The home page copy is final English from task L5 (every claim checked against the light version,
// docs/LEVE.md and the app itself, in L42). The open-source page and the footer are final from task L6 (the required text of "Regras
// fixas" in docs/LANDING.md). The privacy page and the cookie banner are final from task L7, and translated with
// it, since consent has to be asked in the visitor's language. Everything else translated in L8.
import { CATALOG_NUMBER } from '../version.ts';
import type { Guides } from './guides';

const en = {
  langName: 'English',
  /** The name in the full menu, where room is tight: no region in brackets. */
  langShort: 'English',
  nav: {
    label: 'Main',
    home: 'Home',
    whatItDoes: 'What it does',
    supporters: 'Who uses it',
    openSource: 'Open source',
    privacy: 'Privacy',
    cookies: 'Cookie policy',
    languages: 'Language',
    skip: 'Skip to what it does',
    menu: 'Menu',
  },
  cta: {
    open: 'Open Melodraft',
    note: 'Free · no sign-up',
    // The sticker on the cover, in three lines: verb, name, note.
    stickerVerb: 'Open',
    stickerName: 'Melodraft',
    stickerNote: 'free · no sign-up',
  },
  home: {
    title: 'Melodraft: free score editor and AI sheet music converter',
    description:
      'Write and edit sheet music in your browser, and turn a photo, a PDF or audio into a score with AI. On a computer, a tablet or a phone. Free and open source, no sign-up.',
    heading: 'A full score editor, in a browser tab.',
    lead: 'Free, no sign-up, nothing to install.',
    edition: 'Free edition',
    origin:
      'Built from the MuseScore Studio 4.7.6 source code, under the GPL-3.0. An independent project, not affiliated with or endorsed by Muse Group.',
    compat: {
      yes: 'Plays on desktop, tablet and phone.',
      phone: 'Phones: tested on an iPhone.',
      note: 'Nothing to install. The first visit downloads about 5 MB, and the sounds about 11 MB more on the first play. After that, it opens from your browser’s cache.',
      /** On the first screen, under the notice: a link to the Convert file insert (task L65). */
      convert: 'Photo, PDF or audio, made into a score with AI',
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
      'Melodraft with “Ode to Joy” open in three windows, the size of a computer, a tablet and a phone: the same engraved score in each, with the menus, the note toolbar and the palettes around it on the computer’s.',
    videoLabel:
      'Melodraft playing “Ode to Joy” in windows the size of a computer, a tablet and a phone: in all three the playback cursor runs over the first four bars together.',
    ogImageAlt:
      'The Melodraft cover: a cobalt-blue LP jacket printed with the name and a score, the real app sliding out of it, and an orange Open Melodraft sticker. Photo, PDF or audio, made into a score with AI.',
    play: 'Play the clip',
    pause: 'Pause the clip',
    soundOn: 'Turn sound on',
    soundOff: 'Turn sound off',
    // Who uses Melodraft and approves of it (src/supporters.ts has the names and the links): that, and only what each one
    // says of themselves.
    supporters: {
      heading: 'Used and approved by',
      website: 'Website',
      people: {
        alvaro: {
          role: 'Violinist and violin teacher.',
          approves: 'He uses and recommends Melodraft.',
          body: [
            'Álvaro has a degree in Music and a specialisation in higher education teaching. He is a member of Orquestra Joseense and one of the founders of Centro Musical Ysaÿe®.',
            'At the head of the La Folia project, he works in music education with online lessons, teaching materials and digital tools for studying music. His work has more than 90,000 followers on social media.',
          ],
          logoAlt: 'The La Folia logo: an ornamented golden letter L with a notebook and a quill, on black inside a gold ring.',
        },
      },
    },
    // The way to the Vitrine (docs/VITRINE.md): the wall where one sees oneself, after "Used and approved by", and the
    // invitation at the end of the guides. The button and the kinds of people are the Vitrine's own words (vitrine/src/i18n).
    vitrine: {
      heading: 'Be seen in the Vitrine',
      lead: 'The Vitrine is Melodraft’s showcase of people who make music. Your own page, with a photo, contacts and what you play, for students and bands to find you.',
      label: 'See how it looks: type your name',
      name: 'Your name',
      placeholder: 'Your name or your band’s',
      kind: 'What you are',
      small: 'Free. Only those who publish make an account: the editor still needs none.',
      teach: {
        heading: 'Do you teach?',
        lead: 'Be found by people looking for a teacher in your city or online. Free, in the Vitrine, Melodraft’s showcase of people who make music.',
      },
    },
    // Convert file (task L63): the insert between “Used and approved by” and the obi. Only what the app does today,
    // checked against leve/src/convertTexts.ts and the band on the app’s Home (leve/src/i18n.ts, cvb…); the small print
    // agrees with privacy.convert. The picture is a drawing made from the app’s own engraving, and says so.
    convert: {
      spine: 'Convert file',
      formats: 'Photo · PDF · Audio',
      heading: 'Photo, PDF or audio, made into a score with AI.',
      /** The words of the heading printed in cobalt, as they stand in it. */
      ai: 'with AI.',
      lead: 'The AI reads the page or listens to the recording, writes out the notes and opens the score, ready to edit, play and export. It gets some notes wrong, so look the score over.',
      sourcesLabel: 'What goes in',
      beta: 'Beta',
      // D1 to D5, in this order: a photo, a PDF, a piano recording, another instrument or a voice, a tab's sound.
      sources: [
        {
          title: 'A photo of a printed score',
          detail: 'Taken with your phone: a picture of the page.',
          tag: 'Photo',
          caption: 'On the left, a printed page as a phone photo shows it; on the right, the same bars as a score in Melodraft.',
        },
        {
          title: 'A PDF',
          detail: 'Downloaded or scanned.',
          tag: 'PDF',
          caption: 'On the left, a page of a scanned PDF; on the right, the same bars as a score in Melodraft.',
        },
        {
          title: 'A piano recording',
          detail: 'The most accurate: it comes out as a piano score.',
          tag: 'Piano',
          caption: 'On the left, the sound of a piano; on the right, a piano score, as Melodraft writes one.',
        },
        {
          title: 'Another instrument, or a voice',
          detail: 'One staff for each instrument it hears: a good draft to look over.',
          tag: 'Audio',
          caption: 'On the left, the sound of a violin; on the right, one staff, as Melodraft writes one for each instrument.',
        },
        {
          title: 'The sound of another tab',
          detail: 'Record what plays in a tab: only in Chrome and Edge on a computer.',
          tag: 'Tab',
          caption: 'On the left, the sound of a tab that is playing; on the right, the score, as Melodraft writes one.',
        },
      ],
      captionLead: 'Drag the line.',
      drawing: 'A drawing, made from the app’s own engraving.',
      drag: 'Drag',
      slider: 'The line between what goes in and the score',
      value: '{in} {a}%, score {b}%',
      score: 'Score',
      youtube: {
        heading: 'From a YouTube video? There is no link to paste.',
        steps: ['Choose an audio or video file you already have.', 'Or record the video’s sound from its tab, in Chrome or Edge on a computer.'],
      },
      fine: 'The photo, the PDF and the audio go to Melodraft’s conversion service and train no AI. They are deleted once converted, unless you choose to send us one to help us improve. In Chrome and Edge on a computer, a photo or a PDF can be converted in the browser instead.',
      privacy: 'What is sent, and for how long',
      // The stamp's three lines: it opens the app's Home, where the Convert file band is (DESIGN.md, the One Sticker Rule).
      stamp: { verb: 'Convert', name: 'a file', note: 'free · no account' },
    },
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
            title: 'Your files stay yours',
            detail: 'Opens what the desktop app opens, from .mscz and MusicXML on, and saves back to your device or, if you choose, to your own Google Drive or OneDrive. Opening and saving send us nothing.',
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
    obi: [CATALOG_NUMBER, 'Free', 'No sign-up', 'Nothing to install', 'Desktop, tablet and phone', 'GPL-3.0'],
    // Side C: the questions people search for, each answer complete in its first sentence. Every fact is one the page
    // already states (checked against the light version in L42). The same text feeds the
    // FAQPage structured data and llms.txt.
    faq: {
      side: 'Side C',
      title: 'Questions',
      items: [
        {
          q: 'What is Melodraft?',
          a: 'Melodraft is a free score editor that runs in a browser tab, on a computer, a tablet or a phone. It is built from the source code of MuseScore Studio 4.7.6: the same engraving, the same files, the same menus and shortcuts, in an interface of its own.',
        },
        {
          q: 'Is Melodraft free?',
          a: 'Yes. Melodraft is free and open source, under the GPL-3.0. There is no sign-up, no account and no paid plan. Only those who publish a profile in the Vitrine, its page for musicians, make an account there.',
        },
        {
          q: 'Do I need to install anything?',
          a: 'No. Melodraft opens in the browser. The first visit downloads about 5 MB, and the sounds about 11 MB more on the first play. After that, it opens from your browser’s cache.',
        },
        {
          q: 'Does it work on a Chromebook, a tablet or a phone?',
          a: 'Yes. It works on computers, and on tablets and phones with bigger buttons, touch keys for writing notes and a pen that works like the mouse. It runs in Chrome, the Chromebook’s browser, but it has not been tested on a Chromebook yet. The phone it has been tested on is an iPhone.',
        },
        {
          q: 'Does it open MuseScore files?',
          a: 'Yes. Melodraft opens what the desktop app opens, from .mscz and MusicXML on, and saves back to your device.',
        },
        {
          q: 'Can it turn a photo, a PDF or audio into sheet music?',
          a: 'Yes, with AI. Melodraft has a free AI sheet music converter: in the app, File › Convert file reads a photo of a printed score or a PDF, or listens to a recording, and opens a score you can edit in a new tab. From audio, piano comes out most accurate; other instruments and voices come out as a draft. The AI gets some notes wrong, so check the score before you use it. There is a limit of conversions per day.',
        },
        {
          q: 'Where does Melodraft use AI?',
          a: 'Only to convert files. There, AI models read the photo or the PDF, or listen to the audio, and write down the notes that are in it: they do not compose. Editing, engraving and playback use no AI. The files you convert are not used to train any AI. They are deleted afterwards, unless you choose to send us one to help us improve.',
        },
        {
          q: 'What can I export?',
          a: 'PDF, PNG, SVG, MIDI, MusicXML, MEI, MNX, Braille and LRC; audio as MP3, WAV, OGG, FLAC and AAC; and an MP4 video of the score as it plays.',
        },
        {
          q: 'Where are my scores saved?',
          a: 'On your own device or, if you choose, in your own Google Drive or OneDrive. Either way, opening and saving send us nothing. If the tab closes before you save, the next visit offers back the last copy, kept in your browser every five minutes.',
        },
        {
          q: 'Can I open my scores on another computer?',
          a: 'Yes. Save the score in your Google Drive or OneDrive, with the arrow beside Save, and open it on the other computer from the tab with that name in Home. It is not synchronization: a change is saved there when you press Save.',
        },
        {
          q: 'What does the browser version leave out?',
          a: 'Muse Sounds and Muse Sampler, VST plugins, Muse Hub, SoundFonts of your own, and MuseScore.com and Audio.com accounts, with their cloud saving and publishing.',
        },
        {
          q: 'Is Melodraft MuseScore?',
          a: 'No. Melodraft is an independent project built from the source code of MuseScore Studio 4.7.6, which is licensed under the GPL-3.0. It is not affiliated with or endorsed by Muse Group.',
        },
      ],
    },
    notes: {
      heading: 'Liner notes',
      body: [
        'Some computers will not let you install anything: the school’s, the office’s, a Chromebook, a tablet. Melodraft is for them. It is a full score editor that runs in a browser tab, and it goes with you to the phone.',
        'It is not a look-alike. Melodraft is built from the source code of MuseScore Studio 4.7.6, which is licensed under the GPL-3.0, and Melodraft is licensed under the GPL-3.0 too. The notation and the sound come from that program’s own engines; the interface around them is Melodraft’s. The complete source code is in the project’s repository on GitHub.',
        'It is free and open source. There is no sign-up and no paid plan. Your scores open from your device and save back to it, or to your own Google Drive or OneDrive.',
        'Melodraft is an independent project. It is not affiliated with or endorsed by Muse Group.',
      ],
      // Decision of 2026-11-15 ("say it in one line"): what the browser version leaves out, each item checked against the
      // light version (docs/LEVE.md) in L42.
      absent: 'What stays out of the browser: Muse Sounds and Muse Sampler, VST plugins, Muse Hub, SoundFonts of your own, and MuseScore.com and Audio.com accounts, with their cloud saving and publishing.',
      source: 'Get the complete source code',
      more: 'Open source and license',
      // The small print at the foot of the notes. The holder is the one musescore.org names (© MuseScore Ltd).
      trademark: 'MuseScore is a trademark of MuseScore Limited. The name appears here only to say where Melodraft comes from.',
    },
    close: {
      heading: 'Nothing to install. Nothing to pay.',
    },
  },
  openSource: {
    title: 'Open source and license | Melodraft',
    description:
      'Melodraft is free and open source under the GPL-3.0, built from the source code of MuseScore Studio 4.7.6. Where to get the complete source code.',
    heading: 'Open source and license',
    lead: 'Melodraft is free and open source. There is no sign-up and no paid plan.',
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
        'Melodraft costs nothing. There is no sign-up, no account and no paid plan: you open the app and start writing.',
      ],
    },
    origin: {
      heading: 'Where it comes from',
      body: [
        'Melodraft is built from the source code of MuseScore Studio 4.7.6, free and open source music notation software, which is licensed under the GPL-3.0. That program’s notation and sound engines run in a browser tab, with WebAssembly, inside an interface made by this project.',
        'Melodraft is licensed under the GPL-3.0 too. You may use, study, share and change it under that license. It comes with no warranty.',
      ],
      absent: 'What stays out of the browser: Muse Sounds and Muse Sampler, VST plugins, Muse Hub, SoundFonts of your own, and MuseScore.com and Audio.com accounts, with their cloud saving and publishing.',
    },
    source: {
      heading: 'The complete source code',
      body: 'The complete source code of Melodraft, under the GPL-3.0, is in the project’s repository on GitHub.',
      link: 'Get the complete source code',
    },
    independent: {
      heading: 'Independent',
      body: ['Melodraft is an independent project. It is not affiliated with or endorsed by Muse Group.'],
    },
    names: {
      heading: 'Names',
      body: [
        'Melodraft is the name of this project. MuseScore is a trademark of MuseScore Limited. Here the name appears only in text, to say where Melodraft comes from, and no MuseScore logo is used.',
      ],
    },
    license: 'Read the GNU General Public License v3.0 (in English)',
  },
  // The guide pages (task L40), each written for one search. Every fact is one the pages above already state, or was
  // checked in the app itself (docs/LEVE.md) in L40. "MuseScore" only in the running text, never in a title or heading.
  guides: {
    heading: 'Singles',
    intro: 'One question to a page.',
    plates: {
      scan: {
        label: 'A photo of a page and the score made from it, bar by bar',
        photo: 'Photo',
        score: 'Score',
        again: 'Read it again',
        previous: 'Previous bar',
        next: 'Next bar',
        bar: 'Bar {n} of {total}',
        captionLead: 'Choose a bar in the photo or in the score.',
        caption:
          'It lights up in both, as in the app. The photo of a printed page is simulated; the score is what the Converter wrote from that very picture, not corrected.',
      },
      audio: {
        label: 'A piano recording and the score made from it',
        play: 'Play',
        pause: 'Pause',
        position: 'Position in the recording',
        clock: '{now} of {total}',
        captionLead: 'Press play: each note is written as you hear it.',
        caption:
          'The recording is a minuet by Petzold, played by the app’s own piano; the score is what the Converter wrote from that very file, not corrected.',
      },
      online: {
        label: 'A staff and a piano to try',
        hear: 'Hear it',
        stop: 'Stop',
        again: 'Start again',
        keys: 'Piano keys',
        written: '{note}: note {n} of {total}',
        captionLead: 'Press the keys and write.',
        caption:
          'After the first key, the letters A to G on your keyboard work too. The pale notes are “Ode to Joy”: follow them, or write your own. The full editor is one click away.',
      },
    },
    pages: {
      scan: {
        title: 'PDF or photo to editable sheet music, free | Melodraft',
        description:
          'Turn a PDF or a photo of printed sheet music into a score you can edit, play and export to MusicXML, with AI, in your browser. Free, no sign-up.',
        heading: 'PDF or photo to sheet music',
        lead: 'The AI reads the printed page and writes the notes, ready to check, play and change.',
        link: 'Turn a PDF or photo into a score',
        facts: [
          { term: 'Takes', value: 'PDF, JPG, PNG' },
          { term: 'Gives', value: 'A score to edit' },
          { term: 'Price', value: 'Free' },
          { term: 'Sign-up', value: 'None' },
        ],
        figure: {
          alt: 'Melodraft after converting a photo of “Für Elise”: the score in the middle, the photo beside it in the Original panel, and the same bar marked in both.',
          caption: 'In the app: the score, the original beside it, and one bar marked in both.',
        },
        entries: [
          {
            heading: 'How to convert it',
            steps: [
              'Open Melodraft and press “Convert a file”.',
              'Press “Select” and choose a PDF, or up to 10 photos of the pages. On a phone, “Take a photo” opens the camera.',
              'Press “Convert”. The score opens in a new tab, with the original beside it.',
            ],
          },
          {
            heading: 'Check it against the page',
            body: [
              'The AI gets some notes wrong. Select a bar in the score or in the original and it is marked in both, so a mistake is easy to find. Correct it right there, and press play to hear the result.',
            ],
          },
          {
            heading: 'What it reads',
            body: [
              'Printed scores: the notes and rests, the clefs, the key and time signatures, the title and a printed tempo. It also reads the lyrics and puts each syllable under its note. Latin alphabet only, and a few syllables may need correcting.',
              'For a good photo, get the whole page in, from right above, in good light. A photo of a screen comes out worse than one of paper.',
            ],
          },
          {
            heading: 'Where your file goes',
            body: [
              'To Melodraft’s conversion service, where it is deleted once converted, unless you choose to send it to us to help improve it. It trains no AI. In Chrome and Edge on a computer, a photo or a PDF can be converted in the browser instead.',
              'There is no account and nothing to pay, only a limit of conversions per day.',
            ],
          },
        ],
        question: {
          q: 'How do I turn a PDF into MusicXML?',
          a: 'Convert the PDF, check the score, then press “Export” and choose MusicXML. From the same window, the score also goes out as MIDI, MP3 or a clean PDF.',
        },
      },
      audio: {
        title: 'Audio to sheet music with AI, free | Melodraft',
        description:
          'Turn a piano recording, a voice or other instruments into sheet music you can edit, with AI, in your browser. MP3, WAV, FLAC or M4A. Free, no sign-up.',
        heading: 'Turn a recording into sheet music',
        lead: 'The AI listens to it and writes the notes: a first draft to correct, play and print.',
        link: 'Turn audio into sheet music',
        facts: [
          { term: 'Takes', value: 'MP3, WAV, FLAC, M4A, AAC and video' },
          { term: 'Length', value: 'Up to 10 min' },
          { term: 'Price', value: 'Free' },
          { term: 'Sign-up', value: 'None' },
        ],
        figure: {
          alt: 'The Convert audio to score window of Melodraft: the file chosen and, under “What plays in this audio?”, three answers: Piano, Voice and Other instruments.',
          caption: 'In the app: the file, and what plays in it.',
        },
        entries: [
          {
            heading: 'How to convert it',
            steps: [
              'Open Melodraft and press “Convert a file”.',
              'Press “Select” and choose an MP3, WAV, FLAC, M4A (what the iPhone’s Voice Memos saves) or AAC file, or an MP4, MOV, M4V or WEBM video, of up to 10 minutes.',
              'Say what plays in it, “Piano”, “Voice” or “Other instruments”, and press “Convert”. The score opens in a new tab.',
            ],
          },
          {
            heading: 'What comes out best',
            body: [
              'Piano is the most accurate, and comes out as a piano score. Voice is for one person singing alone, without accompaniment.',
              'Other instruments get one staff each: strings, winds, a choir or a band. The fewer there are, the better it comes out.',
            ],
          },
          {
            heading: 'A draft, not the last word',
            body: [
              'Converting audio is a beta, and the AI gets some notes and rhythms wrong. The score opens in a full editor: listen to it, compare it with the recording and correct what you need.',
              'When it is right, print it or export it as PDF, MusicXML or MIDI.',
            ],
          },
          {
            heading: 'Where your file goes',
            body: [
              'To Melodraft’s conversion service, where it is deleted once converted, unless you choose to send it to us to help improve it. It trains no AI. From a video, only the sound is sent: the picture stays on your device.',
              'There is no account and nothing to pay, only a limit of conversions per day.',
            ],
          },
        ],
        question: {
          q: 'Can I turn a YouTube video into sheet music?',
          a: 'There is no link to paste. Choose an audio or video file you already have or, in Chrome or Edge on a computer, use “Record a tab” to record the sound of the tab where the video plays.',
        },
      },
      online: {
        title: 'Write sheet music online, free, no sign-up | Melodraft',
        description:
          'Write sheet music online in a full score editor: notes, lyrics, chords, parts and playback, in your browser. Free, no sign-up, nothing to install.',
        heading: 'Write sheet music online',
        lead: 'Try it right here. Then open the full editor: free, with no account.',
        link: 'Write sheet music online',
        facts: [
          { term: 'Runs in', value: 'The browser' },
          { term: 'Saves', value: '.mscz' },
          { term: 'Price', value: 'Free' },
          { term: 'Sign-up', value: 'None' },
        ],
        figure: {
          alt: 'Melodraft writing the first notes of “Ode to Joy” in a new score: the toolbar with the durations, the palettes, and the staff with the input cursor.',
          caption: 'The same first notes, in the app.',
        },
        entries: [
          {
            heading: 'Your first score',
            steps: [
              'Open Melodraft and press “New score”. Choose a template, or your instruments.',
              'Press N, choose a duration and type the notes, A to G. On a phone or a tablet, tap the letters.',
              'Press play to hear it.',
            ],
          },
          {
            heading: 'A full editor',
            body: [
              'Tuplets, dynamics, lyrics, chord symbols, tablature and parts, with playback and a mixer. Melodraft is built from the source code of MuseScore Studio 4.7.6, and the menus and shortcuts are the same.',
            ],
          },
          {
            heading: 'Your music stays yours',
            body: [
              'What you write stays on your device, or in your own Google Drive or OneDrive if you save it there: it is not sent to us. Save it as .mscz, print it, or export it as PDF, MusicXML, MIDI or MP3.',
            ],
          },
          {
            heading: 'On any screen',
            body: [
              'It is the same editor on a computer, a tablet and a phone. The first visit downloads about 5 MB, and the sounds about 11 MB more on the first play.',
            ],
          },
        ],
        question: {
          q: 'Is there a limit of scores?',
          a: 'No. The scores are your own files, on your device or in your Google Drive or OneDrive, so you write as many as you like. Melodraft is free and open source, and there is no account to create.',
        },
      },
      mscz: {
        title: 'Open a .mscz file in your browser, free | Melodraft',
        description:
          'Open a .mscz score in a browser tab, on a computer, a tablet or a phone. Read it, play it, edit it and save it again. Free, no sign-up.',
        heading: 'Open a .mscz file in your browser',
        lead: 'Read the score, play it, change it and save it again, with nothing to install.',
        link: 'Open a .mscz file',
        facts: [
          { term: 'Opens', value: '.mscz' },
          { term: 'Saves', value: '.mscz' },
          { term: 'Price', value: 'Free' },
          { term: 'Sign-up', value: 'None' },
        ],
        figure: {
          alt: 'Melodraft with the file ode-to-joy.mscz open and playing: the engraved score, the playback cursor at the end of the first bar, and the palettes beside it.',
          caption: 'A .mscz file open in Melodraft, playing.',
        },
        entries: [
          {
            heading: 'How to open it',
            steps: [
              'Open Melodraft. It starts on your scores.',
              'Press “Open other…” and pick the .mscz file. On a computer, you can also drop it on the page.',
              'The score appears as printed pages. Press play to hear it, or start editing.',
            ],
          },
          {
            heading: 'The same pages',
            body: [
              'A .mscz file is a score saved by MuseScore Studio. Melodraft is built from the source code of MuseScore Studio 4.7.6, so the program’s own engine reads the file and lays out the pages.',
              'Files saved by older versions open too.',
            ],
          },
          {
            heading: 'Saving it again',
            body: [
              'Save writes a .mscz file to your device. In Chrome and Edge on a computer, you choose where it goes; in other browsers, it goes to your downloads. Saved this way, nothing is uploaded.',
              'You can also export the score as PDF, MusicXML, MIDI or audio.',
            ],
          },
          {
            heading: 'Saving it in Google Drive or OneDrive',
            steps: [
              'Press the arrow beside Save and choose Google Drive or OneDrive.',
              'Sign in on the page that opens and allow Melodraft. The score goes to a folder called Melodraft, in your own account.',
              'From then on, Save writes the same file. On another device, open it from the Google Drive or OneDrive tab in Home.',
            ],
          },
        ],
        question: {
          q: 'Do I need to install a program to open a .mscz file?',
          a: 'No. Melodraft opens the file by itself, in the browser. It does not have Muse Sounds or VST plugins, so a score that uses them plays with Melodraft’s own sounds.',
        },
      },
      chromebook: {
        title: 'Sheet music editor for Chromebook, free | Melodraft',
        description:
          'A full score editor for a Chromebook, in a browser tab. Write, play, print and export sheet music. Free, no sign-up, nothing to install.',
        heading: 'A sheet music editor for your Chromebook',
        lead: 'It opens in a browser tab: nothing to install, no account to create.',
        link: 'Write music on a Chromebook',
        facts: [
          { term: 'Runs in', value: 'The browser' },
          { term: 'First visit', value: 'About 5 MB' },
          { term: 'Price', value: 'Free' },
          { term: 'Sign-up', value: 'None' },
        ],
        figure: {
          alt: 'The New score window of Melodraft on its templates: eight categories, from General to Orchestral, and a preview of the page.',
          caption: 'A new score, from one of the 41 templates.',
        },
        entries: [
          {
            heading: 'Nothing to install',
            body: [
              'A school or office Chromebook may not let you add programs. Melodraft is a web page: open it and start writing.',
              'The first visit downloads about 5 MB, and the sounds about 11 MB more on the first play. After that, it opens from your browser’s cache. You still need a connection to open it.',
            ],
          },
          {
            heading: 'A full score editor',
            body: [
              'Notes, tuplets, dynamics, lyrics, chord symbols and parts, with playback and a mixer. The menus and shortcuts are those of MuseScore Studio 4.7.6, the desktop program whose source code Melodraft is built from.',
            ],
          },
          {
            heading: 'Hand it in',
            body: [
              'Save the score on the Chromebook or in your Google Drive, print it, or export it as PDF, MusicXML, MIDI or MP3. It is not sent to us. With a Google account from school, the school may have to allow Google Drive first.',
            ],
          },
        ],
        question: {
          q: 'Does it work on a Chromebook managed by a school?',
          a: 'It should, as long as the school lets the browser open the page: there is no extension and no program to add. Melodraft has been checked in Chrome on a computer, not yet on a Chromebook.',
        },
      },
      tablet: {
        title: 'Sheet music editor for iPad and tablet, free | Melodraft',
        description:
          'Write sheet music on an iPad or another tablet with your finger or a pen. A full score editor in the browser. Free, no sign-up, nothing to install.',
        heading: 'A sheet music editor for iPad and tablet',
        lead: 'Write with your finger or a pen, in the browser.',
        link: 'Write music on an iPad or tablet',
        facts: [
          { term: 'Write with', value: 'Finger or pen' },
          { term: 'Runs in', value: 'The browser' },
          { term: 'Price', value: 'Free' },
          { term: 'Sign-up', value: 'None' },
        ],
        figure: {
          alt: 'Melodraft at the size of an iPad on its side, writing notes: under the toolbar, a row of large keys with the notes C to B, a rest and arrows, and the score below.',
          caption: 'Writing notes at the size of an iPad, with the touch keys.',
        },
        entries: [
          {
            heading: 'Keys for your fingers',
            body: [
              'Choose a duration, then tap the note’s letter or the staff where it goes. The arrows move the note up and down, and there are keys for rests and for deleting.',
              'Buttons are bigger on a touch screen, a long press opens the right-click menu, and a pen works like the mouse.',
            ],
          },
          {
            heading: 'Your files stay with you',
            body: [
              'Open a .mscz or MusicXML file from the tablet, or from your Google Drive or OneDrive, and save it back when you are done. In Safari, files saved on the tablet go to your downloads. Your scores are not sent to us.',
            ],
          },
          {
            heading: 'What to know first',
            body: [
              'Safari gives web pages no MIDI, so a MIDI keyboard does not work there.',
              'The device Melodraft has been tested on is an iPhone, in Safari. The tablet screens have been checked at an iPad’s size in a computer’s browser, not yet on an iPad.',
            ],
          },
        ],
        question: {
          q: 'Is there an app to download from the App Store?',
          a: 'No. Melodraft runs in the browser, so there is nothing to download from a store. Open the page and start writing.',
        },
      },
      export: {
        title: 'Export sheet music to PDF, MIDI or MP3, free | Melodraft',
        description:
          'Turn a .mscz or MusicXML score into PDF, MIDI, MP3, WAV and other formats, in your browser. Nothing is uploaded. Free, no sign-up.',
        heading: 'Export sheet music to PDF, MIDI or MP3',
        lead: 'Open the score in a browser tab and take it out in the format you need.',
        link: 'Export to PDF, MIDI or MP3',
        facts: [
          { term: 'Pages', value: 'PDF, PNG, SVG' },
          { term: 'Sound', value: 'MP3, WAV, MIDI' },
          { term: 'Price', value: 'Free' },
          { term: 'Sign-up', value: 'None' },
        ],
        figure: {
          alt: 'The Export window of Melodraft over a score: the parts to export on the left, and on the right the format, PDF, with its settings.',
          caption: 'The Export window: which parts, which format.',
        },
        entries: [
          {
            heading: 'How to export',
            steps: [
              'Open Melodraft, then open your score: .mscz, MusicXML, MIDI and others.',
              'Press “Export” and choose the format and the parts.',
              'Press “Export…” in the window. The file is saved on your device.',
            ],
          },
          {
            heading: 'PDF, for paper',
            body: [
              'Export the whole score, or each part to a file of its own, or all the parts in one file. PNG and SVG give you each page as an image.',
              'To print right away, use Print: it goes through the browser’s print dialog.',
            ],
          },
          {
            heading: 'MIDI and MusicXML, for other programs',
            body: [
              'MIDI takes the notes to a sequencer. MusicXML takes the score to another notation program. MEI, MNX, Braille and LRC are there too.',
            ],
          },
          {
            heading: 'Audio and video',
            body: [
              'MP3, WAV, OGG, FLAC and AAC, with the sounds you hear in the app, and an MP4 video of the score as it plays. The video takes several times as long to make as the music lasts.',
            ],
          },
        ],
        question: {
          q: 'Is my score uploaded to be converted?',
          a: 'No. The file is made in your browser, on your own device, and nothing is uploaded.',
        },
      },
      musicxml: {
        title: 'Turn MusicXML into an editable score, free | Melodraft',
        description:
          'Open a MusicXML file (.musicxml, .xml or .mxl) in your browser and get a score you can play, edit and print. Free, no sign-up, nothing to install.',
        heading: 'Turn MusicXML into a score you can edit',
        lead: 'Open the file in a browser tab: it becomes pages of music, ready to play and change.',
        link: 'Turn MusicXML into a score',
        facts: [
          { term: 'Opens', value: '.musicxml, .xml, .mxl' },
          { term: 'Saves', value: '.mscz' },
          { term: 'Price', value: 'Free' },
          { term: 'Sign-up', value: 'None' },
        ],
        figure: {
          alt: 'Melodraft with the file ode-to-joy.musicxml open: one bar of the score is selected, and the Properties panel beside it shows what can be changed.',
          caption: 'A MusicXML file open in Melodraft, with one bar selected.',
        },
        entries: [
          {
            heading: 'How to convert it',
            steps: [
              'Open Melodraft, press “Open other…” and pick the .musicxml, .xml or .mxl file.',
              'Change what you need: notes, key, time, lyrics, chord symbols, instruments, parts and layout.',
              'Save it as .mscz, or export it as PDF, MIDI, audio or MusicXML again.',
            ],
          },
          {
            heading: 'Where the file comes from',
            body: [
              'MusicXML is the format notation programs use to pass scores to one another. If yours can export it, that file is the way to bring the score to Melodraft.',
            ],
          },
          {
            heading: 'Look it over',
            body: [
              'MusicXML says more about the notes than about the page, so spacing and line breaks can differ from the program the score came from. Check them before you print.',
            ],
          },
        ],
        question: {
          q: 'Can it read a PDF or a photo of a score?',
          a: 'Yes, with AI. In the app, File › Convert file turns a PDF or a photo of a printed score into a score you can edit, opened in a new tab: check it against the page. Files that hold the notes themselves, such as MusicXML, MIDI and .mscz, open directly, with nothing to convert.',
        },
      },
    },
  } satisfies Guides,
  // The privacy page has two versions: with Analytics (PUBLIC_GA_ID set) and without it (no banner, no cookies).
  privacy: {
    title: 'Privacy | Melodraft',
    description:
      'The Melodraft website and app load Google Analytics only if you accept its cookies. What it records then, what Convert file sends, and how to change your choice.',
    // The description of the version without Analytics (no PUBLIC_GA_ID), made only of what that page says.
    descriptionNone:
      'The Melodraft website sets no cookies and loads no analytics. There is no sign-up, no form and no advertising.',
    heading: 'Privacy',
    lead: {
      analytics: 'No analytics unless you say yes.',
      none: 'No cookies, no analytics.',
    },
    facts: {
      cookies: 'Cookies',
      cookiesAnalytics: '1, or 3 if you accept',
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
        'On your first visit, a banner asks whether Google Analytics may set cookies. Accept and Decline are the same size, and Google Analytics is not loaded before you answer, in any country.',
        'Your answer is kept in this browser and serves this website, the app and the Vitrine. Change it here, with “Cookie settings” at the foot of every page and of the app’s Home, or with “Cookies” at the foot of the Vitrine. Declining after accepting stops Google Analytics and deletes its cookies.',
      ],
    },
    analytics: {
      heading: 'If you accept',
      body: [
        'This website loads Google Analytics 4, a service of Google. It records the pages you open here and when, the clicks that open the app or the Vitrine, the site that sent you, your language, the kind of device and browser, the screen size, and an approximate location (country and city) that Google works out from your IP address. Google Analytics does not log or store IP addresses.',
        'The app loads it too. There it records that the app was opened, when and for how long, and which of its functions are used: a new score, the format of a score opened or exported (such as PDF or MusicXML), Play, a built-in plugin by its name, and the conversion of a file into a score: that it started, finished or failed, with only the kind of file (image, PDF, audio file or tab recording; piano or not), where it was done (the conversion service or the browser), the reason for a failure, from a fixed list (such as service full or no music found), and the Good or Bad you give the result. It also records that the page about supporting Melodraft was opened and from where (support_open), and that the Pix code was copied, in Portuguese (Brazil) (support_copy), or the link to Ko-fi opened, in the other languages (support_kofi); not whether you paid, which the app does not know. It sends the same details about your device, language and location. Nothing about your scores or the files you convert is sent to Google Analytics: not their names, not their titles, not what is in them. It also records that the invitation to the Vitrine appeared after an export (vitrine_offer), and that the Vitrine was opened and from where (vitrine_open). In the Vitrine, it records the kind of page opened, and whether someone published, gave a star, shared or opened a contact; never which profile was seen or what was searched for.',
        'Advertising is off: Google signals and ad personalization are switched off, and no consent for advertising is given. The numbers only show how many people visit, which pages they read, how many use the app and which of its functions.',
      ],
      google: 'How Google uses information from sites that use its services',
    },
    declined: {
      heading: 'If you decline',
      body: [
        'Google Analytics is not loaded and sets no cookie; only your answer is kept. The website and the app work just the same.',
      ],
    },
    none: {
      heading: 'No cookies',
      body: ['This website sets no cookies and loads no analytics.'],
    },
    // Convert file, in the app (task L64): what goes to the conversion service, for how long, and the text after "Bad".
    // Checked against leve/src/convertTexts.ts (what the app says) and tools/leve/conversao/servico/ (server.mjs,
    // config.mjs, address.mjs, feedback.mjs, feedbackFiles.mjs: what the service keeps and when it deletes it). The option's name is the app's
    // `sendFileToo`, word for word, in every language. The three weeks: the server's backups are weekly and the last two
    // are kept (task L66). When one changes, change this, and PRIVACY_UPDATED in src/cookies.ts.
    convert: {
      heading: 'Convert a file to score',
      body: [
        'In the app, File › Convert file turns a photo, a PDF or an audio file into a score. For that, the file you choose goes to Melodraft’s conversion service, at convert.melodraft.com: a program on a server that the person responsible for this website rents from Hostinger, delivered by Cloudflare. The AI that reads or listens to it runs on that server: the file goes to no other AI service. All audio goes there, piano or any other instrument or voice, and so does the sound of a tab recorded with “Record a tab” (in Chrome and Edge on a computer), which becomes an audio file first. From a video, the app first takes out the sound, on your device, and only the sound is sent, also when you choose to send us the file: the picture does not leave your device. Only in Chrome and Edge on a computer can a photo or a PDF be converted in the browser instead, when that is quicker or the service cannot take it; then it does not leave your device, unless you send it to us with your feedback, as explained below.',
        'What you send to be converted is deleted as soon as its conversion ends, or when you cancel it. It is not used to train any AI. The score it becomes is deleted as soon as the app downloads it, or 30 minutes after it is ready if the app never does. There is no account and no name. To limit how many conversions each person makes in a day, the app sends with the file a number drawn at random on your device and replaced by another each day: it does not say who you are, nor link one day to the next. The service keeps that number and your IP address only as scrambled codes, in memory and never on disk, and forgets them the next day. Its log keeps only the converter, how many pages or seconds the file had, how long it took and the memory it used: nothing about who sent what.',
        'The service also keeps totals for each day: how many devices used it, how many conversions of photos, PDFs and audio started, finished, failed or were cancelled and why, how many files were refused and why (when the format is not accepted, also the file’s extension, such as “docx”, never its name), and how long the wait in line was. They are only sums, which say nothing about who anyone is; so they count everyone, including people who decline the cookies.',
        'After a conversion, the app asks how your score looks. If you answer Bad, a box lets you write what went wrong; it is sent only if you press Submit feedback. That text goes to the conversion service, with the day (not the time), the kind of file, the converter used and the app’s language: no name and no IP address. The file and the score go with it only if you tick the option described below. The text is kept on that server so that the conversion can be improved, and each month’s texts are deleted 12 months after that month ends. Leave out anything that says who you are.',
        'The same box may offer the option “Also send the file, to help us improve”, which always starts unticked. Only if you tick it and submit do we also receive the file you converted (every page, if there are several) and the score it became, so that we can find what caused the mistake and improve the conversion. The file’s name is not sent. From photos and images, the app first removes the place, the date and the other data a camera keeps in them; a PDF or an MP3, WAV or FLAC audio file goes as it is, with whatever is written inside it; of an M4A or AAC audio file, only the sound goes. The files stay on the same server rented from Hostinger that does the conversion, only the person responsible for this website can open them, and they are not used to train any AI. They may be copied to that person’s computer to study the mistake, and that copy follows the same time limit. Do not send a file you may not share.',
        'The file and the score are deleted within 90 days; the text, within its own time limit, given above. To have all of it deleted sooner, write to the contact address on this page with the code the app shows after sending. Without the code we cannot tell which files are yours, because we do not record who sent them. The server also makes automatic backup copies: after anything is deleted from it, when its time is up or because you asked, those copies may still hold it for up to three weeks.',
        'If a conversion gives no score, or the app cannot take the file you chose, the message that says why has a link, “Tell us what happened”. Nothing is sent unless you write there and press Submit feedback. That text goes as the one above and is kept as long, with one thing more: the reason the app gave, from a fixed list (such as no music found or file too large). When seeing the file could show the cause, the same option, always unticked, lets you send it with the text, under the same rules and the same 90 days; there is no score to go with it. A file the app refused for its kind or its size is not sent.',
      ],
      host: 'Hostinger’s privacy policy',
    },
    // Item L84d of docs/LEVE.md: every sentence was read against leve/src/cloud*.ts; when one of them changes, change this, and
    // PRIVACY_UPDATED. `limited` is the sentence Google asks for; the policy's name in it is made a link by the page.
    cloud: {
      heading: 'Google Drive and OneDrive',
      body: [
        'This is optional: the app can open and save scores in your own Google Drive or OneDrive. Until you choose one of them in the app, nothing is loaded from it and nothing is sent to it.',
        'You sign in on Google’s or Microsoft’s own page, so we never see your password. In Google Drive, the app asks for permission only for the files it creates and the ones you pick there (drive.file). In OneDrive, only for its own folder, Melodraft, inside Apps. It does not see your other files.',
        'The app reads the name, date and version of those scores to list them, and the file you open to show it. It writes the score when you press Save. The file goes straight between your browser and your account: it does not pass through our servers, and we do not see it, keep it or share it with anyone. It is not used for advertising or to train AI.',
        'The permission is kept only in the browser tab you gave it in, so that reloading the page does not ask for it again: for about 1 hour for Google Drive, and for up to 24 hours for OneDrive. It goes before that when you close the tab or turn the service off. If your browser reopens a closed tab, the permission can come back with it until that time is over. Your browser keeps which service you use and, with the recent scores and the automatic copies, a copy of the score and its identifier, name, version and date there. Google Analytics is not told that you opened or saved a score in either one.',
        'To stop, open “How it works” in the arrow beside Save, in the app, and turn the service off. To take the permission away as well, remove Melodraft on your account’s page, below. Your scores stay in your account.',
      ],
      limited: 'Melodraft’s use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements.',
      links: {
        googleAccount: 'Apps with access to your Google Account',
        microsoftAccount: 'Apps with access to your Microsoft account',
        google: 'Google’s privacy policy',
        microsoft: 'Microsoft’s privacy statement',
      },
    },
    // The support (tasks L67 and L68; src/support.ts, and the app's L39 and L39b): a Pix in pt-br, Ko-fi in the other languages, and
    // every language tells of both, its own first. What Ko-fi, PayPal and Stripe pass on was read in Ko-fi's help and policy on 2026-12-24.
    support: {
      heading: 'Supporting Melodraft',
      body: [
        'In every language except Portuguese (Brazil), the home page and the app let you support Melodraft on Ko-fi. Here there is only a link, which opens Ko-fi in a new tab: nothing of Ko-fi’s is loaded on this website or in the app. The payment happens on Ko-fi and with the company that processes it, PayPal or Stripe, each under its own privacy policy. This website and the app ask you nothing for it, do not see the payment and do not know who paid.',
        'The person responsible for this website receives from Ko-fi your email address, the name you use there, the amount and the message you may write; and from PayPal or Stripe, whatever they show of a payment, such as your legal name, your email address, the card’s address and part of its number. The name, and the message unless you mark it as private, can appear on Melodraft’s public page on Ko-fi. None of that passes through this website or the app.',
        'Only in Portuguese (Brazil), the home page and the app let you support Melodraft with a Pix, the instant payment of Brazil’s banks. The Pix happens in your bank: here there is only a ready-made code to copy or scan. This website and the app ask you nothing for it, do not see the payment and do not know who paid.',
        'As with every Pix, the person responsible for this website receives your name and the amount, and whatever else the bank shows on the receipt, such as part of your tax number (CPF) and the message you may write. None of that passes through this website or the app.',
      ],
      kofi: 'Ko-fi’s privacy policy',
    },
    // Who the pages come through (Cloudflare Pages, since the move of task L57; the app always did; the conversion
    // service too, since L23c of docs/LEVE.md).
    delivery: {
      heading: 'How it reaches you',
      body: [
        'Cloudflare is the company that delivers this website, the app and its conversion service. To do that, and to protect them from attacks, it receives what a browser sends to any website: your IP address, the address you open and details about the browser. This happens on every visit.',
        'Messages sent to the contact address on this page also pass through Cloudflare, which forwards them to the mailbox of the person responsible for this website.',
      ],
      policy: 'Cloudflare’s privacy policy',
    },
    rest: {
      heading: 'Nothing else',
      body: [
        'There is no sign-up, no form and no advertising on this website. The fonts and images come from this website’s own address.',
        'The app works with your scores on your own device: they open from it and save back to it. A score goes to Google Drive or OneDrive only if you save it there. The app sends our service a file only when you convert one, and sends us the file and its score to study only if you choose to after answering Bad, or the file alone when telling us about a conversion that gave no score, as described above.',
        'The Vitrine, at vitrine.melodraft.com, where musicians publish a profile of their own, is a separate service. The website and the app only link to it, and send it nothing. On the home page you can type your name to see how it would look: it does not leave your browser, and if you press the button the Vitrine opens with it already filled in. It is sent only if you publish there. An account exists only there, only for those who publish, and its own privacy page says what it keeps.',
      ],
    },
    policy: 'Read the cookie policy',
    // The person responsible for this website. The name and the address are in src/config.ts.
    contact: {
      heading: 'Contact',
      body: 'Who is responsible for this website, and where to write with any question about privacy here:',
    },
  },
  // The cookie policy (task L50), in the same two versions. Names and durations were read in a browser, and what the
  // app keeps is what the light version keeps (leve/src): when one changes, change COOKIES_UPDATED in src/cookies.ts.
  cookies: {
    title: 'Cookie policy | Melodraft',
    description: 'Every cookie of the Melodraft website and app: who sets it, what it is for and how long it lasts. How to accept, decline, change your mind and delete them.',
    descriptionNone: 'The Melodraft website sets no cookies. What the app keeps in your browser, on your own device, and how to delete it.',
    heading: 'Cookie policy',
    lead: {
      analytics: 'One cookie keeps your answer. Google’s two come only if you accept.',
      none: 'This website sets no cookies.',
    },
    facts: {
      cookies: 'Cookies',
      none: 'None',
      ours: 'From us',
      oursValue: '1, your answer',
      google: 'From Google',
      googleValue: '2, if you accept',
      ads: 'Ad cookies',
      updated: 'Updated',
    },
    choice: {
      heading: 'Your choice',
      body: [
        'A banner asks on your first visit. Before you answer, neither this website, the app nor the Vitrine sets Google Analytics cookies or loads anything from it, in any country. Accept and Decline are the same size, one click each, and everything works the same either way.',
        'You can change your mind at any time, here or with “Cookie settings” at the foot of every page and of the app’s Home. Declining after accepting stops Google Analytics at once and deletes its two cookies.',
      ],
    },
    list: {
      heading: 'The cookies',
      by: 'Set by',
      lasts: 'Lasts',
      ours: 'Melodraft',
      google: 'Google Analytics',
      consent: {
        purpose: 'Keeps your answer to the banner, so that it is not asked on every visit. It says only “granted” or “denied”, with nothing that identifies you.',
        lasts: '1 year from your last visit',
      },
      ga: {
        purpose: 'A random number that tells visits from the same browser apart. Only if you accept.',
        lasts: '2 years from your last visit',
      },
      session: {
        purpose: 'Keeps the state of the visit, so that its pages are counted together. Only if you accept.',
        lasts: '2 years from your last visit',
      },
      after: [
        'All three belong to melodraft.com and the addresses under it, so they serve the app too, at app.melodraft.com, and the Vitrine, at vitrine.melodraft.com: one answer for all three. The app uses the same three, with the same rules, and with them it also counts which of its functions are used, never what is in your scores. The Vitrine uses the three as well; its other cookies, for those who give a star, report or have an account, are on its own privacy page.',
        'Your browser may shorten these times: Chrome keeps no cookie for more than 400 days, and Safari may delete them after 7 days of use without a visit.',
      ],
      privacy: 'What Google Analytics records',
    },
    stored: {
      heading: 'Kept, but not a cookie',
      body: 'Two things can be kept in your browser’s local storage: a copy of your answer, and the language you pick by hand. Only this website’s address can read them there, and they are not sent anywhere.',
      answer: {
        purpose: 'A copy of your answer, used if the cookie is missing. The name is from when Melodraft was called Notavia.',
        lasts: 'Until you or your browser delete it',
      },
      // The language picked by hand in the menu or the footer (task L62, src/scripts/language-choice.ts).
      language: {
        purpose: 'The language you picked by hand, in the menu or at the foot of a page, so that the home page opens in it next time. Kept only if you pick one.',
        lasts: 'Until you or your browser delete it',
      },
    },
    none: {
      heading: 'No cookies',
      body: [
        'This website sets no cookies and loads no analytics, so there is nothing to accept or decline. It uses your browser’s local storage for one thing only: if you pick a language by hand, in the menu or at the foot of a page, it is kept there under the name melodraft-language, so that the home page opens in it next time. Only this website’s address can read it, it is not sent anywhere, and it stays until you or your browser delete it.',
      ],
      privacy: 'Read the privacy page',
    },
    app: {
      heading: 'What the app keeps',
      body: 'The app opens at app.melodraft.com. If you accept, it uses Google Analytics to count visits and which of its functions are used (a new score, the format of a score opened or exported, Play, a plugin, the page about supporting, the Pix code copied, the link to Ko-fi opened, the Vitrine opened, the conversion of a file, how it ended and the Good or Bad given to it); if you decline, Google Analytics is not loaded. Either way, nothing about your scores is sent to Google Analytics. If you choose Google Drive or OneDrive, the app loads what that service needs, and the scores you save there go straight to your account; their sign-in windows may use cookies of their own. Convert file sends the file you choose and the day’s number described below to Melodraft’s conversion service, which deletes the file once converted. If you answer Bad to the result, or choose to tell us why none came out, the app can also send the comment you write and, only if you choose to, the file and the score, if there is one: the privacy page says more. To do its work, the app keeps these things in your browser, on your device, and, apart from that number and what you save in Google Drive or OneDrive, sends none of them anywhere:',
      items: [
        'The last 10 scores you opened or saved, and any you brought from the app’s old address: a copy of each file and a small picture of its first page.',
        'A copy of a score with unsaved changes, every 5 minutes unless you change that in Preferences. It goes when you save or close the score.',
        'For a score of Google Drive or OneDrive, along with these copies: which of the two it is in, and its identifier, name, version and date there, so that Save writes the same file.',
        'Which of the two services you use (leve.cloud), until you turn it off. Your password is never kept.',
        'The permission to use that service, only in the tab you gave it in and sent only to the service: until you close the tab or turn the service off, and for no more than about 1 hour for Google Drive or 24 hours for OneDrive. In the same tab, which score from there was open, to open it again when you reload the page.',
        'Your preferences, shortcuts, palettes and workspaces.',
        'The plugins you install, and the access you give to files and folders on your computer.',
        'The sounds, so that they are not downloaded again.',
        'In Chrome and Edge on a computer, the converter for photos and PDFs, if it was downloaded to convert one there, so that it is not downloaded again.',
        'A random number, replaced each day, made when you convert a file. It goes with the file to the conversion service, only to limit how many conversions each device makes in a day.',
        'That you closed the strip about supporting Melodraft, so that it does not come back, and the day you put off the same request after a conversion, so that it stays away for 90 days.',
        'The day the invitation to the Vitrine appeared after an export, so that it stays away for 90 days.',
      ],
      after: 'They stay until you delete them or your browser does: Safari may clear them after 7 days of use without a visit. Keep the scores that matter as files on your device. “Clear recent files”, in the app’s File menu, deletes the recent scores. The next section says how to delete everything.',
    },
    remove: {
      heading: 'How to delete it all',
      how: 'Every browser lists what each website keeps and lets you delete it. Look for melodraft.com:',
      routes: [
        'Chrome on a computer: type chrome://settings/content/all in the address bar.',
        'Safari on an iPhone: Settings › Apps › Safari › Advanced › Website Data.',
        'Firefox on a computer: type about:preferences#privacy in the address bar and find the part about cookies.',
        'Other browsers: the privacy settings.',
      ],
      again: 'After you delete the data of melodraft.com, the banner asks again on your next visit.',
      app: 'Careful: some browsers show the website and the app together, under melodraft.com. Deleting the app’s data also deletes the recent scores and the copies it keeps. Save your scores as files on your device first.',
    },
    // 15 months: the longest retention of a standard property (14) and the monthly run that deletes.
    rights: {
      heading: 'Your rights',
      body: [
        'Google Analytics runs on this website and in the app only with your consent. You can withdraw it at any time, as easily as you gave it. That does not erase what was already counted. Google Analytics deletes the data tied to the cookie by itself, within 15 months of your last visit, and keeps only totals.',
        'Laws such as the LGPD, in Brazil, and the GDPR, in the European Union, let you ask what data there is about you and have it corrected or deleted. This website does not know who you are: to find your visits in Google Analytics, we need the number in your _ga cookie, so include it in your message. You can also complain to your country’s data protection authority.',
      ],
    },
    contact: 'Who is responsible for this website, and where to write about cookies or your data:',
  },
  // The page for an address that does not exist (served with status 404 by the server, never indexed).
  notFound: {
    title: 'Page not found | Melodraft',
    description: 'There is no page at this address on the Melodraft website. Go back to the home page, or open the app.',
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
      homeDetail: 'What Melodraft is and what it does.',
      appDetail: 'The score editor itself, free and with no sign-up.',
    },
  },
  // The cookie banner, only built when PUBLIC_GA_ID is set.
  consent: {
    label: 'Cookies',
    heading: 'Count this visit?',
    body: 'If you accept, Google Analytics sets cookies to count visits to this website, the app and the Vitrine, the pages read, the clicks that open the app or the Vitrine and which of the app’s functions are used. If you decline, Google Analytics is not loaded.',
    accept: 'Accept',
    decline: 'Decline',
    settings: 'Cookie settings',
    // The choice kept in this browser, on the privacy page and the cookie policy.
    status: 'Your choice in this browser:',
    granted: 'accepted',
    denied: 'declined',
    none: 'not made yet',
    change: 'Change your choice',
  },
  footer: {
    follow: 'Follow Melodraft',
    free: 'Melodraft is free and open source. There is no sign-up and no paid plan.',
    origin:
      'Melodraft is built from the source code of MuseScore Studio 4.7.6, which is licensed under the GPL-3.0. Melodraft is also licensed under the GPL-3.0.',
    affiliation: 'Melodraft is an independent project. It is not affiliated with or endorsed by Muse Group.',
    trademark: 'MuseScore is a trademark of MuseScore Limited, named here only to say where Melodraft comes from.',
    source: 'Complete source code',
    license: 'GNU General Public License v3.0 (in English)',
  },
};

export default en;
/** The guides by their own type: in `typeof en` each entry has only the fields English gives it. */
export type Dict = Omit<typeof en, 'guides'> & { guides: Guides };
