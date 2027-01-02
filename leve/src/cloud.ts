// Google Drive and OneDrive, what the person sees (item L84c of docs/LEVE.md; the design is direction B of
// .impeccable/mocks/nuvem/): where a score is saved, in the Save button, in the score's name and in File; the questions when
// something is not as expected; and the two tabs of Home to open from. The services are cloudGoogle.ts and cloudMicrosoft.ts.
// main.ts downloads this only if a service has its ids (cloudConfig.ts), and nothing of Google's or Microsoft's comes before
// the person chooses one of them.
//
// The rules of a save there:
// - it is "saved" only when the service gave back the file, whole; until then the score keeps its "*", its file there stays as
//   it was, and the automatic copy of this device (autosave.ts) is written first and stays;
// - the file there is only written over if it is still the version this page has; if not, the person chooses;
// - a save that got no answer may have arrived: what was sent is kept, to know it as ours the next time.
//
// On this device stay only which services were used (cloudConfig.ts, no name nor address of an account) and, with a recent score or an
// automatic copy, the service's id of its file, its name and its version (CloudPlace). The leave to use the account stays in
// this tab, until it is closed (cloudShared.ts, item L86).
import './cloud.css';
import { cloudNames, setUsedCloud as setUsed, usedClouds as used, type CloudName } from './cloudConfig';
import { CloudError, dropLeave, freeName, type CloudFailure, type CloudFile, type CloudPlace, type CloudService } from './cloudShared';
import { SERVICE, ct, type CloudText } from './cloudTexts';
import { ask, button, makeDialog } from './dialog';
import { lang, t } from './i18n';
import { menuButton, type MenuItem, type MenuNode } from './menus';
import type { Recent } from './recent';
import type { SavePlace } from './saveStageTexts';

/** What is here of a score open in the app (main.ts's OpenScore) */
export interface CloudScore {
  title: string;
  shown: string;
  needSave?: boolean;
  cloud?: CloudPlace;
}
/** Who saves on the device instead: File > Save, Save as, Save a copy */
export type DeviceSave = 'save' | 'as' | 'copy';
/** Where File > Save as goes, for a score that lives in a service: there, in the other one, or on this device (null) */
export interface SaveAs {
  service: CloudName | null;
  name: string;
}
/** How a save ended: saved there, given up, or to be saved on the device in this way */
export type CloudEnd = boolean | DeviceSave;

/** What the sign of a save (saveStage.ts) shows with the message that it is saved */
export interface SaveTold {
  end?: 'saved' | 'downloaded';
  place?: SavePlace;
  /** The file's name, when it is not the score's own */
  name?: string;
  /** The message says more than the sign, and is also seen */
  more?: boolean;
}

export interface CloudHost {
  current(): CloudScore | null;
  scores(): CloudScore[];
  /** Whether Save would write a file of this device */
  onDevice(score: CloudScore): boolean;
  /** The score as a .mscz, and what its changes were then */
  write(score: CloudScore): Promise<{ bytes: Uint8Array; sig: string }>;
  /** The automatic copy of what is about to be sent */
  backup(score: CloudScore, bytes: Uint8Array, sig: string): Promise<void>;
  /** It is saved there: from now on, Save writes to `place` */
  keep(score: CloudScore, place: CloudPlace, bytes: Uint8Array, sig: string): void;
  /** Saves the score shown, as Ctrl+S does (here or there) */
  save(): void;
  /** Saves the score shown in `service`; as another copy when it lives somewhere else there */
  saveTo(service: CloudName): void;
  saveHere(how: DeviceSave): void;
  /** Opens what came from a service; `again`: closes the open score first, and opens it from there */
  open(bytes: ArrayBuffer, file: CloudFile, again?: CloudScore): Promise<void>;
  show(score: CloudScore): Promise<void>;
  recents(): Promise<Recent[]>;
  forget(service: CloudName): Promise<void>;
  home(): void;
  tell(text: string): void;
  /** The sign of a save on its way to `service`, or that it failed (until the question about it is answered), or none */
  saving(state: 'saving' | 'failed' | null, service: CloudName): void;
  tellSaved(text: string, told: SaveTold): void;
  date(time: number): string;
  nameOf(file: string): string;
  language: string;
  shortcut: string;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
};
const SVG = 'http://www.w3.org/2000/svg';
function icon(name: string, className = ''): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', className ? `i ${className}` : 'i');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}
const CLOUD = 'M5.6 15.5a3.4 3.4 0 0 1-.4-6.75 4.9 4.9 0 0 1 9.4-1 3.9 3.9 0 0 1 .2 7.75z';
const ICONS: Record<string, string> = {
  cloud: `<path d="${CLOUD}"/>`,
  'cloud-ok': `<path d="${CLOUD}M7.6 11.7l1.7 1.7 3.1-3.3"/>`,
  'cloud-dot': `<path d="${CLOUD}"/><circle cx="10" cy="11.7" r="1.9" fill="currentColor" stroke="none"/>`,
  device: '<path d="M4 4.500h12v8.500H4zM2.500 16h15"/>',
  save: '<path d="M3.500 3.500h10l3 3v10h-13zM6.500 3.500v4h6v-4M6.500 16.500v-5h7v5"/>',
  'eye-off': '<path d="M2.500 10S5.300 5 10 5s7.500 5 7.500 5-2.800 5-7.500 5-7.500-5-7.500-5zM4 16.500l12-13"/>',
  folder: '<path d="M2.500 5h5l1.500 2h8.500v9h-15z"/>',
};
function addIcons(): void {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'cloud-icons');
  svg.setAttribute('aria-hidden', 'true');
  for (const [name, paths] of Object.entries(ICONS)) {
    if (document.getElementById(`i-${name}`)) continue;
    const symbol = document.createElementNS(SVG, 'symbol');
    symbol.id = `i-${name}`;
    symbol.setAttribute('viewBox', '0 0 20 20');
    symbol.innerHTML = paths;
    svg.append(symbol);
  }
  document.body.append(svg);
}

const SERVICES: Record<CloudName, () => Promise<CloudService>> = {
  google: () => import('./cloudGoogle').then(({ GoogleDrive }) => new GoogleDrive()),
  microsoft: () => import('./cloudMicrosoft').then(({ OneDrive }) => new OneDrive()),
};
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((byte, i) => byte === b[i]);
const kindOf = (error: unknown): CloudFailure => (error instanceof CloudError ? error.kind : 'busy');

type Leaf = 'recent' | CloudName;

export class Cloud {
  private readonly host: CloudHost;
  private readonly names = cloudNames();
  private readonly services = new Map<CloudName, Promise<CloudService>>();
  /** What was sent and got no answer, by score: it may have arrived */
  private readonly sent = new WeakMap<CloudScore, { service: CloudName; id?: string; name?: string; bytes: Uint8Array }>();
  private savingScore: CloudScore | null = null;
  private savingTo: CloudName | null = null;
  private readonly split = make('div', 'save-split score-only');
  private readonly saveButton = button('', 'btn');
  private readonly saveWords = make('span', 'save-long');
  private readonly saveShort = make('span', 'save-short');
  private readonly tabs = make('div', 'from');
  private readonly panel = make('section', 'from-panel');
  private readonly page = document.querySelector<HTMLElement>('.home-in[data-home="scores"]')!;
  private leaf: Leaf = 'recent';
  /** The list asked for last: the answer of one before is not shown */
  private asked = 0;
  private files: CloudFile[] = [];
  private thumbs: string[] = [];

  constructor(host: CloudHost) {
    this.host = host;
    addIcons();
    this.makeSaveButton();
    this.makeNames();
    this.makeTabs();
    document.querySelector<HTMLInputElement>('#search')?.addEventListener('input', () => {
      if (this.leaf !== 'recent' && this.panel.querySelector('.from-list')) void this.showFiles(this.leaf);
    });
    // Turned off in another tab: this one forgets its leave too
    window.addEventListener('storage', ({ key }) => {
      if (key !== null && key !== 'leve.cloud') return;
      for (const name of this.names) {
        if (used().includes(name)) continue;
        void this.services.get(name)?.then((service) => service.forget(), () => {});
        dropLeave(name);
      }
    });
    this.update();
  }

  /** A save is on its way there: leaving the page now would stop it */
  get busy(): boolean {
    return !!this.savingTo;
  }

  private service(name: CloudName): Promise<CloudService> {
    let service = this.services.get(name);
    if (!service) {
      service = SERVICES[name]().catch(() => {
        this.services.delete(name);
        throw new CloudError('offline');
      });
      this.services.set(name, service);
    }
    return service;
  }
  /** The person opened a score that lives in `name`: what its window needs comes now, so that it opens in the click on Save. */
  warm(name: CloudName): void {
    void this.service(name).then(
      (service) => service.prepare(),
      () => {},
    ).catch(() => {});
  }

  // --- Leave

  /** Has leave to use the service, asking for it in its window if needed: called in a click. */
  private async leave(name: CloudName, why: 'waitFirst' | 'waitAgain' | 'waitOpen'): Promise<CloudService> {
    const service = await this.service(name);
    if (await service.ready()) return service;
    await service.prepare();
    for (;;) {
      const stop = new AbortController();
      const slip = make('section', 'slow-open cloud-wait');
      const words = make('div', 'slow-open-words');
      words.setAttribute('role', 'alert');
      words.append(make('p', 'slow-open-head', ct('wait', name)), make('p', 'slow-open-hint', ct(why, name)));
      const band = make('div', 'dlg-progress');
      band.dataset.busy = '';
      band.setAttribute('aria-hidden', 'true');
      band.append(make('span'));
      const acts = make('div', 'cloud-wait-acts');
      let again = false;
      const reopen = button(ct('openWindow'), 'btn');
      reopen.hidden = true;
      reopen.addEventListener('click', () => {
        again = true;
        stop.abort();
      });
      const cancel = button(t('cancel'), 'btn');
      cancel.addEventListener('click', () => stop.abort());
      acts.append(reopen, cancel);
      slip.append(words, band, acts);
      const waiting = service.connect(stop.signal, () => {
        // (Microsoft's window does not tell when it is closed: here again, the person may want another)
        reopen.hidden = false;
        void service.prepare();
      });
      document.body.append(slip);
      try {
        await waiting;
        setUsed(name, true);
        return service;
      } catch (error) {
        if (again && kindOf(error) === 'cancelled') {
          await service.prepare();
          continue;
        }
        throw error;
      } finally {
        slip.remove();
      }
    }
  }

  // --- Saving

  /** Saves the score shown in `name`. `home`: and from now on it lives there; else it is another copy. `as`: in another file,
   *  of this name (File > Save as). Called in a click, with no other save under way. */
  async save(score: CloudScore, name: CloudName, home: boolean, as?: string): Promise<CloudEnd> {
    if (!used().includes(name)) {
      if (!(await this.explain(name))) return false;
    }
    // (what a save before sent and lost is not the file asked for now)
    if (as !== undefined) this.sent.delete(score);
    let place = as === undefined && home && score.cloud?.service === name ? score.cloud : undefined;
    const first = !used().includes(name);
    const lived = !!place;
    let written: Promise<{ bytes: Uint8Array; sig: string }> | null = null;
    for (;;) {
      let began = false;
      try {
        // (both at once: the window has to open in the click, and writing a long score takes a while)
        const leave = this.leave(name, first ? 'waitFirst' : 'waitAgain');
        written ??= this.host.write(score).then(async (file) => {
          if (home) await this.host.backup(score, file.bytes, file.sig);
          return file;
        });
        written.catch(() => {});
        const service = await leave;
        this.saving(score, name);
        this.host.saving('saving', name);
        began = true;
        const { bytes, sig } = await written;
        place = await this.recognise(service, score, name, place, home);
        const saved = place ? await this.replace(service, score, place, bytes) : await this.create(service, score, name, as ?? score.title, bytes, home);
        this.sent.delete(score);
        if (home) this.host.keep(score, { service: name, id: saved.id, name: saved.name, rev: saved.rev, modified: saved.modified }, bytes, sig);
        const file = this.host.nameOf(saved.name);
        if (as !== undefined) this.host.tellSaved(ct('doneAs', name, file), { place: name, more: true });
        else this.host.tellSaved(home ? ct(lived && place ? 'done' : 'doneNew', name) : ct('doneCopy', name, file), { place: name, name: home ? undefined : file });
        return true;
      } catch (error) {
        // (the score itself could not be written: not for these questions, main.ts says it)
        if (!(error instanceof CloudError)) throw error;
        this.saving(null, null);
        // (a "Saved" of a moment ago is not left beside what comes now)
        this.host.tell('');
        const asks = error.kind !== 'cancelled' && error.kind !== 'expired';
        this.host.saving(began && asks ? 'failed' : null, name);
        if (error.kind === 'cancelled') return false;
        if (error.kind === 'expired') {
          // (its window opens again at once; where the browser no longer takes that for a click, it is asked in a dialog)
          (await this.service(name)).expire();
          continue;
        }
        const next = await this.problem(error, name, place, this.instead(score, home, as !== undefined));
        this.host.saving(null, name);
        if (next === 'replace') {
          // (over the version the person was told about, and no other)
          if (place && error.file) place = { ...place, rev: error.file.rev };
        } else if (next === 'create') place = undefined;
        else if (next !== 'again') return next ?? false;
      } finally {
        this.saving(null, null);
      }
    }
  }
  private saving(score: CloudScore | null, to: CloudName | null): void {
    this.savingScore = score;
    this.savingTo = to;
    this.update();
  }

  /** What was sent before without an answer, if it did arrive: then it is ours, and not another version nor another file. */
  private async recognise(service: CloudService, score: CloudScore, name: CloudName, place: CloudPlace | undefined, home: boolean): Promise<CloudPlace | undefined> {
    const sent = this.sent.get(score);
    if (!home || !sent || sent.service !== name) return place;
    let there: CloudFile | undefined;
    if (place) {
      if (sent.id !== place.id) return place;
      there = await service.look(place.id);
      if (there.rev === place.rev) return place;
    } else {
      there = (await service.list()).find((file) => file.name === sent.name && file.size === sent.bytes.length);
    }
    if (!there || there.size !== sent.bytes.length) return place;
    const { file, bytes } = await service.read(there.id);
    return sameBytes(new Uint8Array(bytes), sent.bytes) ? { service: name, id: file.id, name: file.name, rev: file.rev, modified: file.modified } : place;
  }
  private async replace(service: CloudService, score: CloudScore, place: CloudPlace, bytes: Uint8Array): Promise<CloudFile> {
    try {
      return await service.replace(place, bytes);
    } catch (error) {
      if (['offline', 'busy', 'expired'].includes(kindOf(error))) this.sent.set(score, { service: place.service, id: place.id, bytes });
      throw error;
    }
  }
  private async create(service: CloudService, score: CloudScore, to: CloudName, title: string, bytes: Uint8Array, home: boolean): Promise<CloudFile> {
    const names = await service.names();
    for (let tries = 0; ; tries += 1) {
      const name = freeName(title, names);
      try {
        return await service.create(name, bytes);
      } catch (error) {
        const kind = kindOf(error);
        if (home && ['offline', 'busy', 'expired'].includes(kind)) this.sent.set(score, { service: to, name, bytes });
        // (another device took the name meanwhile)
        if (kind !== 'taken' || tries >= 5) throw kind === 'taken' ? new CloudError('busy') : error;
        names.push(name);
      }
    }
  }

  /** How a save that failed there is done on this device. `here`: a score that lives in a service goes on living there, and a
   *  copy is saved here; `moved`: where it cannot, it moves here. A Save as moves it, and a copy never does. */
  private instead(score: CloudScore, home: boolean, as: boolean): { here: DeviceSave; moved: DeviceSave } {
    if (as) return { here: 'as', moved: 'as' };
    if (!score.cloud) return { here: 'save', moved: 'save' };
    return { here: 'copy', moved: home ? 'as' : 'copy' };
  }
  /** What went wrong and what can be done: again, another way there, or on this device (how); null to leave it as it is. */
  private async problem(error: CloudError, name: CloudName, place: CloudPlace | undefined, { here, moved }: { here: DeviceSave; moved: DeviceSave }): Promise<'again' | 'replace' | 'create' | DeviceSave | null> {
    type Answer = 'again' | 'replace' | 'create' | DeviceSave;
    const question = (title: CloudText, text: CloudText, hint: CloudText | null, buttons: [CloudText | 'tryAgain', Answer, boolean?][], value = '') => {
      const more = make('div', 'cloud-ask');
      if (hint) more.append(make('p', 'dlg-text cloud-more', ct(hint, name)));
      return ask<Answer>(
        ct(title, name),
        ct(text, name, value),
        buttons.map(([label, answer, primary]) => ({ label: label === 'tryAgain' ? t('tryAgain') : ct(label, name), value: answer, primary })),
        undefined,
        more,
      );
    };
    switch (error.kind) {
      case 'blocked':
        return question('blocked', 'blockedText', null, [['hereInstead', here], ['openWindow', 'again', true]], location.host);
      case 'closed':
      case 'refused':
        return question('refused', 'refusedText', 'school', [['hereInstead', here], ['tryAgain', 'again', true]]);
      case 'offline':
        return question('offline', 'offlineText', null, [['hereInstead', here], ['tryAgain', 'again', true]]);
      case 'full':
        return question('full', 'fullText', null, [['tryAgain', 'again'], ['hereInstead', moved, true]]);
      case 'changed':
        return question('other', 'otherText', 'otherHint', [['replace', 'replace'], ['copy', 'create', true]], this.host.date(error.file?.modified ?? Date.now()));
      case 'gone':
        if (place) return question('gone', 'goneText', null, [['hereInstead', moved], ['saveAgain', 'create', true]]);
        break;
      case 'locked':
        if (place) return question('locked', 'lockedText', null, [['hereInstead', moved], ['copy', 'create', true]]);
        break;
      default:
    }
    return question('busy', 'busyText', null, [['hereInstead', here], ['tryAgain', 'again', true]]);
  }

  /** The first time: what it is, before the service's own window */
  private explain(name: CloudName): Promise<boolean> {
    this.warm(name);
    return new Promise((resolve) => {
      const dialog = makeDialog('cloud-dlg', ct('saveIn', name));
      let go = false;
      const how = this.howLink('dlg-left');
      const next = button(ct(name === 'google' ? 'goOnGoogle' : 'goOnMicrosoft'), 'btn primary');
      next.addEventListener('click', () => {
        go = true;
        dialog.el.close();
      });
      dialog.body.append(...this.facts(name));
      dialog.foot.append(how, dialog.cancel, next);
      dialog.el.addEventListener('close', () => {
        dialog.el.remove();
        resolve(go);
      });
      document.body.append(dialog.el);
      dialog.el.showModal();
      next.focus();
    });
  }
  private facts(name: CloudName): HTMLElement[] {
    const list = make('ul', 'cloud-facts');
    const fact = (image: string, head: CloudText, text?: CloudText) => {
      const item = make('li');
      const words = make('div');
      words.append(make('b', '', ct(head, name)));
      if (text) words.append(make('span', '', ct(text, name)));
      item.append(icon(image), words);
      list.append(item);
    };
    fact('folder', 'fact1', name === 'google' ? 'fact1google' : 'fact1microsoft');
    fact('eye-off', 'fact2', name === 'google' ? 'fact2google' : 'fact2microsoft');
    fact('save', 'fact3');
    return [list, make('p', 'cloud-next', ct('next', name))];
  }
  private howLink(className = ''): HTMLButtonElement {
    const link = button(ct('how'), `cloud-link ${className}`.trim());
    link.addEventListener('click', () => this.showHow());
    return link;
  }

  private placeButton(image: string, head: string, hint: string, run: () => void): HTMLButtonElement {
    const b = button('', '');
    const words = make('span');
    words.append(make('b', '', head));
    if (hint) words.append(make('small', '', hint));
    b.append(icon(image), words, icon('chevr'));
    b.addEventListener('click', run);
    return b;
  }
  /** File > Save as of a score that lives in a service: its name, and where. Null when given up. */
  askAs(score: CloudScore): Promise<SaveAs | null> {
    const home = score.cloud!.service;
    return new Promise((resolve) => {
      const dialog = makeDialog('cloud-dlg', ct('saveAs'));
      let chosen: SaveAs | null = null;
      const field = make('label', 'dlg-field cloud-name');
      const input = make('input');
      input.type = 'text';
      input.maxLength = 180;
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.enterKeyHint = 'done';
      input.value = score.title;
      field.append(make('span', '', t('name')), input);
      const go = (service: CloudName | null) => {
        chosen = { service, name: input.value.replace(/\.mscz\s*$/i, '').trim() || score.title };
        dialog.el.close();
      };
      const list = make('div', 'cloud-places');
      for (const name of [home, ...this.names.filter((other) => other !== home)]) list.append(this.placeButton('cloud', ct('inCloud', name), name === home ? ct('asBeside') : '', () => go(name)));
      list.append(this.placeButton('device', ct('device'), '', () => go(null)));
      const first = list.querySelector('button')!;
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' || event.isComposing) return;
        // (the name is done; where is still to be chosen)
        event.preventDefault();
        first.focus();
      });
      dialog.body.append(field, list, make('p', 'cloud-note cloud-after', ct('asHint', home)));
      dialog.foot.append(dialog.cancel);
      dialog.el.addEventListener('close', () => {
        dialog.el.remove();
        resolve(chosen);
      });
      document.body.append(dialog.el);
      dialog.el.showModal();
      // (with touch, the keyboard would come up over the places)
      if (matchMedia('(pointer: coarse)').matches) first.focus({ focusVisible: false } as FocusOptions);
      else input.select();
    });
  }
  /** What is said when a score that lived in `from` was saved on this device by Save as */
  movedHere(from: CloudName, file: string): string {
    return ct('movedHere', from, file);
  }

  /** File > Save to the cloud…: which one, if there are two */
  async choose(): Promise<CloudName | null> {
    if (this.names.length === 1) return this.names[0];
    return new Promise((resolve) => {
      const dialog = makeDialog('cloud-dlg', ct('saveCloud'));
      let chosen: CloudName | null = null;
      const list = make('div', 'cloud-places');
      for (const name of this.names) {
        list.append(
          this.placeButton('cloud', SERVICE[name], ct(name === 'google' ? 'withGoogle' : 'withMicrosoft'), () => {
            chosen = name;
            dialog.el.close();
          }),
        );
      }
      dialog.body.append(list);
      dialog.foot.append(this.howLink('dlg-left'), dialog.cancel);
      dialog.el.addEventListener('close', () => {
        dialog.el.remove();
        resolve(chosen);
      });
      document.body.append(dialog.el);
      dialog.el.showModal();
      list.querySelector('button')!.focus();
    });
  }

  // --- How it works, and turning it off

  showHow(): void {
    const dialog = makeDialog('how-dlg', ct('howTitle'));
    const see = make('div', 'how-see');
    const column = (head: CloudText, mark: string, lines: CloudText[]) => {
      const section = make('section');
      const list = make('ul');
      for (const line of lines) {
        const item = make('li');
        item.append(icon(mark), make('span', '', ct(line)));
        list.append(item);
      }
      section.append(make('h3', '', ct(head)), list);
      see.append(section);
    };
    const has = (name: CloudName) => this.names.includes(name);
    column('sees', 'check', [...(has('google') ? ['seesGoogle' as const] : []), ...(has('microsoft') ? ['seesMicrosoft' as const] : [])]);
    column('hides', 'close', ['hides1', 'hides2', 'hides3']);
    dialog.body.append(see);
    for (const n of [1, 2, 5, 6, 3, 4] as const) {
      const details = make('details', 'how-more');
      const summary = make('summary', '', ct(`q${n}`));
      summary.append(icon('chev'));
      details.append(summary, make('p', '', ct(n === 4 && !used().length ? 'a4none' : `a${n}`)));
      if (n === 4) {
        for (const name of used()) {
          const off = button(ct('off', name), 'btn');
          off.addEventListener('click', () => {
            dialog.el.close();
            void this.turnOff(name);
          });
          details.append(off);
        }
        details.append(make('p', '', ct('a4account')));
        const links = make('p', 'how-links');
        for (const name of this.names) {
          const link = make('a', 'cloud-link', ct(name === 'google' ? 'accountGoogle' : 'accountMicrosoft'));
          link.href = name === 'google' ? 'https://myaccount.google.com/connections' : 'https://account.live.com/consent/Manage';
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          links.append(link);
        }
        details.append(links);
      }
      dialog.body.append(details);
    }
    const ok = button(ct('gotIt'), 'btn primary');
    ok.addEventListener('click', () => dialog.el.close());
    const policy = make('a', 'cloud-link dlg-left', ct('policy'));
    policy.href = `https://melodraft.com/${{ en: '', pt: 'pt-br/', zh: 'zh-cn/' }[lang as string] ?? `${lang}/`}privacy/#pv-cloud`;
    policy.target = '_blank';
    policy.rel = 'noopener';
    dialog.foot.append(policy, ok);
    dialog.el.addEventListener('close', () => dialog.el.remove());
    document.body.append(dialog.el);
    dialog.el.showModal();
    ok.focus();
  }

  private async turnOff(name: CloudName): Promise<void> {
    // (a page loaded again may have the leave, and not the service yet: it is the one that gives it back)
    const service = await this.service(name).catch(() => null);
    setUsed(name, false);
    dropLeave(name);
    this.services.delete(name);
    const off = service?.disconnect().catch(() => {});
    await this.host.forget(name);
    if (this.leaf === name) this.showFirst(name);
    this.host.tell(ct('offDone', name));
    await off;
  }

  // --- The Save button, the score's name, and the menu of both

  private makeSaveButton(): void {
    this.split.setAttribute('role', 'group');
    this.split.setAttribute('aria-label', ct('save'));
    this.saveButton.append(icon('save'), this.saveWords, this.saveShort);
    this.saveButton.addEventListener('click', () => this.host.save());
    const more = button('', 'btn save-more');
    more.setAttribute('aria-haspopup', 'menu');
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-label', ct('where'));
    more.title = ct('where');
    more.append(icon('chev'));
    menuButton(more, () => ct('where'), () => this.places());
    this.split.append(this.saveButton, more);
    document.querySelector('.tool .btn.exp')!.before(this.split);
  }
  /** On a tablet and a phone, the place goes under the score's name */
  private makeNames(): void {
    for (const sel of document.querySelectorAll<HTMLElement>('[data-title-sel]')) {
      const name = sel.querySelector<HTMLElement>('.title-name')!;
      const two = make('span', 'place-two');
      name.before(two);
      const sub = make('span', 'place-sub');
      sub.append(icon('cloud-ok'), make('span'));
      sub.hidden = true;
      two.append(name, sub);
    }
  }

  /** The score shown as it is now: main.ts calls it whenever the tabs are drawn. */
  update(): void {
    const score = this.host.current();
    const place = score?.cloud;
    const to = score && this.savingScore === score ? this.savingTo : null;
    const service = to ?? place?.service;
    const clean = !!score && !score.needSave;
    // (on its way: the sign in the menu band says it, item L87, and the button keeps its words)
    const key: CloudText = service ? (clean && !to ? 'savedIn' : 'saveIn') : 'save';
    const words = ct(key, service);
    this.saveWords.textContent = words;
    this.saveShort.textContent = ct(place && clean && !to ? 'saved' : 'save');
    this.saveButton.setAttribute('aria-label', words);
    this.saveButton.title = `${words} (${this.host.shortcut})`;
    this.saveButton.setAttribute('aria-busy', String(!!to));
    this.split.toggleAttribute('data-cloud', !!service);
    const image = !service ? 'save' : clean && !to ? 'cloud-ok' : 'cloud-dot';
    this.saveButton.querySelector('use')!.setAttribute('href', `#i-${image}`);
    for (const sel of document.querySelectorAll<HTMLElement>('[data-title-sel]')) {
      const sub = sel.querySelector<HTMLElement>('.place-sub')!;
      sub.hidden = !service;
      if (!service) continue;
      sub.querySelector('use')!.setAttribute('href', `#i-${image}`);
      const text = sub.querySelector('span')!;
      text.textContent = SERVICE[service];
      // (on a phone, where the search's button is long in the language in use, the place is its short name alone, never cut)
      sub.classList.remove('tight');
      // (the exact widths: scrollWidth is rounded, and half a pixel too little is enough to cut a word)
      const whole = document.createRange();
      whole.selectNodeContents(text);
      const tight = whole.getBoundingClientRect().width > text.getBoundingClientRect().width + 0.02;
      sub.classList.toggle('tight', tight);
      if (tight && service === 'google') text.textContent = 'Drive';
      sel.setAttribute('aria-label', `${t('switchScore', sel.querySelector('.title-name')!.textContent ?? '')} (${ct(clean && !to ? 'nameSaved' : 'nameChanged', service)})`);
    }
  }

  /** The menu of where to save: the Save button's, and the top of the score's name's */
  places(): MenuNode[] {
    const score = this.host.current();
    if (!score) return [];
    const place = score.cloud;
    const device = this.host.onDevice(score) || !score.needSave;
    const head = make('div', 'place-head');
    const words = make('div');
    const state = score.needSave ? ct('changed') : place ? ct('savedWhen', place.service, this.host.date(place.modified)) : ct('saved');
    if (place) words.append(make('b', '', ct('inCloud', place.service)), make('span', '', state));
    else if (device) words.append(make('b', '', ct('device')), make('span', '', state));
    else words.append(make('b', '', ct('never')), make('span', '', ct('neverHint')));
    head.append(icon(place ? (score.needSave ? 'cloud-dot' : 'cloud-ok') : device ? 'device' : 'page'), words);
    // (a phone and a tablet have no such key)
    const shortcut = matchMedia('(pointer: coarse), (max-width: 600px)').matches ? undefined : this.host.shortcut;
    const how: MenuItem = { label: ct(used().length ? 'howOff' : 'how'), run: () => this.showHow() };
    const cloud = (name: CloudName): MenuItem => ({ label: ct('inCloud', name), icon: 'cloud', run: () => this.host.saveTo(name) });
    if (!place) {
      return [{ label: ct('device'), icon: 'device', shortcut, before: head, run: () => this.host.saveHere('save') }, ...this.names.map(cloud), 'sep', how];
    }
    return [
      { label: ct('saveIn', place.service), icon: 'cloud', shortcut, before: head, run: () => this.host.save() },
      'sep',
      { label: ct('device'), icon: 'device', before: make('p', 'place-group', ct('another')), run: () => this.host.saveHere('copy') },
      ...this.names.filter((name) => name !== place.service).map(cloud),
      'sep',
      how,
    ];
  }

  // --- Home: where to open from

  private makeTabs(): void {
    this.tabs.setAttribute('role', 'tablist');
    this.tabs.setAttribute('aria-label', ct('from'));
    const leaves: Leaf[] = ['recent', ...this.names];
    for (const leaf of leaves) {
      const tab = button('', '');
      tab.setAttribute('role', 'tab');
      tab.dataset.from = leaf;
      tab.id = `from-${leaf}`;
      if (leaf !== 'recent') tab.append(icon('cloud'));
      tab.append(leaf === 'recent' ? ct('recent') : SERVICE[leaf]);
      tab.addEventListener('click', () => void this.show(leaf));
      tab.addEventListener('keydown', (event) => {
        const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        const next = leaves[(leaves.indexOf(leaf) + step + leaves.length) % leaves.length];
        // (the focus alone: a tab may open the service's window, which takes a press)
        this.tabs.querySelector<HTMLElement>(`[data-from="${next}"]`)!.focus();
      });
      this.tabs.append(tab);
    }
    this.panel.id = 'from-panel';
    this.panel.setAttribute('role', 'tabpanel');
    this.panel.hidden = true;
    this.page.querySelector('.hd')!.after(this.tabs, this.panel);
    this.mark();
  }
  private mark(): void {
    for (const tab of this.tabs.querySelectorAll<HTMLElement>('[role="tab"]')) {
      const on = tab.dataset.from === this.leaf;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on && this.leaf !== 'recent') tab.setAttribute('aria-controls', this.panel.id);
      else tab.removeAttribute('aria-controls');
    }
    this.page.toggleAttribute('data-from-cloud', this.leaf !== 'recent');
    this.panel.hidden = this.leaf === 'recent';
    this.panel.setAttribute('aria-labelledby', `from-${this.leaf}`);
  }

  /** File > Open from the cloud… */
  openFrom(): void {
    this.host.home();
    const name = used()[0] ?? this.names[0];
    void this.show(name);
    this.tabs.querySelector<HTMLElement>(`[data-from="${name}"]`)!.focus();
  }

  private async show(leaf: Leaf): Promise<void> {
    this.leaf = leaf;
    this.asked += 1;
    this.mark();
    if (leaf === 'recent') return;
    if (!used().includes(leaf)) return this.showFirst(leaf);
    await this.load(leaf);
  }
  private showFirst(name: CloudName): void {
    this.warm(name);
    const first = make('div', 'from-first');
    const go = button(ct(name === 'google' ? 'goOnGoogle' : 'goOnMicrosoft'), 'btn primary');
    go.addEventListener('click', () => void this.load(name));
    const acts = make('div', 'from-acts');
    acts.append(go, this.howLink());
    first.append(make('h2', '', ct('openFrom', name)), ...this.facts(name), acts);
    this.panel.replaceChildren(first);
  }

  /** Runs what was asked in a tab, and says there what went wrong; asked once more when the leave is over half way. */
  private async inPanel(name: CloudName, work: (service: CloudService) => Promise<void>, again: () => void): Promise<void> {
    const mine = (this.asked += 1);
    const here = () => mine === this.asked && this.leaf === name;
    for (let tries = 0; ; tries += 1) {
      try {
        const service = await this.leave(name, 'waitOpen');
        if (!here()) return;
        return await work(service);
      } catch (error) {
        const kind = kindOf(error);
        if (kind === 'expired' && tries < 2) {
          (await this.service(name)).expire();
          continue;
        }
        if (!here()) return;
        if (kind === 'cancelled' && !used().includes(name)) return this.showFirst(name);
        const text: CloudText = kind === 'offline' ? 'listOffline' : kind === 'blocked' ? 'listBlocked' : ['closed', 'refused', 'cancelled'].includes(kind) ? 'listRefused' : kind === 'gone' ? 'listGone' : 'listBusy';
        const failed = make('div', 'from-failed');
        const words = make('p', '', ct(text, name, location.host));
        words.setAttribute('role', 'alert');
        const retry = button(t('tryAgain'), 'btn');
        retry.addEventListener('click', again);
        failed.append(words, retry);
        this.panel.replaceChildren(failed);
        return;
      }
    }
  }

  private load(name: CloudName): Promise<void> {
    this.panel.replaceChildren(make('p', 'cloud-note from-busy', ct('loading')));
    return this.inPanel(
      name,
      async (service) => {
        const files = await service.list();
        if (this.leaf !== name) return;
        this.files = files;
        await this.showFiles(name);
      },
      () => void this.load(name),
    );
  }

  private async showFiles(name: CloudName): Promise<void> {
    const recents = await this.host.recents();
    if (this.leaf !== name) return;
    for (const url of this.thumbs.splice(0)) URL.revokeObjectURL(url);
    const bar = make('div', 'from-bar');
    bar.append(make('p', 'cloud-note', ct(name === 'google' ? 'listGoogle' : 'listMicrosoft')));
    const acts = make('div', 'from-acts');
    if (name === 'google') {
      const find = button(ct('find'), 'btn');
      find.addEventListener('click', () => void this.find(name));
      acts.append(find);
    }
    acts.append(this.howLink());
    bar.append(acts);
    const list = make('div', 'from-list');
    list.append(bar);
    const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const asked = document.querySelector<HTMLInputElement>('#search')?.value.trim() ?? '';
    const files = this.files.filter((file) => fold(this.host.nameOf(file.name)).includes(fold(asked)));
    if (!this.files.length) {
      const none = make('div', 'none');
      none.append(make('p', 'none-h', ct('empty')), make('p', '', ct(name === 'google' ? 'emptyGoogle' : 'emptyMicrosoft')));
      list.append(none);
    } else if (!files.length) {
      list.append(make('p', 'none', t('noMatch', asked)));
    } else {
      const table = make('table', 'tbl');
      const head = make('tr');
      head.append(make('th'), make('th', 'lab', t('name')), make('th', 'lab', t('modified')));
      const top = make('thead');
      top.append(head);
      const body = make('tbody');
      for (const file of files) {
        const row = make('tr');
        const picture = make('td');
        const thumb = recents.find(({ cloud }) => cloud?.service === name && cloud.id === file.id)?.thumb;
        if (thumb) {
          const img = make('img', 'thumb');
          img.src = URL.createObjectURL(thumb);
          this.thumbs.push(img.src);
          img.alt = '';
          img.width = 36;
          picture.append(img);
        } else picture.append(make('span', 'thumb blank'));
        const cell = make('td');
        const open = button(this.host.nameOf(file.name), 'rec-name');
        open.title = file.name;
        cell.append(open);
        row.append(picture, cell, make('td', 'rec-meta', this.host.date(file.modified)));
        row.addEventListener('click', () => {
          if (row.getAttribute('aria-busy') === 'true') return;
          row.setAttribute('aria-busy', 'true');
          void this.open(name, file.id, file.name).finally(() => row.removeAttribute('aria-busy'));
        });
        body.append(row);
      }
      table.append(top, body);
      list.append(table);
    }
    this.panel.replaceChildren(list);
  }

  private find(name: CloudName): Promise<void> {
    return this.inPanel(
      name,
      async (service) => {
        const id = await service.choose!(this.host.language);
        if (id) await this.take(service, name, id);
      },
      () => void this.load(name),
    );
  }
  private open(name: CloudName, id: string, title: string): Promise<void> {
    this.host.tell(t('opening', title));
    return this.inPanel(name, (service) => this.take(service, name, id), () => void this.load(name));
  }
  /** Opens a file of a service as it is there now. Already open here: that tab, with what is there if nothing would be lost. */
  private async take(service: CloudService, name: CloudName, id: string): Promise<void> {
    const open = this.host.scores().find(({ cloud }) => cloud?.service === name && cloud.id === id);
    if (open) {
      const now = await service.look(id);
      if (now.rev === open.cloud!.rev) return this.host.show(open);
      if (open.needSave) {
        await this.host.show(open);
        this.host.tell(ct('newer', name));
        return;
      }
    }
    const { file, bytes } = await service.read(id);
    await this.host.open(bytes, file, open);
  }

  /** A recent score that lives in a service: what is there now, if the page already has leave and it answers soon; null to
   *  open the one kept here (saving asks before writing over another version). */
  async newest(place: CloudPlace): Promise<{ file: CloudFile; bytes: ArrayBuffer } | null> {
    const service = await this.service(place.service).catch(() => null);
    if (!service) return null;
    const look = async () => {
      if (!(await service.ready())) return null;
      const now = await service.look(place.id);
      return now.rev === place.rev ? null : service.read(place.id);
    };
    return Promise.race([look().catch(() => null), new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000))]);
  }

  /** Under a recent score's name: where it lives */
  whereOf(place: CloudPlace): HTMLElement {
    const where = make('span', 'where');
    where.append(icon('cloud-ok'), SERVICE[place.service]);
    return where;
  }
  openLabel(): string {
    return ct('openCloud');
  }
}
