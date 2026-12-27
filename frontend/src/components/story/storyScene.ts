import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createFloor, createStudio, cssColor, loadPage } from '@/components/insights/studio';
import { formatMoney } from '@/lib/insights';
import type { Story } from '@/lib/story';

const SCREEN = { width: 6.4, height: 3.6, lift: 0.3, frame: 0.12 };
const ARC = { radius: 15, step: 0.47 };
const TOWER = { width: 1, gap: 1.75, tallest: 3.5, z: 4.5 };

const { clamp, lerp } = THREE.MathUtils;
/** 0 before `from`, 1 after `to`, and slow at both ends */
const ease = (t: number, from: number, to: number) => THREE.MathUtils.smootherstep(t, from, to);
/** Shoots a little too far and comes back */
const pop = (t: number, from: number, to: number) => {
  const x = clamp((t - from) / (to - from), 0, 1) - 1;
  return 1 + 2.7 * x ** 3 + 1.7 * x ** 2;
};

/** Where the viewer stands: what they look at, how much around it has to fit, and from which side */
type Shot = { at: number; look: [number, number, number]; width: number; height: number; yaw: number; pitch: number };
type Site = {
  group: THREE.Group;
  pictures: THREE.MeshBasicMaterial[];
  angle: number;
  start: number;
  end: number;
  /** The new page that covers the old one from the top, and the light at its edge. Each with its reflection. */
  fresh: THREE.Object3D[];
  edges: THREE.Object3D[];
  /** Set when it is loaded: the part of the picture that fills the screen */
  page: { texture: THREE.Texture; repeat: number } | null;
  plates: [THREE.Mesh, THREE.Mesh] | null;
};
type Tower = { solid: THREE.Mesh; mirror: THREE.Mesh; from: number; to: number; label: HTMLElement; price: HTMLElement };

/** The story as one long shot. Every picture follows from the time alone, so it can stop, jump and go back. */
export class StoryScene {
  time = 0;
  private readonly studio: ReturnType<typeof createStudio>;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  private readonly labels = document.createElement('div');
  private readonly observer: ResizeObserver;
  private readonly textures: THREE.Texture[] = [];
  private readonly sites: Site[] = [];
  private readonly towers: Tower[] = [];
  private readonly shots: Shot[];
  private readonly starts: number[];
  private readonly length: number;
  private readonly highest: number;
  private playing = false;
  private last = 0;
  private frame = 0;

  constructor(
    private readonly host: HTMLElement,
    private readonly story: Story,
    private readonly onTime: (time: number) => void,
  ) {
    this.studio = createStudio(this.scene);
    this.labels.className = 'rise-labels';
    this.labels.setAttribute('aria-hidden', 'true');
    host.append(this.studio.renderer.domElement, this.labels);

    this.starts = story.chapters.map((_, i) => story.chapters.slice(0, i).reduce((sum, c) => sum + c.seconds, 0));
    this.length = this.starts.at(-1)! + story.chapters.at(-1)!.seconds;
    this.highest = Math.max(1, ...story.towers.flatMap((t) => [t.from, t.to]));
    this.shots = this.direct();

    const floor = createFloor(24, cssColor(host, 'var(--floor)'));
    // Matt enough that the lamp leaves no white patch on it
    (floor.material as THREE.MeshStandardMaterial).roughness = 0.7;
    this.scene.add(floor);
    this.addSites();
    story.towers.forEach((tower, i) => this.addTower(tower, i));

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
  }

  play() {
    if (this.playing) return;
    this.playing = true;
    this.last = 0;
    this.frame = requestAnimationFrame(this.step);
  }

  pause() {
    this.playing = false;
    cancelAnimationFrame(this.frame);
  }

  seek(time: number) {
    this.time = clamp(time, 0, this.length);
    this.draw();
    this.onTime(this.time);
  }

  destroy() {
    this.pause();
    this.observer.disconnect();
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      for (const material of [object.material].flat()) {
        material.alphaMap?.dispose();
        material.dispose();
      }
    });
    for (const texture of this.textures) texture.dispose();
    this.studio.dispose();
    this.labels.remove();
  }

  /** When all prices are shown, or the end when there are none */
  private get finale(): number {
    return this.starts[this.story.parts.length + 1];
  }

  private direct(): Shot[] {
    const { parts, towers } = this.story;
    const { finale } = this;
    const row = Math.max(4, towers.length) * TOWER.gap;
    const screen = SCREEN.lift + SCREEN.height / 2;
    const parade = parts.flatMap((_, i): Shot[] => {
      const start = this.starts[i + 1];
      const side = i % 2 === 0 ? 1 : -1;
      return [
        { at: start + 0.4, look: [0.9, screen, 4], width: 9.4, height: 4.9, yaw: 0.1 * side, pitch: 0.06 },
        { at: this.starts[i + 2] - 0.3, look: [0.9, screen, 4], width: 8.9, height: 4.7, yaw: 0.05 * side, pitch: 0.05 },
      ];
    });
    const all: Shot = { at: finale + 1.1, look: [0, 2.3, TOWER.z], width: row + 1, height: 5.6, yaw: -0.3, pitch: 0.16 };
    // Without prices, it ends with all websites as it began
    const around: Shot = { at: finale + 1.1, look: [0, 1.9, 1], width: 21, height: 7.5, yaw: 0, pitch: 0.1 };
    return [
      { at: 0, look: [-7, 1.8, 3], width: 7, height: 4.4, yaw: -0.75, pitch: 0.1 },
      { ...around, at: this.starts[1] - 0.4 },
      ...parade,
      ...(towers.length > 0 ? [all, { ...all, at: this.starts.at(-1)!, yaw: 0.02 }, { ...all, at: this.length, yaw: 0.22, pitch: 0.18 }] : [around, { ...around, at: this.length, yaw: 0.12 }]),
    ];
  }

  private addSites() {
    const { parts } = this.story;
    parts.forEach((part, i) => {
      const { width, height, lift, frame } = SCREEN;
      const center = lift + height / 2 + frame;
      const metal = new THREE.MeshStandardMaterial({ color: '#3a3d47', roughness: 0.25, metalness: 0.7 });
      const upright = new THREE.Group();
      const panel = new THREE.Mesh(new RoundedBoxGeometry(width + frame * 2, height + frame * 2, 0.16, 4, 0.07), metal);
      panel.castShadow = true;
      const picture = this.pageMaterial(part.before ?? part.after);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(width, height), picture);
      screen.position.z = 0.085;
      for (const mesh of [panel, screen]) mesh.position.y = center;
      upright.add(panel, screen);

      const site: Site = { group: new THREE.Group(), pictures: [picture], angle: (i - (parts.length - 1) / 2) * ARC.step, start: this.starts[i + 1], end: this.starts[i + 2], fresh: [], edges: [], page: null, plates: null };
      if (part.before) {
        const newer = this.pageMaterial(part.after, (texture) => (site.page = { texture, repeat: texture.repeat.y }));
        const page = new THREE.Mesh(new THREE.PlaneGeometry(width, height), newer);
        const edge = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: cssColor(this.host, 'var(--you)') }));
        page.position.z = 0.1;
        edge.position.z = 0.16;
        upright.add(page, edge);
        site.pictures.push(newer);
      }

      const mirror = upright.clone();
      mirror.scale.y = -1;
      mirror.traverse((object) => (object.castShadow = false));
      if (part.before) {
        site.fresh = [upright.children[2], mirror.children[2]];
        site.edges = [upright.children[3], mirror.children[3]];
      }
      if (part.price) site.plates = [this.addPlate(formatMoney(part.price.from), new THREE.Color('#3f424d')), this.addPlate(formatMoney(part.price.to), cssColor(this.host, part.color))];
      site.group.add(upright, mirror);
      this.scene.add(site.group);
      this.sites.push(site);
    });
  }

  private pageMaterial(url: string, onLoad?: (texture: THREE.Texture) => void): THREE.MeshBasicMaterial {
    const material = new THREE.MeshBasicMaterial({ color: '#d8dae0' });
    const texture = loadPage(url, SCREEN.width / SCREEN.height, this.studio.renderer, (loaded) => {
      material.map = loaded;
      material.color.set('#ffffff');
      material.needsUpdate = true;
      onLoad?.(loaded);
      if (!this.playing) this.draw();
    });
    this.textures.push(texture);
    return material;
  }

  /** A price as a thick card that can fly */
  private addPlate(text: string, color: THREE.Color): THREE.Mesh {
    const canvas = Object.assign(document.createElement('canvas'), { width: 768, height: 448 });
    const g = canvas.getContext('2d')!;
    g.fillStyle = color.getStyle();
    g.fillRect(0, 0, 768, 448);
    // Whichever of the two is easier to read on this color
    g.fillStyle = 0.21 * color.r + 0.72 * color.g + 0.07 * color.b > 0.18 ? '#23252d' : '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `800 ${Math.min(300, 1150 / text.length)}px "Archivo Variable"`;
    g.fillText(text, 384, 240);
    const face = new THREE.CanvasTexture(canvas);
    face.colorSpace = THREE.SRGBColorSpace;
    face.anisotropy = this.studio.renderer.capabilities.getMaxAnisotropy();
    this.textures.push(face);
    const side = new THREE.MeshStandardMaterial({ color, roughness: 0.3 });
    const front = new THREE.MeshBasicMaterial({ map: face });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 0.18), [side, side, side, side, front, side]);
    plate.castShadow = true;
    this.scene.add(plate);
    return plate;
  }

  private addTower({ name, color, from, to, isOwn }: Story['towers'][number], index: number) {
    const material = new THREE.MeshStandardMaterial({ color: cssColor(this.host, color), roughness: 0.22, metalness: 0.1 });
    const solid = new THREE.Mesh(new RoundedBoxGeometry(TOWER.width, 1, TOWER.width, 4, 0.08).translate(0, 0.5, 0), material);
    solid.castShadow = solid.receiveShadow = true;
    const mirror = solid.clone();
    mirror.castShadow = false;
    const x = (index - (this.story.towers.length - 1) / 2) * TOWER.gap;
    for (const mesh of [solid, mirror]) mesh.position.set(x, 0, TOWER.z);
    this.scene.add(solid, mirror);

    const label = document.createElement('div');
    label.className = isOwn ? 'rise-tag is-own' : 'rise-tag';
    label.style.setProperty('--own', color);
    const price = document.createElement('b');
    const who = document.createElement('span');
    who.textContent = name;
    label.append(price, who);
    this.labels.append(label);
    this.towers.push({ solid, mirror, from, to, label, price });
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    const { renderer } = this.studio;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.draw();
  }

  private readonly step = (now: number) => {
    this.time = Math.min(this.length, this.time + Math.min(0.05, (now - (this.last || now)) / 1000));
    this.last = now;
    this.draw();
    this.onTime(this.time);
    if (this.time >= this.length) this.playing = false;
    else if (this.playing) this.frame = requestAnimationFrame(this.step);
  };

  private draw() {
    this.placeSites();
    this.placeTowers();
    this.placeCamera();
    this.studio.renderer.render(this.scene, this.camera);
    this.placeLabels();
  }

  private placeSites() {
    const { time } = this;
    const gone = this.towers.length > 0 ? ease(time, this.finale - 0.2, this.finale + 0.6) : 0;
    const steps = this.sites.map(({ start, end }) => ease(time, start - 0.3, start + 0.4) * (1 - ease(time, end - 0.3, end + 0.4)));
    const shade = Math.max(...steps);
    this.sites.forEach((site, i) => {
      const { group, pictures, angle } = site;
      const forward = steps[i];
      const risen = pop(time, 0.08 * i - 0.6, 0.08 * i + 0.3);
      // One comes forward, and the others step back into the shade
      const radius = ARC.radius + (shade - forward) * 4;
      group.position.set(Math.sin(angle) * radius * (1 - forward), 0, lerp(ARC.radius - Math.cos(angle) * radius, 4, forward));
      group.rotation.set(-gone * (Math.PI / 2), -angle * (1 - forward), 0);
      group.scale.setScalar(Math.max(0.001, risen * (1 - gone)));
      group.visible = gone < 1;

      // A light goes from one website to the next while they are read
      const read = clamp(1 - Math.abs(time - 0.5 - i * (2 / this.sites.length)) / 0.5, 0, 1);
      const light = lerp((0.62 + read * 0.38) * lerp(1, 0.4, shade), 1, forward);
      for (const picture of pictures) if (picture.map) picture.color.setScalar(light);

      this.placeNewPage(site);
      this.placePlates(site);
    });
  }

  private placeNewPage({ start, fresh, edges, page }: Site) {
    const done = ease(this.time, start + 0.55, start + 1.05);
    const { height, lift, frame } = SCREEN;
    const top = lift + height + frame;
    for (const mesh of fresh) {
      mesh.visible = done > 0.001;
      mesh.scale.y = Math.max(0.001, done);
      mesh.position.y = top - (height * done) / 2;
    }
    if (page) {
      page.texture.repeat.y = page.repeat * Math.max(0.001, done);
      page.texture.offset.y = 1 - page.texture.repeat.y;
    }
    for (const edge of edges) {
      edge.visible = done > 0 && done < 1;
      edge.position.y = top - height * done;
    }
  }

  private placePlates({ start, end, plates }: Site) {
    if (!plates) return;
    const [before, after] = plates;
    const time = this.time - start;
    const falls = clamp((time - 0.85) / 0.5, 0, 1);
    before.visible = time > 0.15 && falls < 1;
    before.scale.setScalar(Math.max(0.001, pop(time, 0.15, 0.45)));
    before.position.set(3.1 + falls * 1.6, 2.5 - falls ** 2 * 4, 5.4 + falls * 0.8);
    before.rotation.set(falls * 1.1, -0.25, -falls * 1.5);

    const leaves = ease(this.time, end - 0.25, end + 0.1);
    after.visible = time > 0.9 && leaves < 1;
    after.scale.setScalar(Math.max(0.001, pop(time, 0.9, 1.25) * 1.18 * (1 - leaves)));
    after.position.set(3.1, 2.5 + Math.sin(this.time * 1.6) * 0.05, 5.6);
    after.rotation.set(0, -0.25 + (1 - ease(time, 0.9, 1.3)) * 1.6, 0);
  }

  private placeTowers() {
    const { finale } = this;
    const moved = ease(this.time, finale + 1.4, finale + 2.5);
    this.towers.forEach(({ solid, mirror, from, to, label, price }, i) => {
      const risen = pop(this.time, finale + 0.2 + i * 0.06, finale + 0.8 + i * 0.06);
      const amount = lerp(from, to, moved);
      solid.visible = mirror.visible = risen > 0;
      solid.scale.y = Math.max(0.02, (amount / this.highest) * TOWER.tallest * risen);
      mirror.scale.y = -solid.scale.y;
      // Whole numbers on the way, the exact price at the end
      const text = formatMoney({ currency: this.story.currency, amount: moved === 0 ? from : moved === 1 ? to : Math.round(amount) });
      if (price.textContent !== text) price.textContent = text;
      label.style.opacity = String(ease(this.time, finale + 0.7 + i * 0.06, finale + 1 + i * 0.06));
    });
  }

  private placeCamera() {
    const next = Math.max(1, this.shots.findIndex((shot) => shot.at > this.time));
    const [a, b] = this.time >= this.length ? this.shots.slice(-2) : [this.shots[next - 1], this.shots[next]];
    const k = ease(this.time, a.at, b.at);
    const mix = (key: 'width' | 'height' | 'yaw' | 'pitch') => lerp(a[key], b[key], k);
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const distance = Math.max(mix('width') / 2 / (half * this.camera.aspect), (mix('height') * 1.13) / 2 / half) + 1;
    const look = new THREE.Vector3(...a.look).lerp(new THREE.Vector3(...b.look), k);
    const [yaw, pitch] = [mix('yaw'), mix('pitch')];
    this.camera.position.set(look.x + Math.sin(yaw) * Math.cos(pitch) * distance, look.y + Math.sin(pitch) * distance, look.z + Math.cos(yaw) * Math.cos(pitch) * distance);
    this.camera.lookAt(look);
    this.camera.updateMatrixWorld();
  }

  private placeLabels() {
    const { clientWidth, clientHeight } = this.host;
    const point = new THREE.Vector3();
    for (const { solid, label } of this.towers) {
      point.set(solid.position.x, solid.scale.y + 0.15, solid.position.z).project(this.camera);
      const x = ((point.x + 1) / 2) * clientWidth - label.offsetWidth / 2;
      const y = ((1 - point.y) / 2) * clientHeight - label.offsetHeight;
      // Whole pixels, or the text turns blurry
      label.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
  }
}
