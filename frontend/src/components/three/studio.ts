import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** The renderer, light and floor that the 3D models share. Throws when the browser has no WebGL. */
export function createStudio(scene: THREE.Scene) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  // Something to reflect, so that the towers look polished
  const generator = new THREE.PMREMGenerator(renderer);
  const environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
  generator.dispose();
  scene.environment = environment;
  scene.environmentIntensity = 0.45;

  const sun = new THREE.DirectionalLight('#ffffff', 1.9);
  sun.position.set(-6, 12, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 35 });
  const back = new THREE.DirectionalLight('#ffffff', 0.7);
  back.position.set(8, 4, -6);
  scene.add(sun, back);

  return {
    renderer,
    dispose() {
      environment.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/** A CSS color or variable, as the theme of this element has it. */
export function cssColor(host: HTMLElement, css: string): THREE.Color {
  const name = css.match(/^var\((.+)\)$/)?.[1];
  return new THREE.Color(name ? getComputedStyle(host).getPropertyValue(name).trim() : css);
}

/** Not quite solid, so that what stands on it is reflected. Fades out at the edge. */
export function createFloor(radius: number, color: THREE.Color): THREE.Mesh {
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 96).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0, transparent: true, opacity: 0.86, alphaMap: fadingDisc() }),
  );
  floor.receiveShadow = true;
  floor.renderOrder = 1;
  return floor;
}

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

/** Loads the picture of a website so that it fills a screen from the top; the rest of a long page is cut off. */
export function loadPage(url: string, screenRatio: number, renderer: THREE.WebGLRenderer, onLoad: (texture: THREE.Texture) => void): THREE.Texture {
  const texture = new THREE.TextureLoader().load(url, (loaded) => {
    const shape = loaded.image.width / loaded.image.height / screenRatio;
    if (shape < 1) {
      loaded.repeat.y = shape;
      loaded.offset.y = 1 - shape;
    } else {
      loaded.repeat.x = 1 / shape;
    }
    onLoad(loaded);
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

/** Makes the picture as large as its element. False while the element has no size yet. */
export function fitToHost(host: HTMLElement, renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): boolean {
  const { clientWidth: width, clientHeight: height } = host;
  if (!width || !height) return false;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  return true;
}

/** Puts an HTML label right above a point of the scene. */
export function placeLabel(label: HTMLElement, point: THREE.Vector3, camera: THREE.Camera, host: HTMLElement) {
  const { x, y } = point.clone().project(camera);
  const left = ((x + 1) / 2) * host.clientWidth - label.offsetWidth / 2;
  const top = ((1 - y) / 2) * host.clientHeight - label.offsetHeight;
  // Whole pixels, or the text turns blurry
  label.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
}

/** Frees the memory on the graphics card, which the browser does not do by itself. */
export function disposeMeshes(root: THREE.Object3D) {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    for (const material of [object.material].flat()) {
      material.alphaMap?.dispose();
      material.dispose();
    }
  });
}

/** The screen that a website is shown on, standing upright on the floor */
export const SCREEN = { width: 6.4, height: 3.6, frame: 0.12 };

/** A website on a screen with a metal frame. Its lower edge is `lift` above the floor. */
export function createScreen(picture: THREE.Material, metal: THREE.Material, lift: number): { panel: THREE.Mesh; screen: THREE.Mesh } {
  const { width, height, frame } = SCREEN;
  const panel = new THREE.Mesh(new RoundedBoxGeometry(width + frame * 2, height + frame * 2, 0.16, 4, 0.07), metal);
  panel.castShadow = true;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(width, height), picture);
  screen.position.z = 0.085;
  for (const mesh of [panel, screen]) mesh.position.y = lift + height / 2 + frame;
  return { panel, screen };
}
