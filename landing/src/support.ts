// The support (tasks L67 and L68, the user's requests of 2026-12-24): the home page's insert, and its link in the menu and the
// footer. In Portuguese (Brazil) it is a Pix, which needs a bank account in Brazil; in the other languages it is Ko-fi, and
// never the two together. The app reads this file too (L39 and L39b of docs/LEVE-REGISTRO.md). No import.meta.env here, so
// scripts/check-notices.mjs can read it with plain Node.
import type { Locale } from './i18n/locales';

/** The fragment of the home page's insert: /pt-br/#apoie, and #support in the other languages. */
export const supportId = (locale: Locale): string => (locale === 'pt-br' ? 'apoie' : 'support');

/** The project's page on Ko-fi, received by the owner's Stripe account. Only ever a plain link, in a new tab: nothing of Ko-fi's is
 *  loaded (no button, script or frame of theirs). */
export const KOFI_URL = 'https://ko-fi.com/melodraft';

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

/** Why, in every language. */
interface SupportReasons {
  /** In the menu and in the footer. */
  link: string;
  spine: string;
  heading: string;
  lead: string;
  body: string;
  /** Where the money goes. */
  costs: { title: string; detail: string }[];
}

export interface PixText {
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
}

export interface KofiText {
  /** The least the page on Ko-fi takes, and how: US$3 is set there, by the owner. */
  heading: string;
  how: string;
  /** On the link itself. */
  go: string;
  /** Under it, with the address. */
  opens: string;
}

/** The way to give: a Pix or Ko-fi, one of the two. */
export type SupportText = SupportReasons & ({ pix: PixText; kofi?: undefined } | { kofi: KofiText; pix?: undefined });

// The reasons and the name are the user's own words, approved on 2026-12-24. Nothing here says "never" about a paid plan or
// about ads: only what is true today. The other languages say the same as the Portuguese.
export const SUPPORT: { 'pt-br': SupportReasons & { pix: PixText } } & Record<Exclude<Locale, 'pt-br'>, SupportReasons & { kofi: KofiText }> = {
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
  en: {
    link: 'Support us',
    spine: 'Support Melodraft',
    heading: 'Help keep Melodraft free',
    lead: 'I’m Maxuel, and I make Melodraft on my own. It is free for you, but it costs money every month.',
    body: 'Today there are no ads and no paid plan. With your help, what is free today stays free, with no sign-up, for students, teachers and musicians.',
    costs: [
      {
        title: 'The converter’s server',
        detail: 'It reads the photos, the PDFs and the audio. The more people use it, the more computing power it needs.',
      },
      {
        title: 'The domain and the tools',
        detail: 'The address melodraft.com and the programs I use for development.',
      },
      {
        title: 'Hours of work',
        detail: 'Fixing mistakes and improving the editor and the converter.',
      },
    ],
    kofi: {
      heading: 'From US$3, by card',
      how: 'You choose the amount on Ko-fi, in US dollars. You do not need an account there.',
      go: 'Support on Ko-fi',
      opens: 'Opens in a new tab.',
    },
  },
  es: {
    link: 'Apoyar',
    spine: 'Apoya a Melodraft',
    heading: 'Ayuda a que Melodraft siga siendo gratis',
    lead: 'Soy Maxuel y hago Melodraft yo solo. Para ti es gratis, pero cuesta dinero todos los meses.',
    body: 'Hoy no hay anuncios ni plan de pago. Con tu ayuda, lo que hoy es gratis sigue siendo gratis, sin registro, para estudiantes, profesores y músicos.',
    costs: [
      {
        title: 'El servidor del conversor',
        detail: 'Es el que lee las fotos, los PDF y los audios. Cuanta más gente lo usa, más capacidad necesita.',
      },
      {
        title: 'El dominio y las herramientas',
        detail: 'La dirección melodraft.com y los programas que uso para desarrollar.',
      },
      {
        title: 'Horas de trabajo',
        detail: 'Corregir errores y mejorar el editor y el conversor.',
      },
    ],
    kofi: {
      heading: 'Desde 3\u00a0US$, con tarjeta',
      how: 'Eliges el importe en Ko-fi, en dólares estadounidenses. No necesitas una cuenta allí.',
      go: 'Apoyar en Ko-fi',
      opens: 'Se abre en otra pestaña.',
    },
  },
  fr: {
    link: 'Soutenir',
    spine: 'Soutenez Melodraft',
    heading: 'Aidez Melodraft à rester gratuit',
    lead: 'Je m’appelle Maxuel et je fais Melodraft tout seul. Il est gratuit pour vous, mais il coûte de l’argent chaque mois.',
    body: 'Aujourd’hui, il n’y a ni publicité ni offre payante. Avec votre aide, ce qui est gratuit aujourd’hui le reste, sans inscription, pour les élèves, les professeurs et les musiciens.',
    costs: [
      {
        title: 'Le serveur du convertisseur',
        detail: 'C’est lui qui lit les photos, les PDF et les enregistrements. Plus il est utilisé, plus il lui faut de puissance.',
      },
      {
        title: 'Le domaine et les outils',
        detail: 'L’adresse melodraft.com et les logiciels que j’utilise pour développer.',
      },
      {
        title: 'Des heures de travail',
        detail: 'Corriger les erreurs, améliorer l’éditeur et le convertisseur.',
      },
    ],
    kofi: {
      heading: 'Dès 3\u00a0$\u00a0US, par carte',
      how: 'Vous choisissez le montant sur Ko-fi, en dollars américains. Vous n’avez pas besoin d’y avoir un compte.',
      go: 'Soutenir sur Ko-fi',
      opens: 'S’ouvre dans un nouvel onglet.',
    },
  },
  de: {
    link: 'Unterstützen',
    spine: 'Melodraft unterstützen',
    heading: 'Helfen Sie mit, dass Melodraft kostenlos bleibt',
    lead: 'Ich bin Maxuel und mache Melodraft allein. Für Sie ist es kostenlos, aber es kostet jeden Monat Geld.',
    body: 'Heute gibt es weder Werbung noch ein Bezahlangebot. Mit Ihrer Hilfe bleibt kostenlos, was heute kostenlos ist, ohne Anmeldung, für alle, die Musik lernen, unterrichten oder spielen.',
    costs: [
      {
        title: 'Der Server des Konverters',
        detail: 'Er liest die Fotos, die PDFs und die Audiodateien. Je mehr Menschen ihn nutzen, desto mehr Rechenleistung braucht er.',
      },
      {
        title: 'Die Domain und die Werkzeuge',
        detail: 'Die Adresse melodraft.com und die Programme, mit denen ich entwickle.',
      },
      {
        title: 'Arbeitsstunden',
        detail: 'Fehler beheben und den Editor und den Konverter verbessern.',
      },
    ],
    kofi: {
      heading: 'Ab 3\u00a0US-Dollar, per Karte',
      how: 'Den Betrag wählen Sie auf Ko-fi, in US-Dollar. Ein Konto brauchen Sie dort nicht.',
      go: 'Auf Ko-fi unterstützen',
      opens: 'Öffnet sich in einem neuen Tab.',
    },
  },
  ja: {
    link: '支援する',
    spine: 'Melodraft\u00a0を支援',
    heading: 'Melodraft\u00a0を無料のまま続けるために',
    lead: 'Maxuel\u00a0です。Melodraft\u00a0をひとりで作っています。使うのは無料ですが、毎月お金がかかります。',
    body: 'いまは広告も有料プランもありません。あなたの支援があれば、いま無料のものは、学ぶ人、教える人、演奏する人のために、登録なしで無料のまま続けられます。',
    costs: [
      {
        title: '変換用のサーバー',
        detail: '写真、PDF、音声を読み取るサーバーです。使う人が増えるほど、高い性能が必要になります。',
      },
      {
        title: 'ドメインとツール',
        detail: 'melodraft.com\u00a0というアドレスと、開発に使うソフトウェアです。',
      },
      {
        title: '作業の時間',
        detail: '間違いを直し、エディターと変換機能を良くしていきます。',
      },
    ],
    kofi: {
      heading: '3\u00a0米ドルから、カードで',
      how: '金額は Ko-fi\u00a0で、米ドルで選べます。Ko-fi\u00a0のアカウントは必要ありません。',
      go: 'Ko-fi\u00a0で支援する',
      opens: '新しいタブで開きます。',
    },
  },
  'zh-cn': {
    link: '支持我们',
    spine: '支持 Melodraft',
    heading: '帮助 Melodraft 继续免费',
    lead: '我是 Maxuel，独自一人制作 Melodraft。它对你免费，但每个月都要花钱。',
    body: '目前没有广告，也没有付费方案。有了你的帮助，现在免费的内容会继续免费，无需注册，供学生、教师和音乐人使用。',
    costs: [
      {
        title: '转换服务器',
        detail: '照片、PDF 和音频都由它读取。使用的人越多，需要的计算能力就越强。',
      },
      {
        title: '域名和工具',
        detail: 'melodraft.com 这个网址，以及我用来开发的软件。',
      },
      {
        title: '工作时间',
        detail: '修正错误，改进编辑器和转换器。',
      },
    ],
    kofi: {
      heading: '3\u00a0美元起，用银行卡支付',
      how: '金额由你在 Ko-fi 上选择，以美元计。不需要 Ko-fi 账号。',
      go: '在 Ko-fi 上支持',
      opens: '在新标签页中打开。',
    },
  },
};
