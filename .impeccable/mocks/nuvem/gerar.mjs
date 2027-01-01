// Monta index.html (uma página só, sem arquivos de fora) com as capturas de capturas/. Uso: node .impeccable/mocks/nuvem/gerar.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url);
const b64 = (p) => readFileSync(new URL(p, here)).toString('base64');
const DEV = { computador: [1200, 750, 'no computador'], tablet: [656, 944, 'no tablet'], celular: [390, 664, 'no celular'] };
// No computador, a tela inteira ficaria pequena demais lado a lado: aparece a parte que interessa, e a inteira ao clicar (x, y de 0 a 1)
const CROP = { 'a-menu': [0, 0], 'b-lugar': [1, 0], 'a-salva': [0, 1], 'b-salva': [1, 0], 'a-mudou': [0, 1], 'b-lugar-nuvem': [1, 0], 'a-inicio': [0.35, 0], 'b-inicio': [0.1, 0], 'b-lista': [0.35, 0], 'b-lista-od': [0.1, 0], 'p-espera': [0.5, 1] };
const shot = (state, alt) => `<button class="shot" type="button" style="--x:${(CROP[state] ?? [0.5, 0.5])[0]};--y:${(CROP[state] ?? [0.5, 0.5])[1]}" aria-label="Ampliar: ${alt}">${Object.entries(DEV).map(([d, [w, h, where]]) => `<img data-dev="${d}" width="${w}" height="${h}" alt="${alt}, ${where}" src="data:image/webp;base64,${b64(`capturas/${d}-${state}.webp`)}">`).join('')}</button>`;
const fig = (state, title, text, cls = '') => `<figure class="${cls}">${shot(state, title)}<figcaption><b>${title}</b> ${text}</figcaption></figure>`;
const pair = (h, a, b) => `<section class="step"><h3>${h}</h3><div class="pair">${fig(...a, 'a')}${fig(...b, 'b')}</div></section>`;
const ref = (href, name, what) => `<li><a href="https://21st.dev/ref/${href}" target="_blank" rel="noopener">${name}</a>: ${what}</li>`;

const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Google Drive e OneDrive no Melodraft: os desenhos</title>
<style>
@font-face { font-family: 'Archivo Variable'; src: url(data:font/woff2;base64,${b64('../leve/archivo-latin-wdth-normal.woff2')}) format('woff2'); font-weight: 100 900; font-stretch: 62% 125%; }
:root { --jacket: #1f3e9e; --ink: #0d1120; --soft: #3c4256; --paper: #eeeae0; --card: #f7f5ee; --sticker: #ff7a33; --rule: rgb(13 17 32 / 22%); }
* { box-sizing: border-box; }
::selection { background: var(--jacket); color: #fff; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 400 17px/1.55 'Archivo Variable', Archivo, 'Arial Narrow', sans-serif; accent-color: var(--jacket); }
.in { max-width: 1240px; margin: 0 auto; padding: 0 24px; }
p { max-width: 68ch; margin: 0 0 16px; }
h1, h2, h3 { margin: 0; line-height: 1.1; text-wrap: balance; }
h1, h2 { font-weight: 850; font-variation-settings: 'wdth' 76; }
h1 { font-size: clamp(36px, 3.6vw, 52px); max-width: 24ch; }
h2 { font-size: clamp(22px, 2.6vw, 38px); margin: 0 0 24px; }
h3 { font-size: 20px; font-weight: 800; margin: 0 0 14px; }
a { color: var(--jacket); text-underline-offset: 3px; font-weight: 650; }
:focus-visible { outline: 3px solid var(--sticker); outline-offset: 3px; }
header { background: var(--jacket); color: #fff; padding: 56px 0 48px; }
header p { margin: 20px 0 0; font-size: 20px; color: #e4eafa; }
main > section { padding: 56px 0; }
main > section + section { border-top: 2px solid var(--ink); }
.pick { position: sticky; top: 0; z-index: 2; background: var(--ink); color: var(--card); }
.pick { padding: 8px 0; }
.pick .in { display: flex; flex-wrap: wrap; align-items: center; gap: 0 16px; }
.pick fieldset { display: flex; margin: 0; padding: 0; border: 0; min-width: 0; }
.pick legend { float: left; padding: 11px 16px 0 0; }
.pick label { display: inline-flex; align-items: center; min-height: 48px; padding: 0 16px; font-weight: 750; cursor: pointer; }
.pick input { position: absolute; opacity: 0; }
.pick label:has(:checked) { background: var(--card); color: var(--ink); }
.pick label:has(:focus-visible) { outline: 3px solid var(--sticker); outline-offset: -3px; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px 48px; margin: 0 0 32px; }
.two h3 { padding-bottom: 10px; border-bottom: 2px solid var(--ink); }
.rec { background: var(--card); border: 2px solid var(--ink); padding: 24px 28px; margin: 0 0 32px; }
.rec p:last-child { margin: 0; }
.rec h3 { margin-bottom: 8px; }
table { border-collapse: collapse; width: 100%; max-width: 860px; margin: 0 0 20px; font-variant-numeric: tabular-nums; }
th, td { padding: 10px 16px 10px 0; border-bottom: 1px solid var(--rule); text-align: left; vertical-align: top; }
thead th { border-bottom: 2px solid var(--ink); }
tbody th { font-weight: 500; }
.step { margin: 48px 0 0; }
.pair, .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; align-items: start; }
.grid { gap: 48px 32px; margin-top: 32px; }
body[data-dev='tablet'] :is(.pair, .grid) { max-width: 1000px; }
body[data-dev='celular'] :is(.pair, .grid) { max-width: 820px; }
body[data-dev='celular'] .grid { grid-template-columns: repeat(3, 1fr); max-width: none; }
figure { margin: 0; }
.shot { display: block; width: 100%; padding: 0; border: 1px solid var(--ink); background: var(--card); cursor: zoom-in; }
.shot img, .big img { display: none; width: 100%; height: auto; }
body[data-dev='computador'] img[data-dev='computador'], body[data-dev='tablet'] img[data-dev='tablet'], body[data-dev='celular'] img[data-dev='celular'] { display: block; }
body[data-dev='computador'] .shot { aspect-ratio: 16 / 10; overflow: hidden; }
body[data-dev='computador'] .shot img { width: 170%; max-width: none; margin: calc(var(--y) * -43.75%) 0 0 calc(var(--x) * -70%); }
figcaption { max-width: 60ch; margin: 12px 0 0; font-size: 16px; line-height: 1.5; color: var(--soft); }
figcaption b { color: var(--ink); }
.a figcaption::before, .b figcaption::before { content: 'Direção A'; display: inline-block; margin: 0 8px 0 0; padding: 0 8px; border: 1px solid var(--ink); color: var(--ink); font-size: 14px; font-weight: 750; }
.b figcaption::before { content: 'Direção B'; background: var(--ink); color: var(--card); }
ul, ol { max-width: 72ch; margin: 0 0 16px; padding-left: 22px; }
li { margin: 0 0 10px; }
.big { width: min(96vw, 1200px); max-width: none; max-height: 96vh; padding: 8px 8px 12px; border: 2px solid var(--ink); background: var(--card); }
.big::backdrop { background: rgb(13 17 32 / 70%); }
.big img { cursor: zoom-out; }
body[data-dev='tablet'] .big { width: min(96vw, 656px); }
body[data-dev='celular'] .big { width: min(96vw, 390px); }
.big form { position: sticky; top: 0; display: flex; justify-content: flex-end; background: var(--ink); }
.big button { min-height: 44px; padding: 0 20px; border: 0; background: none; color: var(--card); font: inherit; font-weight: 750; cursor: pointer; }
@media (max-width: 760px) {
  .two, .pair, .grid, body[data-dev='celular'] .grid { grid-template-columns: 1fr; }
  .in { padding: 0 16px; }
  main > section { padding: 40px 0; }
  .pick legend { display: none; }
  .pick .in { padding: 0 8px; }
  .pick label { padding: 0 14px; }
  .rec { padding: 20px; }
  h2 { font-size: 26px; }
}
</style>
</head>
<body data-dev="computador">
<header><div class="in">
<h1>Google Drive e OneDrive no Melodraft</h1>
<p>Dois jeitos de salvar e abrir partituras na conta da própria pessoa. São desenhos: nada disso funciona ainda. Falta você escolher um.</p>
</div></header>
<div class="pick"><div class="in"><fieldset><legend>Ver as telas</legend>
<label><input type="radio" name="dev" value="computador" checked>Computador</label><label><input type="radio" name="dev" value="tablet">Tablet</label><label><input type="radio" name="dev" value="celular">Celular</label>
</fieldset></div></div>
<main>
<section><div class="in">
<h2>O que você precisa escolher</h2>
<div class="two">
<div><h3>A: pelo menu Arquivo</h3><p>A pessoa abre o menu, clica em “Salvar na nuvem” e escolhe o serviço numa janela. Para abrir, outra janela mostra as partituras dela.</p></div>
<div><h3>B: pelo nome da partitura e por um botão Salvar</h3><p>No computador, um botão Salvar fica sempre à vista, ao lado de Exportar. No tablet e no celular, é só tocar no nome da partitura. Para abrir, Google Drive e OneDrive ficam na própria tela Início.</p></div>
</div>
<div class="rec"><h3>Recomendo a B</h3><p>Quem nunca abriu um menu acha o caminho sozinho, e no celular são 2 toques em vez de 4. O mesmo lugar onde se escolhe também mostra, depois, onde a partitura está e se falta salvar.</p></div>
<table><thead><tr><th scope="col">Quantos cliques</th><th scope="col">A</th><th scope="col">B</th></tr></thead><tbody>
<tr><th scope="row">A primeira vez, no computador, até a janela do Google</th><td>3</td><td>3</td></tr>
<tr><th scope="row">Outra partitura depois disso, no computador</th><td>3</td><td>2</td></tr>
<tr><th scope="row">Outra partitura depois disso, no celular</th><td>4</td><td>2</td></tr>
<tr><th scope="row">Salvar de novo no mesmo arquivo, com o mouse</th><td>2</td><td>1</td></tr>
<tr><th scope="row">Salvar de novo, pelo teclado (Ctrl+S)</th><td>1</td><td>1</td></tr>
</tbody></table>
<p>Nas duas, quem salva no próprio aparelho continua com os mesmos cliques de hoje. A partitura também continua do mesmo tamanho na tela do celular.</p>
</div></section>

<section><div class="in">
<h2>Salvar, lado a lado</h2>
<p>Clique numa imagem para ver a tela inteira.</p>
${pair('Onde começa', ['a-menu', 'No menu Arquivo.', '“Salvar na nuvem” já existe ali, desligado. Passaria a funcionar.'], ['b-lugar', 'Num lugar só.', 'A lista diz que a partitura ainda não foi salva e mostra os três lugares.'])}
${pair('A primeira vez', ['a-escolher', 'Escolher e ler na mesma janela.', 'A explicação serve para os dois serviços.'], ['b-primeira', 'Três frases antes da janela do Google.', 'Só aparece na primeira vez.'])}
${pair('Logo depois de salvar', ['a-salva', 'O aviso fica embaixo.', 'No computador, na barra de baixo e com uma nuvem na aba. No tablet e no celular, sob o nome.'], ['b-salva', 'O próprio botão diz.', '“Salva no Google Drive”. No tablet e no celular, sob o nome.'])}
${pair('Depois de mudar uma nota', ['a-mudou', 'A nuvem troca o visto por um ponto.', 'O nome ganha o asterisco, como hoje.'], ['b-lugar-nuvem', 'O botão vira “Salvar no Google Drive”.', 'A lista também deixa guardar outra cópia em outro lugar.'])}
<p style="margin-top:40px">Entre a primeira vez e o “salva” aparece a janela do próprio Google ou da Microsoft, para entrar na conta e permitir. Ela não é nossa, e por isso não está desenhada aqui.</p>
</div></section>

<section><div class="in">
<h2>Abrir, lado a lado</h2>
${pair('A tela Início', ['a-inicio', 'Um botão a mais.', '“Abrir da nuvem”, junto dos outros.'], ['b-inicio', 'Três abas.', 'Recentes, Google Drive e OneDrive. Nas recentes, a partitura diz onde mora.'])}
${pair('Escolher a partitura', ['a-abrir', 'Uma janela com a lista.', 'O serviço se troca ao lado.'], ['b-lista', 'A lista na própria tela.', 'Igual à das recentes, sem abrir janela.'])}
</div></section>

<section><div class="in">
<h2>Se algo der errado</h2>
<p>Desenhado só na direção B. Todo aviso diz o que houve e o que fazer, e a partitura continua aberta com as mudanças.</p>
<div class="grid">
${fig('p-espera', 'A permissão venceu.', 'Isso vai ser comum: a do Google dura cerca de 1 hora. O clique em Salvar já abre a janela deles e, depois de confirmar, a partitura é salva.')}
${fig('p-bloqueada', 'O navegador bloqueou a janela.', 'Um clique tenta de novo.')}
${fig('p-recusada', 'A pessoa não permitiu.', 'O aviso lembra das contas de escola e de trabalho, que às vezes precisam de liberação.')}
${fig('p-internet', 'Sem internet.', 'Dá para guardar no aparelho enquanto isso.')}
${fig('p-cheio', 'Sem espaço lá.', 'Guardar no aparelho vira a escolha principal.')}
${fig('p-mudada', 'A partitura mudou em outro aparelho.', 'O botão principal é o que não perde nada: salvar uma cópia.')}
${fig('p-apagada', 'O arquivo foi apagado lá.', 'Um clique salva de novo.')}
</div>
</div></section>

<section><div class="in">
<h2>A privacidade, explicada para quem usa</h2>
<p>O essencial aparece primeiro. O resto fica em perguntas que se abrem com um clique. Chega-se aqui por “Como funciona”, que está em todas as telas da nuvem.</p>
<div class="grid">
${fig('como', 'O que o Melodraft vê e o que não vê.', 'À vista, sem clicar em nada.')}
${fig('como-mais', 'O resto, para quem quer saber.', 'Onde o arquivo fica, quando é salvo, contas de escola e como desligar.')}
</div>
</div></section>

<section><div class="in">
<h2>O OneDrive pede uma segunda escolha</h2>
<p>O Google deixa o app ver só os arquivos que a pessoa escolher. A Microsoft não oferece isso a um app como o nosso. Ela oferece duas opções:</p>
<ul>
<li><b>Só a pasta Melodraft (recomendo).</b> O app vê apenas uma pasta dele no OneDrive da pessoa. Para abrir uma partitura que está em outra pasta, ela move o arquivo para lá, ou baixa e abre pelo aparelho.</li>
<li><b>Todos os arquivos.</b> A pessoa abre de qualquer pasta, mas a Microsoft avisa que o Melodraft terá acesso total aos arquivos dela. Assusta, e contradiz o que prometemos sobre privacidade.</li>
</ul>
<p>Os desenhos seguem a primeira opção:</p>
<div class="grid">
${fig('b-primeira-od', 'A primeira vez no OneDrive.', 'Diz que só vemos a pasta Melodraft.')}
${fig('b-lista-od', 'Abrir do OneDrive.', 'Explica como abrir uma partitura de outra pasta.')}
</div>
</div></section>

<section><div class="in">
<h2>O que conferi nas regras do Google e da Microsoft</h2>
<ul>
<li>Em contas Google de escola, alunos com menos de 18 anos só conseguem usar depois que a escola liberar o Melodraft. Não há como contornar.</li>
<li>Em contas de trabalho ou escola da Microsoft, quem administra também pode bloquear. Falta testar com uma conta dessas.</li>
<li>O Google deixa usar o logotipo do Google Drive. A Microsoft exige licença para o do OneDrive. Para tratar os dois igual, usei só os nomes e uma nuvem nossa.</li>
<li>O nome tem de aparecer inteiro, “Google Drive”, e nunca só “Drive”.</li>
<li>Os botões principais foram testados em alemão, a língua mais comprida, e cabem nas três telas.</li>
</ul>
</div></section>

<section><div class="in">
<h2>De onde vieram as ideias</h2>
<p>Do 21st.dev aproveitei só a organização das telas, não as cores nem o estilo:</p>
<ul>
${ref('live-screen-manus/cff3968254951b24', 'Manus, menu de anexar', 'o aparelho e os serviços de nuvem na mesma lista curta.')}
${ref('live-screen-dovetail/78cb2b82f8426a06', 'Dovetail, menu de importar', 'cada serviço pelo nome, com uma linha curta embaixo.')}
${ref('live-screen-pitch/787059508d6c29a1', 'Pitch, mover para uma pasta', 'o botão diz o nome do lugar para onde vai.')}
${ref('live-screen-teachable/83aeaa708b8b2a57', 'Teachable, escolher um arquivo', 'os lugares de onde abrir, lado a lado.')}
${ref('live-screen-typeform/093c0b4f2e1a3971', 'Typeform, conectar o Google Sheets', 'explicar o acesso antes de pedir a permissão.')}
${ref('live-screen-arcade/a836019590296b6a', 'Arcade, confirmação', 'um aviso com uma pergunta e poucos botões.')}
</ul>
<p>Para o aviso de arquivo mudado em outro aparelho e para o estado de “salva”, a busca não trouxe nada que servisse. Esses seguem as janelas que o Melodraft já tem.</p>
</div></section>
</main>
<dialog class="big" aria-label="Imagem ampliada"><form method="dialog"><button>Fechar</button></form><div></div></dialog>
<script>
const big = document.querySelector('.big');
document.querySelectorAll('[name=dev]').forEach((r) => r.addEventListener('change', () => {
  // (a mesma tela continua à vista quando se troca o aparelho)
  const at = [...document.querySelectorAll('figure, h2')].find((e) => e.getBoundingClientRect().bottom > 60);
  const top = at?.getBoundingClientRect().top ?? 0;
  document.body.dataset.dev = r.value;
  if (at && scrollY > 200) scrollBy(0, at.getBoundingClientRect().top - top);
}));
document.querySelectorAll('.shot').forEach((b) => b.addEventListener('click', () => { big.lastElementChild.innerHTML = b.innerHTML; big.showModal(); big.scrollTop = 0; }));
big.lastElementChild.addEventListener('click', () => big.close());
</script>
</body>
</html>
`;
writeFileSync(new URL('index.html', here), html);
console.log('index.html', (html.length / 1e6).toFixed(2), 'MB');
