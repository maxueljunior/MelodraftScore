// Item L7i: the measures for a real phone, on the page itself (#medir at the end of the address). The user has only an
// iPhone and a PC with Windows: no Mac, so no Safari Web Inspector, and the numbers have to be read on the screen and
// copied into the chat. What it shows: the blocks of audio that came late while playing (the probe of item L5i, joined
// to the worklet by audio.ts), the tabs the engine keeps and the ones it let go (items L7e and L7g: ENGINE_SCORES and
// ENGINE_BUDGET_MB), the time to come back to a tab, the engine started again, and the page loaded again: Safari has
// no performance.memory, so the memory test is opening scores in tabs until the page reloads, and what the page had
// just before is kept in sessionStorage, which a reload keeps.
//
// Item L5u: each late block of audio is told apart, with when it came and what the page and the audio thread did then
// (the messages that held the audio thread, the page's steps, the frames it took long to draw), and how often the
// playback cursor moved and the screen drew while playing.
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
  /** Item L5u: where the playback is ("tocando, 00:12.3, compasso 5.2"), for a late block of audio. */
  position: string;
}

export interface Measure {
  /** The engine let a kept score go (fitEngine). */
  dropped(): void;
  /** A tab came back: kept by the engine, or opened again from its file; the engine's time, in ms. */
  switched(kind: 'kept' | 'again', ms: number): void;
  /** The engine broke and a clean one took its place. */
  restarted(): void;
  blocks(seen: BlockFigures): void;
  /** Item L5u: the playback cursor moved (showPlay, while playing). */
  cursorMoved(): void;
  /** Item L5u: what the page is doing now (Play, a score opened, the sound font downloaded), told by main.ts; a late
   *  block of audio says what came just before it. */
  doing(what: string): void;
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
  /** Item L5u: each late block of audio, numbered and described when the page heard of it (the first 6 and the last 6),
   *  and how many came. */
  episodes: Episode[];
  episodesSeen: number;
  /** Item L5u: the cursor's moves and the screen's frames while playing: how many, their time in all, the longest
   *  (ms). A pause of more than a second between two moves is a stop, not a slow move. */
  moves: Frames;
  frames: Frames;
  /** Item L5u: the messages that held the audio thread 20 ms or more (BlockFigures.held), and the longest. */
  held: number;
  heldWorst: BlockFigures['held'][number] | null;
  /** Item L5u2: how many of them began while the sound played. */
  heldPlaying: number;
}

/** Item L5u: what each message that held the audio thread was (audio_worklet_processor.js, sound-parts-worklet.js). */
const HELD: Record<string, string> = {
  SOUND_FONT_DATA: 'lendo a fonte de som',
  LEVE_SOUND_FONT_PARTS: 'pondo sons novos na fonte',
  rpc: 'um recado do motor (faixas e sons da partitura)',
};
/** A message that held the audio thread: what, how long, and how much the audio clock fell behind across it (none
 *  where the browser skips the frames it missed; unknown before the first block with sound). */
const heldText = (entry: { what: string; ms: number; jumpMs?: number }) =>
  `${number(entry.ms)} ms, ${HELD[entry.what] ?? entry.what}${entry.jumpMs === undefined ? '' : `; o relógio do áudio atrasou ${number(entry.jumpMs)} ms`}`;

/** Item L5u: a late block of audio, its number, and where the playback was when the page heard of it. */
interface Episode {
  n: number;
  episode: BlockFigures['episodes'][number];
  position: string;
}

interface Frames {
  count: number;
  totalMs: number;
  worstMs: number;
}
const noFrames = (): Frames => ({ count: 0, totalMs: 0, worstMs: 0 });
const addFrame = (frames: Frames, ms: number) => {
  frames.count += 1;
  frames.totalMs += ms;
  frames.worstMs = Math.max(frames.worstMs, ms);
};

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
  episodes: [],
  episodesSeen: 0,
  moves: noFrames(),
  frames: noFrames(),
  held: 0,
  heldWorst: null,
  heldPlaying: 0,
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
      ['Atrasos', audio.blocks ? `${number(audio.late)}; o pior ${number(counts.worstBehindMs, 1)} ms atrás` : '—'],
      ...counts.episodes.map((episode): [string, string] => [`Atraso ${episode.n}`, describe(episode)]),
      [
        'O bloco mais lento',
        audio.blocks
          ? `${number(counts.worstBlockMs)} ms; ${number(audio.slow)} com 3 ms ou mais; ocupado ${number(audioMs ? (audio.busyMs / audioMs) * 100 : 0, 1)}%`
          : '—',
      ],
      [
        'Áudio parado por recados',
        counts.held && counts.heldWorst
          ? `${plural(counts.held, 'vez', 'vezes')} de 20 ms ou mais (${number(counts.heldPlaying)} com o som tocando); o mais longo ${heldText(counts.heldWorst)}`
          : audio.blocks
            ? 'nenhuma vez'
            : '—',
      ],
      ['Som parado pelo sistema', audio.blocks ? plural(audio.stops, 'vez', 'vezes') : '—'],
      [
        'Cursor ao tocar',
        counts.moves.count
          ? `${plural(counts.moves.count, 'movimento', 'movimentos')}, um a cada ${number(counts.moves.totalMs / counts.moves.count)} ms (o pior ${number(counts.moves.worstMs)} ms); a tela, um quadro a cada ${number(counts.frames.totalMs / Math.max(1, counts.frames.count))} ms (o pior ${number(counts.frames.worstMs)} ms)`
          : '—',
      ],
    ];
  };

  const text = (rows: [string, string][]) =>
    [
      `Melodraft, medição de ${new Date().toLocaleString('pt-BR')} (há ${number((Date.now() - since) / 60000, 0)} min)`,
      `Aparelho: ${device()}`,
      ...(reload.hidden ? [] : [reload.textContent ?? '']),
      ...rows.map(([name, value]) => `${name}: ${value}`),
    ].join('\n');

  const show = () => {
    const rows = lines();
    const audio = audioAll();
    const tabs = now();
    sum.textContent = `${plural(tabs.tabs, 'aba', 'abas')}, ${number(tabs.open + tabs.kept)} no motor · ${audio.blocks ? plural(audio.late, 'atraso', 'atrasos') : 'sem som'}`;
    if (!body.hidden) {
      list.replaceChildren(
        ...rows.flatMap(([name, value]) => {
          const term = document.createElement('dt');
          term.textContent = name;
          const detail = document.createElement('dd');
          detail.textContent = value;
          // (a long one, as a late block's story, under its name, across the panel)
          if (value.length > 90) term.className = detail.className = 'mz-wide';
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

  // Item L5u: what the page did lately (Date.now, the worklet's clock too), for the late blocks of audio: what main.ts
  // tells, the page hidden or shown, and the frames the page took long to draw (Safari has no long tasks API).
  const did: { at: number; what: string }[] = [];
  /** Item L5u2: when the playback started and stopped, to tell a message that held the audio thread while it played. */
  const playing: { at: number; on: boolean }[] = [];
  const playingAt = (at: number) => playing.findLast((change) => change.at <= at)?.on ?? false;
  const doing = (what: string) => {
    did.push({ at: Date.now(), what });
    if (did.length > 80) did.shift();
    if (what === 'Tocar' || what === 'Pausar' || what === 'Parar') {
      playing.push({ at: Date.now(), on: what === 'Tocar' });
      if (playing.length > 200) playing.shift();
    }
    // (the cursor waits at the start for the sound to start: its moves count from the third after Tocar)
    if (what === 'Tocar') movesToSkip = 2;
  };
  let lastFrame = 0;
  document.addEventListener('visibilitychange', () => {
    doing(document.hidden ? 'a página ficou escondida' : 'a página voltou à tela');
    // (the time hidden is not a frame)
    lastFrame = 0;
    lastMove = 0;
  });
  let lastMove = 0;
  let movesToSkip = 0;
  const frame = (time: number) => {
    const ms = time - lastFrame;
    if (lastFrame && !document.hidden) {
      if (ms >= 100) doing(`a tela parada ${number(ms)} ms`);
      if (document.body.dataset.play === 'running' && ms < 1000) addFrame(counts.frames, ms);
    }
    lastFrame = time;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  /** A late block of audio: when, what the audio thread waited for (the messages it handled since the block before),
   *  and what the page did from 2 s before it to 1 s after (described each time it is shown: what came after it is
   *  known only later, as Tocar, which the page shows once the audio engine has the score's tracks). */
  const describe = ({ episode, position }: Episode) => {
    const from = episode.at - episode.behindMs;
    const near = did
      .filter((entry) => entry.at >= from - 2000 && entry.at <= episode.at + 1000)
      .slice(0, 6)
      .map((entry) => `${entry.what} (${entry.at < from ? `${seconds(from - entry.at)} antes` : entry.at <= episode.at ? 'durante' : `${seconds(entry.at - episode.at)} depois`})`);
    return [
      `${number(episode.behindMs, 1)} ms, aos ${seconds(episode.atS * 1000)} de som, às ${new Date(episode.at).toLocaleTimeString('pt-BR')}`,
      episode.waited?.length ? `o áudio esperou: ${episode.waited.map(heldText).join(', ')}` : 'o áudio não esperou recado',
      `a página: ${near.length ? near.join(', ') : 'nada registrado'}`,
      position,
    ].join('; ');
  };
  /** The late blocks already described (the worklet sends its last 20 each time; Zerar does not forget them). */
  const described = new Set<string>();

  return {
    dropped() {
      counts.drops += 1;
      doing('o motor soltou uma partitura');
    },
    switched(kind, ms) {
      (kind === 'kept' ? counts.backKept : counts.backAgain).push(ms);
      doing(kind === 'kept' ? 'voltou a uma aba guardada' : 'abriu de novo uma aba solta');
    },
    restarted() {
      counts.restarts += 1;
      doing('o motor reiniciou');
    },
    blocks(seen) {
      const run = counts.audio;
      // A new audio engine: the one before counted until it went
      if (run && run.run !== seen.run) counts.audioDone = add(counts.audioDone, run);
      counts.audio = { ...seen };
      counts.worstBehindMs = Math.max(counts.worstBehindMs, seen.worstBehindMs);
      counts.worstBlockMs = Math.max(counts.worstBlockMs, seen.worstBlockMs);
      for (const episode of seen.episodes ?? []) {
        const key = `${seen.run} ${episode.at} ${episode.behindMs}`;
        if (described.has(key)) continue;
        described.add(key);
        counts.episodesSeen += 1;
        counts.episodes.push({ n: counts.episodesSeen, episode, position: now().position });
        // (the first ones and the last ones)
        if (counts.episodes.length > 12) counts.episodes.splice(6, 1);
      }
      for (const entry of seen.held ?? []) {
        const key = `${seen.run} ${entry.at} ${entry.what}`;
        // (the audio engine starting is not while it plays)
        if (described.has(key) || entry.what === 'INITIALIZE_DRIVER') continue;
        described.add(key);
        counts.held += 1;
        // (one that began while the sound played: "Tocar" is told once the audio engine has the tracks)
        if (playingAt(entry.at - entry.ms)) counts.heldPlaying += 1;
        if (!counts.heldWorst || entry.ms > counts.heldWorst.ms) counts.heldWorst = { ...entry };
      }
    },
    cursorMoved() {
      const time = performance.now();
      if (movesToSkip) movesToSkip -= 1;
      else if (lastMove && time - lastMove < 1000) addFrame(counts.moves, time - lastMove);
      lastMove = time;
    },
    doing,
  };
}
