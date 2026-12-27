import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RISE_WEEKS, firstOf, showValue, type Rise } from '@/lib/rise';

const TALLEST = 4.4;
const WIDTH = 1.25;
const WEEK_MS = 720;
const TURN_SPEED = 0.09;
/** An opened tower stands a little to the left of the middle, so that yours stays in view */
const FRONT = -0.5;
const SHORTEST = 0.02;
const FULL = Math.PI * 2;

type Block = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
type Tower = {
  id: string;
  group: THREE.Group;
  /** What it was at the start, what came on top, and what was lost */
  base: Block;
  gain: Block;
  loss: Block;
  mirror: Block;
  ripple: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  angle: number;
  values: (number | null)[];
  start: number;
  height: number;
  rippleAt: number;
  label: HTMLElement;
  number: HTMLElement;
  difference: HTMLElement;
  shown: string;
};

interface Listeners {
  onWeek: (week: number) => void;
  onEnd: () => void;
  onPick: (id: string | null) => void;
}

const smooth = (x: number) => x * x * (3 - 2 * x);
const nearest = (angle: number) => angle - FULL * Math.round(angle / FULL);

/** Your company in the middle, the competitors in a ring around it. Their towers rise and fall as the weeks go by. */
export class RiseScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
  private readonly ring = new THREE.Group();
  private readonly labels = document.createElement('div');
  private readonly raycaster = new THREE.Raycaster();
  private readonly environment: THREE.Texture;
  private readonly observers: { disconnect(): void }[] = [];
  private readonly block = new RoundedBoxGeometry(WIDTH, 1, WIDTH, 4, 0.09).translate(0, 0.5, 0);
  private readonly outline = new THREE.EdgesGeometry(new THREE.BoxGeometry(WIDTH, 1, WIDTH).translate(0, 0.5, 0));
  private towers: Tower[] = [];
  private rise: Rise | null = null;
  private scale = 1;
  private radius = 3.4;
  private week = RISE_WEEKS;
  private playing = false;
  private turn = 0;
  private push = 0;
  private tilt = 0;
  private picked: string | null = null;
  private hovered: Tower | null = null;
  private dragged: { x: number; y: number; turn: number; tilt: number; moved: boolean } | null = null;
  private restUntil = 0;
  private visible = true;
  private last = 0;
  private frame = 0;

  /** Throws when the browser has no WebGL. */
  constructor(
    private readonly host: HTMLElement,
    private readonly calm: boolean,
    private readonly listeners: Listeners,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.labels.className = 'rise-labels';
    this.labels.setAttribute('aria-hidden', 'true');
    host.append(this.renderer.domElement, this.labels);

    // Something to reflect, so that the towers look like polished glass
    const generator = new THREE.PMREMGenerator(this.renderer);
    this.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
    generator.dispose();
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = 0.45;

    const sun = new THREE.DirectionalLight('#ffffff', 1.9);
    sun.position.set(-6, 12, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 4;
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 35 });
    const back = new THREE.DirectionalLight('#ffffff', 0.7);
    back.position.set(8, 4, -6);
    this.scene.add(sun, back, this.ring);

    const canvas = this.renderer.domElement;
    canvas.style.touchAction = 'pan-y';
    canvas.addEventListener('pointerdown', this.handleDown);
    canvas.addEventListener('pointermove', this.handleHover);
    canvas.addEventListener('pointerleave', this.handleLeave);
    window.addEventListener('pointermove', this.handleMove);
    window.addEventListener('pointerup', this.handleUp);
    window.addEventListener('pointercancel', this.handleUp);

    const resize = new ResizeObserver(() => this.resize());
    resize.observe(host);
    // No drawing while scrolled out of view
    const view = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      cancelAnimationFrame(this.frame);
      this.last = 0;
      if (this.visible) this.frame = requestAnimationFrame(this.step);
    });
    view.observe(host);
    this.observers.push(resize, view);
  }

  setData(rise: Rise) {
    this.clear();
    this.rise = rise;
    const all = [...rise.rows.flatMap((row) => row.values), rise.own?.value ?? 0].map((v) => v ?? 0);
    this.scale = TALLEST / Math.max(1, ...all);
    this.radius = Math.max(3.3, rise.rows.length * 0.66);

    this.addFloor();
    rise.rows.forEach((row, i) => {
      const angle = (i / rise.rows.length) * FULL;
      this.towers.push(this.towerOf(row.id, row.name, row.color, row.values, firstOf(row) ?? 0, angle));
    });
    if (rise.own) {
      this.towers.push(this.towerOf('own', `${rise.own.name} (you)`, 'var(--you)', Array(RISE_WEEKS + 1).fill(rise.own.value), rise.own.value, null));
      this.addLevel(rise.own.value * this.scale);
    }
    this.resize();
  }

  /** Starts just before the first week with a number, as an empty floor says nothing. Returns the week it starts from. */
  play(): number {
    if (this.week >= RISE_WEEKS) {
      const known = this.towers.filter((t) => t.id !== 'own').map((t) => t.values.findIndex((v) => v !== null));
      this.week = Math.max(0, Math.min(RISE_WEEKS, ...known.filter((week) => week >= 0)) - 1);
    }
    this.playing = true;
    return Math.floor(this.week);
  }

  pause() {
    this.playing = false;
  }

  setWeek(week: number) {
    this.playing = false;
    this.week = week;
  }

  /** Turns the ring until this tower stands in front. */
  pick(id: string | null) {
    this.picked = id;
    this.push = 0;
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    for (const observer of this.observers) observer.disconnect();
    window.removeEventListener('pointermove', this.handleMove);
    window.removeEventListener('pointerup', this.handleUp);
    window.removeEventListener('pointercancel', this.handleUp);
    this.clear();
    this.block.dispose();
    this.outline.dispose();
    this.environment.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labels.remove();
  }

  private clear() {
    this.ring.traverse((object) => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.LineSegments)) return;
      if (object.geometry !== this.block && object.geometry !== this.outline) object.geometry.dispose();
      object.material.alphaMap?.dispose();
      object.material.dispose();
    });
    this.ring.clear();
    this.labels.replaceChildren();
    this.towers = [];
    this.hovered = null;
  }

  private color(css: string) {
    const name = css.match(/^var\((.+)\)$/)?.[1];
    return new THREE.Color(name ? getComputedStyle(this.host).getPropertyValue(name).trim() : css);
  }

  /** `angle` is null for your own tower, which stands in the middle. */
  private towerOf(id: string, name: string, css: string, values: (number | null)[], start: number, angle: number | null): Tower {
    const color = this.color(css);
    const group = new THREE.Group();
    if (angle !== null) group.position.set(Math.sin(angle) * this.radius, 0, Math.cos(angle) * this.radius);
    group.rotation.y = angle ?? 0;

    const add = (options: THREE.MeshStandardMaterialParameters) => {
      const mesh = new THREE.Mesh(this.block, new THREE.MeshStandardMaterial({ color, roughness: 0.22, metalness: 0.1, ...options }));
      mesh.userData.id = id;
      group.add(mesh);
      return mesh;
    };
    const base = add({ color: angle === null ? color : color.clone().multiplyScalar(0.8) });
    const gain = add({ color: color.clone().lerp(new THREE.Color('#ffffff'), 0.26), emissive: color, emissiveIntensity: 0.25 });
    const loss = add({ transparent: true, opacity: 0.14, depthWrite: false });
    loss.add(new THREE.LineSegments(this.outline, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 })));
    // Upside down under the floor, which is not quite solid
    const mirror = add({ transparent: true, opacity: 0.5 });
    base.castShadow = gain.castShadow = base.receiveShadow = true;

    const ripple = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false }));
    ripple.position.y = 0.02;
    group.add(ripple);
    this.ring.add(group);

    const label = document.createElement('div');
    label.className = id === 'own' ? 'rise-tag is-own' : 'rise-tag';
    label.style.setProperty('--own', css);
    const number = document.createElement('b');
    const who = document.createElement('span');
    who.textContent = name;
    const difference = document.createElement('em');
    const top = document.createElement('div');
    top.append(number, difference);
    label.append(top, who);
    this.labels.append(label);
    return { id, group, base, gain, loss, mirror, ripple, angle: angle ?? 0, values, start, height: 0, rippleAt: -Infinity, label, number, difference, shown: '' };
  }

  private addFloor() {
    const reach = this.radius + 2.6;
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(reach, 96).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: this.color('var(--paper)'), roughness: 0.35, metalness: 0, transparent: true, opacity: 0.86, alphaMap: fadingDisc() }),
    );
    floor.receiveShadow = true;
    floor.renderOrder = 1;
    this.ring.add(floor);
    for (const [at, opacity] of [
      [this.radius - 1.3, 0.16],
      [this.radius, 0.3],
      [this.radius + 1.3, 0.16],
    ]) {
      const line = new THREE.Mesh(new THREE.RingGeometry(at, at + 0.025, 128).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.color('var(--ink)'), transparent: true, opacity, depthWrite: false }));
      line.position.y = 0.01;
      line.renderOrder = 2;
      this.ring.add(line);
    }
  }

  /** A sheet of glass at your price. Towers that break through it cost more than you. */
  private addLevel(height: number) {
    const reach = this.radius + 1.15;
    const glass = new THREE.Mesh(
      new THREE.CircleGeometry(reach, 96).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: this.color('var(--you)'), transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }),
    );
    const edge = new THREE.Mesh(new THREE.TorusGeometry(reach, 0.022, 8, 160).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.color('var(--you)') }));
    glass.position.y = edge.position.y = height;
    glass.renderOrder = 5;
    this.ring.add(glass, edge);
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.render();
  }

  private readonly step = (now: number) => {
    const elapsed = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;

    if (this.playing) {
      const before = Math.floor(this.week);
      this.week = Math.min(RISE_WEEKS, this.week + (elapsed * 1000) / WEEK_MS);
      if (Math.floor(this.week) !== before) this.listeners.onWeek(Math.floor(this.week));
      if (this.week >= RISE_WEEKS) {
        this.playing = false;
        this.listeners.onEnd();
      }
    }

    const target = this.towers.find((t) => t.id === this.picked);
    if (target && target.id !== 'own' && !this.dragged) this.turn += nearest(FRONT - target.angle - this.turn) * Math.min(1, this.calm ? 1 : elapsed * 4);
    else if (!this.dragged) {
      this.turn += this.push * elapsed;
      this.push *= Math.exp(-elapsed * 2.5);
      if (!this.calm && !this.picked && !this.hovered && now > this.restUntil) this.turn += TURN_SPEED * elapsed;
    }
    this.moveTowers(now, elapsed);
    this.render();
    this.frame = requestAnimationFrame(this.step);
  };

  private valueAt({ values }: Tower): number | null {
    const week = Math.floor(this.week);
    const [from, to] = [values[week], values[Math.min(week + 1, RISE_WEEKS)]];
    if (from === null || to === null) return from;
    // Stays for a moment, then moves, so that every step can be seen
    return from + (to - from) * smooth(THREE.MathUtils.clamp((this.week - week) * 1.6 - 0.6, 0, 1));
  }

  private moveTowers(now: number, elapsed: number) {
    const follow = this.calm ? 1 : Math.min(1, elapsed * 9);
    for (const tower of this.towers) {
      const value = this.valueAt(tower);
      const wanted = (value ?? 0) * this.scale;
      if (Math.abs(wanted - tower.height) > 0.06 && now - tower.rippleAt > 900 && tower.id !== 'own') tower.rippleAt = now;
      tower.height += (wanted - tower.height) * follow;

      const start = tower.start * this.scale;
      const low = Math.min(start, tower.height);
      tower.base.scale.y = Math.max(SHORTEST, low);
      tower.gain.visible = tower.height - start > 0.01;
      tower.gain.position.y = low;
      tower.gain.scale.y = Math.max(SHORTEST, tower.height - low);
      tower.loss.visible = start - tower.height > 0.01 && value !== null;
      tower.loss.position.y = low;
      tower.loss.scale.y = Math.max(SHORTEST, start - low);
      tower.mirror.scale.y = -Math.max(SHORTEST, tower.height);

      const focus = this.hovered === tower || this.picked === tower.id;
      const dim = this.picked !== null && this.picked !== tower.id && tower.id !== 'own';
      tower.base.material.emissive.copy(tower.base.material.color);
      tower.base.material.emissiveIntensity += ((focus ? 0.5 : dim ? 0 : 0.12) - tower.base.material.emissiveIntensity) * follow;
      tower.label.classList.toggle('is-dim', dim);

      const age = (now - tower.rippleAt) / 1100;
      tower.ripple.material.opacity = age < 1 ? (1 - age) * 0.9 : 0;
      tower.ripple.scale.setScalar(0.9 + Math.min(1, age) * 1.1);

      if (!this.rise) continue;
      const current = value === null ? null : tower.values[Math.round(this.week)];
      const text = showValue(this.rise, current);
      if (text === tower.shown) continue;
      tower.number.textContent = tower.shown = text;
      const moved = this.rise.mode === 'price' && current !== null ? current - tower.start : 0;
      tower.difference.textContent = moved === 0 ? '' : `${moved > 0 ? '+' : '−'}${showValue(this.rise, Math.abs(moved))}`;
    }
  }

  private render() {
    this.ring.rotation.y = this.turn;
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const distance = Math.max((TALLEST * 0.55 + this.radius * 0.36 + 0.9) / half, (this.radius + 1.5) / (half * this.camera.aspect));
    const middle = new THREE.Vector3(0, TALLEST * 0.45, 0);
    this.camera.position.setFromSphericalCoords(distance, 1.17 + this.tilt, 0).add(middle);
    this.camera.lookAt(middle);
    this.camera.updateMatrixWorld();
    this.ring.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);
    this.placeLabels();
  }

  /** The nearest label keeps its place. The ones behind it move up until nothing overlaps. */
  private placeLabels() {
    const { clientWidth: width, clientHeight: height } = this.host;
    const point = new THREE.Vector3();
    const placed: { left: number; right: number; top: number; bottom: number }[] = [];
    const list = this.towers.map((tower) => {
      point.set(0, Math.max(tower.height, tower.loss.visible ? tower.start * this.scale : 0) + 0.12, 0).applyMatrix4(tower.group.matrixWorld);
      const depth = point.distanceTo(this.camera.position);
      point.project(this.camera);
      return { tower, depth, x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height };
    });
    list.sort((a, b) => a.depth - b.depth);
    list.forEach(({ tower, x, y }, i) => {
      const [w, h] = [tower.label.offsetWidth, tower.label.offsetHeight];
      const left = THREE.MathUtils.clamp(x - w / 2, 4, Math.max(4, width - w - 4));
      let top = y - h;
      for (let tries = 0; tries < placed.length; tries++) {
        const hit = placed.find((p) => left < p.right + 4 && left + w > p.left - 4 && top < p.bottom + 4 && top + h > p.top - 4);
        if (!hit) break;
        top = hit.top - h - 6;
      }
      placed.push({ left, right: left + w, top, bottom: top + h });
      // Whole pixels, or the text turns blurry
      tower.label.style.transform = `translate(${Math.round(left)}px, ${Math.round(Math.max(0, top))}px)`;
      tower.label.style.zIndex = String(50 - i);
    });
  }

  private find(event: PointerEvent): Tower | null {
    const box = this.renderer.domElement.getBoundingClientRect();
    const point = new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    this.raycaster.setFromCamera(point, this.camera);
    const [hit] = this.raycaster.intersectObjects(this.towers.flatMap((t) => [t.base, t.gain]).filter((m) => m.visible));
    return hit ? (this.towers.find((t) => t.id === hit.object.userData.id) ?? null) : null;
  }

  private readonly handleDown = (event: PointerEvent) => {
    if (event.button === 0) this.dragged = { x: event.clientX, y: event.clientY, turn: this.turn, tilt: this.tilt, moved: false };
  };

  private readonly handleHover = (event: PointerEvent) => {
    if (this.dragged) return;
    this.hovered = event.pointerType === 'mouse' ? this.find(event) : null;
    this.renderer.domElement.style.cursor = this.hovered ? 'pointer' : 'grab';
  };

  private readonly handleLeave = () => {
    this.hovered = null;
  };

  private readonly handleMove = (event: PointerEvent) => {
    if (!this.dragged) return;
    const [dx, dy] = [event.clientX - this.dragged.x, event.clientY - this.dragged.y];
    if (!this.dragged.moved && Math.hypot(dx, dy) < 6) return;
    if (!this.dragged.moved && this.picked) this.listeners.onPick(null);
    this.dragged.moved = true;
    const turn = this.dragged.turn + dx * 0.008;
    this.push = THREE.MathUtils.clamp((turn - this.turn) * 40, -4, 4);
    this.turn = turn;
    this.tilt = THREE.MathUtils.clamp(this.dragged.tilt - dy * 0.003, -0.45, 0.25);
  };

  private readonly handleUp = (event: PointerEvent) => {
    const dragged = this.dragged;
    this.dragged = null;
    this.restUntil = performance.now() + 3000;
    if (!dragged || dragged.moved) return;
    const tower = this.find(event);
    this.listeners.onPick(tower && tower.id !== 'own' && tower.id !== this.picked ? tower.id : null);
  };
}

/** Solid in the middle, gone at the edge. */
function fadingDisc(): THREE.Texture {
  const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const g = canvas.getContext('2d')!;
  const fade = g.createRadialGradient(128, 128, 60, 128, 128, 128);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(0.55, '#ccc');
  fade.addColorStop(1, '#000');
  g.fillStyle = fade;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}
