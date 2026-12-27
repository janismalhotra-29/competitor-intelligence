import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createFloor, createStudio, cssColor } from '@/components/insights/studio';

const SCREEN = { width: 6.4, height: 3.6, lift: 0.35, frame: 0.12 };
const TOWER = { width: 0.95, gap: 1.5, tallest: 3.1 };
/** From one page to the next in the stack */
const BEHIND = { x: -0.42, y: 0.5, z: -1.7 };
const SHORTEST = 0.02;

export type SiteSceneData = {
  images: string[];
  /** Per version, one height from 0 to 1 and the words above it. The order of the towers stays the same. */
  towers: { name: string; color: string; heights: number[]; labels: string[] }[];
};

type Page = { group: THREE.Group; materials: (THREE.MeshBasicMaterial | THREE.MeshStandardMaterial)[]; screen: THREE.Mesh };
type Tower = { block: THREE.Mesh; mirror: THREE.Mesh; height: number; heights: number[]; labels: string[]; label: HTMLElement; price: HTMLElement };

/** The website of one company on a glossy floor, with its older pages behind it and a tower for every plan. */
export class SiteScene {
  private readonly studio: ReturnType<typeof createStudio>;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(26, 1, 0.1, 200);
  private readonly stage = new THREE.Group();
  private readonly labels = document.createElement('div');
  private readonly raycaster = new THREE.Raycaster();
  private readonly observers: { disconnect(): void }[] = [];
  private readonly pages: Page[] = [];
  private readonly towers: Tower[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly towersWidth: number;
  private position: number;
  private target = 0;
  private lean = { x: 0, y: 0 };
  private turn = 0;
  private wide = true;
  private dragged: { x: number; turn: number; moved: boolean } | null = null;
  private last = 0;
  private frame = 0;

  constructor(
    private readonly host: HTMLElement,
    private readonly calm: boolean,
    data: SiteSceneData,
    private readonly onOpen: () => void,
  ) {
    this.studio = createStudio(this.scene);
    this.labels.className = 'rise-labels';
    this.labels.setAttribute('aria-hidden', 'true');
    host.append(this.studio.renderer.domElement, this.labels);
    this.scene.add(this.stage);

    // Starts in the past and travels to today
    this.position = calm ? 0 : data.images.length - 1 + 0.6;
    this.towersWidth = data.towers.length * TOWER.gap;
    this.stage.add(createFloor(9, cssColor(host, 'var(--paper)')));
    data.images.forEach((url) => this.addPage(url));
    data.towers.forEach((tower, i) => this.addTower(tower, i));

    const canvas = this.studio.renderer.domElement;
    canvas.style.touchAction = 'pan-y';
    canvas.addEventListener('pointerdown', this.handleDown);
    window.addEventListener('pointermove', this.handleMove);
    window.addEventListener('pointerup', this.handleUp);
    window.addEventListener('pointercancel', this.handleUp);
    const resize = new ResizeObserver(() => this.resize());
    resize.observe(host);
    const view = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(this.frame);
      this.last = 0;
      if (entry.isIntersecting) this.frame = requestAnimationFrame(this.step);
    });
    view.observe(host);
    this.observers.push(resize, view);
  }

  go(version: number) {
    this.target = version;
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    for (const observer of this.observers) observer.disconnect();
    window.removeEventListener('pointermove', this.handleMove);
    window.removeEventListener('pointerup', this.handleUp);
    window.removeEventListener('pointercancel', this.handleUp);
    this.stage.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      object.material.alphaMap?.dispose();
      object.material.dispose();
    });
    for (const texture of this.textures) texture.dispose();
    this.studio.dispose();
    this.labels.remove();
  }

  private addPage(url: string) {
    const { width, height, lift, frame } = SCREEN;
    const group = new THREE.Group();
    const picture = new THREE.MeshBasicMaterial({ color: '#d8dae0', transparent: true });
    const texture = new THREE.TextureLoader().load(url, (loaded) => {
      // Fills the screen from the top of the page; the rest of a long page is cut off
      const shape = (loaded.image.width / loaded.image.height) * (height / width);
      if (shape < 1) {
        loaded.repeat.y = shape;
        loaded.offset.y = 1 - shape;
      } else {
        loaded.repeat.x = 1 / shape;
      }
      picture.map = loaded;
      picture.color.set('#ffffff');
      picture.needsUpdate = true;
    });
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.studio.renderer.capabilities.getMaxAnisotropy();
    this.textures.push(texture);

    const metal = new THREE.MeshStandardMaterial({ color: '#3a3d47', roughness: 0.25, metalness: 0.7, transparent: true });
    const panel = new THREE.Mesh(new RoundedBoxGeometry(width + frame * 2, height + frame * 2, 0.16, 4, 0.07), metal);
    panel.castShadow = true;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(width, height), picture);
    screen.position.z = 0.085;
    group.add(panel, screen);
    for (const mesh of [panel, screen]) mesh.position.y = lift + height / 2 + frame;

    // Upside down under the floor
    const mirror = new THREE.Group();
    mirror.add(...[panel, screen].map((mesh) => Object.assign(mesh.clone(), { castShadow: false })));
    mirror.scale.y = -1;
    group.add(mirror);
    this.stage.add(group);
    this.pages.push({ group, materials: [picture, metal], screen });
  }

  private addTower({ name, color, heights, labels }: SiteSceneData['towers'][number], index: number) {
    const material = new THREE.MeshStandardMaterial({ color: cssColor(this.host, color), roughness: 0.22, metalness: 0.1 });
    const block = new THREE.Mesh(new RoundedBoxGeometry(TOWER.width, 1, TOWER.width, 4, 0.08).translate(0, 0.5, 0), material);
    block.castShadow = block.receiveShadow = true;
    const mirror = block.clone();
    mirror.castShadow = false;
    const x = SCREEN.width / 2 + TOWER.gap * (index + 0.75) - this.towersWidth / 2;
    block.position.set(x, 0, 0.9);
    mirror.position.copy(block.position);
    this.stage.add(block, mirror);

    const label = document.createElement('div');
    label.className = color === 'var(--you)' ? 'rise-tag is-own' : 'rise-tag';
    label.style.setProperty('--own', color);
    const price = document.createElement('b');
    const who = document.createElement('span');
    who.textContent = name;
    label.append(price, who);
    this.labels.append(label);
    this.towers.push({ block, mirror, height: 0, heights, labels, label, price });
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    const { renderer } = this.studio;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    // On a phone the plans are only in the list below
    this.wide = this.camera.aspect > 1.15;
    this.labels.hidden = !this.wide;
    for (const { block, mirror } of this.towers) block.visible = mirror.visible = this.wide;
    this.render();
  }

  private readonly step = (now: number) => {
    const elapsed = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    const follow = this.calm ? 1 : 1 - Math.exp(-elapsed * 3.2);
    this.position += (this.target - this.position) * follow;

    this.pages.forEach(({ group, materials }, i) => {
      // Below zero: newer than the page in front, so it has flown past the viewer
      const behind = i - this.position;
      const back = Math.max(0, behind);
      group.position.set((this.wide ? -this.towersWidth / 2 : 0) + back * BEHIND.x, back * BEHIND.y, back * BEHIND.z - Math.min(0, behind) * 5);
      group.rotation.y = this.wide ? 0.16 : 0;
      const opacity = behind < 0 ? Math.max(0, 1 + behind * 1.8) : Math.max(0, 1 - back * 0.16);
      for (const material of materials) material.opacity = opacity;
      group.visible = opacity > 0.01;
    });

    const version = Math.min(this.pages.length - 1, Math.max(0, Math.round(this.position)));
    for (const tower of this.towers) {
      tower.height += (tower.heights[version] * TOWER.tallest - tower.height) * (this.calm ? 1 : 1 - Math.exp(-elapsed * 6));
      tower.block.scale.y = Math.max(SHORTEST, tower.height);
      tower.mirror.scale.y = -tower.block.scale.y;
      if (tower.price.textContent !== tower.labels[version]) tower.price.textContent = tower.labels[version];
      tower.label.classList.toggle('is-dim', tower.labels[version] === 'Not yet');
    }

    const sway = this.calm ? 0 : Math.sin(now / 2600) * 0.03;
    this.stage.rotation.y += (this.turn + this.lean.x * 0.14 + sway - this.stage.rotation.y) * follow;
    this.stage.rotation.x += (this.lean.y * 0.05 - this.stage.rotation.x) * follow;
    this.render();
    this.frame = requestAnimationFrame(this.step);
  };

  private render() {
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const width = SCREEN.width + (this.wide ? this.towersWidth + 1.2 : 0.7);
    const middle = new THREE.Vector3(0, 2.35, 0);
    const distance = Math.max(width / 2 / (half * this.camera.aspect), 3.2 / half) + 0.8;
    this.camera.position.set(0, middle.y + distance * 0.14, distance);
    this.camera.lookAt(middle);
    this.camera.updateMatrixWorld();
    this.stage.updateMatrixWorld();
    this.studio.renderer.render(this.scene, this.camera);

    if (!this.wide) return;
    const { clientWidth, clientHeight } = this.host;
    const point = new THREE.Vector3();
    for (const { block, height, label } of this.towers) {
      point.set(block.position.x, height + 0.15, block.position.z).applyMatrix4(this.stage.matrixWorld).project(this.camera);
      const x = ((point.x + 1) / 2) * clientWidth - label.offsetWidth / 2;
      const y = ((1 - point.y) / 2) * clientHeight - label.offsetHeight;
      // Whole pixels, or the text turns blurry
      label.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
  }

  private readonly handleDown = (event: PointerEvent) => {
    if (event.button === 0) this.dragged = { x: event.clientX, turn: this.turn, moved: false };
  };

  private readonly handleMove = (event: PointerEvent) => {
    const box = this.host.getBoundingClientRect();
    if (event.pointerType === 'mouse') {
      this.lean = { x: THREE.MathUtils.clamp(((event.clientX - box.left) / box.width) * 2 - 1, -1, 1), y: THREE.MathUtils.clamp(((event.clientY - box.top) / box.height) * 2 - 1, -1, 1) };
    }
    if (!this.dragged) return;
    const moved = event.clientX - this.dragged.x;
    if (Math.abs(moved) > 6) this.dragged.moved = true;
    this.turn = THREE.MathUtils.clamp(this.dragged.turn + moved * 0.004, -0.7, 0.7);
  };

  private readonly handleUp = (event: PointerEvent) => {
    const dragged = this.dragged;
    this.dragged = null;
    if (!dragged || dragged.moved) return;
    const box = this.host.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), this.camera);
    const front = this.pages[this.target];
    if (front && this.raycaster.intersectObject(front.screen).length > 0) this.onOpen();
  };
}
