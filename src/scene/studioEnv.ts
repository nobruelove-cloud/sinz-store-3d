import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Generates a high-contrast photography studio PMREM environment texture.
 * Softbox panels produce crisp elongated reflections across titanium frames,
 * beveled glass, and curved sapphire optical lenses.
 */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const studio = new RoomEnvironment();

  const panelGeo = new THREE.PlaneGeometry(1, 1);
  const addSoftbox = (
    w: number,
    h: number,
    color: number,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0]
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(panelGeo, mat);
    mesh.scale.set(w, h, 1);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    studio.add(mesh);
  };

  // Overhead silk diffuser strip
  addSoftbox(8, 2.6, 0xffffff, 2.2, [0, 6.2, 1.5]);
  // Right key strip (cool daylight)
  addSoftbox(2.4, 7.2, 0xf2f7ff, 2.6, [6.2, 1.2, 3.6]);
  // Left rim strip (subtle neutral-warm accent)
  addSoftbox(2.1, 6.8, 0xfff3e8, 2.0, [-6.0, 0.8, 2.4]);
  // Rear edge kicker for camera plateau & back glass sheen
  addSoftbox(6.5, 2.8, 0xeef5ff, 1.8, [-1.8, 3.2, -5.8]);
  // Lower bounce fill
  addSoftbox(7, 3.5, 0xf8f9fb, 0.9, [0, -5.4, 2.5]);

  const envRT = pmrem.fromScene(studio, 0.032);
  studio.dispose();
  panelGeo.dispose();
  pmrem.dispose();

  return envRT.texture;
}
