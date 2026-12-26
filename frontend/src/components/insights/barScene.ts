import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type SceneRow = { id: string; label: string; color: string };
export type SceneBar = {
  row: number;
  col: number;
  /** 0 to 1, as a share of the tallest bar */
  value: number;
  title: string;
  detail: string;
  /** Written above the bar */
  tag?: string;
  /** Passed back when the bar is clicked */
  pick?: { competitorId: string; changeId: string };
};
export type SceneData = { rows: SceneRow[]; columns: string[]; bars: SceneBar[] };

type Hover = { bar: SceneBar; x: number; y: number } | null;
type Entry = { mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>; bar: SceneBar; from: number; to: number; start: number };

const MAX_HEIGHT = 3.6;
const GROW_MS = 900;
// Where the view starts, and how far it sways to each side
const POLAR = 1.06;
const SWAY_CENTER = -0.55;
const SWAY = 0.28;
const LABEL_ROOM = 0.4;

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** A turnable grid of painted blocks on ruled paper.
 * The narrow camera angle keeps the blocks parallel, like a technical drawing.
 * Plain three.js, so that React only has to pass data in. */
export class BarScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(13, 1, 1, 400);
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2(9, 9);
  private readonly observers: { disconnect(): void }[] = [];
  private readonly stage = new THREE.Group();
  private readonly labels = document.createElement('div');
  private anchors: { element: HTMLElement; position: THREE.Vector3; entry?: string }[] = [];
  private entries = new Map<string, Entry>();
  private data: SceneData = { rows: [], columns: [], bars: [] };
  private hovered: Entry | null = null;
  private touched = false;
  private visible = true;
  private frame = 0;
  private pressed = { x: 0, y: 0 };
  private distance = 20;

  /** Throws when the browser has no WebGL. */
  constructor(
    private readonly host: HTMLElement,
    private readonly calm: boolean,
    private readonly onHover: (hover: Hover) => void,
    private readonly onPick: (bar: SceneBar) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.labels.className = 'scene-labels';
    this.labels.setAttribute('aria-hidden', 'true');
    host.append(this.renderer.domElement, this.labels);

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // Daylight from the upper left, so that every block has a light, a middle and a dark side
    const sun = new THREE.DirectionalLight('#fff8ea', 2.1);
    sun.position.set(-9, 15, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 3;
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12, near: 1, far: 45 });
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#b9c8b8', 1.9), sun, this.stage);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, {
      enablePan: false,
      enableZoom: false,
      enableDamping: true,
      minPolarAngle: 0.65,
      maxPolarAngle: 1.38,
      minAzimuthAngle: -0.95,
      maxAzimuthAngle: 0.95,
      rotateSpeed: 0.6,
    });
    this.controls.target.set(0, 1.25, 0);
    // Sideways drags turn the scene; up and down still scrolls the page on a phone
    this.renderer.domElement.style.touchAction = 'pan-y';
    this.controls.addEventListener('start', () => (this.touched = true));

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', this.handleMove);
    canvas.addEventListener('pointerleave', this.handleLeave);
    canvas.addEventListener('pointerdown', this.handleDown);
    canvas.addEventListener('pointerup', this.handleUp);

    const resize = new ResizeObserver(() => this.resize());
    resize.observe(host);
    // No drawing while scrolled out of view
    const view = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      if (this.visible) this.loop();
    });
    view.observe(host);
    this.observers.push(resize, view);
    this.placeCamera(SWAY_CENTER, POLAR);
  }

  setData(data: SceneData) {
    const sameShape = data.rows.map((r) => r.id).join() === this.data.rows.map((r) => r.id).join() && data.columns.length === this.data.columns.length;
    this.data = data;
    if (!sameShape) this.buildStage();

    const now = performance.now();
    const seen = new Set<string>();
    for (const bar of data.bars) {
      // The track alone means "nothing happened"
      if (bar.value <= 0) continue;
      const id = `${data.rows[bar.row].id}:${bar.col}`;
      seen.add(id);
      const to = bar.value * MAX_HEIGHT;
      const existing = this.entries.get(id);
      if (existing) {
        existing.bar = bar;
        if (Math.abs(existing.to - to) > 1e-3) Object.assign(existing, { from: existing.mesh.scale.y, to, start: now });
        continue;
      }
      const color = this.color(data.rows[bar.row].color);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 1, 0.7).translate(0, 0.5, 0),
        new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0 }),
      );
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.position.set(this.x(bar.col), 0, this.z(bar.row));
      mesh.scale.y = 0.001;
      this.stage.add(mesh);
      this.entries.set(id, { mesh, bar, from: 0.001, to, start: now + (this.calm ? -GROW_MS : bar.col * 45 + bar.row * 70) });
    }
    for (const [id, entry] of this.entries) {
      if (seen.has(id)) continue;
      this.dispose3D(entry.mesh);
      this.entries.delete(id);
    }
    this.updateLabels();
    this.resize();
    // Out of view nothing is animated, but the picture must not stay behind the data
    if (this.visible) this.loop();
    else this.draw(now);
  }

  turn(direction: -1 | 1) {
    this.touched = true;
    this.placeCamera(this.controls.getAzimuthalAngle() + direction * 0.3, this.controls.getPolarAngle());
    this.loop();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.visible = false;
    for (const observer of this.observers) observer.disconnect();
    this.controls.dispose();
    this.clearStage();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labels.remove();
  }

  /** Turns "var(--c1)" into the color it stands for in the current theme. */
  private color(css: string) {
    const name = css.match(/^var\((.+)\)$/)?.[1];
    return name ? getComputedStyle(this.host).getPropertyValue(name).trim() : css;
  }

  private x(col: number) {
    return (col - (this.data.columns.length - 1) / 2) * this.columnGap();
  }

  /** A few columns stand further apart, so that their labels and price tags fit. */
  private columnGap() {
    return this.data.columns.length <= 4 ? 3.4 : 1;
  }

  private rowGap() {
    return this.data.columns.length <= 4 ? 2.1 : 1.55;
  }

  private length() {
    return this.data.columns.length * this.columnGap() + 0.3;
  }

  private z(row: number) {
    return (row - (this.data.rows.length - 1) / 2) * this.rowGap();
  }

  private dispose3D(object: THREE.Object3D) {
    object.removeFromParent();
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      object.material.dispose();
    }
  }

  private clearStage() {
    for (const child of [...this.stage.children]) this.dispose3D(child);
    this.entries.clear();
    this.hovered = null;
  }

  private buildStage() {
    this.clearStage();
    const { rows, columns } = this.data;
    const [length, depth] = [this.length(), rows.length * this.rowGap()];

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(length + 12, depth + 12).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.2 }));
    floor.receiveShadow = true;
    this.stage.add(floor);

    // A ruled account page: a line per competitor, a column per week, a double margin in red
    const rule = (width: number, height: number, x: number, z: number, color: string) => {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(width, height).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.color(color) }));
      line.position.set(x, -0.01, z);
      this.stage.add(line);
    };
    for (let i = 0; i <= rows.length; i++) rule(length, 0.035, 0, i * this.rowGap() - depth / 2, 'var(--line-strong)');
    for (let i = 1; i <= columns.length; i++) rule(0.025, depth, i * this.columnGap() - (columns.length * this.columnGap()) / 2, 0, 'var(--line)');
    for (const x of [0, 0.12]) rule(0.035, depth, x - length / 2, 0, 'var(--marker)');
    this.updateLabels();
  }

  private updateLabels() {
    const { rows, columns } = this.data;
    this.labels.replaceChildren();
    const add = (text: string, className: string, position: THREE.Vector3, entry?: string) => {
      const element = document.createElement('span');
      element.textContent = text;
      element.className = className;
      this.labels.append(element);
      this.anchors.push({ element, position, entry });
      return element;
    };
    this.anchors = [];
    rows.forEach((row, i) => {
      const swatch = document.createElement('i');
      swatch.style.background = row.color;
      add(row.label, 'scene-row', new THREE.Vector3(-this.length() / 2 - 0.45, 0, this.z(i))).append(swatch);
    });
    for (const bar of this.data.bars) {
      if (bar.tag) add(bar.tag, 'scene-tag', new THREE.Vector3(this.x(bar.col), 0, this.z(bar.row)), `${rows[bar.row].id}:${bar.col}`);
    }
    columns.forEach((label, i) => {
      if (label) add(label, 'scene-column', new THREE.Vector3(this.x(i), 0, this.z(rows.length - 1) + this.rowGap() / 2 + 0.2));
    });
  }

  private placeCamera(azimuth: number, polar: number) {
    const { minAzimuthAngle, maxAzimuthAngle } = this.controls;
    const angle = THREE.MathUtils.clamp(azimuth, minAzimuthAngle, maxAzimuthAngle);
    this.camera.position.setFromSphericalCoords(this.distance, polar, angle).add(this.controls.target);
    this.camera.lookAt(this.controls.target);
  }

  /** How far the drawing reaches above or below its middle while it sways, including room for the labels. */
  private heightInView() {
    const [halfLength, halfDepth] = [this.length() / 2, (this.data.rows.length * this.rowGap()) / 2];
    const { y: middle } = this.controls.target;
    const turn = Math.sin(SWAY_CENTER - SWAY) * -1;
    const front = Math.cos(POLAR) * (halfLength * turn + halfDepth * Math.cos(SWAY_CENTER - SWAY));
    return Math.max(front + middle * Math.sin(POLAR), front + (MAX_HEIGHT - middle) * Math.sin(POLAR)) + LABEL_ROOM;
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    // In a narrow space the names need more of the left side; on a phone they are listed below instead
    const namesShown = window.innerWidth > 768;
    const shift = namesShown && width < 720 ? 55 : 0;
    this.camera.setViewOffset(width, height, -shift, 0, width, height);
    this.camera.updateProjectionMatrix();

    const halfTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    // Leaves room on the left for the names
    const spread = Math.hypot(this.length(), this.data.rows.length * this.rowGap()) / 2 + (namesShown ? (width < 720 ? 1.3 : 0.9) : 1.1);
    const byWidth = spread / (halfTan * this.camera.aspect);
    const byHeight = this.heightInView() / halfTan;
    this.distance = Math.max(byWidth, byHeight, 9);
    this.placeCamera(this.controls.getAzimuthalAngle(), this.controls.getPolarAngle());
    this.loop();
  }

  private readonly loop = () => {
    cancelAnimationFrame(this.frame);
    if (!this.visible) return;
    this.frame = requestAnimationFrame(this.draw);
  };

  private readonly draw = (now: number) => {
    let moving = false;
    for (const entry of this.entries.values()) {
      const progress = THREE.MathUtils.clamp((now - entry.start) / GROW_MS, 0, 1);
      if (progress < 1) moving = true;
      entry.mesh.scale.y = Math.max(0.001, entry.from + (entry.to - entry.from) * easeOut(progress));
    }
    // A slow sway shows that this is 3D. It stops for good once someone takes hold of it.
    const swaying = !this.calm && !this.touched && !this.hovered;
    if (swaying) this.placeCamera(SWAY_CENTER + Math.sin(now / 5200) * SWAY, POLAR);
    else if (this.controls.update()) moving = true;

    this.renderer.render(this.scene, this.camera);
    this.positionLabels();
    if (moving || swaying || this.touched) this.loop();
  };

  private positionLabels() {
    const { clientWidth: width, clientHeight: height } = this.host;
    const point = new THREE.Vector3();
    for (const { element, position, entry } of this.anchors) {
      point.copy(position);
      if (entry) point.y = this.entries.get(entry)?.mesh.scale.y ?? 0;
      point.project(this.camera);
      element.style.transform = `translate(${((point.x + 1) / 2) * width}px, ${((1 - point.y) / 2) * height}px)`;
    }
  }

  private find(event: PointerEvent): Entry | null {
    const box = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const [hit] = this.raycaster.intersectObjects([...this.entries.values()].map((e) => e.mesh));
    return hit ? ([...this.entries.values()].find((e) => e.mesh === hit.object) ?? null) : null;
  }

  private highlight(entry: Entry | null) {
    if (this.hovered && this.hovered !== entry) this.hovered.mesh.material.emissiveIntensity = 0;
    this.hovered = entry;
    if (entry) entry.mesh.material.emissiveIntensity = 0.3;
    this.renderer.domElement.style.cursor = entry?.bar.pick ? 'pointer' : 'grab';
    this.loop();
  }

  private readonly handleMove = (event: PointerEvent) => {
    const entry = event.buttons ? null : this.find(event);
    if (entry !== this.hovered) this.highlight(entry);
    const box = this.host.getBoundingClientRect();
    this.onHover(entry ? { bar: entry.bar, x: event.clientX - box.left, y: event.clientY - box.top } : null);
  };

  private readonly handleLeave = () => {
    this.highlight(null);
    this.onHover(null);
  };

  private readonly handleDown = (event: PointerEvent) => {
    this.pressed = { x: event.clientX, y: event.clientY };
  };

  private readonly handleUp = (event: PointerEvent) => {
    // A drag turns the scene; only a still press opens a bar
    if (Math.hypot(event.clientX - this.pressed.x, event.clientY - this.pressed.y) > 6) return;
    const entry = this.find(event);
    if (entry?.bar.pick) this.onPick(entry.bar);
  };
}
