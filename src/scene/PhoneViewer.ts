import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import type { ModelKey, PhoneModelSpec } from '../data/models';
import { inspectAndClassifyModel, type ModelInspection } from './nodeClassifier';
import { buildIllustrativeInternals } from './internals';
import { createStudioEnvironment } from './studioEnv';
import { getScreenWallpaperTexture } from './screenTexture';
import type { ProjectedCallout } from '../ui/overlay';

interface LoadedPhoneBundle {
  spec: PhoneModelSpec;
  wrapper: THREE.Group;
  modelRoot: THREE.Object3D;
  inspection: ModelInspection;
  internals: THREE.Group;
  /** World-normalized scale factor applied to modelRoot (so phone height ≈ 2.0 scene units) */
  normScale: number;
  /** Anchor points inside modelRoot local space for each explode layer callout */
  calloutAnchors: {
    screen: THREE.Object3D | null;
    frontGlass: THREE.Object3D | null;
    frame: THREE.Object3D | null;
    internals: THREE.Object3D;
    backPanel: THREE.Object3D | null;
    camGlass: THREE.Object3D | null;
    camEdge: THREE.Object3D | null;
    camOuter: THREE.Object3D | null;
    camLens: THREE.Object3D | null;
    camAperture: THREE.Object3D | null;
  };
}

interface ViewerCallbacks {
  onProgress: (spec: PhoneModelSpec, percent: number | undefined, subtitle: string) => void;
  onLoaded: (spec: PhoneModelSpec) => void;
  onError: (spec: PhoneModelSpec, error: unknown) => void;
  onCallouts: (items: ProjectedCallout[], overallOpacity: number) => void;
  onContextLost: () => void;
}

interface PoseKeyframe {
  /** Rotation around Y in multiples of Math.PI (1 = back, 2 = front) */
  rotYPi: number;
  /** Gentle X pitch tilt in radians */
  rotX: number;
  /** Scale multiplier */
  scale: number;
  /** Camera zoom factor toward Back_Cam_Lens (0..1) */
  lensFocus: number;
  /** Phone Z-axis explode factor (0..1) */
  explode: number;
  /** Camera lens sequential explode factor (0..1) */
  camExplode: number;
  /** Vertical NDC-ish shift bias in scene units */
  yBias: number;
}

// 0: Hero | 1: Specs (front) | 2: Explode Phone | 3: Explode Camera | 4: Reassemble
const KEYFRAMES: PoseKeyframe[] = [
  { rotYPi: 1.16, rotX: -0.06, scale: 0.96, lensFocus: 0.0, explode: 0.0, camExplode: 0.0, yBias: 0.04 },
  { rotYPi: 2.0, rotX: 0.0, scale: 0.88, lensFocus: 0.0, explode: 0.0, camExplode: 0.0, yBias: 0.04 },
  { rotYPi: 2.34, rotX: -0.1, scale: 0.8, lensFocus: 0.0, explode: 1.0, camExplode: 0.0, yBias: 0.05 },
  { rotYPi: 2.74, rotX: 0.06, scale: 2.15, lensFocus: 1.0, explode: 0.0, camExplode: 1.0, yBias: 0.02 },
  { rotYPi: 3.84, rotX: -0.04, scale: 0.92, lensFocus: 0.0, explode: 0.0, camExplode: 0.0, yBias: 0.04 },
];

const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export class PhoneViewer {
  private readonly canvas: HTMLCanvasElement;
  private readonly container: HTMLElement;
  private readonly callbacks: ViewerCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly rig = new THREE.Group();
  private readonly floorShadow: THREE.Mesh;
  private readonly loader: GLTFLoader;
  private readonly cache = new Map<ModelKey, LoadedPhoneBundle>();
  private readonly prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  private activeKey: ModelKey | null = null;
  private activeBundle: LoadedPhoneBundle | null = null;
  private loadRequestId = 0;
  private rafId = 0;
  private disposed = false;

  // Scroll timeline (0..4)
  private targetProgress = 0;
  private currentProgress = 0;

  // Interactive horizontal drag + gentle inertia
  private dragOffsetY = 0;
  private dragVelY = 0;
  private dragOffsetX = 0;
  private lastDragProgress = 0;
  private isPointerDown = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private dragLockedAxis: 'none' | 'x' | 'y' = 'none';

  private clock = new THREE.Clock();
  private tempVec = new THREE.Vector3();
  private tempProj = new THREE.Vector3();
  private envTexture: THREE.Texture;

  constructor(canvas: HTMLCanvasElement, container: HTMLElement, callbacks: ViewerCallbacks) {
    this.canvas = canvas;
    this.container = container;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.08, 60);
    this.camera.position.set(0, 0.05, 5.7);

    // Studio softbox environment map
    this.envTexture = createStudioEnvironment(this.renderer);
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.96;

    // Three-point studio light rig
    const hemi = new THREE.HemisphereLight(0xf8fbff, 0xd8d6d2, 0.55);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(2.8, 3.8, 4.4);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xeef5ff, 0.72);
    rimLight.position.set(-3.4, 1.9, -3.2);
    this.scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xfff4ea, 0.35);
    fillLight.position.set(-2.6, -1.2, 3.2);
    this.scene.add(fillLight);

    // Soft studio radial floor shadow underneath phone
    this.floorShadow = this.createShadowDisc();
    this.scene.add(this.floorShadow);

    this.scene.add(this.rig);

    // Configure GLTF loader with offline Draco decoder + Meshopt decoder
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(dracoLoader);
    this.loader.setMeshoptDecoder(MeshoptDecoder);

    this.bindEvents();
    this.handleResize();
    this.startLoop();
  }

  private createShadowDisc(): THREE.Mesh {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.48);
    g.addColorStop(0, 'rgba(0,0,0,0.22)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.8), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, -1.25, 0);
    return mesh;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);

    // Listen on window so dragging anywhere behind non-interactive text rotates the phone
    window.addEventListener('pointerdown', this.onPointerDown, { passive: true });
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerup', this.onPointerUp, { passive: true });
    window.addEventListener('pointercancel', this.onPointerUp, { passive: true });
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost();
  };

  private onPointerDown = (e: PointerEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button, a, .model-dock, .info-card, .site-header, .chapter-rail')) {
      return;
    }
    this.isPointerDown = true;
    this.dragLockedAxis = 'none';
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isPointerDown) return;
    const totalDx = Math.abs(e.clientX - this.pointerStartX);
    const totalDy = Math.abs(e.clientY - this.pointerStartY);

    if (this.dragLockedAxis === 'none' && (totalDx > 6 || totalDy > 6)) {
      this.dragLockedAxis = totalDx >= totalDy ? 'x' : 'y';
      if (this.dragLockedAxis === 'x') {
        this.container.classList.add('is-dragging');
      }
    }

    if (this.dragLockedAxis === 'x') {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.dragOffsetY += dx * 0.0085;
      this.dragVelY = dx * 0.0018;
      this.dragOffsetX = THREE.MathUtils.clamp(this.dragOffsetX + dy * 0.003, -0.35, 0.35);
      this.lastDragProgress = this.targetProgress;
    }

    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerUp = (): void => {
    this.isPointerDown = false;
    this.dragLockedAxis = 'none';
    this.container.classList.remove('is-dragging');
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
  };

  setTimelineProgress(progress: number): void {
    this.targetProgress = Math.max(0, Math.min(4, progress));
  }

  resetUserRotation(): void {
    this.dragOffsetY = 0;
    this.dragOffsetX = 0;
    this.dragVelY = 0;
  }

  async loadModel(spec: PhoneModelSpec): Promise<void> {
    this.activeKey = spec.key;
    const reqId = ++this.loadRequestId;

    const cached = this.cache.get(spec.key);
    if (cached) {
      this.activateBundle(cached);
      this.callbacks.onLoaded(spec);
      return;
    }

    this.callbacks.onProgress(spec, 0, `Mengunduh ${spec.slug}.glb…`);

    return new Promise((resolve) => {
      this.loader.load(
        spec.url,
        (gltf) => {
          if (this.disposed || reqId !== this.loadRequestId || this.activeKey !== spec.key) {
            resolve();
            return;
          }
          try {
            const bundle = this.prepareBundle(gltf.scene, spec);
            this.cache.set(spec.key, bundle);
            this.activateBundle(bundle);
            this.callbacks.onProgress(spec, 100, 'Model siap ditampilkan');
            this.callbacks.onLoaded(spec);
          } catch (err) {
            this.callbacks.onError(spec, err);
          }
          resolve();
        },
        (evt) => {
          if (reqId !== this.loadRequestId || this.activeKey !== spec.key) return;
          if (evt.lengthComputable && evt.total > 0) {
            const pct = (evt.loaded / evt.total) * 100;
            this.callbacks.onProgress(spec, pct, `Mengunduh ${spec.slug}.glb…`);
          } else {
            this.callbacks.onProgress(spec, undefined, `Mengunduh ${spec.slug}.glb…`);
          }
        },
        (err) => {
          if (reqId !== this.loadRequestId || this.activeKey !== spec.key) {
            resolve();
            return;
          }
          this.callbacks.onError(spec, err);
          resolve();
        }
      );
    });
  }

  private prepareBundle(modelRoot: THREE.Object3D, spec: PhoneModelSpec): LoadedPhoneBundle {
    const inspection = inspectAndClassifyModel(modelRoot, spec.name);
    const { size, center } = inspection;

    // Apply crisp custom OLED wallpaper onto Screen / Front_Screen node
    const wallpaper = getScreenWallpaperTexture(spec);
    for (const scr of inspection.screenNodes) {
      scr.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          const std = new THREE.MeshStandardMaterial({
            map: wallpaper,
            emissive: new THREE.Color(0xffffff),
            emissiveMap: wallpaper,
            emissiveIntensity: 0.32,
            roughness: 0.14,
            metalness: 0.04,
          });
          mesh.material = std;
        }
      });
    }

    // Refine transparency renderOrder so glass planes render cleanly over OLED & lens internals
    modelRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const name = obj.name || obj.parent?.name || '';
        if (/Glass/i.test(name)) {
          mesh.renderOrder = 3;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            if ('depthWrite' in m) {
              m.depthWrite = false;
            }
          });
        } else if (/Screen/i.test(name)) {
          mesh.renderOrder = 1;
        }
      }
    });

    // Build illustrative internal assembly sized proportionally to real GLB bounds
    const internals = buildIllustrativeInternals(size, center);
    modelRoot.add(internals);

    // Normalize model height to ~2.0 scene units and center at origin
    const normScale = 2.0 / Math.max(size.y, 0.01);
    modelRoot.scale.setScalar(normScale);
    modelRoot.position.copy(center).multiplyScalar(-normScale);

    const wrapper = new THREE.Group();
    wrapper.name = `PhoneWrapper_${spec.key}`;
    wrapper.add(modelRoot);

    const findByRegex = (re: RegExp) =>
      inspection.parts.find((p) => re.test(p.name))?.node ?? null;

    return {
      spec,
      wrapper,
      modelRoot,
      inspection,
      internals,
      normScale,
      calloutAnchors: {
        screen: findByRegex(/^(Front_Screen|Screen)$/i),
        frontGlass: findByRegex(/^Front_Glass/i) || findByRegex(/^Front_/i),
        frame: findByRegex(/^Side_Frame/i) || findByRegex(/^Side_/i),
        internals,
        backPanel: findByRegex(/^Back_Panel/i),
        camGlass: findByRegex(/^Back_Cam_Glass/i),
        camEdge: findByRegex(/^Back_Cam_Edge/i),
        camOuter: findByRegex(/^Back_Cam_Outer/i),
        camLens: inspection.lensNode || findByRegex(/^Back_Cam_Lens/i),
        camAperture: findByRegex(/^Back_Cam_Aperture/i) || findByRegex(/^Back_Cam_Black/i),
      },
    };
  }

  private activateBundle(bundle: LoadedPhoneBundle): void {
    this.rig.clear();
    this.rig.add(bundle.wrapper);
    this.activeBundle = bundle;
    // Reset explode offsets cleanly before next frame updates
    for (const part of bundle.inspection.parts) {
      part.node.position.z = part.baseZ;
    }
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);
      this.renderFrame();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private renderFrame(): void {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // Smooth timeline easing
    const smoothRate = this.prefersReducedMotion ? 1 : 0.1;
    this.currentProgress += (this.targetProgress - this.currentProgress) * smoothRate;

    // Apply gentle drag inertia when released
    if (!this.isPointerDown) {
      this.dragOffsetY += this.dragVelY;
      this.dragVelY *= Math.pow(0.06, dt);
      if (Math.abs(this.dragVelY) < 0.0001) this.dragVelY = 0;
      this.dragOffsetX *= Math.pow(0.25, dt);

      // Ease manual rotation cleanly back to engineered pose when scrolling away to another chapter
      if (Math.abs(this.targetProgress - this.lastDragProgress) > 0.25) {
        this.dragOffsetY *= Math.pow(0.05, dt);
        if (Math.abs(this.dragOffsetY) < 0.001) this.dragOffsetY = 0;
      }
    }

    const p = this.currentProgress;
    const idx = Math.min(3, Math.floor(p));
    const localF = p - idx;
    const e = localF * localF * (3 - 2 * localF);
    const A = KEYFRAMES[idx];
    const B = KEYFRAMES[idx + 1];

    const rotYPi = lerp(A.rotYPi, B.rotYPi, e);
    const rotX = lerp(A.rotX, B.rotX, e);
    const scaleBase = lerp(A.scale, B.scale, e);
    const lensFocus = lerp(A.lensFocus, B.lensFocus, e);
    const explode = lerp(A.explode, B.explode, e);
    const camExplode = lerp(A.camExplode, B.camExplode, e);
    const yBias = lerp(A.yBias, B.yBias, e);

    // Subtle living hero rotation (fades out cleanly once user scrolls into Specs)
    const heroWeight = 1 - smoothstep(0.05, 0.85, p);
    const reassembleWeight = smoothstep(3.35, 4.0, p);
    const idleSpin = this.prefersReducedMotion
      ? 0
      : Math.sin(elapsed * 0.58) * 0.24 * heroWeight + Math.sin(elapsed * 0.45) * 0.12 * reassembleWeight;
    const idleFloatY = this.prefersReducedMotion ? 0 : Math.sin(elapsed * 1.15) * 0.022 * (1 - lensFocus);

    const isPortrait = this.camera.aspect < 1.0;

    // Responsive camera distance so full phone & exploded stacks always fit cleanly
    if (isPortrait) {
      const aspectFactor = THREE.MathUtils.clamp(this.camera.aspect / 0.52, 0.78, 1.06);
      this.camera.position.z = lerp(7.2, 6.25, aspectFactor - 0.78);
    } else {
      this.camera.position.z = 5.45;
    }

    const responsiveScale = isPortrait
      ? THREE.MathUtils.clamp(0.68 + (this.camera.aspect - 0.45) * 0.22, 0.64, 0.84)
      : THREE.MathUtils.clamp(0.95 + (this.camera.aspect - 1.2) * 0.12, 0.9, 1.08);

    const finalScale = scaleBase * responsiveScale * (isPortrait && lensFocus > 0.1 ? lerp(1, 0.78, lensFocus) : 1);
    this.rig.scale.setScalar(finalScale);
    this.rig.rotation.set(rotX + this.dragOffsetX, rotYPi * Math.PI + idleSpin + this.dragOffsetY, 0);

    // Place phone in unobstructed open safe zone:
    //   Desktop: right side away from left text card (extra shift right during explode & camera macro!)
    //   Mobile:  center window between top title/subtitle and bottom card/dock
    const dist = this.camera.position.z;
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * dist;
    const visW = visH * this.camera.aspect;

    const desktopShiftX = isPortrait
      ? visW * 0.16 * lensFocus
      : visW * (0.18 - 0.015 * explode + 0.095 * lensFocus);

    const mobileShiftY = isPortrait
      ? visH * (0.045 * smoothstep(0.0, 0.5, 1 - Math.abs(p - 0)) + 0.055 * smoothstep(0.5, 1.5, p) - 0.02 * smoothstep(1.5, 2.5, p))
      : 0;

    this.rig.position.set(desktopShiftX, yBias * visH * 0.22 + mobileShiftY + idleFloatY, 0);

    // Update studio floor shadow disc beneath phone
    this.floorShadow.position.set(desktopShiftX, this.rig.position.y - 1.18 * finalScale, -0.2);
    this.floorShadow.scale.setScalar(finalScale * 0.92);
    (this.floorShadow.material as THREE.MeshBasicMaterial).opacity = lerp(0.52, 0.0, Math.max(explode * 0.75, lensFocus));

    // Apply exploded layer offsets & camera macro zoom
    if (this.activeBundle) {
      const { inspection, internals, normScale, modelRoot } = this.activeBundle;
      const phoneDepth = Math.max(inspection.size.z, 0.006);

      const explodeMult = isPortrait ? 1.38 : 1.72;
      const camExplodeMult = isPortrait ? 0.85 : 1.18;

      for (const part of inspection.parts) {
        let zOffset = part.explodeZ * explode * explodeMult;

        if (part.cameraExplodeZ > 0 && camExplode > 0.001) {
          const seq = smoothstep(part.cameraOrder * 0.62, Math.min(1, part.cameraOrder * 0.62 + 0.36), camExplode);
          zOffset -= part.cameraExplodeZ * seq * camExplodeMult;
        }

        part.node.position.z = part.baseZ + zOffset;
      }

      // Show illustrative internal assembly (battery + logic board) when exploded
      const showInternals = explode > 0.06;
      internals.visible = showInternals;
      if (showInternals) {
        internals.position.z = phoneDepth * 0.38 * explode;
      }

      // Focus zoom onto Back_Cam_Lens in chapter 4 (Bongkar Kamera)
      if (lensFocus > 0.001) {
        const lensLocalNorm = inspection.lensAnchorLocal
          .clone()
          .sub(inspection.center)
          .multiplyScalar(normScale);

        // Step target slightly outward (-Z) to frame exploded optical stack neatly
        lensLocalNorm.z -= (isPortrait ? 0.05 : 0.08) * camExplode;
        this.tempVec.copy(lensLocalNorm).applyEuler(this.rig.rotation).multiplyScalar(finalScale);
        this.rig.position.sub(this.tempVec);

        // Ensure mobile camera stack sits well above the camera spec card and centered
        if (isPortrait) {
          this.rig.position.y += visH * 0.05 * lensFocus;
        }
      }

      this.rig.updateMatrixWorld(true);
      modelRoot.updateMatrixWorld(true);
      this.emitCallouts(this.activeBundle, explode, camExplode, isPortrait);
    }

    this.renderer.render(this.scene, this.camera);
  }

  private projectPoint(worldPt: THREE.Vector3): { x: number; y: number } {
    this.tempProj.copy(worldPt).project(this.camera);
    const w = window.innerWidth;
    const h = window.innerHeight;
    return {
      x: (this.tempProj.x * 0.5 + 0.5) * w,
      y: (-this.tempProj.y * 0.5 + 0.5) * h,
    };
  }

  private projectLayerEdgeAnchor(obj: THREE.Object3D | null, edge: 'top' | 'bottom' | 'center'): { x: number; y: number } | null {
    if (!obj) return null;
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return null;
    const center = box.getCenter(new THREE.Vector3());
    if (edge === 'top') center.y = box.max.y - (box.max.y - box.min.y) * 0.14;
    if (edge === 'bottom') center.y = box.min.y + (box.max.y - box.min.y) * 0.14;
    return this.projectPoint(center);
  }

  /**
   * Projects a multi-lens optical node by targeting the TOP-most lens element vertex cluster
   * instead of the empty midpoint between triangular lenses.
   */
  private projectCameraRingAnchor(obj: THREE.Object3D | null, edge: 'top' | 'bottom'): { x: number; y: number } | null {
    if (!obj) return null;
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return null;
    const c = box.getCenter(new THREE.Vector3());
    // Target actual ring rim (top of upper lens or bottom of lower lens)
    if (edge === 'top') {
      c.y = box.max.y - (box.max.y - box.min.y) * 0.08;
    } else {
      c.y = box.min.y + (box.max.y - box.min.y) * 0.08;
    }
    return this.projectPoint(c);
  }

  private emitCallouts(
    bundle: LoadedPhoneBundle,
    explode: number,
    camExplode: number,
    isPortrait: boolean
  ): void {
    const w = window.innerWidth;
    const h = window.innerHeight;

    // 1. Phone Explode Callouts (Chapter 3) — Ordered Left -> Right by actual projected X!
    //    Alternates cleanly ABOVE and BELOW the exploded layers so ZERO lines ever cross!
    const phoneCalloutWeight = smoothstep(0.45, 0.9, explode);
    if (phoneCalloutWeight > 0.02) {
      const a = bundle.calloutAnchors;
      const rawDefs = [
        { id: 'backPanel', title: 'Kaca Belakang', subtitle: 'Back_Panel', node: a.backPanel, isIllustration: false },
        { id: 'frame', title: 'Rangka', subtitle: 'Side_*', node: a.frame, isIllustration: false },
        { id: 'internals', title: 'Baterai & Mesin', subtitle: 'PCB + Baterai', node: a.internals, isIllustration: true },
        { id: 'screen', title: 'Layar', subtitle: a.screen?.name || 'Screen', node: a.screen, isIllustration: false },
        { id: 'frontGlass', title: 'Kaca Depan', subtitle: 'Front_Glass', node: a.frontGlass, isIllustration: false },
      ];

      const projected = rawDefs
        .map((def) => {
          const boxCenter = this.projectLayerEdgeAnchor(def.node, 'center');
          return boxCenter ? { ...def, sortX: boxCenter.x } : null;
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .sort((x, y) => x.sortX - y.sortX);

      // Compute tight non-overlapping vertical rails inside safe zone
      const phoneTopY = Math.min(...projected.map((d) => this.projectLayerEdgeAnchor(d.node, 'top')?.y ?? h * 0.35));
      const phoneBottomY = Math.max(...projected.map((d) => this.projectLayerEdgeAnchor(d.node, 'bottom')?.y ?? h * 0.65));

      const topRailY = isPortrait
        ? THREE.MathUtils.clamp(phoneTopY - 22, 168, h * 0.34)
        : THREE.MathUtils.clamp(phoneTopY - 36, 98, h * 0.24);
      const bottomRailY = isPortrait
        ? THREE.MathUtils.clamp(phoneBottomY + 22, h * 0.62, h - 252)
        : THREE.MathUtils.clamp(phoneBottomY + 34, h * 0.78, h - 108);

      const minLabelX = isPortrait ? 52 : Math.max(495, w * 0.38);
      const maxLabelX = isPortrait ? w - 52 : w - 88; // keep clear of desktop right chapter-rail dots!

      const topGroup = projected.filter((_, idx) => idx % 2 === 0);
      const bottomGroup = projected.filter((_, idx) => idx % 2 === 1);

      const items: ProjectedCallout[] = [];

      const assignBand = (group: typeof projected, placement: 'above' | 'below', railY: number) => {
        const count = group.length;
        group.forEach((def, i) => {
          const anchor = this.projectLayerEdgeAnchor(def.node, placement === 'above' ? 'top' : 'bottom');
          if (!anchor) return;
          // Distribute evenly across safe span, gently hugging actual layer X
          const evenX = count === 1 ? (minLabelX + maxLabelX) * 0.5 : lerp(minLabelX, maxLabelX, i / (count - 1));
          const labelX = THREE.MathUtils.clamp(lerp(anchor.x, evenX, 0.55), minLabelX, maxLabelX);
          items.push({
            id: def.id,
            title: def.title,
            subtitle: def.subtitle,
            isIllustration: def.isIllustration,
            anchorX: anchor.x,
            anchorY: anchor.y,
            labelX,
            labelY: railY,
            placement,
            opacity: phoneCalloutWeight,
          });
        });
      };

      assignBand(topGroup, 'above', topRailY);
      assignBand(bottomGroup, 'below', bottomRailY);

      this.callbacks.onCallouts(items, phoneCalloutWeight);
      return;
    }

    // 2. Camera Explode Optical Callouts (Chapter 4) — Non-crossing alternating top/bottom!
    const camCalloutWeight = smoothstep(0.55, 0.92, camExplode);
    if (camCalloutWeight > 0.02) {
      const a = bundle.calloutAnchors;
      const rawCamDefs = [
        { id: 'cam-glass', title: 'Kaca', subtitle: 'Back_Cam_Glass', node: a.camGlass },
        { id: 'cam-edge', title: 'Cincin Tepi', subtitle: 'Back_Cam_Edge', node: a.camEdge },
        { id: 'cam-outer', title: 'Rumah Luar', subtitle: 'Back_Cam_Outer', node: a.camOuter },
        { id: 'cam-lens', title: 'Elemen Lensa', subtitle: 'Back_Cam_Lens', node: a.camLens },
        { id: 'cam-aperture', title: 'Bukaan', subtitle: 'Back_Cam_Aperture', node: a.camAperture },
      ].filter((d) => Boolean(d.node));

      const projected = rawCamDefs
        .map((def) => {
          const c = this.projectLayerEdgeAnchor(def.node, 'center');
          return c ? { ...def, sortX: c.x } : null;
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .sort((x, y) => x.sortX - y.sortX);

      const minLabelX = isPortrait ? 58 : Math.max(555, w * 0.41);
      const maxLabelX = isPortrait ? w - 58 : w - 108;

      const topY = isPortrait ? 198 : 148;
      const bottomY = isPortrait ? h - 326 : h - 134;

      const topGroup = projected.filter((_, i) => i % 2 === 0);
      const bottomGroup = projected.filter((_, i) => i % 2 === 1);

      const items: ProjectedCallout[] = [];
      const assignCamBand = (group: typeof projected, placement: 'above' | 'below', railY: number) => {
        const count = group.length;
        group.forEach((def, i) => {
          const anchor = this.projectCameraRingAnchor(def.node, placement === 'above' ? 'top' : 'bottom');
          if (!anchor) return;
          const evenX = count === 1 ? (minLabelX + maxLabelX) * 0.5 : lerp(minLabelX, maxLabelX, i / (count - 1));
          const labelX = THREE.MathUtils.clamp(lerp(anchor.x, evenX, 0.48), minLabelX, maxLabelX);
          items.push({
            id: def.id,
            title: def.title,
            subtitle: def.subtitle,
            anchorX: anchor.x,
            anchorY: anchor.y,
            labelX,
            labelY: railY,
            placement,
            opacity: camCalloutWeight,
          });
        });
      };

      assignCamBand(topGroup, 'above', topY);
      assignCamBand(bottomGroup, 'below', bottomY);

      this.callbacks.onCallouts(items, camCalloutWeight);
      return;
    }

    this.callbacks.onCallouts([], 0);
  }

  getActiveModelInfo(): ModelInspection | null {
    return this.activeBundle?.inspection ?? null;
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.envTexture.dispose();
    this.renderer.dispose();
  }
}
