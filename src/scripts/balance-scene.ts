// The balance (spec 7.2), ported from the approved prototype (design/specimens/balance-home.html):
// a ceramic plinth, steel column, a beam with a pointer and a small dial, two hanging pans with
// five weights each. Loaded only on demand, so Three.js stays out of the first paint.
import {
  ACESFilmicToneMapping, BoxGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group,
  HemisphereLight, LatheGeometry, Mesh, MeshPhysicalMaterial, PCFSoftShadowMap, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, SRGBColorSpace, Scene, ShadowMaterial, SphereGeometry, TorusGeometry,
  Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** Per-scenario pose: beam tilt (radians, right pan down), the new model's weight colour, wobble. */
export const POSE: Record<string, { tilt: number; col: number; wob: boolean }> = {
  greeting: { tilt: 0, col: 0x0ea5a4, wob: false },
  checkout: { tilt: -0.2, col: 0xd61f3c, wob: false },
  cancel_plan: { tilt: -0.17, col: 0xd61f3c, wob: false },
  price_question: { tilt: -0.06, col: 0xe3a008, wob: false },
  product_description: { tilt: 0, col: 0x0ea5a4, wob: true },
};

export type Balance = {
  /** switch scenario; `instant` jumps without the spring (stills) */
  set(k: string, instant?: boolean): void;
  /** advance the simulation by dt seconds and draw; returns true while anything still moves */
  step(dt: number): boolean;
  /** aim the camera from a pointer position in [-0.5, 0.5] */
  look(x: number, y: number): void;
  resize(w: number, h: number): void;
  /** the two pans' label anchors, in pixels of the canvas box */
  anchors(): [[number, number], [number, number]];
  dispose(): void;
};

export function createBalance(canvas: HTMLCanvasElement, opts: { still?: boolean } = {}): Balance {
  const r = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!opts.still });
  r.setPixelRatio(opts.still ? 1 : Math.min(devicePixelRatio, 2));
  r.outputColorSpace = SRGBColorSpace;
  r.toneMapping = ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true;
  r.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  const pm = new PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const cam = new PerspectiveCamera(26, 1, 0.1, 50);
  cam.position.set(0, 2.2, 9.9);
  const look = new Vector3(0, 1.28, 0);
  const ceramic = new MeshPhysicalMaterial({ color: 0xf7f2eb, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.25 });
  const steel = new MeshPhysicalMaterial({ color: 0xd5d9de, metalness: 1, roughness: 0.2 });
  const dark = new MeshPhysicalMaterial({ color: 0x2a2c31, metalness: 0.6, roughness: 0.35 });
  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.set(-3.5, 6, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 8;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  scene.add(sun, new HemisphereLight(0xfff4ea, 0xffd2b8, 0.6));
  const ground = new Mesh(new PlaneGeometry(14, 14), new ShadowMaterial({ opacity: 0.16 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const add = (geo: ConstructorParameters<typeof Mesh>[0], mat: MeshPhysicalMaterial, x: number, y: number, z: number) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  // plinth, column, pivot
  add(new CylinderGeometry(1.05, 1.16, 0.18, 96), ceramic, 0, 0.09, 0);
  add(new CylinderGeometry(0.62, 0.7, 0.06, 80), steel, 0, 0.21, 0);
  add(new CylinderGeometry(0.05, 0.07, 1.9, 48), steel, 0, 1.18, 0);
  const PIV = 2.16;
  add(new SphereGeometry(0.1, 48, 32), steel, 0, PIV, 0);
  // the dial: an arc of ticks behind the pointer
  const dial = new Group();
  dial.position.set(0, PIV, -0.06);
  scene.add(dial);
  const arc = new Mesh(new TorusGeometry(0.62, 0.006, 8, 96, Math.PI / 3), dark);
  arc.rotation.z = -Math.PI / 2 - Math.PI / 6;
  dial.add(arc);
  for (let k = -3; k <= 3; k++) {
    const t = new Mesh(new BoxGeometry(0.008, k === 0 ? 0.09 : 0.05, 0.008), dark);
    const a = -Math.PI / 2 + (k * Math.PI) / 18;
    t.position.set(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0);
    t.rotation.z = a + Math.PI / 2;
    dial.add(t);
  }
  // the beam, with its pointer
  const beam = new Group();
  beam.position.set(0, PIV, 0);
  scene.add(beam);
  const L = 1.45;
  const bar = new Mesh(new CylinderGeometry(0.03, 0.03, 2 * L, 32), steel);
  bar.rotation.z = Math.PI / 2;
  bar.castShadow = true;
  beam.add(bar);
  for (const x of [-L, L]) {
    const e = new Mesh(new SphereGeometry(0.05, 32, 16), steel);
    e.position.x = x;
    beam.add(e);
  }
  const ptr = new Mesh(new BoxGeometry(0.012, 0.6, 0.012), dark);
  ptr.position.y = -0.32;
  beam.add(ptr);
  // pans: a rod and a shallow dish, always hanging straight down
  const profile: Vector2[] = [];
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    profile.push(new Vector2(0.02 + u * 0.55, 0.012 + Math.pow(u, 2.2) * 0.12));
  }
  const dishMat = new MeshPhysicalMaterial({ color: 0xeef1f4, metalness: 1, roughness: 0.16, side: DoubleSide });
  const pan = () => {
    const g = new Group();
    const rod = new Mesh(new CylinderGeometry(0.008, 0.008, 0.95, 12), steel);
    rod.position.y = -0.475;
    g.add(rod);
    const dish = new Mesh(new LatheGeometry(profile, 96), dishMat);
    dish.position.y = -1.06;
    dish.castShadow = true;
    dish.receiveShadow = true;
    g.add(dish);
    scene.add(g);
    return g;
  };
  const panL = pan();
  const panR = pan();
  // five weights per pan: today's model (blue) and the new model (the verdict's colour)
  const wGeo = new CylinderGeometry(0.075, 0.075, 0.17, 48);
  const weights = (g: Group, color: number) => {
    const out: Mesh<CylinderGeometry, MeshPhysicalMaterial>[] = [];
    for (let i = 0; i < 5; i++) {
      const m = new Mesh(wGeo, new MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.28, clearcoat: 0.6 }));
      const rr = i === 4 ? 0 : 0.2;
      const ang = i === 4 ? 0 : (i / 4) * Math.PI * 2 + 0.4;
      m.position.set(Math.cos(ang) * rr, -1.06 + 0.155, Math.sin(ang) * rr);
      m.castShadow = true;
      g.add(m);
      out.push(m);
    }
    return out;
  };
  weights(panL, 0x2f5bd3);
  const wr = weights(panR, 0x0ea5a4);

  let k = 'greeting';
  let th = 0;
  let vel = 0;
  let wob = 0; // seconds of wobble left; the wobble fades out, nothing moves for ever
  let wt = 0;
  let mx = 0;
  let my = 0;
  const target = new Color(POSE[k].col);
  let w = 1;
  let h = 1;

  const place = () => {
    beam.rotation.z = th;
    const ex = Math.cos(th) * L;
    const ey = Math.sin(th) * L;
    panL.position.set(-ex, PIV - ey, 0);
    panR.position.set(ex, PIV + ey, 0);
  };
  const project = (v: Vector3): [number, number] => {
    const p = v.clone().project(cam);
    return [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h];
  };

  return {
    set(next, instant = false) {
      k = next;
      target.set(POSE[k].col);
      wob = POSE[k].wob ? 4 : 0;
      if (instant) {
        th = POSE[k].tilt;
        vel = 0;
        wr.forEach((m) => m.material.color.copy(target));
      }
    },
    step(dt) {
      const goal = POSE[k].tilt;
      vel += (-(th - goal) * 26 - vel * 5.2) * dt;
      th += vel * dt;
      place();
      let colourMoving = false;
      for (const m of wr) {
        const before = m.material.color.getHex();
        m.material.color.lerp(target, opts.still ? 1 : 0.08);
        if (m.material.color.getHex() !== before) colourMoving = true;
      }
      wt += dt;
      wob = Math.max(0, wob - dt);
      const amp = POSE[k].wob ? 0.05 * Math.min(1, wob) : 0;
      wr.forEach((m, i) => {
        const a = Math.sin(wt * 3 + i * 1.7) * amp;
        m.rotation.z = a;
        m.rotation.x = a * 0.7;
        m.position.y = -1.06 + 0.155 + Math.abs(a) * 0.25;
      });
      const cx = cam.position.x + (mx * 1.4 - cam.position.x) * 0.05;
      const cy = cam.position.y + (2.2 - my * 0.8 - cam.position.y) * 0.05;
      const camMoving = Math.abs(cx - cam.position.x) + Math.abs(cy - cam.position.y) > 1e-4;
      cam.position.x = cx;
      cam.position.y = cy;
      cam.lookAt(look);
      r.render(scene, cam);
      return Math.abs(th - goal) > 1e-4 || Math.abs(vel) > 1e-4 || wob > 0 || colourMoving || camMoving;
    },
    look(x, y) {
      mx = x;
      my = y;
    },
    resize(nw, nh) {
      w = nw;
      h = nh;
      r.setSize(nw, nh, false);
      cam.aspect = nw / nh;
      cam.updateProjectionMatrix();
    },
    anchors() {
      const ex = Math.cos(th) * L;
      const ey = Math.sin(th) * L;
      return [project(new Vector3(-ex, PIV - ey - 1.25, 0)), project(new Vector3(ex, PIV + ey - 1.25, 0))];
    },
    dispose() {
      r.dispose();
      pm.dispose();
    },
  };
}

/** Build time only (scripts/render_still.mjs): one still per scenario, as WebP data URLs. */
export function renderStills(keys: string[], width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const b = createBalance(canvas, { still: true });
  b.resize(width, height);
  const out: Record<string, { image: string; anchors: [[number, number], [number, number]] }> = {};
  for (const key of keys) {
    b.set(key, true);
    for (let i = 0; i < 3; i++) b.step(0);
    const [a, c] = b.anchors();
    out[key] = { image: canvas.toDataURL('image/webp', 0.86), anchors: [[a[0] / width, a[1] / height], [c[0] / width, c[1] / height]] };
  }
  b.dispose();
  return out;
}
