// The popup of a new version and the page Help > What's new (item L46 of docs/LEVE-REGISTRO.md), downloaded when one of them is
// shown. When the popup may open is main.ts's and newsDue.ts's.
import './news.css';
import { button } from '../dialog';
import { lang, langTag, t } from '../i18n';
import { NEWS, NEWS_TEXTS, type NewsItem } from './news';

const words = NEWS_TEXTS[lang];

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function row(item: NewsItem): HTMLLIElement {
  const li = make('li', 'news-item');
  li.innerHTML = `<svg class="i" aria-hidden="true"><use href="#${item.icon}" /></svg>`;
  const said = make('div');
  said.append(make('h3', '', item.title[lang]), make('p', '', item.text[lang]));
  li.append(said);
  return li;
}

/** The newest version's popup. `all` opens the page. `interrupted`: something the person has to see came meanwhile (the slip
 *  of notice.ts, under a dialog), and the popup went away for it: it was not read. */
export function showNews({ all, interrupted }: { all(): void; interrupted(): void }): void {
  const [release] = NEWS;
  const el = make('dialog', 'news');
  el.id = 'news-dlg';
  el.setAttribute('aria-labelledby', 'news-title news-version');

  const jacket = make('div', 'news-jacket');
  const heading = make('h2', '', t('newsMenu'));
  heading.id = 'news-title';
  const version = make('p', '', words.version.replace('%1', release.version));
  version.id = 'news-version';
  const disc = make('div', 'news-disc');
  disc.setAttribute('aria-hidden', 'true');
  const label = make('div', 'news-label');
  label.append(make('span', '', 'MLD'), make('span', '', release.version));
  disc.append(label);
  jacket.append(heading, version, disc);

  const sheet = make('div', 'news-sheet');
  const list = make('ul', 'news-list');
  list.append(...release.main.map(row));
  const foot = make('div', 'news-foot');
  const more = button(words.all, 'btn');
  const close = button(t('close'), 'btn primary');
  foot.append(more, close);
  sheet.append(list, foot);
  el.append(jacket, sheet);

  more.addEventListener('click', () => {
    el.close();
    all();
  });
  close.addEventListener('click', () => el.close());
  // A press outside closes it, when it began outside too (a text selected may end there)
  const outside = ({ clientX: x, clientY: y }: MouseEvent): boolean => {
    const box = el.getBoundingClientRect();
    return x < box.left || x > box.right || y < box.top || y > box.bottom;
  };
  let began = false;
  el.addEventListener('pointerdown', (event) => (began = outside(event)));
  el.addEventListener('click', (event) => {
    // (Enter on a button is a click at 0,0)
    if (event.target === el && began && outside(event)) el.close();
  });

  const slip = document.getElementById('notice')!;
  const watch = new MutationObserver(() => {
    if (slip.hidden) return;
    interrupted();
    el.close();
  });
  watch.observe(slip, { attributes: true, attributeFilter: ['hidden'] });
  el.addEventListener('close', () => {
    watch.disconnect();
    el.remove();
  });

  // (a finger opened the app: the ring waits for a key)
  if (matchMedia('(hover: none) and (pointer: coarse)').matches) {
    el.classList.add('by-touch');
    el.addEventListener('keydown', () => el.classList.remove('by-touch'), { once: true });
  }
  document.body.append(el);
  el.showModal();
  close.focus();
  // (a list that scrolls is reached by the keyboard: Safari does not do it by itself)
  if (list.scrollHeight > list.clientHeight) list.tabIndex = 0;
}

/** Puts the page in Home, once, hidden: every version, the newest first. */
export function makeNewsPage(home: HTMLElement): void {
  if (home.querySelector('[data-home="news"]')) return;
  const page = make('div', 'home-in');
  page.dataset.home = 'news';
  page.hidden = true;
  const head = make('div', 'hd');
  const title = make('h1', 'disp', t('newsMenu'));
  title.tabIndex = -1;
  head.append(title);
  page.append(head);
  const month = new Intl.DateTimeFormat(langTag, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  for (const release of NEWS) {
    const section = make('section', 'rel');
    const name = make('div');
    const number = make('h2', '', release.version);
    number.setAttribute('aria-label', words.version.replace('%1', release.version));
    name.append(number, make('p', 'rel-when', month.format(new Date(`${release.month}-01T00:00:00Z`))));
    const what = make('div');
    const main = make('ul');
    main.append(...release.main.map(row));
    what.append(main);
    if (release.more.length) {
      const more = make('ul', 'rel-more');
      more.append(...release.more.map((said) => make('li', '', said[lang])));
      what.append(make('h3', 'rel-also', words.also), more);
    }
    section.append(name, what);
    page.append(section);
  }
  home.append(page);
}
