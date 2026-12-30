import * as THREE from 'three';

export type LayerGroup = 'screen' | 'front' | 'side' | 'back' | 'camera' | 'flash' | 'ir' | 'other';

export interface ClassifiedPart {
  node: THREE.Object3D;
  name: string;
  group: LayerGroup;
  baseZ: number;
  /** Offset along Z axis (in normalized units / raw local units scaled appropriately) during phone explode */
  explodeZ: number;
  /** Sequential offset magnitude along -Z during camera explode */
  cameraExplodeZ: number;
  /** Normalized stage index (0..1) controlling sequential lens exit order */
  cameraOrder: number;
  /** Sub-role label for camera explode inspection */
  cameraRole?: string;
}

export interface ModelInspection {
  modelName: string;
  allNodeNames: string[];
  parts: ClassifiedPart[];
  screenNodes: THREE.Object3D[];
  lensNode: THREE.Object3D | null;
  bounds: THREE.Box3;
  center: THREE.Vector3;
  size: THREE.Vector3;
  lensAnchorLocal: THREE.Vector3;
  summary: Record<LayerGroup, string[]>;
}

/**
 * Inspects actual GLTF node names before creating any animation.
 * Supports flat top-level nodes and nested nodes, handling both `Screen` and `Front_Screen`,
 * `Front_*`, `Side_*`, `Back_Panel`, `Back_Cam_*`, `Back_Flash_*`, and `Back_IR*`.
 */
export function inspectAndClassifyModel(root: THREE.Object3D, modelName: string): ModelInspection {
  root.updateMatrixWorld(true);

  const bounds = new THREE.Box3().setFromObject(root);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const phoneDepth = Math.max(size.z, 0.006);

  const allNodeNames: string[] = [];
  const screenNodes: THREE.Object3D[] = [];
  const parts: ClassifiedPart[] = [];
  const summary: Record<LayerGroup, string[]> = {
    screen: [],
    front: [],
    side: [],
    back: [],
    camera: [],
    flash: [],
    ir: [],
    other: [],
  };

  let lensNode: THREE.Object3D | null = null;

  root.traverse((obj) => {
    if (obj !== root && obj.name) {
      allNodeNames.push(obj.name);
    }
    if (!lensNode && obj.name && /^Back_Cam_Lens/i.test(obj.name)) {
      lensNode = obj;
    }
  });

  // Collect animatable top-level children; if the GLB wraps everything under a single Scene/Root node,
  // drill down until we find multiple named parts.
  let candidates = [...root.children];
  let guard = 0;
  while (candidates.length === 1 && candidates[0].children.length > 1 && guard < 4) {
    candidates = [...candidates[0].children];
    guard++;
  }

  for (const node of candidates) {
    const name = node.name || 'Unnamed';
    let group: LayerGroup = 'other';
    let explodeZ = 0;
    let cameraExplodeZ = 0;
    let cameraOrder = 0;
    let cameraRole: string | undefined;

    if (/^(Front_Screen|Screen)$/i.test(name) || /Front_Screen/i.test(name)) {
      group = 'screen';
      explodeZ = phoneDepth * 2.55;
      screenNodes.push(node);
    } else if (/^Front_Bezel/i.test(name)) {
      group = 'front';
      explodeZ = phoneDepth * 3.15;
    } else if (/^Front_/i.test(name)) {
      group = 'front';
      explodeZ = phoneDepth * 3.9;
    } else if (/^Side_/i.test(name)) {
      group = 'side';
      explodeZ = 0;
    } else if (/^Back_Panel/i.test(name)) {
      group = 'back';
      explodeZ = -phoneDepth * 2.85;
    } else if (/^Back_Cam_Island/i.test(name)) {
      group = 'camera';
      explodeZ = -phoneDepth * 3.1;
      cameraExplodeZ = 0;
      cameraOrder = 0;
      cameraRole = 'island';
    } else if (/^Back_Cam_/i.test(name)) {
      group = 'camera';
      explodeZ = -phoneDepth * 3.25;
      if (/Glass/i.test(name)) {
        cameraExplodeZ = phoneDepth * 3.35;
        cameraOrder = 0.0;
        cameraRole = 'glass';
      } else if (/Edge/i.test(name)) {
        cameraExplodeZ = phoneDepth * 2.6;
        cameraOrder = 0.16;
        cameraRole = 'edge';
      } else if (/Outer/i.test(name)) {
        cameraExplodeZ = phoneDepth * 1.9;
        cameraOrder = 0.34;
        cameraRole = 'outer';
      } else if (/Lens/i.test(name)) {
        cameraExplodeZ = phoneDepth * 1.22;
        cameraOrder = 0.52;
        cameraRole = 'lens';
      } else if (/Aperture/i.test(name)) {
        cameraExplodeZ = phoneDepth * 0.62;
        cameraOrder = 0.7;
        cameraRole = 'aperture';
      } else if (/Black/i.test(name)) {
        cameraExplodeZ = phoneDepth * 0.2;
        cameraOrder = 0.82;
        cameraRole = 'black';
      } else {
        cameraExplodeZ = phoneDepth * 0.9;
        cameraOrder = 0.5;
      }
    } else if (/^Back_Flash_/i.test(name)) {
      group = 'flash';
      explodeZ = -phoneDepth * 3.18;
      cameraExplodeZ = /Glass/i.test(name) ? phoneDepth * 1.55 : phoneDepth * 0.85;
      cameraOrder = /Glass/i.test(name) ? 0.24 : 0.48;
      cameraRole = 'flash';
    } else if (/^Back_IR/i.test(name)) {
      group = 'ir';
      explodeZ = -phoneDepth * 3.15;
      cameraExplodeZ = phoneDepth * 0.7;
      cameraOrder = 0.6;
      cameraRole = 'ir';
    } else if (/^Back_/i.test(name)) {
      group = 'back';
      explodeZ = -phoneDepth * 2.9;
    }

    // Fallback: also capture nested Screen meshes inside candidate groups
    if (group !== 'screen') {
      node.traverse((child) => {
        if (child !== node && /^(Front_Screen|Screen)$/i.test(child.name)) {
          screenNodes.push(child);
        }
      });
    }

    parts.push({
      node,
      name,
      group,
      baseZ: node.position.z,
      explodeZ,
      cameraExplodeZ,
      cameraOrder,
      cameraRole,
    });
    summary[group].push(name);
  }

  // Fallback lens anchor if Back_Cam_Lens wasn't found explicitly
  const anchorSource =
    lensNode ||
    root.getObjectByName('Back_Cam_Island') ||
    root;
  const lensBox = new THREE.Box3().setFromObject(anchorSource);
  const lensAnchorLocal = lensBox.getCenter(new THREE.Vector3());

  // Log real inspection summary for debugging & verification
  if (import.meta.env.DEV) {
    console.info(`[Sinz Store 3D] Inspected ${modelName}`, {
      sizeM: {
        w: Number(size.x.toFixed(4)),
        h: Number(size.y.toFixed(4)),
        d: Number(size.z.toFixed(4)),
      },
      parts: summary,
      lensNodeFound: Boolean(lensNode),
    });
  }

  return {
    modelName,
    allNodeNames,
    parts,
    screenNodes,
    lensNode,
    bounds,
    center,
    size,
    lensAnchorLocal,
    summary,
  };
}
