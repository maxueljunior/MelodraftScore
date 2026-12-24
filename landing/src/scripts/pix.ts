// "Copiar código Pix" (components/Support.astro, task L67): copies the code and says so, on the button for a moment and under
// it with what to do next. Where the browser refuses, the code itself shows, already selected. Nothing is counted or sent.
const root = document.querySelector<HTMLElement>('[data-pix]');
const button = root?.querySelector<HTMLButtonElement>('[data-pix-copy]');
const label = root?.querySelector<HTMLElement>('[data-pix-label]');
const message = root?.querySelector<HTMLElement>('[data-pix-status]');
const code = root?.querySelector<HTMLElement>('[data-pix-code]');

if (root && button && label && message && code) {
  const { copy = '', copied = '', next = '', failed = '' } = root.dataset;
  let timer = 0;

  button.addEventListener('click', async () => {
    window.clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(code.textContent ?? '');
    } catch {
      delete root.dataset.done;
      root.dataset.refused = '';
      label.textContent = copy;
      message.textContent = failed;
      window.getSelection()?.selectAllChildren(code);
      return;
    }
    delete root.dataset.refused;
    root.dataset.done = '';
    label.textContent = copied;
    message.textContent = next;
    timer = window.setTimeout(() => {
      delete root.dataset.done;
      label.textContent = copy;
    }, 4000);
  });
}

// (A module, so its names are its own.)
export {};
