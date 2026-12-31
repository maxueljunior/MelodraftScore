// The wall of the home page (components/Vitrine.astro): the name and the kind of person show on their tile as they are
// written, and go with whoever presses the button. They go after the address's "#", which no browser sends to a server,
// and only at the click: the link itself never has the name, so nothing that counts clicks can read it there.
const section = document.querySelector<HTMLElement>('[data-vitrine]');
const form = section?.querySelector('form');
if (section && form) {
  const go = section.querySelector<HTMLAnchorElement>('[data-publish]')!;
  const field = form.querySelector<HTMLInputElement>('input[type=text]')!;
  const you = section.querySelector<HTMLElement>('[data-you]')!;
  const picture = you.querySelector('img')!;
  const [name, kind] = [you.querySelector('b')!, you.querySelector('span')!];
  const empty = name.textContent!;
  const chosen = () => form.querySelector<HTMLInputElement>('input[type=radio]:checked')!;
  const show = () => {
    const { dataset } = chosen();
    name.textContent = field.value.trim() || empty;
    kind.textContent = dataset.label!;
    const src = `/art/${dataset.art}-${dataset.sleeve}.svg`;
    if (picture.getAttribute('src') !== src) picture.src = src;
  };
  form.hidden = false;
  form.addEventListener('input', show);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    go.click();
  });
  go.addEventListener('click', (event) => {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const { value, dataset } = chosen();
    const start = new URLSearchParams({ kind: value, art: dataset.art!, sleeve: dataset.sleeve! });
    if (field.value.trim()) start.set('name', field.value.trim());
    window.open(`${go.href}#${start}`, '_blank', 'noopener');
  });
  // (what the browser filled in again, on the way back)
  show();
}
