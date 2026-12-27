import * as THREE from 'three';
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
