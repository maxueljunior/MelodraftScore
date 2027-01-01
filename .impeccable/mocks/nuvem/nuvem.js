// L84: os estados do desenho. O endereço diz qual: #a-menu, #b-lugar... Com ?od no endereço, o serviço é o OneDrive; com ?de, os botões em alemão.
const $ = (s, r = document) => r.querySelector(s);
const q = new URLSearchParams(location.search);
const od = q.has('od'), de = q.has('de');
const SVC = od ? 'OneDrive' : 'Google Drive', WHO = od ? 'Microsoft' : 'Google', THE = od ? 'a Microsoft' : 'o Google', OF = od ? 'da Microsoft' : 'do Google';
const T = (pt, g) => (de ? g : pt);
const app = $('#app'), phone = innerWidth <= 600, touch = innerWidth <= 1100;
const svg = (id, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const CLOUD = 'M5.6 15.5a3.4 3.4 0 0 1-.4-6.75 4.9 4.9 0 0 1 9.4-1 3.9 3.9 0 0 1 .2 7.75z';
$('.sprite defs').insertAdjacentHTML('beforeend', `
<symbol id="i-cloud" viewBox="0 0 20 20"><path d="${CLOUD}"/></symbol>
<symbol id="i-cloud-ok" viewBox="0 0 20 20"><path d="${CLOUD}M7.6 11.7l1.7 1.7 3.1-3.3"/></symbol>
<symbol id="i-cloud-dot" viewBox="0 0 20 20"><path d="${CLOUD}"/><circle cx="10" cy="11.7" r="1.9" fill="currentColor" stroke="none"/></symbol>
<symbol id="i-device" viewBox="0 0 20 20"><path d="M4 4.500h12v8.500H4zM2.500 16h15"/></symbol>
<symbol id="i-save" viewBox="0 0 20 20"><path d="M3.500 3.500h10l3 3v10h-13zM6.500 3.500v4h6v-4M6.500 16.500v-5h7v5"/></symbol>
<symbol id="i-eye" viewBox="0 0 20 20"><path d="M2.500 10S5.300 5 10 5s7.500 5 7.500 5-2.800 5-7.500 5-7.500-5-7.500-5z"/><circle cx="10" cy="10" r="2.200"/></symbol>
<symbol id="i-eye-off" viewBox="0 0 20 20"><path d="M2.500 10S5.300 5 10 5s7.500 5 7.500 5-2.800 5-7.500 5-7.500-5-7.500-5zM4 16.500l12-13"/></symbol>
<symbol id="i-folder" viewBox="0 0 20 20"><path d="M2.500 5h5l1.500 2h8.500v9h-15z"/></symbol>`);

const go = (s) => () => { location.hash = s; };
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const clean = [];
const add = (parent, node, where = 'beforeend') => { parent.insertAdjacentElement(where, node); clean.push(() => node.remove()); return node; };
const on = (root) => { root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', go(b.dataset.go))); return root; };

// --- as peças
function dialog(id, title, body, foot, cls = '') {
  const d = on(el(`<dialog class="dlg" id="${id}" aria-labelledby="${id}-t"><header class="dlg-head"><h2 id="${id}-t">${title}</h2><button class="b ic" type="button" aria-label="Fechar" title="Fechar">${svg('close')}</button></header><div class="dlg-body">${body}</div>${foot ? `<footer class="dlg-foot ${cls}">${foot}</footer>` : ''}</dialog>`));
  add(document.body, d);
  $('.dlg-head .b', d).addEventListener('click', go(app.dataset.area === 'home' ? 'inicio' : 'limpa'));
  d.showModal();
  (d.querySelector('.cloud-places button, .open-list button, .primary') ?? d.querySelector('.dlg-foot .btn') ?? $('.dlg-head .b', d)).focus();
  return d;
}
const btn = (text, goTo, primary) => `<button class="btn${primary ? ' primary' : ''}" type="button" data-go="${goTo}">${text}</button>`;
function problem(title, text, buttons) {
  const d = dialog('ask-dlg', title, `<p class="dlg-text">${text}</p>`, buttons.join(''), 'ask-foot');
  return d;
}
function toast(text) { const t = $('#toast'); t.textContent = text; clean.push(() => (t.textContent = '')); }
function slip(head, hint) {
  add(document.body, on(el(`<section class="slow-open" aria-labelledby="slip-t"><div class="slow-open-words" role="alert"><p class="slow-open-head" id="slip-t">${head}</p><p class="slow-open-hint">${hint}</p></div><div class="dlg-progress" data-busy aria-hidden="true"><span></span></div><button class="btn" type="button" data-go="limpa">Cancelar</button></section>`)));
}
const mi = (label, goTo, { k = '', icon = '', off, back, sub } = {}) => `<button type="button" role="menuitem" class="mi${back ? ' back' : ''}"${off ? ' aria-disabled="true"' : ''}${goTo ? ` data-go="${goTo}"` : ''}><span>${icon ? svg(icon) : ''}</span><span>${label}</span><span class="k">${k}</span><span>${sub ? svg('chevr') : ''}</span></button>`;
function pop(html, x, y, cls = '', right = false) {
  const m = add(document.body, on(el(`<div class="pop ${cls}" role="menu">${html}</div>`)));
  m.style.top = `${y}px`;
  m.style.left = `${Math.max(8, Math.min(right ? x - m.offsetWidth : x, innerWidth - m.offsetWidth - 8))}px`;
  m.querySelector('.mi')?.focus({ preventScroll: true });
  document.activeElement?.blur();
  return m;
}
const mark = (b) => { b.setAttribute('aria-expanded', 'true'); clean.push(() => b.setAttribute('aria-expanded', 'false')); };

// --- o nome da partitura, o lugar e o estado
const NAME = 'Amazing Grace.mscz';
function names(star, place) {
  document.querySelectorAll('.title-sel').forEach((b) => {
    const old = b.innerHTML;
    clean.push(() => (b.innerHTML = old));
    const sub = place ? `<span class="place-sub">${svg(star ? 'cloud-dot' : 'cloud-ok')}${SVC}</span>` : '';
    b.innerHTML = `<span class="place-two"><span class="title-name">${star ? '*' : ''}${NAME}</span>${sub}</span>${svg('chev')}`;
    b.setAttribute('aria-label', `${NAME}${place ? `, no ${SVC}, ${star ? 'mudanças não salvas' : 'salva'}` : star ? ', mudanças não salvas' : ''}`);
  });
  const tab = $('.tab[data-current]');
  if (tab) {
    $('[role=tab]', tab).textContent = `${star ? '*' : ''}${NAME}`;
    // (na direção B, o botão Salvar já diz o lugar)
    if (place && location.hash.startsWith('#a')) add(tab, el(svg(star ? 'cloud-dot' : 'cloud-ok', 'tab-cloud')), 'afterbegin');
  }
}
/** O botão Salvar da direção B, ao lado de Exportar (computador) */
function saveButton(star, place, open) {
  if (touch) return;
  const text = place ? (star ? T(`Salvar no ${SVC}`, `In ${SVC} speichern`) : T(`Salva no ${SVC}`, `In ${SVC} gespeichert`)) : T('Salvar', 'Speichern');
  const s = add($('.tool .btn.exp'), el(`<div class="save-split" role="group" aria-label="Salvar"><button class="btn" type="button" title="${text} (Ctrl+S)">${svg(place ? (star ? 'cloud-dot' : 'cloud-ok') : 'save')}<span>${text}</span></button><button class="btn" type="button" aria-haspopup="menu" aria-expanded="${!!open}" aria-label="Escolher onde salvar" title="Escolher onde salvar">${svg('chev')}</button></div>`), 'beforebegin');
  const list = $('.tablist'); list.scrollLeft = list.scrollWidth; // (a aba aberta fica à vista, como no app)
  s.firstElementChild.addEventListener('click', go(place ? 'b-de-novo' : 'limpa'));
  s.lastElementChild.addEventListener('click', go(place ? 'b-lugar-nuvem' : 'b-lugar'));
  return s;
}
function statusText(star) { // direção A, computador
  const st = $('.stat .msg');
  if (touch) return;
  const old = st.textContent; st.textContent = ''; clean.push(() => (st.textContent = old));
  add($('.stat'), el(`<span class="stat-place">${svg(star ? 'cloud-dot' : 'cloud-ok')}No ${SVC}: ${star ? 'mudanças não salvas' : 'salva'}</span>`), 'afterbegin');
}

// --- os textos que aparecem antes da janela do Google ou da Microsoft
const facts = (both) => `<ul class="cloud-facts">
<li>${svg('folder')}<span><b>${T('Fica na sua conta', 'Sie bleibt in Ihrem Konto')}</b><span>${T('Numa pasta chamada Melodraft. Não guardamos cópia.', 'In einem Ordner namens Melodraft. Wir behalten keine Kopie.')}</span></span></li>
<li>${svg('eye-off')}<span><b>${T('O resto continua fechado para nós', 'Alles andere bleibt für uns verschlossen')}</b><span>${both ? 'O Melodraft só vê as partituras que você usar com ele.' : od ? 'O Melodraft só vê a pasta Melodraft do seu OneDrive.' : T('O Melodraft só vê as partituras que você salvar ou abrir com ele.', 'Melodraft sieht nur die Partituren, die Sie damit speichern oder öffnen.')}</span></span></li>
<li>${svg('save')}<span><b>${T('Só salva quando você clica em Salvar', 'Gespeichert wird nur, wenn Sie auf Speichern klicken')}</b></span></li></ul>`;
const next = (both) => `<p class="cloud-next">${both ? 'Depois de escolher, entre na sua conta e permita. A sua senha não passa por nós.' : T(`Na janela ${OF}, entre na sua conta e permita. A sua senha não passa por nós.`, `Melden Sie sich im Fenster von ${WHO} an und erlauben Sie den Zugriff. Ihr Passwort sehen wir nie.`)}</p>`;
const how = `<button class="cloud-link" type="button" data-go="como">Como funciona</button>`;

function fileMenu() {
  const items = `${touch ? mi('Arquivo', '', { back: true, icon: 'chevl' }) : ''}${mi('Novo...', '', { k: 'Ctrl+Alt+N' })}${mi('Abrir...', '', { k: 'Ctrl+O' })}${mi('<b>Abrir da nuvem...</b>', 'a-abrir')}${mi('Abrir recentes', '', { sub: 1 })}${mi('Fechar', '', { k: 'Ctrl+Alt+W' })}<hr>${mi('Salvar', '', { k: 'Ctrl+S' })}${mi('Salvar como...', '', { k: 'Ctrl+Shift+S' })}${mi('<b>Salvar na nuvem...</b>', 'a-escolher')}${mi('Salvar outros', '', { sub: 1 })}${mi('Publicar online', '', { sub: 1 })}<hr>${mi('Convert file…', '')}${mi('Exportar…', '')}<hr>${mi('Propriedades do projeto', '')}${mi('Partes…', '')}<hr>${mi('Imprimir…', '', { k: 'Ctrl+P' })}`;
  const b = touch ? $('#menu1') : $('#menubar button');
  mark(b);
  const r = b.getBoundingClientRect();
  const m = pop(items, r.left, r.bottom - 1);
  m.querySelector('[data-go="a-escolher"]').classList.add('way');
}
function placeMenu(place, star) {
  const head = place
    ? `<p class="place-head">${svg(star ? 'cloud-dot' : 'cloud-ok')}<span><b>No ${SVC}</b><span>${star ? 'Há mudanças ainda não salvas' : 'Salva hoje, às 18:32'}</span></span></p>`
    : `<p class="place-head">${svg('page')}<span><b>${T('Ainda não foi salva', 'Noch nicht gespeichert')}</b><span>${T('Escolha onde guardar:', 'Wo soll sie liegen?')}</span></span></p>`;
  const rows = place
    ? `${mi(`Salvar no ${SVC}`, 'b-de-novo', { icon: 'cloud', k: 'Ctrl+S' })}<hr><p class="place-group">Salvar outra cópia</p>${mi('Neste aparelho', '', { icon: 'device' })}${mi(od ? 'No Google Drive' : 'No OneDrive', '', { icon: 'cloud' })}<hr>${mi('Como funciona e como desligar', 'como')}`
    : `${mi(T('Neste aparelho', 'Auf diesem Gerät speichern'), '', { icon: 'device', k: 'Ctrl+S' })}${mi(T('No Google Drive', 'In Google Drive speichern'), 'b-primeira', { icon: 'cloud' })}${mi(T('No OneDrive', 'In OneDrive speichern'), 'b-primeira', { icon: 'cloud' })}<hr>${mi(T('Como funciona', 'So funktioniert es'), 'como')}`;
  if (touch) {
    const b = [...document.querySelectorAll('.title-sel')].find((x) => x.offsetWidth);
    mark(b);
    const r = b.getBoundingClientRect();
    pop(`${head}${rows}<hr>${mi('Ode à Alegria.mscz', '')}${mi('Minueto em Sol.mscz', '')}<hr>${mi('Abrir...', '')}${mi('Fechar', '')}`, r.left, r.bottom - 1, 'place-pop');
  } else {
    const r = $('.save-split').getBoundingClientRect();
    pop(head + rows, r.right, r.bottom + 4, 'place-pop', true);
  }
}
/** A janela é do Google ou da Microsoft: aqui fica só o lugar dela, para entender o caminho */
function theirs(goTo, pick) {
  dialog('their-dlg', `Janela ${OF}`, `<div class="their"><p class="their-tag">Esta tela não é nossa</p><p>${pick ? `Aqui o Google mostra os arquivos da sua conta, e você escolhe um. O Melodraft só passa a ver o arquivo escolhido.` : `Aqui ${THE} pede para você entrar na sua conta e permitir o Melodraft. A aparência é a que ${od ? 'ela' : 'ele'} usa em todos os sites.`}</p></div>`, btn(pick ? 'Escolhi um arquivo' : 'Permiti', goTo, true));
}

const LIST = [['Amazing Grace.mscz', 'Hoje, 18:32'], ['Coral da escola, 2ª voz.mscz', 'Ontem, 20:05'], ['Minueto em Sol.mscz', '28 de dez.'], ['Valsa para a Helena.mscz', '19 de dez.']];
const thumb = () => $('#recent tbody img')?.src ?? '';
function homeTabs(sel) {
  const t = add($('.home-in .hd'), on(el(`<div class="from" role="tablist" aria-label="De onde abrir"><button type="button" role="tab" aria-selected="${sel === 0}" data-go="b-inicio">Recentes</button><button type="button" role="tab" aria-selected="${sel === 1}" data-go="b-abrir">${svg('cloud')}Google Drive</button><button type="button" role="tab" aria-selected="${sel === 2}" data-go="b-abrir">${svg('cloud')}OneDrive</button></div>`)), 'afterend');
  if (!sel) return t;
  [...$('.home-in[data-home=scores]').children].forEach((c) => { if (c !== t && !c.classList.contains('hd')) { const was = c.style.display; c.style.display = 'none'; clean.push(() => (c.style.display = was)); } });
  return t;
}
const tab = () => (od ? 2 : 1);
function recentsInCloud() { // nos recentes, onde cada uma mora
  const cell = $('#recent tbody tr td:nth-child(2)') ?? $('#recent tbody tr').children[1];
  add(cell, el(`<span class="where">${svg('cloud-ok')}${SVC}</span>`));
}

// --- os estados
const S = {
  limpa() { names(true); saveButton(true); },
  // Direção A: pelo menu Arquivo
  'a-partitura'() { names(true); },
  'a-menu'() { names(true); fileMenu(); },
  'a-escolher'() { names(true); dialog('cloud-dlg', 'Salvar na nuvem', `<div class="cloud-places"><button type="button" data-go="a-janela">${svg('cloud')}<span><b>Google Drive</b><small>Com a sua conta do Google</small></span>${svg('chevr')}</button><button type="button" data-go="a-janela">${svg('cloud')}<span><b>OneDrive</b><small>Com a sua conta da Microsoft</small></span>${svg('chevr')}</button></div>${facts(true)}${next(true)}`, `<button class="cloud-link dlg-left" type="button" data-go="como">Como funciona</button>${btn('Cancelar', 'a-partitura')}`); },
  'a-janela'() { names(true); theirs('a-salva'); },
  'a-salva'() { names(false, 1); statusText(false); toast(`Salva no ${SVC}, na pasta Melodraft.`); },
  'a-mudou'() { names(true, 1); statusText(true); },
  'a-de-novo'() { names(false, 1); statusText(false); toast(`Salva no ${SVC}.`); },
  'a-inicio'() { home(); add($('#open'), on(el(`<button class="btn" type="button" data-go="a-abrir">${svg('cloud')}<span>Abrir da nuvem…</span></button>`)), phone ? 'afterend' : 'beforebegin'); if (phone) { const b = $('#open').nextElementSibling; b.style.gridColumn = '1 / -1'; b.style.width = '100%'; } recentsInCloud(); },
  'a-abrir'() { S['a-inicio'](); dialog('open-dlg', 'Abrir da nuvem', `<div class="open-cols"><div class="open-side" role="tablist" aria-label="Serviço"><button type="button" role="tab" aria-selected="${!od}">${svg('cloud')}Google Drive</button><button type="button" role="tab" aria-selected="${od}">${svg('cloud')}OneDrive</button></div><div><ul class="open-list">${LIST.map(([n, d]) => `<li><button type="button" data-go="a-salva">${svg('page')}<b>${n}</b><span>${d}</span></button></li>`).join('')}</ul><div class="open-more"><p class="cloud-note">São as partituras que você já usou com o Melodraft.</p><button class="cloud-link" type="button" data-go="picker">Procurar outra no Google Drive…</button></div></div></div>`, `<button class="cloud-link dlg-left" type="button" data-go="como">Como funciona</button>${btn('Cancelar', 'a-inicio')}`); },
  // Direção B: pelo nome da partitura e pelo botão Salvar
  'b-partitura'() { names(true); saveButton(true); },
  'b-lugar'() { names(true); saveButton(true, 0, 1); placeMenu(0, true); },
  'b-primeira'() { names(true); saveButton(true); dialog('cloud-dlg', T(`Salvar no ${SVC}`, `In ${SVC} speichern`), facts() + next(), `<button class="cloud-link dlg-left" type="button" data-go="como">${T('Como funciona', 'So funktioniert es')}</button>${btn(T('Cancelar', 'Abbrechen'), 'b-partitura')}${btn(T(`Continuar n${THE}`, `Weiter zu ${WHO}`), 'b-janela', true)}`); },
  'b-janela'() { names(true); saveButton(true); theirs('b-salva'); },
  'b-salva'() { names(false, 1); saveButton(false, 1); toast(`Salva no ${SVC}, na pasta Melodraft.`); },
  'b-mudou'() { names(true, 1); saveButton(true, 1); },
  'b-lugar-nuvem'() { names(true, 1); saveButton(true, 1, 1); placeMenu(1, true); },
  'b-de-novo'() { names(false, 1); saveButton(false, 1); toast(`Salva no ${SVC}.`); },
  'b-inicio'() { home(); homeTabs(0); recentsInCloud(); },
  'b-abrir'() { home(); add(homeTabs(tab()), on(el(`<section class="from-first"><h2>Abrir do ${SVC}</h2>${facts()}${next()}${btn(`Continuar n${THE}`, 'b-lista', true)} ${how}</section>`)), 'afterend'); },
  'b-lista'() { home(); const t = homeTabs(tab()); const r = phone ? '<th><span class="vh">Modificada</span></th>' : '<th class="lab">Modificada</th>'; const sec = add(t, on(el(`<section><div class="from-bar"><p class="cloud-note">${od ? 'As partituras da pasta Melodraft do seu OneDrive. Para abrir outra, ponha o arquivo nessa pasta.' : 'As partituras que você já usou com o Melodraft.'}</p>${od ? how : '<button class="btn" type="button" data-go="picker">Procurar outra no Google Drive…</button>'}</div><table class="tbl"><thead><tr><th></th><th class="lab">Nome</th>${r}</tr></thead><tbody></tbody></table></section>`)), 'afterend'); const row = $('#recent tbody tr'); LIST.forEach(([n, d]) => { const c = row.cloneNode(true); c.children[1].querySelectorAll('.where').forEach((x) => x.remove()); const leaf = [...c.children[1].querySelectorAll('*')].reverse().find((x) => x.textContent.trim()) ?? c.children[1]; leaf.textContent = n; if (c.children[2]) c.children[2].textContent = d; if (c.children[3]) c.children[3].remove(); c.addEventListener('click', go('b-salva')); $('tbody', sec).append(c); }); },
  picker() { S['b-lista'](); theirs('b-salva', true); },
  inicio() { S['b-inicio'](); },
  // Os problemas (na direção recomendada)
  'p-espera'() { S['b-mudou'](); slip(`Confirme na janela ${OF}`, 'A permissão dura pouco tempo, por segurança. Assim que você confirmar, a partitura é salva.'); },
  'p-bloqueada'() { S['b-mudou'](); problem(`O navegador bloqueou a janela ${OF}`, `A partitura ainda não foi salva no ${SVC}. Clique em Abrir a janela. Se ela não aparecer, permita janelas pop-up para app.melodraft.com no navegador.`, [btn('Salvar neste aparelho', 'limpa'), btn('Abrir a janela', 'p-espera', true)]); },
  'p-recusada'() { S['b-partitura'](); problem('Faltou a permissão', `A janela ${OF} foi fechada antes de permitir, e a partitura não foi salva no ${SVC}.<br><br>A conta é da escola ou do trabalho? Talvez quem cuida dela precise liberar o Melodraft antes.`, [btn('Salvar neste aparelho', 'limpa'), btn('Tentar de novo', 'b-janela', true)]); },
  'p-internet'() { S['b-mudou'](); problem('Sem internet', `A partitura não foi salva no ${SVC}. Ela continua aberta aqui, com as suas mudanças. Quando a internet voltar, salve de novo.`, [btn('Salvar neste aparelho', 'limpa'), btn('Tentar de novo', 'b-de-novo', true)]); },
  'p-cheio'() { S['b-mudou'](); problem(`O seu ${SVC} está cheio`, `A partitura não foi salva lá. Libere espaço no ${SVC} e tente de novo, ou guarde-a neste aparelho.`, [btn('Tentar de novo', 'b-de-novo'), btn('Salvar neste aparelho', 'limpa', true)]); },
  'p-mudada'() { S['b-mudou'](); problem(T('Há outra versão desta partitura', 'Es gibt eine andere Version dieser Partitur'), T(`Ela foi salva no ${SVC} hoje, às 18:47, por outro aparelho ou outra pessoa, depois que você a abriu aqui.<br><br>Salvar uma cópia guarda as duas. Substituir apaga o que foi mudado lá.`, `Sie wurde heute um 18:47 auf einem anderen Gerät in ${SVC} gespeichert, nachdem Sie sie hier geöffnet haben.<br><br>Mit einer Kopie bleiben beide erhalten. Beim Ersetzen gehen die Änderungen dort verloren.`), [btn(T('Substituir a de lá', 'Dortige ersetzen'), 'b-de-novo'), btn(T('Salvar uma cópia', 'Kopie speichern'), 'b-de-novo', true)]); },
  'p-apagada'() { S['b-mudou'](); problem(`Esta partitura não está mais no ${SVC}`, 'O arquivo foi apagado, ou o Melodraft não pode mais vê-lo. A partitura continua aberta aqui, inteira.', [btn('Salvar neste aparelho', 'limpa'), btn(`Salvar de novo no ${SVC}`, 'b-salva', true)]); },
  // A privacidade e como funciona
  como(open) {
    S['b-partitura']();
    const more = [
      ['Onde o arquivo fica?', 'Na sua conta, numa pasta chamada Melodraft. Ele vai do seu navegador direto para o Google ou a Microsoft, sem passar pelos nossos servidores. É um arquivo comum: você pode baixar, copiar ou apagar quando quiser.'],
      ['Quando ele é salvo?', 'Só quando você clica em Salvar. Não é sincronização: se você mudar a partitura em outro aparelho, abra-a de novo aqui para ver a mudança. Entre um clique e outro, a cópia automática fica neste aparelho.'],
      ['Posso usar a conta da escola ou do trabalho?', 'Depende de quem cuida da conta. Às vezes é preciso liberar o Melodraft antes. No Google, a escola sempre precisa liberar para alunos com menos de 18 anos.'],
      ['Como desligo?', 'O Melodraft esquece a sua conta neste aparelho. As partituras que já estão lá continuam lá. Para tirar a permissão também na Microsoft, abra a página da sua conta.', '<button class="btn" type="button">Desligar o Google Drive</button>'],
    ];
    dialog('how-dlg', 'Como funciona com Google Drive e OneDrive', `<div class="how-see"><section><h3>O que o Melodraft vê</h3><ul><li>${svg('check')}<span>No Google Drive, só as partituras que você salvou ou abriu com ele</span></li><li>${svg('check')}<span>No OneDrive, só a pasta Melodraft</span></li></ul></section><section><h3>O que ele não vê</h3><ul><li>${svg('close')}<span>Os seus outros arquivos e fotos</span></li><li>${svg('close')}<span>Os seus e-mails e contatos</span></li><li>${svg('close')}<span>A sua senha</span></li></ul></section></div>${more.map(([h, p, b], i) => `<details class="how-more"${open === true && (i === 1 || i === 3) ? ' open' : ''}><summary>${h}${svg('chev')}</summary><p>${p}</p>${b ?? ''}</details>`).join('')}`, btn('Entendi', 'limpa', true));
  },
  'como-mais'() { S.como(true); const b = $('#how-dlg .dlg-body'); b.scrollTop = b.scrollHeight; },
};
function home() {
  app.dataset.area = 'home';
  document.querySelectorAll('[data-area-go]').forEach((b) => { const was = b.getAttribute('aria-current'); b.toggleAttribute('aria-current', false); if (b.dataset.areaGo === 'home') b.setAttribute('aria-current', 'page'); clean.push(() => (was === null ? b.removeAttribute('aria-current') : b.setAttribute('aria-current', was))); });
  clean.push(() => (app.dataset.area = 'score'));
}
function show() {
  while (clean.length) clean.pop()();
  (S[location.hash.slice(1)] ?? S['b-partitura'])();
  document.body.dataset.state = location.hash.slice(1);
}
// O que já existe no app continua igual: Ctrl+S salva onde a partitura mora
addEventListener('keydown', (e) => { if (e.ctrlKey && e.key === 's') { e.preventDefault(); location.hash = /^#a/.test(location.hash) ? 'a-de-novo' : 'b-de-novo'; } });
document.addEventListener('click', (e) => {
  if (e.target.closest('.pop, dialog, .slow-open')) return;
  const a = location.hash.startsWith('#a');
  if (e.target.closest('#menubar button, #menu1')) location.hash = 'a-menu';
  else if (e.target.closest('.title-sel') && !a) location.hash = /nuvem|salva|novo|mudou/.test(location.hash) ? 'b-lugar-nuvem' : 'b-lugar';
  else if (e.target.closest('[data-area-go=home], #logo')) location.hash = a ? 'a-inicio' : 'b-inicio';
  else if (e.target.closest('[data-area-go=score]')) location.hash = a ? 'a-partitura' : 'b-partitura';
});
addEventListener('hashchange', show);
show();
