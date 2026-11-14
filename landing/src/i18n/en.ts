// English is the reference: every other language must have exactly these keys (checked by `astro check`).
// Provisional copy (task L3). The final copy comes in L5, L6 and L7; the translations in L8.
const en = {
  langName: 'English',
  nav: {
    label: 'Main',
    home: 'Home',
    openSource: 'Open source',
    privacy: 'Privacy',
    languages: 'Language',
  },
  cta: {
    open: 'Open Notavia',
    note: 'Free · no sign-up',
  },
  home: {
    title: 'Notavia: the score editor in your browser, free',
    description:
      'Write and edit sheet music in your browser with the desktop score editor. Free and open source, no sign-up, nothing to install.',
    heading: 'The desktop score editor, in your browser.',
    lead: 'Free, no sign-up, nothing to install.',
  },
  openSource: {
    title: 'Open source and license | Notavia',
    description:
      'Notavia is free and open source under the GPL-3.0, built from the source code of MuseScore Studio 4.7.6. Where to get the complete source code.',
    heading: 'Open source and license',
    body: [
      'Notavia is free and open source. There is no sign-up and no paid plan.',
      'The complete source code (the code, the patch, the Qt sources and THIRD-PARTY-NOTICES.txt) is available on the source page of the app.',
    ],
  },
  privacy: {
    title: 'Privacy | Notavia',
    description: 'How the Notavia website handles your privacy.',
    heading: 'Privacy',
    body: ['This website does not set cookies and does not load analytics.'],
  },
  footer: {
    origin:
      'Notavia is built from the source code of MuseScore Studio 4.7.6, which is licensed under the GPL-3.0. Notavia is also licensed under the GPL-3.0.',
    affiliation: 'Notavia is an independent project. It is not affiliated with or endorsed by Muse Group.',
    source: 'Complete source code',
    license: 'GNU General Public License v3.0 (in English)',
  },
};

export default en;
export type Dict = typeof en;
