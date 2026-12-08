// Item L7i: the measures for a real phone, on the page itself (#medir at the end of the address). The user has only an
// iPhone and a PC with Windows: no Mac, so no Safari Web Inspector, and the numbers have to be read on the screen and
// copied into the chat. What it shows: the blocks of audio that came late while playing (the probe of item L5i, joined
// to the worklet by audio.ts), the tabs the engine keeps and the ones it let go (items L7e and L7g: ENGINE_SCORES and
// ENGINE_BUDGET_MB), the time to come back to a tab, the engine started again, and the page loaded again: Safari has
// no performance.memory, so the memory test is opening scores in tabs until the page reloads, and what the page had
// just before is kept in sessionStorage, which a reload keeps.
//
// Downloaded only with #medir (main.ts imports it then). In Portuguese only: it is a tool for the user's measurements
// (items L7h and L5u), not a part of the app (decision in docs/LEVE-REGISTRO.md, item L7i).
import './measure.css';
import type { BlockFigures } from './audio';

/** What the page has now: its tabs and what the engine holds of them. */
export interface TabsNow {
  tabs: number;
  /** The tab the engine has open (0 or 1) and the ones it keeps. */
  open: number;
  kept: number;
  usedMB: number;
  scoresLimit: number;
  budgetMB: number;
}

export interface Measure {
  /** The engine let a kept score go (fitEngine). */
  dropped(): void;
  /** A tab came back: kept by the engine, or opened again from its file; the engine's time, in ms. */
  switched(kind: 'kept' | 'again', ms: number): void;
  /** The engine broke and a clean one took its place. */
  restarted(): void;
  blocks(seen: BlockFigures): void;
}

/** The audio counts that add up (the worst values are kept apart, page-side). */
type Sums = Pick<BlockFigures, 'blocks' | 'late' | 'lateTimes' | 'slow' | 'busyMs' | 'stops'>;
const SUMS = ['blocks', 'late', 'lateTimes', 'slow', 'busyMs', 'stops'] as const;

interface Counts {
  drops: number;
  backKept: number[];
  backAgain: number[];
  restarts: number;
  /** The audio counts of the audio engines let go (each new one starts from zero), less what Zerar took off the
   *  current one; and the current one's, as it last said. */
  audioDone: Sums;
  audio: BlockFigures | null;
  worstBehindMs: number;
  worstBlockMs: number;
  /** The most tabs open at once, and the engine's memory at most. */
  maxTabs: number;
  maxUsedMB: number;
}

interface Kept {
  loads: number;
  /** What the page had the last time it wrote, before this load. */
  last: { at: number; text: string } | null;
}

const STORE = 'notavia-medir';
const zeroAudio = (): Sums => ({ blocks: 0, late: 0, lateTimes: 0, slow: 0, busyMs: 0, stops: 0 });
const fresh = (): Counts => ({
  drops: 0,
  backKept: [],
  backAgain: [],
  restarts: 0,
  audioDone: zeroAudio(),
  audio: null,
  worstBehindMs: 0,
  worstBlockMs: 0,
  maxTabs: 0,
  maxUsedMB: 0,
});
/** a + b × sign, count by count. */
const add = (a: Sums, b: Sums, sign = 1): Sums => Object.fromEntries(SUMS.map((name) => [name, a[name] + sign * b[name]])) as Sums;

const number = (value: number, digits = 0) => value.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const seconds = (ms: number) => `${number(ms / 1000, 2)} s`;
/** The last of a list and the slowest. */
const times = (list: number[]) => (list.length ? `${list.length}×, a última ${seconds(list[list.length - 1])}, a mais lenta ${seconds(Math.max(...list))}` : 'nenhuma');
const plural = (count: number, one: string, many: string) => `${number(count)} ${count === 1 ? one : many}`;

/** A short name for the device and browser, from the user agent (an iPhone says its iOS version, not its model). */
function device(): string {
  const agent = navigator.userAgent;
  const ios = /OS (\d+)_(\d+)/.exec(agent);
  const safari = /Version\/([\d.]+)/.exec(agent);
  if (/iPhone|iPad/.test(agent) && ios) return `${/iPad/.test(agent) ? 'iPad' : 'iPhone'}, iOS ${ios[1]}.${ios[2]}${safari ? `, Safari ${safari[1]}` : ''}`;
  return agent;
}

function readKept(): Kept {
  try {
    const kept = JSON.parse(sessionStorage.getItem(STORE) ?? 'null') as Kept | null;
    if (kept && typeof kept.loads === 'number') return kept;
  } catch {
    // (private browsing, or nothing kept)
  }
  return { loads: 0, last: null };
}

export function startMeasure(now: () => TabsNow): Measure {
  const kept = readKept();
  const before = kept.last;
  kept.loads += 1;
  let counts = fresh();
  let since = Date.now();

  const panel = document.createElement('aside');
  panel.className = 'mz';
  panel.setAttribute('aria-label', 'Medição');
  panel.innerHTML = `
    <button type="button" class="mz-head" aria-expanded="false" aria-controls="mz-body">
      <span class="mz-title">Medição</span><span class="mz-sum"></span>
    </button>
    <div class="mz-body" id="mz-body" hidden>
      <p class="mz-reload" hidden></p>
      <dl class="mz-list"></dl>
      <div class="mz-actions">
        <button type="button" class="mz-copy">Copiar</button>
        <button type="button" class="mz-zero">Zerar</button>
        <span class="mz-said" role="status"></span>
      </div>
    </div>`;
  document.body.append(panel);
  const head = panel.querySelector<HTMLButtonElement>('.mz-head')!;
  const body = panel.querySelector<HTMLElement>('.mz-body')!;
  const sum = panel.querySelector<HTMLElement>('.mz-sum')!;
  const list = panel.querySelector<HTMLElement>('.mz-list')!;
  const reload = panel.querySelector<HTMLElement>('.mz-reload')!;
  const said = panel.querySelector<HTMLElement>('.mz-said')!;

  if (kept.loads > 1) {
    reload.hidden = false;
    const when = before ? new Date(before.at).toLocaleTimeString('pt-BR') : '';
    reload.textContent = `A página recarregou ${plural(kept.loads - 1, 'vez', 'vezes')} nesta aba do Safari.${before ? ` Antes, às ${when}: ${before.text}.` : ''}`;
  }

  /** The audio counts so far, the engines let go and the current one together. */
  const audioAll = () => ({
    ...(counts.audio ? add(counts.audioDone, counts.audio) : counts.audioDone),
    sampleRate: counts.audio?.sampleRate ?? 0,
  });

  /** The lines, as they are shown and copied. */
  const lines = (): [string, string][] => {
    const tabs = now();
    counts.maxTabs = Math.max(counts.maxTabs, tabs.tabs);
    counts.maxUsedMB = Math.max(counts.maxUsedMB, tabs.usedMB);
    const loose = Math.max(0, tabs.tabs - tabs.open - tabs.kept);
    const audio = audioAll();
    const audioMs = audio.sampleRate ? (audio.blocks * 128 * 1000) / audio.sampleRate : 0;
    return [
      ['Abas abertas', `${number(tabs.tabs)} (no máximo ${number(counts.maxTabs)})`],
      ['Guardadas no motor', `${number(tabs.open + tabs.kept)} (limite ${number(tabs.scoresLimit)}, a mostrada com elas)`],
      ['Soltas', `${plural(loose, 'aba agora', 'abas agora')}; o motor soltou ${plural(counts.drops, 'vez', 'vezes')}`],
      ['Memória do motor', `${number(tabs.usedMB, 1)} MB (no máximo ${number(counts.maxUsedMB, 1)}; solta as guardadas acima de ${number(tabs.budgetMB)} MB)`],
      ['Voltar à aba guardada', times(counts.backKept)],
      ['Voltar à aba solta', times(counts.backAgain)],
      ['Motor reiniciado', plural(counts.restarts, 'vez', 'vezes')],
      [
        'Blocos de áudio',
        audio.blocks
          ? `${number(audio.blocks)} (${seconds(audioMs)} de som)`
          : 'nenhum ainda: toque a partitura',
      ],
      ['Atrasados', audio.blocks ? `${number(audio.late)}, em ${plural(audio.lateTimes, 'vez', 'vezes')}; o pior ${number(counts.worstBehindMs, 1)} ms atrás` : '—'],
      [
        'O bloco mais lento',
        audio.blocks
          ? `${number(counts.worstBlockMs)} ms; ${number(audio.slow)} com 3 ms ou mais; ocupado ${number(audioMs ? (audio.busyMs / audioMs) * 100 : 0, 1)}%`
          : '—',
      ],
      ['Som parado pelo sistema', audio.blocks ? plural(audio.stops, 'vez', 'vezes') : '—'],
    ];
  };

  const text = (rows: [string, string][]) =>
    [
      `Notavia, medição de ${new Date().toLocaleString('pt-BR')} (há ${number((Date.now() - since) / 60000, 0)} min)`,
      `Aparelho: ${device()}`,
      ...(reload.hidden ? [] : [reload.textContent ?? '']),
      ...rows.map(([name, value]) => `${name}: ${value}`),
    ].join('\n');

  const show = () => {
    const rows = lines();
    const audio = audioAll();
    const tabs = now();
    sum.textContent = `${plural(tabs.tabs, 'aba', 'abas')}, ${number(tabs.open + tabs.kept)} no motor · ${audio.blocks ? plural(audio.late, 'atrasado', 'atrasados') : 'sem som'}`;
    if (!body.hidden) {
      list.replaceChildren(
        ...rows.flatMap(([name, value]) => {
          const term = document.createElement('dt');
          term.textContent = name;
          const detail = document.createElement('dd');
          detail.textContent = value;
          return [term, detail];
        }),
      );
    }
    // What the page has now, for after a reload (Safari reloads a page that used too much memory)
    try {
      sessionStorage.setItem(STORE, JSON.stringify({ loads: kept.loads, last: { at: Date.now(), text: rows.slice(0, 4).map(([name, value]) => `${name}: ${value}`).join('; ') } } satisfies Kept));
    } catch {
      // (private browsing)
    }
  };

  head.addEventListener('click', () => {
    body.hidden = !body.hidden;
    head.setAttribute('aria-expanded', String(!body.hidden));
    show();
  });
  let saidTimer = 0;
  const say = (words: string) => {
    said.textContent = words;
    clearTimeout(saidTimer);
    saidTimer = window.setTimeout(() => (said.textContent = ''), 4000);
  };
  panel.querySelector('.mz-copy')!.addEventListener('click', () => {
    const words = text(lines());
    navigator.clipboard?.writeText(words).then(
      () => say('Copiado. Cole no chat.'),
      () => {
        // Without the clipboard (a page on http): the text, selected, to copy by hand
        const area = document.createElement('textarea');
        area.className = 'mz-text';
        area.readOnly = true;
        area.value = words;
        panel.querySelector('.mz-text')?.remove();
        body.append(area);
        area.focus();
        area.select();
        say('Selecionado: toque em Copiar no menu.');
      },
    ) ?? say('Sem área de transferência.');
  });
  panel.querySelector('.mz-zero')!.addEventListener('click', () => {
    const audio = counts.audio;
    counts = fresh();
    // The current audio engine keeps counting from where it is: what it counted so far is taken off
    if (audio) counts.audioDone = add(zeroAudio(), audio, -1);
    counts.audio = audio;
    since = Date.now();
    show();
    say('Zerado.');
  });

  window.setInterval(show, 1000);
  show();

  return {
    dropped() {
      counts.drops += 1;
    },
    switched(kind, ms) {
      (kind === 'kept' ? counts.backKept : counts.backAgain).push(ms);
    },
    restarted() {
      counts.restarts += 1;
    },
    blocks(seen) {
      const run = counts.audio;
      // A new audio engine: the one before counted until it went
      if (run && run.run !== seen.run) counts.audioDone = add(counts.audioDone, run);
      counts.audio = { ...seen };
      counts.worstBehindMs = Math.max(counts.worstBehindMs, seen.worstBehindMs);
      counts.worstBlockMs = Math.max(counts.worstBlockMs, seen.worstBlockMs);
    },
  };
}
