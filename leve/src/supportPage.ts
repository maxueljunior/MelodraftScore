// Home > Apoiar (item L39 of docs/LEVE.md): why the app asks for support, what the money pays, and the Pix, downloaded when
// the page is first opened. The words, the code and its QR are the site's own file, so they are the same in both: the code
// was paid with by the owner and does not change. Nothing is asked of the person, and nothing of a payment is seen here.
import './supportPage.css';
import { PIX_CODE, PIX_KEY, PIX_QR, SUPPORT } from '../../landing/src/support';
import { appEvent } from './appEvents';

/** The white around the QR that a camera needs, in modules. */
const QUIET = 4;
const COPIED_MS = 4000;

export function fillSupportPage(page: HTMLElement): void {
  if (page.querySelector('.sup')) return;
  const { lead, body, costs, pix } = SUPPORT['pt-br']!;
  const side = PIX_QR.size + 2 * QUIET;
  const rows = document.createElement('div');
  rows.className = 'sup';
  rows.innerHTML = `
    <div class="sup-why"><p class="sup-lead">${lead}</p><p class="sup-body">${body}</p></div>
    <section class="sup-pix" aria-labelledby="sup-pix-h">
      <h2 id="sup-pix-h">${pix.heading}</h2>
      <p class="sup-scan">${pix.scan}</p>
      <p class="sup-paste">${pix.paste}</p>
      <svg class="sup-qr" viewBox="${-QUIET} ${-QUIET} ${side} ${side}" shape-rendering="crispEdges" role="img" aria-label="${pix.qrAlt}"><path d="${PIX_QR.path}" /></svg>
      <div class="sup-do">
        <button class="btn primary" type="button"><svg class="i" aria-hidden="true" hidden><use href="#i-check" /></svg><span>${pix.copy}</span></button>
        <p class="sup-said" role="status"></p>
        <p class="sup-code" hidden>${PIX_CODE}</p>
        <p class="sup-key">${PIX_KEY}</p>
        <p class="sup-payee">${pix.payee}</p>
      </div>
    </section>
    <ul class="sup-costs">${costs.map(({ title, detail }) => `<li><b>${title}</b><span>${detail}</span></li>`).join('')}</ul>`;
  page.append(rows);

  const button = rows.querySelector('button')!;
  const check = button.querySelector('svg')!;
  const label = button.querySelector('span')!;
  const said = rows.querySelector<HTMLElement>('.sup-said')!;
  const code = rows.querySelector<HTMLElement>('.sup-code')!;
  let timer = 0;
  const show = (copied: boolean): void => {
    check.toggleAttribute('hidden', !copied);
    label.textContent = copied ? pix.copied : pix.copy;
  };
  button.addEventListener('click', async () => {
    clearTimeout(timer);
    // (empty first, so that a second copy is said again)
    said.replaceChildren();
    try {
      await navigator.clipboard.writeText(PIX_CODE);
    } catch {
      // The browser refused: the code itself, already selected, to copy by hand
      show(false);
      said.textContent = pix.failed;
      code.hidden = false;
      getSelection()?.selectAllChildren(code);
      return;
    }
    appEvent('support_copy');
    code.hidden = true;
    show(true);
    // (the button says it to who sees it; a screen reader hears it here, before what to do next)
    const heard = document.createElement('span');
    heard.className = 'vh';
    heard.textContent = `${pix.copied}. `;
    said.append(heard, pix.next);
    timer = window.setTimeout(() => show(false), COPIED_MS);
  });
}
