import * as THREE from 'three';

// The home hero, in three.js — modelled on an "analysis diagram": a faceted
// 3D cut-out of your photo floating in the middle, a fine dotted ring around
// it carrying one node per stat, hairline dotted leader lines out to small
// labels, and the selected label enlarged on the right.
//
// Framework-free on purpose (plain DOM + three): components/Hero3D.tsx mounts
// it. Labels are real DOM buttons (keyboard + screen-reader friendly) that
// are positioned every frame from the projected node positions.

export interface HeroStat {
  id: string;
  label: string;        // LESSONS
  value: string;        // 15/30 xp
  hint: string;
  score: number | null; // 0–100, null = nothing to judge yet
  color: string;        // domain colour
  dark: string;         // domain colour for text
  aria: string;
}

export interface HeroData {
  stats: HeroStat[];
  portrait: string | null;
  quests: { done: boolean; color: string }[];
  level: number;
  levelPct: number;     // 0–1 toward the next overall level
  score: number | null;
  selectedId: string | null;
}

export interface HeroCallbacks {
  onSelect: (id: string) => void;   // first tap on a node/label
  onOpen: (id: string) => void;     // tap on the already-selected one
  onPortrait: () => void;           // tap on the slab while it has no photo
}

const INK = '#17150f';
const TAU = Math.PI * 2;
const RING_R = 1.0;
const SAT_R = 0.8;
const SLAB = 1.2;                  // slab size in world units
const SLAB_DEPTH = 0.07;           // in shape units (× SLAB)
const FOCUS_ANGLE = 0;             // the selected node rests at screen-right
const FONT_HUD = "'Silkscreen', 'Courier New', monospace";
const FONT_BODY = "'Sarabun', system-ui, sans-serif";

// Irregular, faceted outline in 0–1 space (so the shape's own coordinates are
// also the photo's UVs). Echoes the angular cut-out in the reference.
const OUTLINE: [number, number][] = [
  [0.10, 0.16], [0.40, 0.00], [0.90, 0.07], [1.00, 0.50], [0.82, 0.96], [0.30, 1.00], [0.00, 0.60],
];

const wrapPi = (a: number) => { a = ((a + Math.PI) % TAU + TAU) % TAU; return a - Math.PI; };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

// A ring segment from 12 o'clock, clockwise, covering `frac` of the circle.
function arcGeometry(inner: number, outer: number, frac: number): THREE.RingGeometry {
  const f = clamp(frac, 0.002, 1);
  return new THREE.RingGeometry(inner, outer, Math.max(3, Math.ceil(72 * f)), 1, Math.PI / 2, -f * TAU);
}

interface NodeObj {
  id: string;
  angle: number;
  group: THREE.Group;
  billboard: THREE.Group;
  core: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  outline: THREE.Mesh;
  gauge: THREE.Mesh;
  gaugeMat: THREE.MeshBasicMaterial;
  halo: THREE.Mesh;
  hit: THREE.Mesh;
  shown: number;        // animated score
  target: number;
  hasScore: boolean;
  sel: number;          // 0..1 selected amount (animated)
  hover: number;        // 0..1
  color: THREE.Color;
  px: number; py: number;   // last projected position, CSS px
}

interface LabelObj {
  el: HTMLElement;
  nameEl: HTMLElement;
  scoreEl: HTMLElement;
  valueEl: HTMLElement;
  w: number; h: number;
  selected: boolean;
}

export class HeroScene {
  private host: HTMLElement;
  private cb: HeroCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  private tilt = new THREE.Group();
  private ringGroup = new THREE.Group();
  private satGroup = new THREE.Group();
  private slabPivot = new THREE.Group();
  private slabBody!: THREE.Mesh;
  private faceMat!: THREE.MeshBasicMaterial;
  private sheenTex!: THREE.CanvasTexture;
  // The dotted ring doubles as the XP meter: dots light up clockwise from the top.
  private dots: { mesh: THREE.InstancedMesh; idx: number; prog: number; big: boolean }[] = [];
  private dotMeshes: THREE.InstancedMesh[] = [];
  private lastLitDots = -1;
  private nodes: NodeObj[] = [];
  private labels = new Map<string, LabelObj>();
  private sats: THREE.Mesh[] = [];
  private satSig = '';
  private raycaster = new THREE.Raycaster();

  private overlay: HTMLCanvasElement;
  private octx: CanvasRenderingContext2D;
  private labelLayer: HTMLElement;
  private camBtn: HTMLButtonElement;
  private scorePill: HTMLElement;
  private hintEl: HTMLElement;

  private W = 1; private H = 1; private dpr = 1;
  private data: HeroData | null = null;
  private selectedId: string | null = null;
  private portraitKey: string | null | undefined = undefined;
  private hasPhoto = false;
  private levelPctShown = 0;
  private levelPctTarget = 0;

  // motion state
  private phi = 0;
  private phiVel = 0;
  private lastInteraction = -999;
  private pointer = { x: 0, y: 0 };            // −1..1 parallax target
  private tiltNow = { x: 0, y: 0 };
  private flip = -1;                           // slab flip animation start time
  private dragging = false;
  private down: { x: number; y: number; t: number; target: EventTarget | null } | null = null;
  private lastDragX = 0;
  private hovering: string | null = null;
  private reduced = false;
  private visible = true;
  private raf = 0;
  private lastT = 0;
  private time = 0;
  private frame = 0;
  private disposed = false;
  private ro: ResizeObserver;
  private io: IntersectionObserver | null = null;
  private cleanup: (() => void)[] = [];
  private slabPxR = 60;

  constructor(host: HTMLElement, cb: HeroCallbacks) {
    this.host = host;
    this.cb = cb;
    this.reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    host.style.position = 'relative';
    host.style.overflow = 'hidden';
    host.style.touchAction = 'pan-y';
    host.style.userSelect = 'none';
    (host.style as any).webkitUserSelect = 'none';
    host.setAttribute('role', 'group');
    host.setAttribute('aria-label', 'Status overview. Drag to spin the ring, tap a label to focus it.');

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setClearColor(0x000000, 0);
    const canvas = this.renderer.domElement;
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);

    this.overlay = document.createElement('canvas');
    this.overlay.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
    this.overlay.setAttribute('aria-hidden', 'true');
    host.appendChild(this.overlay);
    this.octx = this.overlay.getContext('2d')!;

    this.labelLayer = document.createElement('div');
    this.labelLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
    host.appendChild(this.labelLayer);

    this.scorePill = document.createElement('div');
    this.scorePill.style.cssText = `position:absolute;left:12px;top:12px;pointer-events:none;background:${INK};color:#fff;`
      + `font:9px ${FONT_HUD};letter-spacing:1px;padding:4px 10px;border-radius:999px;white-space:nowrap;`;
    this.labelLayer.appendChild(this.scorePill);

    this.hintEl = document.createElement('div');
    this.hintEl.style.cssText = `position:absolute;left:0;right:56px;bottom:12px;text-align:center;pointer-events:none;`
      + `font:10px ${FONT_BODY};color:#94907e;letter-spacing:.3px;transition:opacity .6s;`;
    this.hintEl.textContent = 'drag to spin · tap a label to focus';
    this.labelLayer.appendChild(this.hintEl);

    this.camBtn = document.createElement('button');
    this.camBtn.type = 'button';
    this.camBtn.textContent = '📷';
    this.camBtn.style.cssText = `position:absolute;right:10px;bottom:10px;width:40px;height:40px;border-radius:20px;`
      + `border:2px solid ${INK};background:#fff;font-size:18px;line-height:1;cursor:pointer;pointer-events:auto;`
      + `box-shadow:0 2px 0 0 ${INK};padding:0;`;
    this.camBtn.addEventListener('click', () => this.cb.onPortrait());
    this.camBtn.addEventListener('pointerdown', e => e.stopPropagation());
    this.labelLayer.appendChild(this.camBtn);

    // lights — the face itself is unlit (true photo colours); these shade the
    // ink edges and the nodes.
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-2, 3, 4);
    this.scene.add(key);

    this.scene.add(this.tilt);
    this.tilt.add(this.ringGroup, this.satGroup, this.slabPivot);
    this.satGroup.position.z = 0.1;
    this.slabPivot.position.z = 0.22;

    this.buildRing();
    this.buildSlab();
    this.bindEvents();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    if (typeof IntersectionObserver !== 'undefined') {
      this.io = new IntersectionObserver(es => { this.visible = es.some(e => e.isIntersecting); }, { threshold: 0 });
      this.io.observe(host);
    }
    this.resize();
    this.lastT = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ── build ────────────────────────────────────────────────────────────────
  private buildRing() {
    // fine dotted ring — also the XP meter (see paintDots)
    const N = 120;
    const small = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 6), new THREE.MeshBasicMaterial(), N - N / 6);
    const big = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 8), new THREE.MeshBasicMaterial(), N / 6);
    const m = new THREE.Matrix4();
    let si = 0, bi = 0;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      const isBig = i % 6 === 0;
      const r = isBig ? 0.013 : 0.0075;
      m.compose(new THREE.Vector3(Math.cos(a) * RING_R, Math.sin(a) * RING_R, 0), new THREE.Quaternion(), new THREE.Vector3(r, r, r));
      const mesh = isBig ? big : small;
      const idx = isBig ? bi++ : si++;
      mesh.setMatrixAt(idx, m);
      // position along the meter: clockwise from 12 o'clock
      const prog = ((((Math.PI / 2 - a) % TAU) + TAU) % TAU) / TAU;
      this.dots.push({ mesh, idx, prog, big: isBig });
    }
    small.instanceMatrix.needsUpdate = true; big.instanceMatrix.needsUpdate = true;
    this.dotMeshes = [small, big];
    this.paintDots(0);
    this.ringGroup.add(small, big);

    // faint satellite orbit
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 160; i++) pts.push(new THREE.Vector3(Math.cos((i / 160) * TAU) * SAT_R, Math.sin((i / 160) * TAU) * SAT_R, 0));
    const orbit = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.1 }));
    this.satGroup.add(orbit);
  }

  private paintDots(pct: number) {
    const lit = new THREE.Color('#ff5c1e');
    const off = new THREE.Color('#aaa699'), offBig = new THREE.Color('#6e6a5d');
    let n = 0;
    for (const d of this.dots) {
      const on = d.prog < pct;
      if (on) n++;
      d.mesh.setColorAt(d.idx, on ? lit : d.big ? offBig : off);
    }
    for (const m of this.dotMeshes) if (m.instanceColor) m.instanceColor.needsUpdate = true;
    this.lastLitDots = n;
  }

  private buildSlab() {
    const shape = new THREE.Shape();
    OUTLINE.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: SLAB_DEPTH, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, steps: 1,
    });
    geo.translate(-0.5, -0.5, -SLAB_DEPTH / 2);

    this.faceMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const edgeMat = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.55, metalness: 0.2 });
    this.slabBody = new THREE.Mesh(geo, [this.faceMat, edgeMat]);
    this.slabBody.scale.setScalar(SLAB);
    this.slabPivot.add(this.slabBody);

    // moving sheen: a soft diagonal band that sweeps across as you tilt
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.42, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.58, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 512, 128);
    this.sheenTex = new THREE.CanvasTexture(c);
    this.sheenTex.wrapS = THREE.RepeatWrapping;
    this.sheenTex.repeat.set(0.4, 1);
    const sheenGeo = new THREE.ShapeGeometry(shape);
    sheenGeo.translate(-0.5, -0.5, 0);
    const sheen = new THREE.Mesh(sheenGeo, new THREE.MeshBasicMaterial({
      map: this.sheenTex, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sheen.scale.setScalar(SLAB);
    sheen.position.z = (SLAB_DEPTH / 2 + 0.014) * SLAB;
    this.slabPivot.add(sheen);
  }

  private placeholderTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d')!;
    const bg = g.createLinearGradient(0, 0, 512, 512);
    bg.addColorStop(0, '#cfc4fa'); bg.addColorStop(1, '#f6c2d2');
    g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
    g.fillStyle = 'rgba(23,21,15,0.07)';
    for (let x = 16; x < 512; x += 32) for (let y = 16; y < 512; y += 32) { g.beginPath(); g.arc(x, y, 2.2, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.78)';
    g.beginPath(); g.arc(256, 205, 78, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(256, 450, 150, 118, 0, Math.PI, TAU); g.fill();
    g.fillStyle = INK;
    g.font = `22px ${FONT_HUD}`;
    g.textAlign = 'center';
    g.fillText('ADD YOUR PHOTO', 256, 410);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  private buildNodes(stats: HeroStat[]) {
    for (const n of this.nodes) { this.ringGroup.remove(n.group); n.group.traverse(o => { (o as THREE.Mesh).geometry?.dispose?.(); }); }
    for (const l of this.labels.values()) l.el.remove();
    this.nodes = []; this.labels.clear();

    stats.forEach((st, i) => {
      const angle = (i / stats.length) * TAU;
      const group = new THREE.Group();
      group.position.set(Math.cos(angle) * RING_R, Math.sin(angle) * RING_R, 0);
      const color = new THREE.Color(st.color);

      const coreMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.05 });
      const core = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 24), coreMat);
      const outline = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 20), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
      group.add(outline, core);

      const billboard = new THREE.Group();
      group.add(billboard);
      const track = new THREE.Mesh(new THREE.RingGeometry(0.168, 0.176, 64),
        new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.16, side: THREE.DoubleSide }));
      const gaugeMat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
      const gauge = new THREE.Mesh(arcGeometry(0.16, 0.184, 0.01), gaugeMat);
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.21, 0.222, 64),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
      halo.visible = false;
      billboard.add(track, gauge, halo);

      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      hit.userData.id = st.id;
      group.add(hit);

      this.ringGroup.add(group);
      this.nodes.push({
        id: st.id, angle, group, billboard, core, coreMat, outline, gauge, gaugeMat, halo, hit,
        shown: 0, target: 0, hasScore: false, sel: 0, hover: 0, color, px: 0, py: 0,
      });

      // DOM label (a real, focusable button)
      const el = document.createElement('div');
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.dataset.stat = st.id;
      el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:auto;cursor:pointer;white-space:nowrap;will-change:transform;'
        + 'padding:3px 4px;border-radius:6px;outline-offset:2px;touch-action:pan-y;';
      const nameEl = document.createElement('div');
      const scoreEl = document.createElement('div');
      const valueEl = document.createElement('div');
      el.append(nameEl, scoreEl, valueEl);
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.activate(st.id); }
      });
      this.labelLayer.insertBefore(el, this.scorePill);
      this.labels.set(st.id, { el, nameEl, scoreEl, valueEl, w: 60, h: 28, selected: false });
    });
  }

  private buildSats(quests: { done: boolean; color: string }[]) {
    for (const s of this.sats) { this.satGroup.remove(s); s.geometry.dispose(); (s.material as THREE.Material).dispose(); }
    this.sats = quests.map((q, i) => {
      const a = (i / Math.max(1, quests.length)) * TAU;
      const m = new THREE.Mesh(new THREE.SphereGeometry(q.done ? 0.045 : 0.032, 14, 14),
        q.done ? new THREE.MeshStandardMaterial({ color: q.color, roughness: 0.35, emissive: q.color, emissiveIntensity: 0.35 })
               : new THREE.MeshBasicMaterial({ color: '#cfcbbd' }));
      m.position.set(Math.cos(a) * SAT_R, Math.sin(a) * SAT_R, 0);
      this.satGroup.add(m);
      return m;
    });
  }

  // ── data ─────────────────────────────────────────────────────────────────
  setData(d: HeroData) {
    if (this.disposed) return;
    const prev = this.data;
    this.data = d;

    const sameIds = prev && prev.stats.length === d.stats.length && prev.stats.every((s, i) => s.id === d.stats[i].id);
    if (!sameIds) this.buildNodes(d.stats);

    d.stats.forEach((st, i) => {
      const n = this.nodes[i];
      n.hasScore = st.score !== null;
      n.target = st.score ?? 0;
      n.color.set(st.color);
      // no score yet: a washed-out version of the attribute's own colour, so they stay tellable apart
      n.coreMat.color.set(st.color);
      if (st.score === null) n.coreMat.color.lerp(new THREE.Color('#d8d4c6'), 0.62);
      n.gaugeMat.color.set(st.color);
      (n.halo.material as THREE.MeshBasicMaterial).color.set(st.color);
    });

    const sel = d.selectedId;
    if (sel !== this.selectedId) { this.selectedId = sel; this.lastInteraction = -999; this.phiVel = 0; }
    this.refreshLabels();

    // portrait
    if (d.portrait !== this.portraitKey) {
      this.portraitKey = d.portrait;
      this.hasPhoto = !!d.portrait;
      if (d.portrait) {
        const key = d.portrait;
        new THREE.TextureLoader().load(key, tex => {
          if (this.disposed || this.portraitKey !== key) { tex.dispose(); return; }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
          this.faceMat.map?.dispose();
          this.faceMat.map = tex; this.faceMat.needsUpdate = true;
        });
      } else {
        this.faceMat.map?.dispose();
        this.faceMat.map = this.placeholderTexture(); this.faceMat.needsUpdate = true;
      }
      this.camBtn.setAttribute('aria-label', d.portrait ? 'Change photo' : 'Add photo');
      this.camBtn.title = d.portrait ? 'Change photo' : 'Add photo';
    }

    // quest satellites
    const sig = d.quests.map(q => `${q.done ? 1 : 0}${q.color}`).join('|');
    if (sig !== this.satSig) { this.satSig = sig; this.buildSats(d.quests); }

    this.levelPctTarget = clamp(d.levelPct, 0, 1);
    this.scorePill.textContent = `LV ${d.level}${d.score !== null ? `  ·  SCORE ${d.score}` : ''}`;
  }

  private refreshLabels() {
    if (!this.data) return;
    this.data.stats.forEach(st => {
      const l = this.labels.get(st.id);
      if (!l) return;
      const sel = st.id === this.selectedId;
      l.selected = sel;
      l.el.setAttribute('aria-label', st.aria);
      l.el.setAttribute('aria-pressed', String(sel));
      l.nameEl.textContent = st.label;
      l.nameEl.style.cssText = `font:${sel ? 11 : 9}px ${FONT_HUD};letter-spacing:${sel ? 1.6 : 1.1}px;color:${sel ? st.dark : '#6e6a5d'};`;
      l.scoreEl.textContent = st.score === null ? '–' : String(st.score);
      l.scoreEl.style.cssText = sel
        ? `font:26px ${FONT_HUD};color:${INK};line-height:1.15;display:block;`
        : 'display:none;';
      l.valueEl.textContent = st.value;
      l.valueEl.style.cssText = `font:${sel ? 12 : 10.5}px ${FONT_BODY};color:${sel ? INK : '#6e6a5d'};${sel ? 'font-weight:700;' : ''}`;
      l.el.style.background = sel ? 'rgba(255,255,255,0.78)' : 'transparent';
      l.el.style.zIndex = sel ? '2' : '1';
      l.w = l.el.offsetWidth; l.h = l.el.offsetHeight;
    });
  }

  // ── interaction ──────────────────────────────────────────────────────────
  private activate(id: string) {
    this.hintEl.style.opacity = '0';
    if (id === this.selectedId) this.cb.onOpen(id); else this.cb.onSelect(id);
  }

  private bindEvents() {
    const h = this.host;
    const on = <K extends keyof HTMLElementEventMap>(t: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      h.addEventListener(t, fn as EventListener);
      this.cleanup.push(() => h.removeEventListener(t, fn as EventListener));
    };

    on('pointerdown', e => {
      this.down = { x: e.clientX, y: e.clientY, t: performance.now(), target: e.target };
      this.dragging = true; this.lastDragX = e.clientX; this.phiVel = 0;
      this.lastInteraction = this.time;
      try { h.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    });
    on('pointermove', e => {
      const r = h.getBoundingClientRect();
      this.pointer.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      this.pointer.y = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      if (this.dragging && this.down) {
        const dx = e.clientX - this.lastDragX;
        this.lastDragX = e.clientX;
        if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 6) {
          this.hintEl.style.opacity = '0';
          this.phi += dx * 0.011;
          this.phiVel = this.phiVel * 0.6 + (dx * 0.011 * 60) * 0.4;
        }
        this.lastInteraction = this.time;
      } else if (e.pointerType === 'mouse') {
        const id = this.pickNode(e.clientX, e.clientY);
        this.hovering = id;
        h.style.cursor = id || this.pickSlab(e.clientX, e.clientY) ? 'pointer' : 'grab';
      }
    });
    const end = (e: PointerEvent, cancelled: boolean) => {
      if (!this.dragging) return;
      this.dragging = false;
      try { h.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      const d = this.down; this.down = null;
      if (!d || cancelled) return;
      const dist = Math.hypot(e.clientX - d.x, e.clientY - d.y);
      if (dist <= 6 && performance.now() - d.t < 600) this.tap(e.clientX, e.clientY, d.target);
      if (e.pointerType !== 'mouse') { this.pointer.x = 0; this.pointer.y = 0; }
    };
    on('pointerup', e => end(e, false));
    on('pointercancel', e => end(e, true));
    on('pointerleave', () => { this.pointer.x = 0; this.pointer.y = 0; this.hovering = null; });

    const canvas = this.renderer.domElement;
    const lost = (e: Event) => e.preventDefault();
    canvas.addEventListener('webglcontextlost', lost);
    this.cleanup.push(() => canvas.removeEventListener('webglcontextlost', lost));
  }

  private tap(cx: number, cy: number, target: EventTarget | null) {
    const labelEl = (target as HTMLElement | null)?.closest?.('[data-stat]') as HTMLElement | null;
    if (labelEl?.dataset.stat) return this.activate(labelEl.dataset.stat);
    const id = this.pickNode(cx, cy);
    if (id) return this.activate(id);
    if (this.pickSlab(cx, cy)) {
      if (!this.hasPhoto) this.cb.onPortrait();
      else this.flip = this.time;
    }
  }

  private ndc(cx: number, cy: number): THREE.Vector2 {
    const r = this.host.getBoundingClientRect();
    return new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -(((cy - r.top) / r.height) * 2 - 1));
  }
  private pickNode(cx: number, cy: number): string | null {
    this.raycaster.setFromCamera(this.ndc(cx, cy), this.camera);
    const hits = this.raycaster.intersectObjects(this.nodes.map(n => n.hit), false);
    return hits.length ? (hits[0].object.userData.id as string) : null;
  }
  private pickSlab(cx: number, cy: number): boolean {
    this.raycaster.setFromCamera(this.ndc(cx, cy), this.camera);
    return this.raycaster.intersectObject(this.slabBody, false).length > 0;
  }

  // ── size ─────────────────────────────────────────────────────────────────
  private resize() {
    if (this.disposed) return;
    const r = this.host.getBoundingClientRect();
    this.W = Math.max(1, Math.round(r.width));
    this.H = Math.max(1, Math.round(r.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.W, this.H, false);
    this.overlay.width = Math.round(this.W * this.dpr);
    this.overlay.height = Math.round(this.H * this.dpr);
    this.camera.aspect = this.W / this.H;
    // Frame so the ring takes ~58% of the width, leaving room for the labels.
    const visibleW = (RING_R * 2) / 0.58;
    const visibleH = visibleW / this.camera.aspect;
    this.camera.position.set(0, 0, (visibleH / 2) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.camera.updateProjectionMatrix();
    this.refreshLabels();
  }

  // ── frame ────────────────────────────────────────────────────────────────
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastT) / 1000);
    this.lastT = now;
    if (!this.visible || document.hidden) return;
    this.time += dt;
    this.frame++;
    this.step(dt);
    this.renderer.render(this.scene, this.camera);
    this.drawOverlay();
  };

  private step(dt: number) {
    const k = (rate: number) => 1 - Math.exp(-rate * dt);
    const t = this.time;
    const calm = this.reduced ? 0 : 1;

    // ring spin: free while dragging/coasting, then settle on the selection
    if (!this.dragging) {
      this.phi += this.phiVel * dt;
      this.phiVel *= Math.exp(-2.6 * dt);
      if (Math.abs(this.phiVel) < 0.05) this.phiVel = 0;
      const sel = this.nodes.find(n => n.id === this.selectedId);
      if (sel) {
        if (this.phiVel === 0 && t - this.lastInteraction > 0.6) {
          const delta = wrapPi(FOCUS_ANGLE - sel.angle - this.phi);
          this.phi += delta * k(this.reduced ? 12 : 4.5);
        }
      } else if (this.phiVel === 0) {
        this.phi += 0.05 * dt * calm;
      }
    }
    this.ringGroup.rotation.z = this.phi;
    this.satGroup.rotation.z = -t * 0.12 * calm;

    // parallax tilt
    this.tiltNow.x += (this.pointer.x - this.tiltNow.x) * k(5);
    this.tiltNow.y += (this.pointer.y - this.tiltNow.y) * k(5);
    this.tilt.rotation.y = this.tiltNow.x * 0.2;
    this.tilt.rotation.x = this.tiltNow.y * 0.16 - 0.04;

    // slab: three-quarter turn like the reference, swaying, following the pointer more than the ring
    let flipY = 0;
    if (this.flip >= 0) {
      const f = (t - this.flip) / 0.95;
      if (f >= 1) this.flip = -1; else flipY = ease(f) * TAU;
    }
    this.slabPivot.rotation.y = -0.38 + this.tiltNow.x * 0.42 + Math.sin(t * 0.7) * 0.1 * calm + flipY;
    this.slabPivot.rotation.x = 0.1 - this.tiltNow.y * 0.3 + Math.sin(t * 0.9 + 1) * 0.04 * calm;
    this.slabPivot.rotation.z = -0.05 + Math.sin(t * 0.5) * 0.02 * calm;
    this.slabPivot.position.y = Math.sin(t * 1.1) * 0.022 * calm;
    this.sheenTex.offset.x = 0.3 + clamp(this.tiltNow.x + Math.sin(t * 0.7) * 0.25 * calm, -1, 1) * 0.25;

    // XP meter: light the ring's dots up to the current level progress
    this.levelPctShown += (this.levelPctTarget - this.levelPctShown) * k(2.5);
    const lit = this.dots.filter(d => d.prog < this.levelPctShown).length;
    if (lit !== this.lastLitDots) this.paintDots(this.levelPctShown);

    // nodes
    const camQ = this.camera.quaternion;
    const tmpQ = new THREE.Quaternion();
    for (const n of this.nodes) {
      n.shown += (n.target - n.shown) * k(3.2);
      const selected = n.id === this.selectedId;
      n.sel += ((selected ? 1 : 0) - n.sel) * k(8);
      n.hover += ((this.hovering === n.id ? 1 : 0) - n.hover) * k(12);
      const base = n.hasScore ? 0.062 + 0.034 * (n.shown / 100) : 0.05;
      const s = base * (1 + 0.55 * n.sel + 0.18 * n.hover);
      n.core.scale.setScalar(s);
      n.outline.scale.setScalar(s * 1.2);
      n.coreMat.emissive.copy(n.color);
      n.coreMat.emissiveIntensity = n.hasScore ? (0.08 + 0.28 * n.sel + (n.shown > 85 ? 0.12 : 0)) : 0;
      // billboards face the camera
      n.group.getWorldQuaternion(tmpQ).invert();
      n.billboard.quaternion.copy(tmpQ).multiply(camQ);
      n.billboard.scale.setScalar(1 + 0.5 * n.sel);
      const frac = n.hasScore ? n.shown / 100 : 0;
      if (Math.abs(frac - ((n.gauge.userData.frac as number) ?? -1)) > 0.004) {
        n.gauge.userData.frac = frac;
        n.gauge.geometry.dispose();
        n.gauge.geometry = arcGeometry(0.158, 0.186, frac);
        n.gauge.visible = frac > 0.004;
      }
      n.halo.visible = n.sel > 0.05;
      if (n.halo.visible) {
        n.halo.scale.setScalar(1 + 0.12 * Math.sin(t * 3.2) * calm + 0.1);
        (n.halo.material as THREE.MeshBasicMaterial).opacity = 0.55 * n.sel;
      }
    }
    // satellites pulse softly
    this.sats.forEach((m, i) => { m.scale.setScalar(1 + 0.07 * Math.sin(t * 2 + i) * calm); });

    if (this.frame % 45 === 0) for (const l of this.labels.values()) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
  }

  private project(v: THREE.Vector3): { x: number; y: number } {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.W, y: (-p.y * 0.5 + 0.5) * this.H };
  }

  private drawOverlay() {
    const ctx = this.octx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.W, this.H);
    this.scene.updateMatrixWorld(true);

    const centre = this.slabPivot.getWorldPosition(new THREE.Vector3());
    const c = this.project(centre);
    // pixels per world unit at the slab, for its on-screen radius
    const e = this.project(centre.clone().add(new THREE.Vector3(1, 0, 0)));
    const ppu = Math.hypot(e.x - c.x, e.y - c.y);
    this.slabPxR = ppu * SLAB * 0.5;

    const v = new THREE.Vector3();
    for (const n of this.nodes) {
      n.group.getWorldPosition(v);
      const p = this.project(v);
      n.px = p.x; n.py = p.y;
      const l = this.labels.get(n.id);
      if (!l || !this.data) continue;
      const st = this.data.stats.find(s => s.id === n.id)!;

      let dx = p.x - c.x, dy = p.y - c.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      const gap = (l.selected ? 30 : 22) + n.sel * 6;
      const ax = p.x + dx * gap, ay = p.y + dy * gap;

      let left: number, top: number;
      if (dx > 0.28) left = ax; else if (dx < -0.28) left = ax - l.w; else left = ax - l.w / 2;
      if (Math.abs(dx) <= 0.28) top = dy > 0 ? ay : ay - l.h; else top = ay - l.h / 2 + dy * l.h * 0.35;
      left = clamp(left, 2, this.W - l.w - 2);
      top = clamp(top, 2, this.H - l.h - 2);
      l.el.style.transform = `translate3d(${left.toFixed(1)}px,${top.toFixed(1)}px,0)`;
      l.el.dataset.nx = String(Math.round(p.x));
      l.el.dataset.ny = String(Math.round(p.y));

      // hairline dotted leader: node → nearest point on the label box
      const tx = clamp(p.x, left, left + l.w), ty = clamp(p.y, top, top + l.h);
      const nodeR = 11 + n.sel * 6;
      const dl = Math.hypot(tx - p.x, ty - p.y) || 1;
      const sx = p.x + ((tx - p.x) / dl) * nodeR;
      const sy = p.y + ((ty - p.y) / dl) * nodeR;
      ctx.lineWidth = 1;
      ctx.strokeStyle = l.selected ? st.dark : 'rgba(23,21,15,0.32)';
      ctx.setLineDash([1.5, 3]);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();

      if (l.selected) {
        // …and on from the node in to the edge of the slab, like the reference
        const ex = c.x + dx * this.slabPxR * 1.02, ey = c.y + dy * this.slabPxR * 1.02;
        ctx.strokeStyle = st.dark;
        ctx.beginPath(); ctx.moveTo(p.x - dx * nodeR, p.y - dy * nodeR); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = st.dark;
        ctx.beginPath(); ctx.arc(ex, ey, 2.4, 0, TAU); ctx.fill();
      }
    }
    ctx.setLineDash([]);

  }

  // ── teardown ─────────────────────────────────────────────────────────────
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io?.disconnect();
    this.cleanup.forEach(fn => fn());
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(x => {
        (x as THREE.MeshBasicMaterial).map?.dispose?.();
        x.dispose();
      });
    });
    this.sheenTex.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.host.replaceChildren();
  }
}
