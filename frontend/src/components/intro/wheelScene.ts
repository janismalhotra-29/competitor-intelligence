import * as THREE from 'three';

const CARD = { width: 2.05, height: 1.4 };
const RADIUS = 3.55;
const FULL = Math.PI * 2;
/** The wheel spins up and slows down, while the cards shoot out of the light one after the other */
const SPIN_MS = 4200;
const FIRST_CARD_MS = 650;
const CARD_EVERY_MS = 95;
const CARD_FLIGHT_MS = 1150;
/** Without a touch it moves on by itself */
const NEXT_AFTER_MS = 3600;
const DETAIL_DEPTH = 8;
const DUST = 420;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => clamp01(x) ** 2 * (3 - 2 * clamp01(x));
const easeOut = (x: number, power = 4) => 1 - (1 - clamp01(x)) ** power;
/** Shoots a little past the end and comes back */
const overshoot = (x: number) => (x >= 1 ? 1 : 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2);
/** From one card to another by the shortest way around */
export const shortest = (offset: number, count: number) => offset - count * Math.round(offset / count);

const VERTEX = /* glsl */ `
  uniform float bend;
  uniform float wave;
  uniform float time;
  varying vec2 at;
  void main() {
    at = uv;
    vec3 p = position;
    if (abs(bend) > 0.001) {
      float a = p.x * bend;
      p = vec3(sin(a) / bend, p.y, (1.0 - cos(a)) / bend);
    }
    p.z += sin(p.x * 2.4 + p.y * 1.5 + time * 7.0) * wave;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D picture;
  uniform vec3 rim;
  uniform vec3 night;
  uniform float rimWidth;
  uniform float light;
  uniform float fade;
  uniform float sheen;
  varying vec2 at;
  const vec2 size = vec2(${CARD.width.toFixed(2)}, ${CARD.height.toFixed(2)});
  void main() {
    vec2 p = abs((at - 0.5) * size) - size * 0.5 + 0.1;
    float edge = length(max(p, 0.0)) + min(max(p.x, p.y), 0.0) - 0.1;
    float soft = fwidth(edge) * 1.2;
    float alpha = (1.0 - smoothstep(-soft, soft, edge)) * fade;
    if (alpha < 0.01) discard;
    vec2 uv = gl_FrontFacing ? at : vec2(1.0 - at.x, at.y);
    vec3 color = texture2D(picture, uv).rgb * (gl_FrontFacing ? 1.0 : 0.25);
    float band = (at.x + at.y * 0.5) - sheen;
    color += 0.35 * exp(-band * band * 90.0);
    color = mix(night, color, light);
    color = mix(color, rim, smoothstep(-rimWidth - soft, -rimWidth + soft, edge));
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

type Mode = 'wheel' | 'detail' | 'list' | 'leave';
type Pose = { at: THREE.Vector3; turn: THREE.Quaternion; size: number };
type Face = { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; color: THREE.Color };

interface Listeners {
  /** Another card came to the front */
  onFront: (index: number) => void;
  /** A card was clicked */
  onPick: (index: number) => void;
  /** Someone took over, so it no longer moves by itself */
  onTouch: () => void;
}

/** A wheel of curved cards around a light. One card is always in front; it can leave the wheel and fill the screen. */
export class WheelScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  private readonly raycaster = new THREE.Raycaster();
  private readonly observer: ResizeObserver;
  private readonly faces: Face[];
  private readonly glow: THREE.Sprite;
  private readonly flare: THREE.Group;
  private readonly dust: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly wheelTurn = new THREE.Quaternion();
  private readonly red: THREE.Color;
  private readonly center = new THREE.Vector3();
  private readonly began = performance.now();
  private mode: Mode = 'wheel';
  /** Which card is in front. Runs on past the last card, so the wheel never has to turn back. */
  private position = 0;
  private speed = 0;
  private target = 0;
  private open = { index: 0, share: 0, speed: 0 };
  private away = 0;
  private leftAt = 0;
  private front = 0;
  private paused = false;
  private movedAt = 0;
  private wheelTimer = 0;
  private frame = 0;
  private last = 0;
  private pointer = { x: 0, y: 0 };
  private tilt = { x: 0, y: 0 };
  private wide = true;
  private distance = 13;
  private dragged: { x: number; y: number; from: number; moved: boolean } | null = null;

  /** Throws when the browser has no WebGL. */
  constructor(
    private readonly host: HTMLElement,
    pictures: { canvas: HTMLCanvasElement; color: string }[],
    lamp: string,
    night: string,
    private readonly calm: boolean,
    private readonly listeners: Listeners,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.append(this.renderer.domElement);
    this.red = new THREE.Color(lamp);

    this.faces = pictures.map(({ canvas, color }) => this.faceOf(canvas, new THREE.Color(color), new THREE.Color(night)));
    this.scene.add(...this.faces.map((face) => face.mesh));
    this.glow = this.spriteOf(softDot(), '#ffffff', 0);
    this.flare = this.flareOf(new THREE.Color(lamp));
    this.dust = this.dustOf(new THREE.Color(lamp));
    this.scene.add(this.glow, this.flare, this.dust);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handleDown);
    canvas.addEventListener('wheel', this.handleWheel, { passive: false });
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

  next(direction: 1 | -1) {
    this.target = Math.round(this.target) + direction;
    this.movedAt = performance.now();
    if (this.mode === 'detail') this.open.index = this.indexOf(this.target);
  }

  show(index: number) {
    this.target += shortest(index - this.target, this.faces.length);
    this.open.index = index;
    this.mode = 'detail';
  }

  setMode(mode: 'wheel' | 'list') {
    this.mode = mode;
    this.movedAt = performance.now();
  }

  /** The cards fly past the viewer and the light fills the screen. */
  leave() {
    this.mode = 'leave';
    this.leftAt = performance.now();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.wheelTimer);
    this.observer.disconnect();
    window.removeEventListener('pointermove', this.handleMove);
    window.removeEventListener('pointerup', this.handleUp);
    window.removeEventListener('pointercancel', this.handleUp);
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Points) object.geometry.dispose();
      if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Sprite) {
        object.material.map?.dispose();
        object.material.uniforms?.picture.value.dispose();
        object.material.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private faceOf(canvas: HTMLCanvasElement, color: THREE.Color, night: THREE.Color): Face {
    const picture = new THREE.CanvasTexture(canvas);
    picture.colorSpace = THREE.SRGBColorSpace;
    picture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      // Drawn in order instead, or crossing cards would cut each other
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        picture: { value: picture },
        rim: { value: new THREE.Color() },
        night: { value: night },
        bend: { value: 0.4 },
        wave: { value: 0 },
        time: { value: 0 },
        rimWidth: { value: 0.012 },
        light: { value: 1 },
        fade: { value: 1 },
        sheen: { value: -1 },
      },
    });
    return { mesh: new THREE.Mesh(new THREE.PlaneGeometry(CARD.width, CARD.height, 32, 6), material), color };
  }

  private spriteOf(map: THREE.Texture, color: THREE.ColorRepresentation, opacity: number) {
    return new THREE.Sprite(new THREE.SpriteMaterial({ map, color, opacity, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  }

  /** You: a warm light with long rays. */
  private flareOf(color: THREE.Color) {
    const flare = new THREE.Group();
    const halo = this.spriteOf(softDot(), color, 0.75);
    halo.scale.setScalar(5.2);
    const core = this.spriteOf(softDot(), '#fffaf0', 1);
    core.scale.setScalar(1.7);
    const rays = this.spriteOf(rayPicture(), color.clone().lerp(new THREE.Color('#ffffff'), 0.5), 0.9);
    rays.scale.setScalar(7.5);
    const streak = this.spriteOf(softDot(), color, 0.55);
    streak.scale.set(15, 0.16, 1);
    flare.add(halo, rays, streak, core);
    return flare;
  }

  private dustOf(color: THREE.Color) {
    const places = new Float32Array(DUST * 3);
    for (let i = 0; i < DUST; i++) {
      // Spread evenly without looking regular
      const angle = i * 2.39996;
      const radius = 0.6 + ((i * 0.6180339) % 1) * 7;
      places.set([Math.cos(angle) * radius, Math.sin(angle) * radius, (((i * 0.7548776) % 1) - 0.5) * 5], i * 3);
    }
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(places, 3));
    return new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ map: softDot(), color, size: 0.075, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
  }

  private indexOf(position: number) {
    const count = this.faces.length;
    return ((Math.round(position) % count) + count) % count;
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.wide = this.camera.aspect > 1;
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.distance = this.wide ? (RADIUS + 1.35) / half : (RADIUS + 0.9) / (half * this.camera.aspect);
    // The wheel stands to the right, where the title leaves room; on a phone above it
    this.center.set(this.wide ? 1.15 * this.camera.aspect : 0, this.wide ? 0.3 : 1.9, 0);
  }

  /** Where a card belongs on the wheel. `offset` is its distance from the front card. */
  private onWheel(offset: number, focus: number): Pose {
    const start = this.wide ? 2.98 : -Math.PI / 2;
    const angle = start - (offset / this.faces.length) * FULL;
    const lift = focus * (this.wide ? 1 : 0.55);
    const radius = RADIUS + (this.wide ? focus * 0.35 : 0);
    const at = new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, lift * 1.7).applyQuaternion(this.wheelTurn).add(this.center);
    const roll = shortestAngle(angle - start) * 0.42 * (1 - focus);
    const turn = this.wheelTurn.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, focus * 0.2, -roll * Math.cos(roll))));
    return { at, turn, size: 0.92 + focus * (this.wide ? 0.8 : 0.55) };
  }

  /** Large and flat in front of the viewer, beside the details. */
  private inDetail(): Pose {
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * DETAIL_DEPTH;
    const halfWidth = half * this.camera.aspect;
    const room = this.wide ? Math.min(halfWidth * 1.08, half * 1.18 * (CARD.width / CARD.height)) : halfWidth * 1.8;
    const x = this.wide ? -halfWidth * 0.94 + room / 2 + halfWidth * 0.03 : 0;
    return {
      at: new THREE.Vector3(x, this.wide ? 0 : half * 0.42, -DETAIL_DEPTH).applyMatrix4(this.camera.matrixWorld),
      turn: this.camera.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.tilt.y * -0.05, 0.1 + this.tilt.x * 0.08, 0))),
      size: room / CARD.width,
    };
  }

  private readonly step = (now: number) => {
    const elapsed = Math.min(0.033, (now - (this.last || now)) / 1000);
    this.last = now;
    const age = this.calm ? Infinity : now - this.began;
    const follow = this.calm ? 1 : Math.min(1, elapsed * 4);

    if (age > SPIN_MS + 600 && this.mode === 'wheel' && !this.calm && !this.paused && !this.dragged && now - Math.max(this.movedAt, this.began + SPIN_MS) > NEXT_AFTER_MS) {
      this.next(1);
    }
    if (this.calm) this.position = this.target;
    else {
      this.speed += ((this.target - this.position) * 42 - this.speed * 9.5) * elapsed;
      this.position += this.speed * elapsed;
    }
    // Opening springs a little too far, closing does not
    const wanted = this.mode === 'detail' ? 1 : 0;
    if (this.calm) this.open.share = wanted;
    else {
      this.open.speed += ((wanted - this.open.share) * 70 - this.open.speed * 13) * elapsed;
      this.open.share += this.open.speed * elapsed;
    }
    this.away += ((this.mode === 'list' ? 1 : 0) - this.away) * follow;
    this.tilt.x += (this.pointer.x - this.tilt.x) * follow * 0.7;
    this.tilt.y += (this.pointer.y - this.tilt.y) * follow * 0.7;

    this.moveCamera(age);
    this.moveCards(now, age);
    this.moveLight(now, age, elapsed);
    this.renderer.render(this.scene, this.camera);

    const front = this.indexOf(this.mode === 'detail' ? this.target : this.position);
    if (front !== this.front && age > SPIN_MS * 0.55) {
      this.front = front;
      this.listeners.onFront(front);
    }
    this.frame = requestAnimationFrame(this.step);
  };

  private moveCamera(age: number) {
    const arrived = easeOut(age / SPIN_MS, 3);
    // The wheel is seen from the side, and turns towards the viewer as it opens
    const yaw = (this.wide ? 0.52 : 0.12) + (1 - arrived) * 1.0 + this.tilt.x * 0.12;
    const pitch = -0.12 + (1 - arrived) * -0.5 + this.tilt.y * 0.1;
    this.wheelTurn.setFromEuler(new THREE.Euler(pitch, yaw, 0));
    this.camera.position.set(0, 0, this.distance * (1 + (1 - arrived) * 0.35 + this.away * 0.35));
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
  }

  private moveCards(now: number, age: number) {
    const count = this.faces.length;
    const spin = (1 - easeOut(age / SPIN_MS, 4)) * count * 2.6;
    const rush = Math.min(1, Math.abs(this.speed) * 0.12 + spin * 0.05);
    const settled = smooth((age - SPIN_MS * 0.6) / 1100);
    const opened = clamp01(this.open.share);
    const gone = this.mode === 'leave' ? (now - this.leftAt) / 620 : 0;

    this.faces.forEach(({ mesh, color }, i) => {
      const { uniforms } = mesh.material;
      const offset = shortest(i - this.position - spin, count);
      const focus = smooth(1 - Math.abs(offset)) * settled;
      const pose = this.onWheel(offset, focus);

      // Out of the light, one after the other, tumbling
      const flight = (age - FIRST_CARD_MS - i * CARD_EVERY_MS) / CARD_FLIGHT_MS;
      const out = overshoot(clamp01(flight));
      mesh.visible = flight > 0;
      if (flight < 1) {
        pose.at.lerpVectors(this.center, pose.at, out);
        pose.size *= Math.max(0.001, out);
        pose.turn.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((1 - out) * 2.4, (1 - out) * -4, (1 - out) * 2)));
      }

      const isOpen = i === this.open.index;
      if (isOpen && this.open.share > 0.001) {
        const detail = this.inDetail();
        const share = this.open.share;
        pose.at.lerp(detail.at, share);
        // Swings towards the viewer on its way
        pose.at.z += Math.sin(clamp01(share) * Math.PI) * 1.6;
        pose.turn.slerp(detail.turn, clamp01(share)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(clamp01(share) * Math.PI) * -0.7));
        pose.size = Math.max(0.01, THREE.MathUtils.lerp(pose.size, detail.size, share));
      } else {
        const back = Math.max(opened, this.away);
        pose.at.sub(this.center).multiplyScalar(1 + back * 0.35).add(this.center);
        pose.at.z -= back * 3;
      }
      if (gone > 0) {
        const burst = gone * gone * 26;
        pose.at.add(pose.at.clone().sub(this.center).normalize().multiplyScalar(burst * 0.55)).setZ(pose.at.z + burst);
      }

      mesh.position.copy(pose.at);
      mesh.quaternion.copy(pose.turn);
      mesh.scale.setScalar(pose.size);
      const own = isOpen ? opened : 0;
      // The nearest card is drawn last, so that its soft edge lies over the others
      mesh.renderOrder = 10 + Math.round((focus + own * 4) * 100) + Math.round(pose.at.z * 4);
      uniforms.time.value = now / 1000;
      uniforms.bend.value = (0.34 + rush * 0.35) * (1 - own);
      uniforms.wave.value = this.calm ? 0 : 0.012 + rush * 0.05 + Math.sin(own * Math.PI) * 0.08;
      uniforms.rimWidth.value = 0.012 + Math.max(focus * 0.034, own * 0.018);
      // The front card gets a red frame, the others a thin one in their own color
      uniforms.rim.value.copy(color).lerp(this.red, Math.max(focus, own));
      uniforms.light.value = isOpen ? 1 : (0.62 + focus * 0.38) * (1 - Math.max(opened, this.away) * 0.9);
      uniforms.fade.value = (1 - smooth(gone)) * (isOpen && this.mode !== 'list' ? 1 : 1 - Math.max(opened, this.away) * 0.72);
      uniforms.sheen.value = Math.max(focus, own) > 0.5 ? ((now / 1000) % 4.2) * 1.3 - 0.8 : -1;

      if (focus > 0.5 || (isOpen && opened > 0.5)) {
        this.glow.position.copy(mesh.position).setZ(mesh.position.z - 0.4);
        this.glow.scale.set(CARD.width * pose.size * 2, CARD.height * pose.size * 2.2, 1);
        this.glow.material.color.copy(this.red);
        this.glow.material.opacity = Math.max(focus, own) * 0.6 * (1 - this.away) * (1 - clamp01(gone));
      }
    });
  }

  private moveLight(now: number, age: number, elapsed: number) {
    const lit = overshoot(clamp01(age / 700));
    // Flashes when the cards leave it, and again when everything does
    const flash = age < 3000 ? Math.exp(-(((age - FIRST_CARD_MS - 250) / 420) ** 2)) : 0;
    const gone = this.mode === 'leave' ? clamp01((now - this.leftAt) / 620) : 0;
    const quiet = Math.max(clamp01(this.open.share) * 0.8, this.away * 0.75);
    const breath = this.calm ? 1 : 1 + Math.sin(now / 900) * 0.06;
    this.flare.position.copy(this.center);
    this.flare.scale.setScalar(Math.max(0.001, lit * breath * (1 + flash * 1.5 + gone * 5) * (1 - quiet * 0.45)));
    const rays = this.flare.children[1] as THREE.Sprite;
    rays.material.rotation = this.calm ? 0 : now / 14000;
    for (const sprite of this.flare.children as THREE.Sprite[]) {
      sprite.material.userData.full ??= sprite.material.opacity;
      sprite.material.opacity = sprite.material.userData.full * (1 - quiet);
    }
    this.dust.position.copy(this.center);
    this.dust.quaternion.copy(this.wheelTurn);
    if (!this.calm) this.dust.rotateZ((this.position + (1 - easeOut(age / SPIN_MS, 4)) * this.faces.length * 2.6) * -0.32 + now / 40000);
    this.dust.scale.setScalar(Math.max(0.001, easeOut((age - FIRST_CARD_MS) / 2200) * (1 + gone * 3)));
    this.dust.material.opacity += ((this.mode === 'wheel' ? 0.8 : 0.35) - this.dust.material.opacity) * Math.min(1, elapsed * 4);
  }

  private find(event: PointerEvent): number {
    const box = this.renderer.domElement.getBoundingClientRect();
    const point = new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    this.raycaster.setFromCamera(point, this.camera);
    const hits = this.raycaster.intersectObjects(this.faces.filter((f) => f.mesh.visible).map((f) => f.mesh));
    hits.sort((a, b) => b.object.renderOrder - a.object.renderOrder);
    return this.faces.findIndex((face) => face.mesh === hits[0]?.object);
  }

  private readonly handleDown = (event: PointerEvent) => {
    if (event.button === 0) this.dragged = { x: event.clientX, y: event.clientY, from: this.target, moved: false };
  };

  private readonly handleMove = (event: PointerEvent) => {
    this.pointer = { x: (event.clientX / window.innerWidth) * 2 - 1, y: (event.clientY / window.innerHeight) * 2 - 1 };
    if (!this.dragged) {
      if (event.target === this.renderer.domElement) this.renderer.domElement.style.cursor = this.mode === 'wheel' && this.find(event) >= 0 ? 'pointer' : 'grab';
      return;
    }
    const [dx, dy] = [event.clientX - this.dragged.x, event.clientY - this.dragged.y];
    if (!this.dragged.moved && Math.hypot(dx, dy) < 6) return;
    if (!this.dragged.moved) this.listeners.onTouch();
    this.dragged.moved = true;
    if (this.mode === 'wheel') this.target = this.dragged.from - (dx + (this.wide ? -dy : 0)) / 130;
  };

  private readonly handleUp = (event: PointerEvent) => {
    const dragged = this.dragged;
    this.dragged = null;
    if (!dragged) return;
    this.movedAt = performance.now();
    if (dragged.moved) {
      // Runs on for as long as the push was strong, and stops at a card
      this.target = Math.round(this.target + this.speed * 0.12);
      return;
    }
    const index = this.find(event);
    if (index >= 0 && (this.mode === 'wheel' || this.mode === 'detail')) this.listeners.onPick(index);
  };

  private readonly handleWheel = (event: WheelEvent) => {
    event.preventDefault();
    if (this.mode !== 'wheel') return;
    this.listeners.onTouch();
    this.target += THREE.MathUtils.clamp(event.deltaY + event.deltaX, -120, 120) / 150;
    this.movedAt = performance.now();
    clearTimeout(this.wheelTimer);
    this.wheelTimer = window.setTimeout(() => (this.target = Math.round(this.target)), 170);
  };
}

const shortestAngle = (angle: number) => angle - FULL * Math.round(angle / FULL);

function draw(size: number, paint: (g: CanvasRenderingContext2D) => void) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  paint(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const softDot = () =>
  draw(128, (g) => {
    const light = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    light.addColorStop(0, '#ffffffff');
    light.addColorStop(0.18, '#ffffffaa');
    light.addColorStop(0.45, '#ffffff33');
    light.addColorStop(1, '#ffffff00');
    g.fillStyle = light;
    g.fillRect(0, 0, 128, 128);
  });

/** Long and short rays from the middle. */
const rayPicture = () =>
  draw(512, (g) => {
    g.translate(256, 256);
    for (let i = 0; i < 16; i++) {
      const length = i % 4 === 0 ? 250 : i % 2 === 0 ? 170 : 105;
      const ray = g.createLinearGradient(0, 0, length, 0);
      ray.addColorStop(0, '#ffffffcc');
      ray.addColorStop(1, '#ffffff00');
      g.fillStyle = ray;
      g.beginPath();
      g.moveTo(0, -5);
      g.lineTo(length, 0);
      g.lineTo(0, 5);
      g.fill();
      g.rotate((Math.PI * 2) / 16);
    }
  });
