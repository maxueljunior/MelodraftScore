import { readFileSync } from 'node:fs';
const D = import.meta.dirname;
export const css = readFileSync(D + '/hooks.css', 'utf8');
export const inline = (n) => 'data:image/svg+xml;base64,' + readFileSync(`${D}/art/${n}.svg`).toString('base64');
export const file = (n) => `art/${n}.svg`;
const img = (a, n) => `<img src="${a(n)}" alt="">`;
export const KINDS = [['Musicista', 'violin-wine'], ['Professor(a)', 'guitar-green'], ['Banda', 'accordion-mustard'], ['Escola', 'piano-green'], ['Luthier', 'luthier-cream']];
export const A = (a) => `<section class="vt vtA" aria-labelledby="vtA-h"><div class="in"><div class="say"><h2 id="vtA-h">Apareça na Vitrine</h2><p>Uma página só sua, com foto, contatos e o que você toca. É para alunos e bandas encontrarem você.</p>
<form><label>Veja como fica: escreva seu nome<input id="vtA-n" maxlength="40" placeholder="Seu nome ou o da banda" autocomplete="off"></label><div class="ks" role="group" aria-label="O que você é">${KINDS.map(([k], i) => `<button type="button" aria-pressed="${!i}">${k}</button>`).join('')}</div><button class="go" type="submit">Publicar meu perfil</button><small>Grátis. Só quem publica cria conta: o editor continua sem cadastro.</small></form></div>
<div class="wall"><div class="t n1">${img(a, 'piano-cobalt')}</div><div class="t n2">${img(a, 'trumpet-sky')}</div><div class="t n3">${img(a, 'disc-cobalt')}</div><div class="t n4">${img(a, 'pandeiro-ink')}</div><div class="t n5">${img(a, 'score-sky')}</div><div class="t you">${img(a, 'violin-wine')}<div class="tg"><b>Seu nome</b><span>Musicista</span></div></div><div class="t n6">${img(a, 'mic-wine')}</div><div class="t n7">${img(a, 'studio-ink')}</div><div class="t n8">${img(a, 'drum-mustard')}</div><div class="t n9">${img(a, 'flute-green')}</div></div></div></section>`;
export const B = (a) => `<section class="vt vtB" aria-labelledby="vtB-h"><div class="hd"><div><h2 id="vtB-h">Mostre a sua música</h2><p>A Vitrine é a página de quem faz música: alunos, bandas e público encontram você. Grátis.</p></div><div class="bt"><a class="go" href="#">Publicar meu perfil</a><a class="ln" href="#">Ver a Vitrine</a></div></div>
<ul>${[['Musicistas', 'violin-wine'], ['Professores', 'guitar-green'], ['Bandas', 'accordion-mustard'], ['Escolas', 'piano-cobalt'], ['Luthiers', 'luthier-cream']].map(([k, n]) => `<li class="t">${img(a, n)}<div class="tg"><b>${k}</b></div></li>`).join('')}</ul></section>`;
export const C = (a) => `<section class="vt vtC"><div class="t">${img(a, 'violin-wine')}<div class="tg"><i></i><i></i></div></div><div class="tx"><h3>Partitura pronta! Agora mostre você.</h3><p>Ponha seu nome na Vitrine: alunos, bandas e outros músicos encontram você. É grátis.</p><div class="r"><a>Publicar perfil</a><a>Agora não</a></div></div><button class="x" aria-label="Fechar"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 4l12 12M16 4L4 16"/></svg></button></section>`;
export const E = (a) => `<aside class="vt vtE"><div class="t">${img(a, 'guitar-cream')}</div><div class="tx"><h2>Você dá aula?</h2><p>Apareça para quem procura professor na sua cidade ou online. Grátis, na Vitrine do Melodraft.</p><a class="go" href="#">Publicar meu perfil</a></div></aside>`;
export const S = (a) => `<div class="vt vtS"><h2>Estou na Vitrine do Melodraft</h2><div class="t">${img(a, 'violin-wine')}<div class="tg"><b>Ana Exemplo</b><span>Musicista, Recife</span></div></div><p class="ad">vitrine.melodraft.com/p/ana-exemplo</p></div>`;
/** Version A at work. */
export const wire = (art) => {
  const s = document.querySelector('.vtA'), [b, k] = [s.querySelector('.you b'), s.querySelector('.you span')], pic = s.querySelector('.you img');
  s.querySelector('input').addEventListener('input', (e) => (b.textContent = e.target.value.trim() || 'Seu nome'));
  s.querySelectorAll('.ks button').forEach((x) => x.addEventListener('click', () => { s.querySelectorAll('.ks button').forEach((y) => y.setAttribute('aria-pressed', y === x)); k.textContent = x.textContent; pic.src = art[x.textContent]; }));
  s.querySelector('form').addEventListener('submit', (e) => e.preventDefault());
};
