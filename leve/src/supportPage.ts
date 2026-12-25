// Home > Support us (items L39 and L39b of docs/LEVE.md): why the app asks for support, what the money pays, and the way to
// give, downloaded when the page is first opened: the Pix in Portuguese (Brazil), the link to Ko-fi in the other languages. The
// words, the address, the code and its QR are the site's own file, so they are the same in both: the code was paid with by
// the owner and does not change. Nothing of Ko-fi's is loaded: it is a plain link, in a new tab. Nothing is asked of the
// person, and nothing of a payment is seen here.
import './supportPage.css';
import { KOFI_URL, PIX_CODE, PIX_KEY, PIX_QR, SUPPORT, type KofiText, type PixText, type SupportText } from '../../landing/src/support';
import { appEvent } from './appEvents';
import { langTag } from './i18n';
import { whole } from './support';

/** The white around the QR that a camera needs, in modules. */
const QUIET = 4;
const COPIED_MS = 4000;

const pixSlip = (pix: PixText): string => {
  const side = PIX_QR.size + 2 * QUIET;
  return `<section class="sup-give" aria-labelledby="sup-give-h">
      <h2 id="sup-give-h">${pix.heading}</h2>
      <p class="sup-scan">${pix.scan}</p>
      <p class="sup-paste">${pix.paste}</p>
      <svg class="sup-qr" viewBox="${-QUIET} ${-QUIET} ${side} ${side}" shape-rendering="crispEdges" role="img" aria-label="${pix.qrAlt}"><path d="${PIX_QR.path}" /></svg>
      <div class="sup-do">
        <button class="btn primary" type="button"><svg class="i" aria-hidden="true" hidden><use href="#i-check" /></svg><span>${pix.copy}</span></button>
        <p class="sup-said" role="status"></p>
        <p class="sup-code" hidden>${PIX_CODE}</p>
        <p class="sup-key">${PIX_KEY}</p>
        <p class="sup-note">${pix.payee}</p>
      </div>
    </section>`;
};
const kofiSlip = (kofi: KofiText): string => `<section class="sup-give kofi" aria-labelledby="sup-give-h">
      <h2 id="sup-give-h">${whole(kofi.heading)}</h2>
      <p class="sup-how">${whole(kofi.how)}</p>
      <div class="sup-do">
        <a class="btn primary" href="${KOFI_URL}" target="_blank" rel="noopener" aria-describedby="sup-opens"><span>${whole(kofi.go)}</span><svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 14.5l9-9M7 5.5h7.5V13" /></svg></a>
        <p class="sup-key">${KOFI_URL.replace('https://', '')}</p>
        <p class="sup-note" id="sup-opens">${kofi.opens}</p>
      </div>
    </section>`;

export function fillSupportPage(page: HTMLElement): void {
  if (page.querySelector('.sup')) return;
  // (the site names its languages by the same tags, in small letters)
  const { lead, body, costs, pix, kofi }: SupportText = SUPPORT[langTag.toLowerCase() as keyof typeof SUPPORT];
  const rows = document.createElement('div');
  rows.className = 'sup';
  rows.innerHTML = `
    <div class="sup-why"><p class="sup-lead">${lead}</p><p class="sup-body">${body}</p></div>
    ${pix ? pixSlip(pix) : kofiSlip(kofi)}
    <ul class="sup-costs">${costs.map(({ title, detail }) => `<li><b>${title}</b><span>${detail}</span></li>`).join('')}</ul>`;
  page.append(rows);
  if (pix) startCopy(rows, pix);
  else startLink(rows.querySelector('a')!);
}

/** The link opened, once each time: the event says it was opened, not that anyone paid. */
function startLink(link: HTMLAnchorElement): void {
  link.addEventListener('click', () => appEvent('support_kofi'));
  // (the middle button opens a tab too, and is no click)
  link.addEventListener('auxclick', (event) => event.button === 1 && appEvent('support_kofi'));
}

function startCopy(rows: HTMLElement, pix: PixText): void {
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
