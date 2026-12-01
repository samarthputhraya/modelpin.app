import './balance.ts';

// Homepage behavior: the copy button and the shelf's previous/next buttons. Both start hidden,
// so a page without JavaScript shows selectable commands and a shelf that scrolls by itself.
const copy = document.querySelector<HTMLButtonElement>('button.copy');
if (copy && navigator.clipboard) {
  const label = copy.textContent;
  copy.classList.add('ready');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(copy.dataset.copy ?? '');
      copy.textContent = copy.dataset.done ?? label;
      setTimeout(() => (copy.textContent = label), 1600);
    } catch {
      /* the commands stay selectable */
    }
  });
}

const shelf = document.querySelector<HTMLElement>('.shelf');
const ctl = document.querySelector<HTMLElement>('.ctl');
if (shelf && ctl) {
  const [prev, next] = [...ctl.querySelectorAll<HTMLButtonElement>('button')];
  const update = () => {
    prev.disabled = shelf.scrollLeft <= 2;
    next.disabled = shelf.scrollLeft + shelf.clientWidth >= shelf.scrollWidth - 2;
  };
  const step = () => (shelf.querySelector<HTMLElement>('.m')?.offsetWidth ?? 300) + 22;
  for (const b of [prev, next]) {
    b.addEventListener('click', () => shelf.scrollBy({ left: Number(b.dataset.dir) * step() * 2, behavior: 'smooth' }));
  }
  shelf.addEventListener('scroll', update, { passive: true });
  // no layout read at startup: the shelf starts at its left end, so only "previous" is disabled
  prev.disabled = true;
  ctl.classList.add('ready');
}
