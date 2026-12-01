// The registry filter (spec 7.3): vendor, status and text over the server-rendered table. Without
// JavaScript the form keeps its space but stays invisible, and the full table shows; showing it
// later would push the whole table down (a layout shift and a second layout of 100 rows). A `?q=` in the address (the 404
// page's search box) fills the text field.
const form = document.querySelector<HTMLFormElement>('form.filter');
const rows = [...document.querySelectorAll<HTMLTableRowElement>('table.reg tbody tr')];
const empty = document.querySelector<HTMLElement>('.filter-empty');

if (form && rows.length) {
  const q = form.elements.namedItem('q') as HTMLInputElement;
  const vendor = form.elements.namedItem('vendor') as HTMLSelectElement | null;
  const status = form.elements.namedItem('status') as HTMLSelectElement;
  const fromUrl = new URLSearchParams(location.search).get('q');
  if (fromUrl) q.value = fromUrl;

  const apply = () => {
    const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const v = vendor?.value ?? '';
    const s = status.value;
    let shown = 0;
    for (const r of rows) {
      const ok =
        (!v || r.dataset.vendor === v) &&
        (!s || r.dataset.status === s) &&
        words.every((w) => (r.dataset.text ?? '').includes(w));
      r.hidden = !ok;
      if (ok) shown++;
    }
    if (empty) empty.hidden = shown > 0;
  };

  form.addEventListener('input', apply);
  form.addEventListener('submit', (e) => { e.preventDefault(); apply(); });
  form.classList.add('ready');
  apply();
}
