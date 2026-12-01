// The balance's behavior (spec 7.2, Q2, Q10). Buttons switch the scenario (aria-pressed, the
// readout is a polite live region). The live scene loads after the first interaction, or 6 s after
// load, once the panel is near the viewport; never under reduced motion or without WebGL, where the
// build's stills stay. Live, it shows the five scenarios once and stops; a click stops it at once;
// it draws only while something moves and pauses off screen.
import type { Balance } from './balance-scene';

const root = document.getElementById('bal');
if (root) init(root);

function webgl(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function init(root: HTMLElement) {
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('.tabs button')];
  const sc = root.querySelector<HTMLElement>('.read .sc')!;
  const vd = root.querySelector<HTMLElement>('.read .vd')!;
  const ds = root.querySelector<HTMLElement>('.read .ds')!;
  const still = root.querySelector<HTMLImageElement>('img.still')!;
  const stage = root.querySelector<HTMLElement>('.stage')!;
  const tagL = root.querySelector<HTMLElement>('.btag.l')!;
  const tagR = root.querySelector<HTMLElement>('.btag.r')!;
  const stillBase = still.src.replace(/[^/]+\.webp$/, '');
  const q = new URLSearchParams(location.search);
  let cur = Math.max(0, tabs.findIndex((t) => t.getAttribute('aria-pressed') === 'true'));
  let scene: Balance | null = null;
  let cycleLeft = 0;
  let visible = false;
  let running = false;
  let last = 0;

  const loop = (now: number) => {
    if (!scene) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const moving = scene.step(dt);
    const [a, b] = scene.anchors();
    tagL.style.left = `${a[0]}px`;
    tagL.style.top = `${a[1] + 14}px`;
    tagR.style.left = `${b[0]}px`;
    tagR.style.top = `${b[1] + 14}px`;
    if (moving && visible) requestAnimationFrame(loop);
    else running = false;
  };
  const wake = () => {
    if (scene && visible && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(loop);
    }
  };
  const show = (i: number) => {
    cur = i;
    const d = tabs[i].dataset;
    tabs.forEach((t, j) => t.setAttribute('aria-pressed', String(j === i)));
    sc.textContent = d.k ?? '';
    vd.textContent = d.v ?? '';
    vd.className = `vd ${d.c}`;
    ds.textContent = d.ds ?? '';
    if (scene) scene.set(d.k!);
    else {
      still.src = `${stillBase}${d.k}.webp`;
      placeStillTags(d.k!);
    }
    wake();
  };
  // in still mode the pan labels follow each still's pans, read from the build's anchors.json
  let anchors: Record<string, [[number, number], [number, number]]> | null = null;
  const placeStillTags = async (k: string) => {
    if (!anchors) {
      try {
        anchors = await (await fetch(`${stillBase}anchors.json`)).json();
      } catch {
        return;
      }
    }
    const a = anchors?.[k];
    if (!a || scene) return;
    tagL.style.left = `${a[0][0] * 100}%`;
    tagL.style.top = `calc(${a[0][1] * 100}% + 14px)`;
    tagR.style.left = `${a[1][0] * 100}%`;
    tagR.style.top = `calc(${a[1][1] * 100}% + 14px)`;
  };
  tabs.forEach((t, i) =>
    t.addEventListener('click', () => {
      cycleLeft = 0;
      show(i);
    }),
  );
  root.querySelector('.tabs')!.classList.add('ready');

  if (q.has('render-still')) {
    // build time only: scripts/render_still.mjs reads the stills from here
    import('./balance-scene').then((m) => {
      (window as unknown as { __stills: unknown }).__stills = m.renderStills(tabs.map((t) => t.dataset.k!), 1480, 1100);
    });
    return;
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let near = false;
  let armed = false;
  let started = false;
  const mount = async () => {
    if (!webgl()) return;
    const m = await import('./balance-scene');
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', still.alt);
    stage.prepend(canvas);
    scene = m.createBalance(canvas);
    const fit = () => {
      const r = stage.getBoundingClientRect();
      scene!.resize(r.width, r.height);
      wake();
    };
    fit();
    new ResizeObserver(fit).observe(stage);
    scene.set(tabs[cur].dataset.k!, true);
    stage.addEventListener('pointermove', (e) => {
      const b = stage.getBoundingClientRect();
      scene!.look((e.clientX - b.left) / b.width - 0.5, (e.clientY - b.top) / b.height - 0.5);
      wake();
    });
    root.dataset.state = 'live';
    // one cycle through the other four scenarios, then stop (WCAG 2.2.2)
    cycleLeft = tabs.length - 1;
    const ms = Number(q.get('cycle-ms')) || 4200;
    const timer = setInterval(() => {
      if (cycleLeft <= 0) return clearInterval(timer);
      if (!visible) return;
      cycleLeft--;
      show((cur + 1) % tabs.length);
      if (cycleLeft <= 0) {
        clearInterval(timer);
        root.dataset.cycle = 'done';
      }
    }, ms);
    wake();
  };
  const maybe = () => {
    if (near && armed && !started) {
      started = true;
      mount().catch(() => (root.dataset.state = 'still'));
    }
  };
  new IntersectionObserver(
    ([e]) => {
      near = e.isIntersecting;
      visible = near;
      wake();
      maybe();
    },
    { rootMargin: '200px' },
  ).observe(stage);
  const arm = () => {
    armed = true;
    maybe();
  };
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel']) {
    addEventListener(ev, arm, { once: true, passive: true });
  }
  const later = () => setTimeout(arm, 6000);
  if (document.readyState === 'complete') later();
  else addEventListener('load', later, { once: true });
}
