import type { APIRoute } from 'astro';
import { APP_URL, GPL_URL, SOCIAL, SOURCE_URL } from '../config';
import { GUIDE_KEYS, LOCALES, localePath, t } from '../i18n';
import { SUPPORTERS } from '../supporters';

// llms.txt (llmstxt.org): the site in plain text for answer engines and AI assistants. Every line is a text the pages
// already print, in English, so nothing here can say more than the page does.
export const GET: APIRoute = ({ site }) => {
  const en = t('en');
  const home = en.home;
  const url = (path: string) => new URL(path, site).href;
  const tracks = [...home.sides.a.tracks, ...home.sides.b.tracks];
  const text = [
    '# Melodraft',
    '',
    `> ${home.description}`,
    '',
    home.notes.body[0],
    '',
    `- ${home.origin}`,
    `- ${en.footer.free}`,
    `- ${home.compat.yes} ${home.compat.phone}`,
    `- ${home.compat.note}`,
    `- ${home.notes.absent}`,
    `- ${home.notes.trademark}`,
    '',
    '## What it does',
    '',
    ...tracks.map((track) => `- ${track.title}: ${track.detail}`),
    '',
    `## ${home.convert.spine}`,
    '',
    `${home.convert.heading.replace(/\u00ad/g, '')} ${home.convert.lead}`,
    '',
    ...home.convert.sources.map((source) => `- ${source.title}: ${source.detail}`),
    '',
    `${home.convert.youtube.heading} ${home.convert.youtube.steps.join(' ')}`,
    '',
    home.convert.fine,
    '',
    `## ${home.supporters.heading}`,
    '',
    ...SUPPORTERS.flatMap(({ key, name, project, site, profiles }) => {
      const person = home.supporters.people[key];
      return [
        `### ${name}, ${project}`,
        '',
        [person.role, person.approves, ...person.body].join(' '),
        '',
        `- [${home.supporters.website}](${site.href})`,
        ...profiles.map((profile) => `- [${profile.name}](${profile.href})`),
        '',
      ];
    }),
    '## Questions',
    '',
    ...home.faq.items.flatMap((item) => [`### ${item.q}`, '', item.a, '']),
    '## Guides',
    '',
    ...GUIDE_KEYS.map((guide) => {
      const page = en.guides.pages[guide];
      return `- [${page.heading}](${url(localePath('en', guide))}): ${page.description}`;
    }),
    '',
    '## Links',
    '',
    `- [Open Melodraft](${APP_URL}/): the app, free, no sign-up`,
    `- [Open source and license](${url(localePath('en', 'openSource'))})`,
    `- [Complete source code](${SOURCE_URL})`,
    `- [GNU General Public License v3.0](${GPL_URL})`,
    ...SOCIAL.map((profile) => `- [Melodraft on ${profile.name}](${profile.href})`),
    '',
    '## Other languages',
    '',
    ...LOCALES.filter((l) => l !== 'en').map((l) => `- [${t(l).langName}](${url(localePath(l, 'home'))})`),
    '',
  ].join('\n');
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
