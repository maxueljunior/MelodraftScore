// The page the window of Microsoft's goes back to (cloud/index.html, item L84c of docs/LEVE.md): it hands what came after the
// "#" to the page that asked, in a channel only pages of this same address hear, and closes. It loads nothing of the app.

export const CLOUD_CHANNEL = 'leve.cloud';
export interface CloudAnswer {
  state: string;
  /** Exchanged for the leave only together with a secret the asking page keeps; absent when it was not given */
  code?: string;
}

const WORDS: Record<string, string> = {
  en: 'You can close this window and go back to Melodraft.',
  pt: 'Pode fechar esta janela e voltar ao Melodraft.',
  es: 'Puedes cerrar esta ventana y volver a Melodraft.',
  fr: 'Vous pouvez fermer cette fenêtre et revenir à Melodraft.',
  de: 'Sie können dieses Fenster schließen und zu Melodraft zurückkehren.',
  ja: 'このウィンドウを閉じて、Melodraft に戻ってください。',
  zh: '您可以关闭此窗口，返回 Melodraft。',
};

export function handBack(): void {
  const answer = new URLSearchParams(location.hash.slice(1));
  // (out of the address, and of the browser's history)
  history.replaceState(null, '', location.pathname);
  const lang = navigator.language.slice(0, 2);
  document.documentElement.lang = lang in WORDS ? lang : 'en';
  document.querySelector('p')!.textContent = WORDS[lang] ?? WORDS.en;
  const state = answer.get('state');
  if (state) {
    const channel = new BroadcastChannel(CLOUD_CHANNEL);
    channel.postMessage({ state, code: answer.get('code') ?? undefined } satisfies CloudAnswer);
    channel.close();
  }
  // (a moment for the message to leave)
  setTimeout(() => window.close(), 100);
}
if (document.documentElement.hasAttribute('data-cloud-back')) handBack();
