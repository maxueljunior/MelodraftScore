// The recording and the score of the audio guide (components/plates/PlateAudio.astro, task L69). At rest the score is
// whole. While the recording plays, the notes still to come are blank and each one is printed when it is heard, with the
// playback cursor (the tangerine line) over the waveform and over the staff. The waveform is a slider; a press on a bar
// plays from it. Nothing sounds until it is asked for.
const root = document.querySelector<HTMLElement>('[data-plate-audio]');
const button = root?.querySelector<HTMLButtonElement>('[data-play]');
const range = root?.querySelector<HTMLInputElement>('[data-range]');
const now = root?.querySelector<HTMLElement>('[data-now]');

if (root && button && range && now) {
  const { src = '', seconds = '0', onset = '0', tempo = '120' } = root.dataset;
  const length = Number(seconds);
  const label = button.querySelector<HTMLElement>('[data-label]')!;
  const beatAt = (t: number) => ((t - Number(onset)) * Number(tempo)) / 60;
  const timeAt = (beat: number) => Number(onset) + (beat * 60) / Number(tempo);
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  // Each engraving: its moments in order, and the cursor's way over them, bar after bar.
  const NS = 'http://www.w3.org/2000/svg';
  const sheets = [...root.querySelectorAll<SVGSVGElement>('[data-score]')].map((svg) => {
    const bars = [...svg.querySelectorAll<SVGElement>('[data-bar]')].map((bar) => {
      const [x, top, right, bottom] = bar.dataset.box!.split(' ').map(Number);
      const moments = [...bar.querySelectorAll<SVGElement>('[data-at]')].map((el) => ({ el, at: Number(el.dataset.at), x: Number(el.dataset.x) }));
      return { bar, x, top, right, bottom, moments };
    });
    const line = document.createElementNS(NS, 'line');
    line.setAttribute('class', 'score__cursor');
    svg.append(line);
    // [beat, x, top, bottom]: straight between two of the same system, a jump to the next.
    const way = bars.flatMap(({ top, bottom, right, moments }, i) => {
      const next = bars[i + 1];
      const points = moments.map((m) => [m.at, m.x + 60, top, bottom]);
      const end = next ? next.moments[0].at : moments[0].at + 3;
      if (!next || next.top !== top) points.push([end - 0.001, right, top, bottom]);
      return points;
    });
    return { svg, bars, line, way, moments: bars.flatMap((b) => b.moments) };
  });
  const lastBeat = sheets[0].way.at(-1)![0];

  /** The time, on the deck and as the slider's own words ("0:06 of 0:16"), once a second. */
  const tell = (t: number) => {
    if (now.textContent === clock(t)) return;
    now.textContent = clock(t);
    range.setAttribute('aria-valuetext', (range.dataset.clock ?? '{now}').replace('{now}', clock(t)).replace('{total}', clock(length)));
  };
  const draw = (t: number) => {
    const beat = beatAt(t);
    root.style.setProperty('--heard', String(Math.min(1, t / length)));
    tell(t);
    for (const { svg, line, way, moments } of sheets) {
      if (!svg.getBoundingClientRect().width) continue;
      let current = -1;
      moments.forEach(({ el, at }, i) => {
        const heard = at <= beat + 0.04;
        el.classList.toggle('is-in', heard);
        if (heard) current = i;
      });
      moments.forEach(({ el }, i) => el.classList.toggle('is-now', i === current && beat < lastBeat));
      let i = way.findIndex(([at]) => at > beat);
      if (i < 0) i = way.length;
      const [a, b] = [way[Math.max(0, i - 1)], way[i]];
      const x = b && b[2] === a[2] && beat > a[0] ? a[1] + ((b[1] - a[1]) * (beat - a[0])) / (b[0] - a[0]) : a[1];
      line.setAttribute('x1', String(x));
      line.setAttribute('x2', String(x));
      line.setAttribute('y1', String(a[2] - 110));
      line.setAttribute('y2', String(a[3] + 110));
    }
  };

  // ---------- The recording: brought once, played from memory (Safari on an iPhone needs it so: clip-source.ts) ----------
  const audio = new Audio();
  audio.preload = 'auto';
  let brought: Promise<void> | null = null;
  const bring = () =>
    (brought ??= fetch(src)
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
      .then((blob) => {
        if (!audio.src) audio.src = URL.createObjectURL(blob);
      })
      .catch(() => {
        if (!audio.src) audio.src = src;
      }));

  // A browser that cannot play it from memory gets the address, once.
  let wanted = false;
  audio.addEventListener('error', () => {
    if (!audio.src.startsWith('blob:')) {
      face(false);
      whole();
      return;
    }
    audio.src = src;
    if (wanted) play();
  });

  let raf = 0;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    range.value = String(audio.currentTime);
    draw(audio.currentTime);
  };
  const face = (playing: boolean) => {
    root.toggleAttribute('data-playing', playing);
    label.textContent = (playing ? button.dataset.labelPause : button.dataset.labelPlay) ?? '';
    button.setAttribute('aria-label', label.textContent);
  };
  const play = () => {
    // In the press itself, so the browser lets it sound: from memory when it is there, else from its address.
    if (!audio.src) audio.src = src;
    wanted = true;
    root.dataset.live = '';
    audio.play().catch(() => face(false));
  };
  audio.addEventListener('playing', () => {
    face(true);
    cancelAnimationFrame(raf);
    frame();
  });
  audio.addEventListener('pause', () => {
    cancelAnimationFrame(raf);
    face(false);
  });
  const whole = () => {
    delete root.dataset.live;
    range.value = '0';
    tell(0);
    root.style.setProperty('--heard', '0');
    for (const { moments } of sheets) for (const { el } of moments) el.classList.remove('is-in', 'is-now');
  };
  audio.addEventListener('ended', () => {
    cancelAnimationFrame(raf);
    face(false);
    whole();
  });
  const goTo = (t: number) => {
    if (!audio.src) audio.src = src;
    audio.currentTime = t;
    root.dataset.live = '';
    draw(t);
  };

  button.addEventListener('click', () => {
    if (audio.paused) return play();
    wanted = false;
    audio.pause();
  });
  range.addEventListener('input', () => goTo(Number(range.value)));
  for (const { bars } of sheets) {
    for (const { bar, moments } of bars) {
      bar.addEventListener('click', () => {
        goTo(Math.max(0, timeAt(moments[0].at) - 0.02));
        play();
      });
    }
  }

  button.hidden = false;
  range.disabled = false;
  const near = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    near.disconnect();
    // After the page itself has loaded: it never competes with what is being read.
    if (document.readyState === 'complete') void bring();
    else window.addEventListener('load', () => void bring(), { once: true });
  });
  near.observe(root);
}
