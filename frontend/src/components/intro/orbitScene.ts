import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RINGS, turnTowards } from './orbit';

export type OrbitItem = { id: string; ring: number; /** One coin each */ changes: number; color: string };

type Mode = 'orbit' | 'list' | 'leave';
type Body = OrbitItem & {
  stack: THREE.Group;
  coins: THREE.Mesh[];
  label: HTMLElement;
  /** Place on the ring, as a share of a full turn */
  slot: number;
  at: THREE.Vector3;
  speed: THREE.Vector3;
  size: number;
  /** Stays in the middle until then */
  starts: number;
  aside: boolean;
  held: THREE.Vector3;
};

const COIN = { radius: 0.62, height: 0.2 };
const PIECE_HEIGHT = 2.3;
const MOST_COINS = 9;
const TABLE_RADIUS = 6.1;
const TURN_MS = 70000;
const ARRIVE_MS = 2400;
const STIFFNESS = 60;
const DAMPING = 9;
/** Stacks closer than this to the one being dragged give way */
const PERSONAL_SPACE = 2.4;
/** Let go further out than this, a competitor is set aside */
const ASIDE_BEYOND = 6;
/** How far in front of the camera the stacks hang when they are part of the list */
const LIST_DEPTH = 9;
const LIST_COIN_PX = 58;

interface Listeners {
  onAside: (id: string, aside: boolean) => void;
  onDrag: (id: string | null) => void;
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

/** Coin stacks on a turning table, lit by one lamp. You are in the middle.
 * The names are ordinary buttons that follow their stack, so keyboards and screen readers work as usual. */
export class OrbitScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.5, 120);
  private readonly table = new THREE.Group();
  private readonly lamp = new THREE.SpotLight('#ffe3b0', 1050, 0, 0.55, 0.85);
  private readonly fog = new THREE.Fog('#000000', 24, 60);
  private readonly raycaster = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly observer: ResizeObserver;
  private bodies: Body[] = [];
  private mode: Mode = 'orbit';
  private slots = new Map<string, HTMLElement>();
  private turn = 0;
  private frame = 0;
  private last = 0;
  private readonly began = performance.now();
  private paused = false;
  private hovering = false;
  private distance = 20;
  private pointer = { x: 0, y: 0 };
  private lean = { x: 0, y: 0 };
  private dragged: { body: Body; offset: THREE.Vector3; startX: number; startY: number; moved: boolean } | null = null;

  /** Throws when the browser has no WebGL. */
  constructor(
    private readonly host: HTMLElement,
    labels: HTMLElement,
    private readonly you: HTMLElement,
    items: OrbitItem[],
    private readonly calm: boolean,
    private readonly listeners: Listeners,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    host.append(this.renderer.domElement);

    this.build();
    items.forEach((item, i) => {
      const label = labels.querySelector<HTMLElement>(`[data-orbit="${CSS.escape(item.id)}"]`);
      if (!label) return;
      const { stack, coins } = this.stackOf(Math.min(item.changes, MOST_COINS), this.color(item.color));
      this.scene.add(stack);
      const slot = i / items.length;
      this.bodies.push({
        ...item,
        stack,
        coins,
        label,
        slot,
        at: calm ? this.place(slot, item.ring) : new THREE.Vector3(),
        speed: new THREE.Vector3(),
        size: calm ? 1 : 0,
        starts: this.began + (calm ? 0 : 900 + i * 150),
        aside: false,
        held: new THREE.Vector3(),
      });
      label.addEventListener('pointerdown', this.handleDown);
      label.addEventListener('pointerenter', this.handleEnter);
      label.addEventListener('pointerleave', this.handleLeave);
    });
    window.addEventListener('pointermove', this.handleMove);
    window.addEventListener('pointerup', this.handleUp);
    window.addEventListener('pointercancel', this.handleUp);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    this.frame = requestAnimationFrame(this.step);
  }

  setPaused(paused: boolean) {
    this.paused = paused;
  }

  setAside(id: string, aside: boolean) {
    const body = this.bodies.find((b) => b.id === id);
    if (!body) return;
    if (aside) {
      const beside = this.camera.aspect > 1;
      const others = this.bodies.filter((b) => b.aside).length;
      const side = others % 2 ? -1 : 1;
      const row = Math.floor(others / 2) * 2;
      body.held.set(beside ? side * (TABLE_RADIUS + 1.6) : side * (1.6 + row), 0, beside ? row - 1 : TABLE_RADIUS + 1.2);
    }
    body.aside = aside;
    this.listeners.onAside(id, aside);
  }

  /** The stacks leave the table and settle beside their rows. `null` sends them back. */
  showList(slots: Map<string, HTMLElement> | null) {
    this.slots = slots ?? new Map();
    this.mode = slots ? 'list' : 'orbit';
  }

  /** Everything flies off, to make room for the dashboard. */
  leave() {
    this.mode = 'leave';
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    for (const { label } of this.bodies) {
      label.removeEventListener('pointerdown', this.handleDown);
      label.removeEventListener('pointerenter', this.handleEnter);
      label.removeEventListener('pointerleave', this.handleLeave);
    }
    window.removeEventListener('pointermove', this.handleMove);
    window.removeEventListener('pointerup', this.handleUp);
    window.removeEventListener('pointercancel', this.handleUp);
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      object.material.dispose();
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /** Turns "var(--c1)" into the color it stands for on this screen. */
  private color(css: string) {
    const name = css.match(/^var\((.+)\)$/)?.[1];
    return name ? getComputedStyle(this.host).getPropertyValue(name).trim() : css;
  }

  private build() {
    const room = new RoomEnvironment();
    const generator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = generator.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.42;
    generator.dispose();
    room.dispose();

    const dark = new THREE.Color(this.color('var(--page)'));
    this.scene.background = dark;
    this.scene.fog = this.fog;
    this.fog.color = dark;

    this.lamp.position.set(-7, 17, 6);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.set(2048, 2048);
    this.lamp.shadow.radius = 5;
    this.lamp.shadow.bias = -0.0004;
    // A little light from the viewer, for the stacks that hang in front of the list
    const fill = new THREE.DirectionalLight('#ffffff', 0.55);
    fill.position.set(0, 6, 14);
    this.scene.add(this.lamp, this.lamp.target, fill);

    const felt = new THREE.MeshStandardMaterial({ color: this.color('var(--paper)'), roughness: 0.95, metalness: 0 });
    const brass = () => new THREE.MeshStandardMaterial({ color: '#e5b04a', roughness: 0.25, metalness: 0.95, envMapIntensity: 2.2 });

    const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: dark, roughness: 1 }));
    floor.position.y = -0.45;
    floor.receiveShadow = true;

    const top = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_RADIUS, TABLE_RADIUS, 0.4, 96), felt);
    top.position.y = -0.2;
    top.castShadow = top.receiveShadow = true;
    const edge = new THREE.Mesh(new THREE.TorusGeometry(TABLE_RADIUS, 0.09, 12, 128).rotateX(Math.PI / 2), brass());
    this.table.add(top, edge);
    for (const radius of RINGS) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.018, 8, 128).rotateX(Math.PI / 2), brass());
      this.table.add(ring);
    }

    // You are a playing piece, because a coin always stands for a change
    const outline = [
      [0, 0], [0.92, 0], [0.95, 0.06], [0.95, 0.2], [0.86, 0.28], [0.7, 0.33], [0.62, 0.45], [0.4, 0.75], [0.31, 1.1], [0.3, 1.3], [0.5, 1.36], [0.52, 1.44], [0.36, 1.5],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const body = new THREE.Mesh(new THREE.LatheGeometry(outline, 64), brass());
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 40, 32), brass());
    head.position.y = PIECE_HEIGHT - 0.46;
    for (const part of [body, head]) part.castShadow = part.receiveShadow = true;
    this.table.add(body, head);
    this.scene.add(floor, this.table);
  }

  private stackOf(count: number, color: string) {
    const stack = new THREE.Group();
    // Nothing happened: a flat base shows where the first coin would go
    const heights = count === 0 ? [COIN.height * 0.35] : Array.from({ length: count }, () => COIN.height);
    const [r, bevel] = [COIN.radius, 0.035];
    const coins = heights.map((height, i) => {
      const h = height / 2;
      const outline = [
        [0, -h], [r - bevel, -h], [r, -h + bevel], [r, h - bevel], [r - bevel, h], [r * 0.8, h], [r * 0.77, h - bevel * 0.6], [0, h - bevel * 0.6],
      ].map(([x, y]) => new THREE.Vector2(x, y));
      const coin = new THREE.Mesh(
        new THREE.LatheGeometry(outline, 48),
        new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.2 }),
      );
      coin.castShadow = coin.receiveShadow = true;
      coin.rotation.y = i * 1.7;
      stack.add(coin);
      return coin;
    });
    return { stack, coins };
  }

  private place(slot: number, ring: number) {
    const angle = (slot + this.turn) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(angle) * RINGS[ring], 0, Math.sin(angle) * RINGS[ring]);
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const wide = this.camera.aspect > 1;
    this.distance = Math.max((TABLE_RADIUS + (wide ? 3 : 0.5)) / (halfHeight * this.camera.aspect), (wide ? 5.5 : 7) / halfHeight);
    this.fog.near = this.distance + 4;
    this.fog.far = this.distance + 38;
  }

  /** Looks almost straight down at first, then settles in front of the table. */
  private moveCamera(now: number, elapsed: number) {
    const arrived = this.calm ? 1 : easeOut(Math.min(1, (now - this.began) / ARRIVE_MS));
    const ease = Math.min(1, elapsed * 3);
    this.lean.x += (this.pointer.x - this.lean.x) * ease;
    this.lean.y += (this.pointer.y - this.lean.y) * ease;
    const height = THREE.MathUtils.lerp(1.45, this.camera.aspect > 1 ? 0.62 : 0.9, arrived) - (this.calm ? 0 : this.lean.y * 0.05);
    const side = this.calm ? 0 : this.lean.x * 0.14 + (1 - arrived) * -0.9;
    const distance = this.distance * THREE.MathUtils.lerp(1.5, 1, arrived);
    this.camera.position.set(Math.sin(side) * Math.cos(height) * distance, Math.sin(height) * distance, Math.cos(side) * Math.cos(height) * distance);
    this.camera.lookAt(0, this.camera.aspect > 1 ? -0.35 : 0.2, 0);
    this.camera.updateMatrixWorld();
  }

  private targetOf(body: Body, now: number): { at: THREE.Vector3; size: number } {
    if (this.mode === 'list') return this.besideRow(body);
    if (this.mode === 'leave') {
      const out = body.at.clone().setY(0);
      return { at: out.normalize().multiplyScalar(30).setY(9), size: 1 };
    }
    if (now < body.starts) return { at: new THREE.Vector3(), size: 0 };
    if (this.dragged?.moved && this.dragged.body === body) return { at: body.held.clone().setY(0.9), size: 1.08 };
    if (body.aside) return { at: body.held.clone().setY(-0.45), size: 0.92 };

    const at = this.place(body.slot, body.ring);
    if (this.dragged?.moved) {
      const away = at.clone().sub(this.dragged.body.at).setY(0);
      const push = Math.max(0, PERSONAL_SPACE - away.length());
      at.add(away.normalize().multiplyScalar(push));
    }
    return { at, size: 1 };
  }

  /** The point in front of the camera that lies behind the empty space in this competitor's row. */
  private besideRow(body: Body) {
    const slot = this.slots.get(body.id);
    if (!slot) return { at: body.at.clone(), size: 0 };
    const [box, view] = [slot.getBoundingClientRect(), this.host.getBoundingClientRect()];
    const x = ((box.left + box.width / 2 - view.left) / view.width) * 2 - 1;
    const y = 1 - ((box.bottom - box.height * 0.3 - view.top) / view.height) * 2;
    const direction = new THREE.Vector3(x, y, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    const forward = this.camera.getWorldDirection(new THREE.Vector3());
    const at = direction.multiplyScalar(LIST_DEPTH / direction.dot(forward)).add(this.camera.position);
    const perPixel = (2 * LIST_DEPTH * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / view.height;
    const px = Math.min(LIST_COIN_PX, box.width * 0.72);
    return { at, size: (px * perPixel) / (COIN.radius * 2) };
  }

  private readonly step = (now: number) => {
    const elapsed = Math.min(0.032, (now - (this.last || now)) / 1000);
    this.last = now;
    if (this.mode === 'orbit' && !this.calm && !this.paused && !this.hovering && !this.dragged) this.turn = (this.turn + (elapsed * 1000) / TURN_MS) % 1;
    this.moveCamera(now, elapsed);

    // The table sinks out of sight while the list is open
    const depth = this.mode === 'orbit' ? 0 : -9;
    this.table.position.y = this.calm ? depth : this.table.position.y + (depth - this.table.position.y) * Math.min(1, elapsed * 5);

    // Those still in orbit share the ring evenly, so a gap closes by itself
    const orbiting = this.bodies.filter((b) => !b.aside && !(this.dragged?.moved && this.dragged.body === b));
    orbiting.forEach((body, i) => {
      body.slot += turnTowards(body.slot, i / orbiting.length) * Math.min(1, elapsed * 3);
    });

    for (const body of this.bodies) this.moveBody(body, now, elapsed);
    this.renderer.render(this.scene, this.camera);
    this.placeLabels(now);
    this.frame = requestAnimationFrame(this.step);
  };

  private moveBody(body: Body, now: number, elapsed: number) {
    const { at, size } = this.targetOf(body, now);
    if (this.calm) {
      body.at.copy(at);
      body.size = size;
    } else {
      const pull = at.sub(body.at).multiplyScalar(STIFFNESS).addScaledVector(body.speed, -DAMPING);
      body.speed.addScaledVector(pull, elapsed);
      body.at.addScaledVector(body.speed, elapsed);
      body.size += (size - body.size) * Math.min(1, elapsed * 7);
    }
    body.stack.position.copy(body.at);
    body.stack.scale.setScalar(Math.max(0.0001, body.size));
    body.stack.visible = body.size > 0.01;
    if (!this.calm) body.stack.rotation.y += elapsed * (this.mode === 'list' ? 0.7 : 0.15);

    // Coins are loose: they spread out and trail behind while the stack moves fast
    const rush = Math.min(1.6, body.speed.length() * 0.09);
    const turn = body.stack.rotation.y;
    let y = 0;
    body.coins.forEach((coin, i) => {
      const height = body.changes === 0 ? COIN.height * 0.35 : COIN.height;
      const trail = -0.012 * i;
      const [vx, vz] = [body.speed.x * trail, body.speed.z * trail];
      coin.position.set(vx * Math.cos(turn) - vz * Math.sin(turn), y + height / 2, vx * Math.sin(turn) + vz * Math.cos(turn));
      y += height * (1 + rush);
    });
  }

  private toScreen(point: THREE.Vector3) {
    const { x, y } = point.clone().project(this.camera);
    return { x: ((x + 1) / 2) * this.host.clientWidth, y: ((1 - y) / 2) * this.host.clientHeight };
  }

  private placeLabels(now: number) {
    const top = this.toScreen(new THREE.Vector3(0, this.table.position.y + PIECE_HEIGHT + 0.12, 0));
    this.you.style.transform = `translate(-50%, -100%) translate(${top.x}px, ${top.y}px)`;
    for (const body of this.bodies) {
      const front = this.camera.position.clone().sub(body.at).setY(0).normalize().multiplyScalar(COIN.radius * body.size);
      const foot = this.toScreen(front.add(body.at));
      const head = this.toScreen(body.at.clone().setY(body.at.y + body.coins.length * COIN.height + 0.35));
      const { style } = body.label;
      style.transform = `translate(-50%, 0) translate(${foot.x}px, ${foot.y}px)`;
      // The part of the button that lies over the stack, so that the coins themselves can be grabbed
      style.setProperty('--reach', `${Math.max(24, Math.round(foot.y - head.y))}px`);
      style.zIndex = String(100 + Math.round(foot.y));
      style.opacity = this.mode === 'orbit' && now > body.starts + (this.calm ? 0 : 350) ? '1' : '0';
    }
  }

  private onGround(event: PointerEvent) {
    const box = this.host.getBoundingClientRect();
    const point = new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    this.raycaster.setFromCamera(point, this.camera);
    return this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3());
  }

  private readonly handleEnter = () => {
    this.hovering = true;
  };

  private readonly handleLeave = () => {
    this.hovering = false;
  };

  private readonly handleDown = (event: PointerEvent) => {
    const body = this.bodies.find((b) => b.label === event.currentTarget);
    const point = this.onGround(event);
    if (!body || !point || event.button !== 0 || this.mode !== 'orbit') return;
    this.dragged = { body, offset: body.at.clone().setY(0).sub(point), startX: event.clientX, startY: event.clientY, moved: false };
  };

  private readonly handleMove = (event: PointerEvent) => {
    this.pointer = { x: (event.clientX / window.innerWidth) * 2 - 1, y: (event.clientY / window.innerHeight) * 2 - 1 };
    if (!this.dragged) return;
    const { body, offset, startX, startY } = this.dragged;
    if (!this.dragged.moved) {
      if (Math.hypot(event.clientX - startX, event.clientY - startY) < 6) return;
      this.dragged.moved = true;
      body.aside = false;
      this.listeners.onDrag(body.id);
    }
    const point = this.onGround(event);
    if (point) body.held.copy(point.add(offset));
  };

  private readonly handleUp = () => {
    if (!this.dragged) return;
    const { body, moved } = this.dragged;
    this.dragged = null;
    this.hovering = false;
    if (!moved) return;
    body.aside = Math.hypot(body.held.x, body.held.z) > ASIDE_BEYOND;
    // It rejoins at the nearest place, and the others make room
    if (!body.aside) {
      body.slot = (Math.atan2(body.held.z, body.held.x) / (Math.PI * 2) - this.turn + 2) % 1;
      const angle = (b: Body) => (b.slot + 1) % 1;
      this.bodies.sort((a, b) => angle(a) - angle(b));
    }
    this.listeners.onAside(body.id, body.aside);
    // After the click that follows a drag, so that letting go doesn't also open it
    setTimeout(() => this.listeners.onDrag(null), 0);
  };
}
