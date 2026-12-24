// The support by Pix (task L67, the user's request of 2026-12-24): the home page's insert, and "Apoiar" in the menu and the
// footer. Only in Portuguese (Brazil), because a Pix needs a bank account in Brazil: a language with no entry in SUPPORT
// has none of it. The app has the same code (L39 of docs/LEVE-REGISTRO.md). No import.meta.env here, so
// scripts/check-notices.mjs can read it with plain Node.
import type { Locale } from './i18n/locales';

/** The fragment of the home page's insert (/pt-br/#apoie). */
export const SUPPORT_ID = 'apoie';

/** The Pix key: the project's address, registered at the user's bank. */
export const PIX_KEY = 'contato@melodraft.com';

/** "Pix copia e cola", static and with no amount. The user paid with it on 2026-12-24: it does not change. */
export const PIX_CODE =
  '00020126430014br.gov.bcb.pix0121contato@melodraft.com5204000053039865802BR5913Maxuel Junior6006BRASIL62070503***63044DE4';

/** The same code as a QR, one unit a module: a stroke 1 wide in a SIZE x SIZE box, with no quiet zone of its own. Made once,
 *  so no page carries a library: qrcode 1.5.4, toString(PIX_CODE, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }).
 *  check-notices.mjs reads it back from the built page and compares it with PIX_CODE. */
export const PIX_QR = {
  size: 41,
  path: 'M0 0.5h7m2 0h1m2 0h2m1 0h2m6 0h3m4 0h2m2 0h7M0 1.5h1m5 0h1m7 0h1m1 0h1m1 0h1m3 0h3m9 0h1m5 0h1M0 2.5h1m1 0h3m1 0h1m1 0h1m2 0h3m2 0h1m3 0h1m2 0h1m4 0h1m5 0h1m1 0h3m1 0h1M0 3.5h1m1 0h3m1 0h1m1 0h1m1 0h1m2 0h1m2 0h1m1 0h1m2 0h3m1 0h2m3 0h2m2 0h1m1 0h3m1 0h1M0 4.5h1m1 0h3m1 0h1m1 0h1m1 0h2m2 0h4m1 0h1m1 0h1m1 0h1m2 0h2m2 0h2m2 0h1m1 0h3m1 0h1M0 5.5h1m5 0h1m1 0h1m1 0h1m7 0h1m1 0h1m6 0h4m1 0h1m1 0h1m5 0h1M0 6.5h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7M8 7.5h1m4 0h5m1 0h1m2 0h3m1 0h1m2 0h1m1 0h1M0 8.5h1m1 0h5m2 0h2m1 0h1m1 0h3m1 0h1m2 0h1m1 0h1m1 0h4m1 0h3m1 0h5M0 9.5h1m1 0h2m1 0h1m1 0h2m1 0h1m2 0h1m1 0h2m6 0h1m1 0h2m2 0h1m3 0h1m1 0h2m2 0h1M0 10.5h1m4 0h5m1 0h3m1 0h1m2 0h3m4 0h1m2 0h3m1 0h1m1 0h2m3 0h1M2 11.5h3m2 0h1m1 0h1m2 0h2m2 0h1m1 0h1m2 0h2m1 0h1m1 0h1m4 0h1m1 0h4M3 12.5h2m1 0h3m1 0h3m1 0h2m2 0h1m3 0h1m1 0h2m3 0h1m1 0h1m7 0h2M0 13.5h2m1 0h3m5 0h1m1 0h3m1 0h2m1 0h1m3 0h4m1 0h2m2 0h1m4 0h1M4 14.5h4m1 0h1m2 0h1m1 0h1m4 0h1m1 0h2m1 0h1m1 0h1m6 0h3m1 0h2m1 0h1M0 15.5h1m1 0h4m2 0h3m1 0h1m1 0h1m4 0h2m1 0h1m2 0h1m1 0h1m1 0h2m3 0h1m2 0h1m1 0h2M3 16.5h4m1 0h1m1 0h1m2 0h1m1 0h1m1 0h3m1 0h2m1 0h2m1 0h1m2 0h4m2 0h3m1 0h1M1 17.5h1m2 0h2m1 0h1m1 0h2m1 0h1m1 0h1m1 0h3m1 0h2m5 0h1m2 0h1m2 0h1m1 0h3m2 0h1M0 18.5h3m3 0h3m1 0h1m1 0h1m2 0h3m3 0h1m5 0h2m1 0h1m2 0h1m2 0h1M0 19.5h2m2 0h1m5 0h5m2 0h6m1 0h1m1 0h1m1 0h1m1 0h1m3 0h1m3 0h1m1 0h1M2 20.5h1m3 0h2m1 0h1m3 0h1m1 0h2m2 0h1m1 0h1m1 0h1m1 0h2m1 0h2m1 0h1m3 0h1m3 0h2M0 21.5h1m4 0h1m2 0h1m1 0h1m5 0h1m1 0h1m1 0h3m1 0h1m1 0h2m3 0h2m1 0h4m1 0h1M0 22.5h2m1 0h1m2 0h2m1 0h1m1 0h2m1 0h1m3 0h1m6 0h1m2 0h1m1 0h1m1 0h2m3 0h1m1 0h2M0 23.5h5m2 0h1m2 0h6m1 0h1m3 0h4m1 0h1m4 0h1m3 0h2m3 0h1M0 24.5h1m1 0h1m1 0h6m1 0h2m1 0h1m3 0h1m2 0h2m4 0h3m2 0h1m3 0h2m1 0h1M1 25.5h2m1 0h1m8 0h1m2 0h1m1 0h1m5 0h1m1 0h1m1 0h1m2 0h1m1 0h1m2 0h1M2 26.5h2m2 0h3m1 0h1m1 0h1m1 0h2m1 0h5m3 0h1m1 0h4m1 0h1m3 0h4M0 27.5h3m2 0h1m5 0h1m5 0h2m4 0h4m6 0h1m1 0h2m2 0h1M2 28.5h2m2 0h1m1 0h2m2 0h2m3 0h2m1 0h2m1 0h3m2 0h2m2 0h2m2 0h1m1 0h2M0 29.5h5m7 0h2m4 0h1m6 0h1m2 0h1m2 0h1m1 0h1m2 0h1m3 0h1M0 30.5h1m1 0h1m1 0h7m1 0h2m2 0h1m1 0h1m1 0h4m2 0h3m1 0h1m4 0h1m1 0h2m1 0h1M0 31.5h1m1 0h1m1 0h1m2 0h1m5 0h1m1 0h1m1 0h1m3 0h2m2 0h2m2 0h1m4 0h1m1 0h1m1 0h1M0 32.5h1m5 0h1m1 0h1m1 0h1m4 0h2m7 0h1m5 0h1m1 0h5m1 0h1M8 33.5h1m3 0h5m1 0h3m3 0h1m4 0h2m1 0h1m3 0h1m1 0h1M0 34.5h7m4 0h2m1 0h1m3 0h3m1 0h1m1 0h1m2 0h1m3 0h2m1 0h1m1 0h1m2 0h1M0 35.5h1m5 0h1m1 0h4m1 0h4m3 0h1m4 0h1m1 0h2m1 0h1m1 0h1m3 0h2m2 0h1M0 36.5h1m1 0h3m1 0h1m1 0h2m1 0h3m2 0h1m1 0h5m7 0h7m2 0h2M0 37.5h1m1 0h3m1 0h1m1 0h2m3 0h1m1 0h1m1 0h1m1 0h2m2 0h1m2 0h1m3 0h4m2 0h4M0 38.5h1m1 0h3m1 0h1m1 0h1m7 0h2m7 0h1m1 0h4m2 0h2m1 0h2m1 0h1M0 39.5h1m5 0h1m2 0h2m2 0h2m2 0h1m1 0h1m2 0h1m1 0h1m1 0h1m6 0h6M0 40.5h7m1 0h3m2 0h4m1 0h1m2 0h2m5 0h3m2 0h4m1 0h2',
};

export interface SupportText {
  /** In the menu and in the footer. */
  link: string;
  spine: string;
  heading: string;
  lead: string;
  body: string;
  /** Where the money goes. */
  costs: { title: string; detail: string }[];
  pix: {
    heading: string;
    /** With the QR beside it, and on a phone, where there is none. */
    scan: string;
    paste: string;
    qrAlt: string;
    copy: string;
    copied: string;
    next: string;
    failed: string;
    payee: string;
  };
}

// The reasons and the name are the user's own words, approved on 2026-12-24. Nothing here says "never" about a paid plan or
// about ads: only what is true today.
export const SUPPORT: Partial<Record<Locale, SupportText>> = {
  'pt-br': {
    link: 'Apoiar',
    spine: 'Apoie o Melodraft',
    heading: 'Ajude a manter o Melodraft grátis',
    lead: 'Sou o Maxuel e faço o Melodraft sozinho. Ele é grátis para você, mas custa dinheiro todo mês.',
    body: 'Hoje não há anúncio nem plano pago. Com a sua ajuda, o que é grátis hoje continua grátis, sem cadastro, para alunos, professores e músicos.',
    costs: [
      {
        title: 'O servidor do conversor',
        detail: 'É ele que lê as fotos, os PDFs e os áudios. Quanto mais gente usa, mais máquina ele pede.',
      },
      { title: 'O domínio e as ferramentas', detail: 'O endereço melodraft.com e os programas que uso para desenvolver.' },
      { title: 'Horas de trabalho', detail: 'Corrigir erros e melhorar o editor e o conversor.' },
    ],
    pix: {
      heading: 'Pix de qualquer valor',
      scan: 'Aponte a câmera do app do seu banco, ou copie o código.',
      paste: 'Copie o código e cole em “Pix copia e cola”, no app do seu banco.',
      qrAlt: 'QR code do Pix, com o mesmo código do botão Copiar código Pix',
      copy: 'Copiar código Pix',
      copied: 'Código copiado',
      next: 'Agora cole em “Pix copia e cola”, no app do seu banco.',
      failed: 'O navegador não deixou copiar. Selecione e copie o código:',
      payee: 'No banco aparece o meu nome, Maxuel Junior.',
    },
  },
};
