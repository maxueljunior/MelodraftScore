{
  const $ = (id) => document.getElementById(id);
  const cria = (tag, classe, ...filhos) => { const e = document.createElement(tag); if (classe) e.className = classe; e.append(...filhos.filter((f) => f != null)); return e; };
  const icone = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<use href="#i-${n}"/>`; return s; };
  const botao = (classe, texto, aoApertar, ic) => { const b = cria('button', classe, ic ? icone(ic) : null, texto ? cria('span', '', texto) : null); b.type = 'button'; b.addEventListener('click', aoApertar); return b; };
  const estreita = matchMedia('(max-width: 1100px)'), folhaBaixa = matchMedia('(max-width: 600px), (max-width: 899px) and (min-height: 501px)'), celular = matchMedia('(max-width: 600px)'), calma = matchMedia('(prefers-reduced-motion: reduce)');
  const porId = new Map(FUNCOES.map((f) => [f.id, f]));
  const GUIA = porId.get('fingering-text').menu;
  const FOLGA_NOTA = 463.6; // distância entre duas semínimas, em unidades da página
  const META = 4;

  let lang = 'pt';
  try { lang = localStorage.getItem('busca-lang') || (/^pt/i.test(navigator.language) ? 'pt' : 'en'); } catch { /* sem armazenamento */ }
  let T = TEXTOS[lang];
  // sel: a nota selecionada; edita: a nota com a caixa aberta; dedos: o que foi escrito; modo: null, 'licao', 'direto' (a Digitação espera a nota), 'livre' (depois da lição) ou 'fim'. direto: a lição começou pelo comando, sem nota
  const E = { sel: null, edita: null, dedos: {}, modo: null, direto: false, dica: '', guia: null, perto: false };

  /* ---------- recados ---------- */
  let relogio;
  const recado = (t) => { const r = $('recado'); r.textContent = t; r.hidden = false; clearTimeout(relogio); relogio = setTimeout(() => { r.hidden = true; }, 4200); };
  const parado = () => recado(T.parado);

  /* ---------- a partitura ---------- */
  const NOMES = { 2445: 2, 2404: 3, 2362: 4, 2486: 1, 2528: 0 };
  const nomeDaNota = (n) => T.teclas[NOMES[Math.round(n.y)]];
  const usual = (i) => PARTITURA.dedos[i];
  const desenhaFolha = () => {
    const P = PARTITURA;
    $('folha').innerHTML = `<svg viewBox="0 0 10200 13200" aria-hidden="true"><g>${P.titulo[lang].map((d) => `<path d="${d}"/>`).join('')}${P.fundo}</g>` +
      `<g>${P.notas.map((n, i) => `<path class="nota" data-n="${i}" d="${n.d}"/>`).join('')}</g><g id="marcas"></g></svg>`;
    P.notas.forEach((n, i) => {
      const a = P.notas[i - 1]?.x ?? n.x - FOLGA_NOTA, b = P.notas[i + 1]?.x ?? n.x + FOLGA_NOTA;
      const l = Math.max((a + n.x) / 2, n.x - FOLGA_NOTA / 2), r = Math.min((b + n.x) / 2, n.x + FOLGA_NOTA / 2);
      const e = cria('button', 'toque'); e.type = 'button'; e.dataset.n = i;
      e.style.cssText = `left:${l / 102}%;width:${(r - l) / 102}%;top:${1850 / 132}%;height:${880 / 132}%`;
      e.addEventListener('click', () => tocaNota(i));
      $('folha').append(e);
    });
    pinta();
  };
  let ultimo = null;
  const pinta = () => {
    const P = PARTITURA;
    let m = '';
    for (const [i, d] of Object.entries(E.dedos)) {
      const g = P.digitos[d];
      m += `<g transform="translate(${P.notas[i].x - g.x} 0)"><path class="dedo${+i === E.edita ? ' vivo' : ''}${+i === ultimo ? ' novo' : ''}" d="${g.d}"/></g>`;
    }
    ultimo = null;
    if (E.edita !== null) {
      const x = P.notas[E.edita].x, tem = E.dedos[E.edita];
      m += `<rect class="caixa" x="${x - 82}" y="1940" width="164" height="170"/><path class="cursor" d="M${x + (tem ? 44 : 0)} 1968V2082"/>`;
    }
    if (E.modo && E.modo !== 'fim' && E.sel === null && E.edita === null) { const n = P.notas[0]; m += `<ellipse class="anel onda" cx="${n.x}" cy="${n.y}" rx="118" ry="112"/><ellipse class="anel" cx="${n.x}" cy="${n.y}" rx="118" ry="112"/>`; }
    $('marcas').innerHTML = m;
    for (const e of document.querySelectorAll('.nota')) e.classList.toggle('sel', +e.dataset.n === E.sel);
    for (const e of document.querySelectorAll('.toque')) { const i = +e.dataset.n; e.setAttribute('aria-label', T.nota(i + 1, nomeDaNota(P.notas[i])) + (E.dedos[i] ? T.comNumero(E.dedos[i]) : '')); e.setAttribute('aria-pressed', String(i === E.sel || i === E.edita)); }
  };

  /* A câmera: a página inteira, ou perto da nota. No celular são duas ou três notas por vez, com 65 px entre elas. */
  const enquadra = (logo) => {
    const mesa = $('mesa'), L = mesa.clientWidth, A = mesa.clientHeight, folha = $('folha');
    const base = Math.min(816, L - 24); folha.style.width = base + 'px';
    const u = base / 10200;
    let z = 1, x = (L - base) / 2, y = 24;
    if (E.perto) {
      const i = E.edita ?? E.sel ?? E.foco ?? 0, n = PARTITURA.notas[i], toda = 8700 * u;
      z = Math.max(1, (L - 40) / toda);
      if (z * FOLGA_NOTA * u < 40) z = 64 / (FOLGA_NOTA * u);
      const meia = 8700 * u * z > L - 20;
      x = meia ? Math.min(12 - 720 * u * z, L * 0.55 - n.x * u * z) : (L - 10200 * u * z) / 2;
      if (meia) x = Math.max(x, L - 12 - 9560 * u * z);
      // No fim, as notas escritas ficam no meio, com margens iguais
      if (meia && E.modo === 'fim') { const xs = Object.keys(E.dedos).map((k) => PARTITURA.notas[k].x), a = Math.min(...xs), b = Math.max(...xs); z = Math.min(z, L / ((b - a + 900) * u)); x = L / 2 - ((a + b) / 2) * u * z; }
      y = Math.min(24, A * 0.46 - 2250 * u * z);
    }
    if (logo) folha.style.transition = 'none';
    folha.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
    folha.style.setProperty('--z', z); folha.style.setProperty('--px', 1 / (u * z));
    if (logo) { folha.offsetWidth; folha.style.transition = ''; }
    $('inteira').hidden = !E.perto || !!E.modo;
  };

  const tocaNota = (i) => {
    // No celular, a primeira vez aproxima: na página inteira as notas ficam a 16 px uma da outra
    if (!E.perto && PARTITURA.notas[1] && (Math.min(816, $('mesa').clientWidth - 24) / 10200) * FOLGA_NOTA < 30) { E.perto = true; E.foco = i; enquadra(); recado(T.aproximei); return; }
    if (E.modo === 'fim') E.modo = null;
    E.dica = '';
    if (E.edita !== null) { abreCaixa(i); return; }
    E.sel = i;
    if (E.modo && i !== 0 && !Object.keys(E.dedos).length) E.dica = T.outraNota;
    if (E.modo === 'direto') { abreCaixa(i); return; }
    atualiza();
  };
  const abreCaixa = (i) => { E.edita = i; E.sel = null; E.perto = true; if (E.modo !== 'licao') E.modo = quantos() >= META ? 'livre' : 'licao'; atualiza(); };
  const escreve = (d) => {
    if (E.edita === null) return;
    E.dedos[E.edita] = d; ultimo = E.edita; E.dica = d === usual(E.edita) ? '' : T.escolhido(d);
    if (quantos() >= META && E.modo === 'licao') { atualiza(); setTimeout(termina, calma.matches ? 0 : 650); return; }
    atualiza();
  };
  const anda = (p) => {
    if (E.edita === null) return;
    const vazia = !E.dedos[E.edita];
    if (!PARTITURA.notas[E.edita + p]) { E.dica = T.fimMusica; if (E.modo === null) recado(T.fimMusica); atualiza(); return; }
    E.dica = vazia && p > 0 ? T.pulou : ''; E.edita += p; atualiza();
  };
  const quantos = () => Object.keys(E.dedos).length;
  const termina = () => { if (E.modo !== 'licao') return; E.modo = 'fim'; E.edita = null; E.sel = null; E.dica = ''; E.perto = folhaBaixa.matches; E.foco = 0; atualiza(); foca('.fim h2'); };
  const comecaLicao = (modo) => { fechaBusca(false); fechaMenus(); E.dedos = {}; E.edita = null; E.sel = null; E.direto = false; E.modo = modo; E.dica = ''; E.perto = true; E.foco = 0; atualiza(); foca('.atual h3'); };
  const saiDaLicao = () => { E.modo = null; E.direto = false; E.edita = null; E.sel = null; E.perto = false; E.dica = ''; atualiza(); };
  const foca = (s) => { const e = document.querySelector(s); if (e) { e.tabIndex = -1; e.focus({ preventScroll: true }); } };
  // O comando do menu: com uma nota, abre a caixa; sem nota, guia em vez de só avisar
  const digitacao = () => {
    if (E.sel !== null) { abreCaixa(E.sel); return; }
    if (E.edita !== null) return;
    E.modo = 'direto'; E.direto = true; E.perto = true; E.foco = 0; E.dica = ''; atualiza(); foca('.atual h3');
  };

  /* ---------- a lição ---------- */
  // O ☰ dos textos é o ícone do app, não uma letra
  const comIcone = (t) => t.split('☰').flatMap((x, i) => { if (!i) return [x]; const s = icone('menu'); s.classList.add('no-texto'); s.setAttribute('role', 'img'); s.removeAttribute('aria-hidden'); s.setAttribute('aria-label', T.menu); return [s, x]; });
  const passo = () => E.edita !== null ? (E.dedos[E.edita] ? 4 : 3) : E.sel !== null ? 2 : 1;
  // A mão direita, dedo por dedo: [topo, meia largura]. O polegar é um desenho à parte, inclinado
  const MAO = [null, [22, 31], [6, 32], [16, 31], [38, 27]].map((m, k) => {
    const n = (x, y) => `<text x="${x}" y="${y}">${k + 1}</text>`;
    if (!m) return `<path class="dedo-mao" d="M50 180C30 140 8 104 12 74C16 42 54 36 68 60C82 84 94 130 106 180"/><path class="unha" d="M23 68C26 53 46 49 55 61"/>${n(47, 110)}`;
    const [y, w] = m, e = 50 - w, d = 50 + w;
    return `<path class="dedo-mao" d="M${e - 2} 180L${e} ${y + w}A${w} ${w} 0 0 1 ${d} ${y + w}L${d + 2} 180"/><path class="unha" d="M${e + 12} ${y + 30}V${y + 24}A${w - 12} ${w - 14} 0 0 1 ${d - 12} ${y + 24}V${y + 30}"/>${n(50, y + 70)}`;
  });
  const teclado = () => {
    const alvo = E.edita !== null ? usual(E.edita) : null, tem = E.dedos[E.edita];
    const t = cria('div', 'teclas'); t.setAttribute('role', 'group'); t.setAttribute('aria-label', T.p3);
    T.dedo.forEach((nome, k) => {
      const d = String(k + 1), b = cria('button', 'tecla' + (d === alvo && !tem ? ' alvo' : '') + (d === tem ? ' dada' : ''));
      b.innerHTML = `<svg viewBox="0 0 100 172" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${MAO[k]}</svg>`; b.append(cria('small', '', nome));
      b.type = 'button'; b.setAttribute('aria-label', `${d}, ${nome}`); b.addEventListener('click', () => escreve(d)); t.append(b);
    });
    const e = botao('espaco' + (tem ? ' alvo' : ''), '', () => anda(1)); e.append(cria('b', '', T.espaco), cria('span', '', T.proxima));
    return cria('div', 'maos', t, e);
  };
  const desenhaLicao = () => {
    const L = $('licao'); L.hidden = !E.modo; document.body.classList.toggle('em-licao', !!E.modo);
    if (!E.modo) return;
    const antes = L.contains(document.activeElement) ? document.activeElement.className.replace(/ (alvo|dada)/g, '') + (document.activeElement.textContent || '') : null;
    // O foco volta ao mesmo botão depois de redesenhar
    const devolve = () => { if (antes) [...L.querySelectorAll('button')].find((x) => x.className.replace(/ (alvo|dada)/g, '') + x.textContent === antes)?.focus({ preventScroll: true }); };
    L.textContent = '';
    const toque = folhaBaixa.matches || matchMedia('(pointer: coarse)').matches, sair = botao('b fechar', '', saiDaLicao, 'close'); sair.setAttribute('aria-label', T.sair);
    if (E.modo === 'fim') {
      const h = cria('h2', '', T.pronto);
      L.append(cria('div', 'topo', h, sair), cria('div', 'fim dentro', cria('p', '', T.prontoP), cria('ol', 'resumo', ...T.resumo.map((r, i) => cria('li', '', r, i === 1 ? caminho(porId.get('fingering-text')) : null))),
        cria('div', 'botoes', botao('cheio', T.buscarOutra, () => { saiDaLicao(); abreBusca(''); }), botao('vazado', T.seguir, () => { abreCaixa(Math.min(+Object.keys(E.dedos).at(-1) + 1, PARTITURA.notas.length - 1)); foca('.atual h3'); }), botao('texto', T.denovo, () => comecaLicao('licao')))));
      L.querySelector('.topo').classList.add('fim');
      return;
    }
    if (E.modo === 'livre') {
      L.append(cria('div', 'topo', cria('h2', '', porId.get('fingering-text').nome[lang]), sair), cria('div', 'atual dentro', cria('h3', '', T.livre), cria('p', '', T.livreP)));
      if (E.dica) L.append(cria('p', 'dica dentro', E.dica));
      L.append(teclado()); devolve(); return;
    }
    const n = passo(), direto = E.direto;
    L.append(cria('div', 'topo', cria('h2', '', porId.get('fingering-text').nome[lang]), E.edita !== null ? cria('span', 'conta', T.feitos(quantos())) : direto ? null : cria('span', 'conta', T.passo(n)), sair));
    const lista = cria('ol', 'passos dentro');
    // No modo direto a Digitação já foi pedida: não há o passo de abrir o menu
    (direto ? [1, 3, 4] : [1, 2, 3, 4]).forEach((k, i) => {
      const li = cria('li', k < n ? 'feito' : k === n ? 'atual' : ''), h = cria('h3', '', k === 1 && direto ? T.faltaNota : T['p' + k]);
      li.append(cria('span', 'bola', k < n ? icone('check') : String(i + 1)), h);
      if (k === n) {
        li.setAttribute('aria-current', 'step');
        const p = cria('p', '', ...comIcone(k === 1 && direto ? T.faltaNotaP : T['p' + k + (estreita.matches || toque ? 't' : 'c')]));
        if (k === 3) { const d = usual(E.edita); p.append(T.usual(nomeDaNota(PARTITURA.notas[E.edita]), d, T.oDedo[d - 1])); }
        li.append(p);
        if (k === 1 && direto) li.append(botao('vazado', T.escolhe, () => { abreCaixa(0); foca('.atual h3'); }));
        if (k === 2) li.append(caminho(porId.get('fingering-text')));
      }
      lista.append(li);
    });
    L.append(lista);
    if (E.dica) L.append(cria('p', 'dica dentro', E.dica));
    if (n >= 3) L.append(teclado());
    devolve();
  };

  const atualiza = () => {
    E.guia = E.modo === 'licao' && passo() === 2 ? GUIA : null;
    desenhaLicao(); pinta(); marcaGuia(); enquadra();
    const fala = [...document.querySelectorAll('.licao .atual h3, .licao .atual > p, .licao .dica')].map((e) => e.textContent).join(' ');
    if ($('fala').textContent !== fala) $('fala').textContent = fala;
    $('dito').textContent = E.sel !== null ? T.nota(E.sel + 1, nomeDaNota(PARTITURA.notas[E.sel])) : '';
  };

  /* ---------- os menus, com os nomes do app ---------- */
  let menusAbertos = [];
  const tira = (de) => { while (menusAbertos.length > de) menusAbertos.pop().remove(); };
  const fechaMenus = (de = 0) => { tira(de); if (!de) { for (const b of document.querySelectorAll('[aria-expanded=true]')) b.setAttribute('aria-expanded', 'false'); if (E.mostra) { E.guia = E.modo === 'licao' && passo() === 2 ? GUIA : null; E.mostra = null; marcaGuia(); } } };
  const naTrilha = (codigos) => !!E.guia && codigos.every((c, i) => E.guia[i] === c);
  const marcaGuia = () => { $('tres').classList.toggle('guia', !!E.guia); for (const b of $('menus').children) b.classList.toggle('guia', naTrilha([b.dataset.c])); };
  const abreMenu = (itens, trilha, ancora, nivel, titulo) => {
    const gaveta = estreita.matches; tira(gaveta ? 0 : nivel);
    const m = cria('div', 'slip'); m.setAttribute('role', 'menu');
    if (titulo && gaveta) { const v = botao('mi volta', titulo, () => { const acima = trilha.slice(0, -1); acima.length ? abreMenu(acima.reduce((l, c) => l.find((x) => x && x.c === c).sub, MENUS), acima, ancora, 0, tituloDe(acima)) : abreMenu(MENUS, [], ancora, 0); }, 'chevl'); v.setAttribute('role', 'menuitem'); v.setAttribute('aria-label', `${T.voltarMenu}: ${titulo}`); m.append(v); }
    for (const x of itens) {
      if (!x) { m.append(cria('hr')); continue; }
      const t = [...trilha, x.c], b = cria('button', 'mi' + (naTrilha(t) ? ' guia' : ''), cria('span', '', x[lang]), x.sub ? icone('chevr') : null); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.tabIndex = -1;
      if (x.off) { b.setAttribute('aria-disabled', 'true'); b.title = T.desligado; }
      if (x.sub) b.setAttribute('aria-haspopup', 'menu');
      b.addEventListener('click', () => {
        if (x.off) recado(T.desligado);
        else if (x.sub) { abreMenu(x.sub, t, gaveta ? ancora : b, nivel + 1, x[lang]); }
        else if (E.mostra && naTrilha(t)) { const nome = x[lang].replace(/(\.\.\.|…)$/, ''); fechaMenus(); recado(x.c === 'fingering-text' ? T.p1c : T.aquiEsta(nome)); }
        else { fechaMenus(); x.c === 'fingering-text' ? digitacao() : parado(); }
      });
      if (!gaveta) b.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse') return; if (x.sub) abreMenu(x.sub, t, b, nivel + 1); else fechaMenus(nivel + 1); });
      m.append(b);
    }
    document.body.append(m); menusAbertos[gaveta ? 0 : nivel] = m;
    const r = ancora.getBoundingClientRect(), lado = nivel && !gaveta;
    let x = lado ? r.right - 1 : r.left, y = lado ? r.top - 5 : r.bottom;
    x = Math.min(x, innerWidth - m.offsetWidth - 8); y = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8));
    m.style.left = x + 'px'; m.style.top = y + 'px';
    m.addEventListener('keydown', (e) => teclaDoMenu(e, m, nivel));
    (m.querySelector('.guia') ?? m.querySelector('.mi:not(.volta)')).focus({ preventScroll: true });
    m.querySelector('.guia')?.scrollIntoView({ block: 'nearest' });
  };
  const tituloDe = (codigos) => { let l = MENUS, x; for (const c of codigos) { x = l.find((y) => y && y.c === c); l = x.sub; } return x[lang]; };
  const teclaDoMenu = (e, m, nivel) => {
    const lista = [...m.querySelectorAll('.mi')], i = lista.indexOf(document.activeElement), vai = (k) => { e.preventDefault(); lista[(k + lista.length) % lista.length].focus(); };
    if (e.key === 'ArrowDown') vai(i + 1); else if (e.key === 'ArrowUp') vai(i - 1); else if (e.key === 'Home') vai(0); else if (e.key === 'End') vai(-1);
    else if (e.key === 'ArrowRight' && document.activeElement.getAttribute('aria-haspopup')) { e.preventDefault(); document.activeElement.click(); }
    else if (e.key === 'ArrowLeft' && (nivel || m.querySelector('.volta'))) { e.preventDefault(); if (estreita.matches) m.querySelector('.volta')?.click(); else { fechaMenus(nivel); menusAbertos.at(-1)?.querySelector('.mi')?.focus(); } }
    else if (e.key === 'Tab') fechaMenus();
    e.stopPropagation(); if (e.key === 'Escape') { fechaMenus(); (estreita.matches ? $('tres') : $('menus').firstChild).focus(); }
  };
  const desenhaMenus = () => {
    $('menus').textContent = '';
    MENUS.forEach((x, k) => {
      const b = botao('b', x[lang], () => { const aberto = b.getAttribute('aria-expanded') === 'true'; fechaMenus(); if (!aberto) { abreMenu(x.sub, [x.c], b, 0); b.setAttribute('aria-expanded', 'true'); } });
      b.dataset.c = x.c; b.setAttribute('role', 'menuitem'); b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false'); b.tabIndex = k ? -1 : 0;
      b.addEventListener('pointerenter', () => { if (menusAbertos.length && b.getAttribute('aria-expanded') !== 'true' && !estreita.matches) b.click(); });
      b.addEventListener('keydown', (e) => { const p = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (p) $('menus').children[(k + p + MENUS.length) % MENUS.length].focus(); if (e.key === 'ArrowDown') { e.preventDefault(); b.click(); } });
      $('menus').append(b);
    });
    marcaGuia();
  };
  $('tres').addEventListener('click', () => { if (menusAbertos.length) { fechaMenus(); return; } abreMenu(MENUS, [], $('tres'), 0); $('tres').setAttribute('aria-expanded', 'true'); });
  document.addEventListener('pointerdown', (e) => { if (menusAbertos.length && !e.target.closest('.slip, .menus, .tres')) fechaMenus(); });
  const mostraNoMenu = (f) => { fechaBusca(false); fechaMenus(); E.guia = f.menu; E.mostra = f; marcaGuia(); const alvo = estreita.matches ? $('tres') : [...$('menus').children].find((b) => b.dataset.c === f.menu[0]); alvo.focus({ preventScroll: true });
    // Abre o caminho inteiro, menu por menu
    if (estreita.matches) { abreMenu(MENUS, [], alvo, 0); alvo.setAttribute('aria-expanded', 'true'); return; }
    let l = MENUS, anc = alvo; f.menu.slice(0, -1).forEach((c, i) => { l = l.find((x) => x && x.c === c).sub; abreMenu(l, f.menu.slice(0, i + 1), anc, i); anc = menusAbertos[i].querySelector('.guia'); }); alvo.setAttribute('aria-expanded', 'true'); };

  /* ---------- a busca ---------- */
  let deOnde = null, pilha = null, naTela = '';
  const abreBusca = (texto) => {
    fechaMenus(); deOnde = document.activeElement; $('painel').hidden = false; $('veu').hidden = false; const p = $('pedido');
    if (texto !== undefined) p.value = texto; p.focus(); p.select(); responde();
  };
  const fechaBusca = (volta = true) => { if ($('painel').hidden) return; $('painel').hidden = true; $('veu').hidden = true; if (volta) deOnde?.focus?.(); };
  const caminho = (f) => {
    const c = cria('span', 'caminho'), passos = f.caminho[lang];
    if (f.menu && estreita.matches) { const t = cria('span', 'pe tres-linhas', icone('menu')); t.setAttribute('aria-label', T.menu); t.setAttribute('role', 'img'); c.append(t); }
    passos.forEach((p, i) => { if (c.childNodes.length) c.append(icone('chevr')); c.append(cria('span', 'pe' + (i === passos.length - 1 ? ' ultimo' : ''), p)); });
    return c;
  };
  const linhaDe = (f) => { const b = cria('button', 'op', cria('b', '', f.nome[lang]), cria('span', 'serve', f.serve[lang]), cria('span', 'trilha', f.caminho[lang].slice(0, -1).join(' › ')), icone('chevr')); b.type = 'button'; b.addEventListener('click', () => mostra(f, 'escolha')); return b; };
  const demo = () => {
    const P = PARTITURA, f = cria('figure', 'demo'); let g = '';
    for (let i = 0; i < 4; i++) { const d = P.digitos[P.dedos[i]]; g += `<g transform="translate(${P.notas[i].x - d.x} 0)"><path class="dedo cai" style="--k:${i}" d="${d.d}"/></g>`; }
    f.innerHTML = `<svg viewBox="1190 1850 2640 800" role="img" aria-label="${T.demo}">${P.fundo}${P.notas.map((n) => `<path d="${n.d}"/>`).join('')}${g}</svg>`; return f;
  };
  const cabeca = (t, p) => [cria('h2', '', t), p ? cria('p', 'guia-p', p) : null];
  const pe = (outros) => { const d = cria('div', 'outras', cria('span', '', T.outras)); for (const f of outros) d.append(botao('texto', f.nome[lang], () => mostra(f, 'escolha'))); d.append(botao('texto', T.assuntosT, () => assuntos())); return d; };
  const mostra = (f, origem, outros = []) => {
    const R = $('resposta'), q = $('pedido').value.trim(), ehDigitacao = f.id === 'fingering-text', chave = [f.id, lang, estreita.matches].join();
    const lead = origem === 'busca' ? (Busca.limpa(q) === Busca.limpa(f.nome[lang]) ? T.chamaIgual : T.chama(q)) : T.chamaOutro;
    // A mesma resposta enquanto a pessoa ainda escreve: só a frase muda, e a animação não recomeça
    if (origem === 'busca' && naTela === chave && R.querySelector('.cartao')) { const c = R.querySelector('.chama'); if (c) c.textContent = lead; R.querySelector('.outras').replaceWith(pe(outros)); return; }
    naTela = origem === 'busca' ? chave : ''; R.textContent = ''; R.scrollTop = 0;
    const lado = cria('div', 'dito', cria('h2', 'oficial', f.nome[lang]), f.menu ? cria('p', 'chama', lead) : null, cria('p', 'serve', f.serve[lang]),
      cria('h3', '', ...comIcone(f.menu && estreita.matches ? T.ondeCel : T.onde)), caminho(f));
    if (ehDigitacao) lado.append(cria('div', 'botoes', botao('cheio principal', T.ensina, () => comecaLicao('licao')), botao('vazado', T.agora, () => { fechaBusca(false); digitacao(); })));
    else lado.append(cria('div', 'botoes', f.menu ? botao('cheio principal', T.noMenu, () => mostraNoMenu(f)) : null), cria('p', 'nota-p', T.soEsta));
    R.append(cria('div', 'cartao' + (ehDigitacao ? ' com-demo' : ''), lado, ehDigitacao ? cria('div', 'ao-lado', demo(), cria('ul', '', ...T.fatos.map((x) => cria('li', '', x)))) : null));
    if (pilha && origem === 'escolha') { const v = botao('texto voltar', pilha.assunto ? T.voltarAssuntos : T.voltar, pilha.volta, 'chevl'); R.prepend(v); v.focus({ preventScroll: true }); } else R.append(pe(outros));
  };
  const opcoes = (titulo, texto, lista, final, volta) => {
    const R = $('resposta'); R.textContent = ''; R.scrollTop = 0; pilha = { volta, assunto: final === 'assuntos' };
    R.append(cria('div', 'lista', ...cabeca(titulo, texto).filter(Boolean), cria('div', 'ops', ...lista.map(linhaDe)), botao('texto nenhuma', final === 'assuntos' ? T.voltarAssuntos : T.nenhuma, () => assuntos(), final === 'assuntos' ? 'chevl' : undefined)));
  };
  const assuntos = (q) => {
    const R = $('resposta'); R.textContent = ''; R.scrollTop = 0;
    R.append(cria('div', 'lista', ...cabeca(q ? T.nada : T.assuntosT, q ? T.nadaP(q) : T.assuntosP), cria('div', 'assuntos', ...Object.keys(ASSUNTOS).map((k) => botao('op so-nome', T.assuntos[k], () => { const abre = () => { opcoes(T.assuntos[k], '', ASSUNTOS[k].map((id) => porId.get(id)), 'assuntos', abre); foca('.lista h2'); }; abre(); }, 'chevr')))));
    if (!q) foca('.lista h2');
  };
  const responde = () => {
    const R = $('resposta'), q = $('pedido').value.trim(), r = Busca.procura($('pedido').value); $('limpar').hidden = !q; pilha = null;
    if (r.tipo === 'vazio') {
      R.textContent = ''; $('anuncio').textContent = '';
      R.append(cria('div', 'lista', ...cabeca(T.comeca, T.comecaP), cria('div', 'exemplos', ...T.exemplos.map((x) => botao('exemplo', x, () => { $('pedido').value = x; responde(); $('pedido').focus(); }, 'search')))));
      return;
    }
    if (r.tipo === 'certo') { mostra(r.achados[0], 'busca', r.outros); $('anuncio').textContent = T.anuncia.certo(r.achados[0].nome[lang]); }
    else if (r.tipo === 'duvida') { const uma = r.achados.length === 1; opcoes(uma ? T.duvidaUma : T.duvida, r.apagar ? T.apagarP : uma ? T.duvidaUmaP(q) : T.duvidaP(q), r.achados, '', () => { responde(); $('pedido').focus(); }); $('anuncio').textContent = T.anuncia.duvida(r.achados.length); }
    else if (r.tipo === 'naofaz') {
      R.textContent = ''; pilha = { volta: () => { responde(); $('pedido').focus(); } };
      R.append(cria('div', 'lista', ...cabeca(T.naofaz, r.achados[0].serve[lang]), cria('h3', '', T.caminhoQueHa), cria('div', 'ops', linhaDe(porId.get(r.achados[0].ajuda))), botao('texto nenhuma', T.assuntosT, () => assuntos()))); $('anuncio').textContent = T.anuncia.naofaz;
    } else { assuntos(q); $('anuncio').textContent = T.anuncia.nada; }
  };
  let espera;
  $('pedido').addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(responde, 140); });
  $('forma').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(espera); responde(); if (celular.matches) $('pedido').blur(); $('resposta').querySelector('.principal, .op')?.focus({ preventScroll: true }); });
  $('limpar').addEventListener('click', () => { $('pedido').value = ''; responde(); $('pedido').focus(); });
  $('fechar').addEventListener('click', () => fechaBusca()); $('veu').addEventListener('click', () => fechaBusca());
  for (const b of document.querySelectorAll('[data-abre]')) b.addEventListener('click', () => abreBusca());
  $('painel').addEventListener('keydown', (e) => {
    const fila = [$('pedido'), ...$('resposta').querySelectorAll('button')], i = fila.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); fechaBusca(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); fila[Math.max(0, Math.min(fila.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus(); }
    else if (e.key === 'Tab') { const todos = [...$('painel').querySelectorAll('input, button:not([hidden])')], a = todos[0], z = todos.at(-1); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    e.stopPropagation();
  });

  /* ---------- teclado da partitura ---------- */
  document.addEventListener('keydown', (e) => {
    if (E.edita === null || e.ctrlKey || e.metaKey || e.altKey || !$('painel').hidden || menusAbertos.length) return;
    if (/^[1-5]$/.test(e.key)) escreve(e.key);
    else if (e.key === ' ') { e.preventDefault(); anda(1); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); anda(e.key === 'ArrowRight' ? 1 : -1); }
    else if (e.key === 'Backspace' || e.key === 'Delete') { delete E.dedos[E.edita]; E.dica = ''; atualiza(); }
    else if (e.key === 'Escape') { E.edita = null; if (E.modo) saiDaLicao(); else { atualiza(); recado(T.saiu); } }
    else if (e.key.length === 1) recado(T.soCinco);
  });
  // A barra de espaço solta não aperta o botão que ficou com o foco
  document.addEventListener('keyup', (e) => { if (e.key === ' ' && E.edita !== null && $('painel').hidden) e.preventDefault(); });
  $('inteira').addEventListener('click', () => { E.perto = false; E.edita = null; E.sel = null; atualiza(); });

  /* ---------- o cenário do app ---------- */
  const cenario = () => {
    const B = $('barra'); B.textContent = '';
    const sep = () => cria('i', 'sep'), ic = (n, extra = '') => { const b = botao('b ' + extra, '', parado, n); b.setAttribute('aria-label', n); b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); return b; };
    B.append(cria('div', 'areas', ...T.areas.map((a, i) => { const b = botao('area' + (i === 1 ? ' aqui' : ''), a, parado); b.tabIndex = -1; return b; }), sep(), cria('span', 'aba', T.obra)),
      cria('div', 'toca', ic('rewind'), ic('play', 'tocar'), ic('loop'), ic('metro'), ic('cog'), cria('span', 'leitura', '1.1'), cria('span', 'leitura bpm', icone('n4'), '= 120')),
      cria('div', 'fimb', ic('undo'), ic('redo'), sep(), ic('print'), (() => { const b = botao('exporta', T.exportar, parado, 'export'); b.tabIndex = -1; return b; })()), ic('pencil', 'lapis'));
    const N = $('notas'); N.textContent = '';
    for (const g of [['pencil'], ['n16', 'n8', 'n4', 'n2', 'n1'], ['rest'], ['flat', 'nat', 'sharp'], ['tie', 'slur'], ['plus', 'cog']]) { if (N.childNodes.length) N.append(sep()); N.append(...g.map((n) => ic(n))); }
    const R = $('trilho'); R.textContent = '';
    // No celular o trilho vai para baixo da busca, como no app
    celular.matches ? document.querySelector('.na-base').after(R) : document.querySelector('.corpo').prepend(R);
    const cel = celular.matches, icones = cel ? ['pal', 'prop', 'mixer', 'piano', 'more'] : ['pal', 'instr', 'prop', 'sel', 'hist', 'mixer', 'piano', 'drum'];
    (cel ? T.trilhoCel : T.trilho).forEach((t, i) => { const b = botao('item', t, parado, icones[i]); b.tabIndex = -1; R.append(b); });
  };
  const veste = () => {
    T = TEXTOS[lang]; document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en'; document.title = T.pergunta;
    for (const e of document.querySelectorAll('[data-t]')) e.textContent = T[e.dataset.t];
    for (const e of document.querySelectorAll('[data-l]')) e.setAttribute('aria-label', T[e.dataset.l]);
    $('pedido').placeholder = T.pergunta;
    for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
    fechaMenus(); cenario(); desenhaMenus(); E.dica = ''; desenhaFolha(); desenhaLicao(); enquadra(true); if (!$('painel').hidden) responde();
  };
  for (const b of document.querySelectorAll('[data-lang]')) b.addEventListener('click', () => { lang = b.dataset.lang; try { localStorage.setItem('busca-lang', lang); } catch { /* sem armazenamento */ } veste(); });
  veste();
  const mesa = $('mesa'); const olho = new ResizeObserver(() => enquadra(true)); olho.observe(mesa);
  for (const q of [estreita, folhaBaixa, celular]) q.addEventListener('change', () => { fechaMenus(); cenario(); desenhaLicao(); if (!$('painel').hidden) responde(); });
}
