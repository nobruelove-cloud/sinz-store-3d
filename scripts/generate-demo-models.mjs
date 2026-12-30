/**
 * Generates 4 dimensionally accurate stand-in iPhone GLB models in meters
 * (front = +Z, up = +Y, back cameras = -Z) using exact node naming conventions:
 *   Front_Screen, Front_Bezel, Front_Glass,
 *   Side_Frame, Side_Buttons, Side_Port,
 *   Back_Panel, Back_Cam_Island,
 *   Back_Cam_Glass, Back_Cam_Edge, Back_Cam_Outer, Back_Cam_Lens,
 *   Back_Cam_Aperture, Back_Cam_Black,
 *   Back_Flash_Glass, Back_Flash_LED, Back_IR_Sensor (Pro models)
 *
 * NOTE: These are procedural stand-in models created so the Sinz Store showcase
 * can be built and verified while the real GLB assets are absent.
 * Replace public/models/*.glb with your real GLB models and re-run:
 *   npm run models:inspect
 *   npm run models:compress
 */

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsClearcoat, KHRMaterialsIOR } from '@gltf-transform/extensions';

const RAW_DIR = path.resolve('scripts/.raw-models');
fs.mkdirSync(RAW_DIR, { recursive: true });

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [
    Math.pow(((n >> 16) & 255) / 255, 2.2),
    Math.pow(((n >> 8) & 255) / 255, 2.2),
    Math.pow((n & 255) / 255, 2.2),
  ];
}

function roundedRectShape(w, h, r) {
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw * 0.98, hh * 0.98);
  const s = new THREE.Shape();
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return s;
}

function roundedRectPath(w, h, r) {
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw * 0.98, hh * 0.98);
  const p = new THREE.Path();
  p.moveTo(-hw + rad, -hh);
  p.lineTo(hw - rad, -hh);
  p.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  p.lineTo(hw, hh - rad);
  p.quadraticCurveTo(hw, hh, hw - rad, hh);
  p.lineTo(-hw + rad, hh);
  p.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  p.lineTo(-hw, -hh + rad);
  p.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return p;
}

function normalizeGeo(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Keep only standard attributes to ensure mergeGeometries succeeds cleanly
  for (const key of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'uv'].includes(key)) {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function merge(geos) {
  const normalized = geos.map(normalizeGeo);
  const merged = mergeGeometries(normalized, false);
  if (!merged) throw new Error('Failed to merge geometries');
  normalized.forEach((g) => g.dispose());
  return merged;
}

function createExtrudedSlab(w, h, r, depth, zCenter = 0, bevel = 0.0005, bevelSegs = 4) {
  const innerDepth = Math.max(0.0001, depth - bevel * 2);
  const shape = roundedRectShape(w - bevel * 2, h - bevel * 2, Math.max(0.0005, r - bevel));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: bevelSegs,
    curveSegments: 24,
  });
  geo.translate(0, 0, zCenter - innerDepth / 2);
  geo.computeVertexNormals();
  return geo;
}

function createHollowFrame(w, h, r, wall, depth, bevel = 0.00075) {
  const innerDepth = Math.max(0.0002, depth - bevel * 2);
  const outer = roundedRectShape(w - bevel * 2, h - bevel * 2, Math.max(0.0008, r - bevel));
  const inner = roundedRectPath(w - wall * 2, h - wall * 2, Math.max(0.0008, r - wall));
  outer.holes.push(inner);
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
    curveSegments: 28,
  });
  geo.translate(0, 0, -innerDepth / 2);
  geo.computeVertexNormals();
  return geo;
}

function createScreenPlane(w, h, r, z) {
  const shape = roundedRectShape(w, h, r);
  const geo = new THREE.ShapeGeometry(shape, 24);
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv[i * 2] = (x + w / 2) / w;
    uv[i * 2 + 1] = (y + h / 2) / h;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.translate(0, 0, z);
  geo.computeVertexNormals();
  return geo;
}

function createHollowRing(outerR, innerR, height, zCenter, segs = 40, bevel = 0.0002) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const innerDepth = Math.max(0.0001, height - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: Math.min(bevel, (outerR - innerR) * 0.25),
    bevelSegments: 3,
    curveSegments: segs,
  });
  geo.translate(0, 0, zCenter - innerDepth / 2);
  geo.computeVertexNormals();
  return geo;
}

function createLensDisc(radius, thickness, zCenter, curvature = 0.00045) {
  // Subtle biconvex optical element profile along Z axis
  const pts = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = t * radius;
    const y = thickness * 0.5 + curvature * (1 - t * t);
    pts.push(new THREE.Vector2(Math.max(0.0001, x), y));
  }
  pts.push(new THREE.Vector2(radius, -thickness * 0.5));
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const x = t * radius;
    const y = -(thickness * 0.5 + curvature * 0.35 * (1 - t * t));
    pts.push(new THREE.Vector2(Math.max(0.0001, x), y));
  }
  const geo = new THREE.LatheGeometry(pts, 40);
  // Rotate so optical axis points along Z
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, zCenter);
  geo.computeVertexNormals();
  return geo;
}

function createCylinderZ(radius, depth, zCenter, segs = 36) {
  const geo = new THREE.CylinderGeometry(radius, radius, depth, segs);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, zCenter);
  geo.computeVertexNormals();
  return geo;
}

function createButtonBox(x, y, z, w, h, d, r = 0.0006) {
  const shape = roundedRectShape(w, h, r);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelThickness: 0.0002,
    bevelSize: 0.00018,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(x - d / 2, y, z);
  geo.computeVertexNormals();
  return geo;
}

function createPillZ(w, h, depth, zCenter) {
  const shape = roundedRectShape(w, h, h * 0.49);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.00012,
    bevelSize: 0.0001,
    bevelSegments: 2,
    curveSegments: 18,
  });
  geo.translate(0, 0, zCenter - depth / 2);
  geo.computeVertexNormals();
  return geo;
}

function createBezelWithCutout(w, h, r, cutW, cutH, cutR, zCenter, depth = 0.00035) {
  const outer = roundedRectShape(w, h, r);
  const inner = roundedRectPath(cutW, cutH, cutR);
  outer.holes.push(inner);
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: false,
    curveSegments: 24,
  });
  geo.translate(0, 0, zCenter - depth / 2);
  geo.computeVertexNormals();
  return geo;
}

function createPrimitive(doc, geo, material) {
  const clean = normalizeGeo(geo);
  const posAttr = clean.getAttribute('position');
  const normAttr = clean.getAttribute('normal');
  const uvAttr = clean.getAttribute('uv');

  const position = doc.createAccessor().setType('VEC3').setArray(new Float32Array(posAttr.array));
  const normal = doc.createAccessor().setType('VEC3').setArray(new Float32Array(normAttr.array));
  const uv = doc.createAccessor().setType('VEC2').setArray(new Float32Array(uvAttr.array));

  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', position)
    .setAttribute('NORMAL', normal)
    .setAttribute('TEXCOORD_0', uv)
    .setMaterial(material);

  clean.dispose();
  return prim;
}

function addNode(doc, scene, name, geo, material) {
  const mesh = doc.createMesh(name).addPrimitive(createPrimitive(doc, geo, material));
  const node = doc.createNode(name).setMesh(mesh);
  scene.addChild(node);
  geo.dispose();
  return node;
}

const MODELS = [
  {
    slug: 'iphone-18-pro',
    w: 0.0715,
    h: 0.15,
    d: 0.00875,
    r: 0.0112,
    frameColor: '#a8bfd4',
    buttonColor: '#9ab3ca',
    backColor: '#c9dceb',
    islandColor: '#bdd3e5',
    frameMetalness: 0.88,
    frameRoughness: 0.24,
    backRoughness: 0.34,
    backMetalness: 0.12,
    layout: 'pro-bar',
    hasDynamicIsland: true,
    hasCameraControl: true,
    portType: 'usbc',
  },
  {
    slug: 'iphone-17-pro',
    w: 0.0715,
    h: 0.15,
    d: 0.00875,
    r: 0.0112,
    frameColor: '#d4743f',
    buttonColor: '#c36634',
    backColor: '#e79663',
    islandColor: '#dd854e',
    frameMetalness: 0.86,
    frameRoughness: 0.25,
    backRoughness: 0.34,
    backMetalness: 0.14,
    layout: 'pro-bar',
    hasDynamicIsland: true,
    hasCameraControl: true,
    portType: 'usbc',
  },
  {
    slug: 'iphone-16e',
    w: 0.0715,
    h: 0.1467,
    d: 0.0078,
    r: 0.011,
    frameColor: '#d0d4d9',
    buttonColor: '#c3c8ce',
    backColor: '#f1f2f4',
    islandColor: '#eceef1',
    frameMetalness: 0.82,
    frameRoughness: 0.28,
    backRoughness: 0.22,
    backMetalness: 0.05,
    layout: 'single',
    hasDynamicIsland: false,
    hasCameraControl: false,
    portType: 'usbc',
  },
  {
    slug: 'iphone-14-plus',
    w: 0.0781,
    h: 0.1608,
    d: 0.0078,
    r: 0.0118,
    frameColor: '#e2cf6e',
    buttonColor: '#d5c15d',
    backColor: '#f3e595',
    islandColor: '#efe084',
    frameMetalness: 0.8,
    frameRoughness: 0.28,
    backRoughness: 0.14,
    backMetalness: 0.06,
    layout: 'diagonal',
    hasDynamicIsland: false,
    hasCameraControl: false,
    portType: 'lightning',
  },
];

async function buildModel(cfg) {
  const doc = new Document();
  doc.getRoot().getAsset().generator = 'Sinz Store Stand-In Generator';
  const clearcoatExt = doc.createExtension(KHRMaterialsClearcoat);
  const iorExt = doc.createExtension(KHRMaterialsIOR);
  const buffer = doc.createBuffer();
  const scene = doc.createScene(cfg.slug);

  const halfD = cfg.d / 2;
  const hw = cfg.w / 2;
  const hh = cfg.h / 2;

  // Materials
  const matFrame = doc
    .createMaterial('Frame_Metal')
    .setBaseColorFactor([...hexToRgb(cfg.frameColor), 1])
    .setMetallicFactor(cfg.frameMetalness)
    .setRoughnessFactor(cfg.frameRoughness);

  const matButtons = doc
    .createMaterial('Frame_Buttons')
    .setBaseColorFactor([...hexToRgb(cfg.buttonColor), 1])
    .setMetallicFactor(Math.min(1, cfg.frameMetalness + 0.04))
    .setRoughnessFactor(Math.max(0.18, cfg.frameRoughness - 0.03));

  const matPortMetal = doc
    .createMaterial('Port_Metal')
    .setBaseColorFactor([...hexToRgb('#2a2e35'), 1])
    .setMetallicFactor(0.7)
    .setRoughnessFactor(0.38);

  const matBackGlass = doc
    .createMaterial('Back_Glass_Mat')
    .setBaseColorFactor([...hexToRgb(cfg.backColor), 1])
    .setMetallicFactor(cfg.backMetalness)
    .setRoughnessFactor(cfg.backRoughness);
  matBackGlass.setExtension('KHR_materials_clearcoat', clearcoatExt.createClearcoat().setClearcoatFactor(cfg.backRoughness < 0.2 ? 0.95 : 0.45).setClearcoatRoughnessFactor(0.08));

  const matIsland = doc
    .createMaterial('Cam_Island_Mat')
    .setBaseColorFactor([...hexToRgb(cfg.islandColor), 1])
    .setMetallicFactor(cfg.layout === 'pro-bar' ? 0.52 : 0.14)
    .setRoughnessFactor(cfg.layout === 'pro-bar' ? 0.28 : 0.18);
  matIsland.setExtension('KHR_materials_clearcoat', clearcoatExt.createClearcoat().setClearcoatFactor(0.7).setClearcoatRoughnessFactor(0.1));

  const matBezel = doc
    .createMaterial('Front_Bezel_Mat')
    .setBaseColorFactor([...hexToRgb('#090b0f'), 1])
    .setMetallicFactor(0.1)
    .setRoughnessFactor(0.22);

  const matScreen = doc
    .createMaterial('Screen_OLED_Mat')
    .setBaseColorFactor([...hexToRgb('#101826'), 1])
    .setMetallicFactor(0.04)
    .setRoughnessFactor(0.09);

  const matFrontGlass = doc
    .createMaterial('Front_Glass_Mat')
    .setBaseColorFactor([0.92, 0.96, 1.0, 0.16])
    .setAlphaMode('BLEND')
    .setMetallicFactor(0.0)
    .setRoughnessFactor(0.04);
  matFrontGlass.setExtension('KHR_materials_clearcoat', clearcoatExt.createClearcoat().setClearcoatFactor(1.0).setClearcoatRoughnessFactor(0.03));
  matFrontGlass.setExtension('KHR_materials_ior', iorExt.createIOR().setIOR(1.52));

  const matCamGlass = doc
    .createMaterial('Cam_Sapphire_Glass')
    .setBaseColorFactor([0.82, 0.92, 1.0, 0.26])
    .setAlphaMode('BLEND')
    .setMetallicFactor(0.05)
    .setRoughnessFactor(0.03);
  matCamGlass.setExtension('KHR_materials_clearcoat', clearcoatExt.createClearcoat().setClearcoatFactor(1.0).setClearcoatRoughnessFactor(0.02));
  matCamGlass.setExtension('KHR_materials_ior', iorExt.createIOR().setIOR(1.76));

  const matCamEdge = doc
    .createMaterial('Cam_Edge_Ring')
    .setBaseColorFactor([...hexToRgb(cfg.frameColor), 1])
    .setMetallicFactor(0.95)
    .setRoughnessFactor(0.16);

  const matCamOuter = doc
    .createMaterial('Cam_Outer_Barrel')
    .setBaseColorFactor([...hexToRgb('#1c2028'), 1])
    .setMetallicFactor(0.75)
    .setRoughnessFactor(0.28);

  const matCamLens = doc
    .createMaterial('Cam_Optical_Lens')
    .setBaseColorFactor([...hexToRgb('#16324d'), 1])
    .setMetallicFactor(0.35)
    .setRoughnessFactor(0.05);
  matCamLens.setExtension('KHR_materials_clearcoat', clearcoatExt.createClearcoat().setClearcoatFactor(1.0).setClearcoatRoughnessFactor(0.02));
  matCamLens.setExtension('KHR_materials_ior', iorExt.createIOR().setIOR(1.68));

  const matCamAperture = doc
    .createMaterial('Cam_Aperture_Mat')
    .setBaseColorFactor([...hexToRgb('#2f3947'), 1])
    .setMetallicFactor(0.85)
    .setRoughnessFactor(0.35);

  const matCamBlack = doc
    .createMaterial('Cam_Black_Cavity')
    .setBaseColorFactor([...hexToRgb('#090b0f'), 1])
    .setMetallicFactor(0.25)
    .setRoughnessFactor(0.68);

  const matFlashGlass = doc
    .createMaterial('Flash_Glass_Mat')
    .setBaseColorFactor([0.98, 0.96, 0.9, 0.62])
    .setAlphaMode('BLEND')
    .setMetallicFactor(0.0)
    .setRoughnessFactor(0.12);

  const matFlashLed = doc
    .createMaterial('Flash_LED_Mat')
    .setBaseColorFactor([...hexToRgb('#f6dea4'), 1])
    .setEmissiveFactor([0.42, 0.34, 0.16])
    .setMetallicFactor(0.1)
    .setRoughnessFactor(0.25);

  const matIR = doc
    .createMaterial('IR_LiDAR_Mat')
    .setBaseColorFactor([...hexToRgb('#15171c'), 1])
    .setMetallicFactor(0.3)
    .setRoughnessFactor(0.16);

  // 1. SIDE FRAME (hollow chassis perimeter)
  const frameGeo = createHollowFrame(cfg.w, cfg.h, cfg.r, 0.0022, cfg.d, 0.00075);
  addNode(doc, scene, 'Side_Frame', frameGeo, matFrame);

  // 2. SIDE BUTTONS
  const buttonGeos = [];
  // Right edge (+X when facing front): Side/Power button
  buttonGeos.push(createButtonBox(hw + 0.00045, cfg.h * 0.145, 0, 0.0018, 0.0175, 0.0012, 0.0005));
  if (cfg.hasCameraControl) {
    // Lower capacitive camera control strip
    buttonGeos.push(createButtonBox(hw + 0.00018, -cfg.h * 0.175, 0, 0.002, 0.0155, 0.00075, 0.0004));
  }
  // Left edge (-X when facing front): Action button / mute switch + Volume Up + Volume Down
  if (cfg.layout === 'diagonal') {
    buttonGeos.push(createButtonBox(-hw - 0.00035, cfg.h * 0.255, 0, 0.0018, 0.0062, 0.001, 0.00035));
  } else {
    buttonGeos.push(createButtonBox(-hw - 0.0004, cfg.h * 0.255, 0, 0.0019, 0.0068, 0.0011, 0.0004));
  }
  buttonGeos.push(createButtonBox(-hw - 0.00045, cfg.h * 0.155, 0, 0.0019, 0.0112, 0.0012, 0.00045));
  buttonGeos.push(createButtonBox(-hw - 0.00045, cfg.h * 0.055, 0, 0.0019, 0.0112, 0.0012, 0.00045));
  // Subtle antenna bands (visual micro-bars on left & right near top/bottom)
  addNode(doc, scene, 'Side_Buttons', merge(buttonGeos), matButtons);
  buttonGeos.forEach((g) => g.dispose());

  // 3. SIDE PORT (bottom -Y edge: USB-C or Lightning + speaker grilles)
  const portGeos = [];
  const portW = cfg.portType === 'usbc' ? 0.0086 : 0.0074;
  const portH = cfg.portType === 'usbc' ? 0.0027 : 0.0018;
  const portShape = roundedRectShape(portW, portH, portH * 0.48);
  const portGeo = new THREE.ExtrudeGeometry(portShape, {
    depth: 0.0014,
    bevelEnabled: false,
    curveSegments: 12,
  });
  portGeo.rotateX(Math.PI / 2);
  portGeo.translate(0, -hh + 0.0008, 0);
  portGeos.push(portGeo);

  // Speaker & mic pinholes
  for (let i = 0; i < 5; i++) {
    const holeR = new THREE.CylinderGeometry(0.00062, 0.00062, 0.0008, 12);
    holeR.translate(0.011 + i * 0.0024, -hh + 0.00018, 0);
    portGeos.push(holeR);
  }
  for (let i = 0; i < 3; i++) {
    const holeL = new THREE.CylinderGeometry(0.00062, 0.00062, 0.0008, 12);
    holeL.translate(-0.011 - i * 0.0024, -hh + 0.00018, 0);
    portGeos.push(holeL);
  }
  // Pentalobe screw caps
  [-0.0068, 0.0068].forEach((sx) => {
    const screw = new THREE.CylinderGeometry(0.00055, 0.00055, 0.0005, 10);
    screw.translate(sx, -hh + 0.0001, 0);
    portGeos.push(screw);
  });
  addNode(doc, scene, 'Side_Port', merge(portGeos), matPortMetal);
  portGeos.forEach((g) => g.dispose());

  // 4. FRONT SCREEN (active OLED panel with crisp [0,1] UVs)
  const bezelThick = cfg.layout === 'pro-bar' ? 0.0021 : 0.0028;
  const screenW = cfg.w - bezelThick * 2 - 0.0014;
  const screenH = cfg.h - bezelThick * 2 - 0.0014;
  const screenR = Math.max(0.006, cfg.r - bezelThick);
  const screenGeo = createScreenPlane(screenW, screenH, screenR, halfD - 0.00055);
  addNode(doc, scene, 'Front_Screen', screenGeo, matScreen);

  // 5. FRONT BEZEL + Dynamic Island / Notch
  const bezelGeos = [];
  bezelGeos.push(
    createBezelWithCutout(
      cfg.w - 0.0014,
      cfg.h - 0.0014,
      cfg.r - 0.0007,
      screenW - 0.0002,
      screenH - 0.0002,
      screenR - 0.0001,
      halfD - 0.00048,
      0.0003
    )
  );
  if (cfg.hasDynamicIsland) {
    const islandPill = createPillZ(0.0195, 0.0056, 0.00036, halfD - 0.00042);
    islandPill.translate(0, hh - 0.0102, 0);
    bezelGeos.push(islandPill);
  } else {
    const notchShape = roundedRectShape(0.023, 0.0062, 0.0024);
    const notch = new THREE.ExtrudeGeometry(notchShape, {
      depth: 0.00036,
      bevelEnabled: false,
      curveSegments: 12,
    });
    notch.translate(0, hh - 0.0052, halfD - 0.0006);
    bezelGeos.push(notch);
  }
  addNode(doc, scene, 'Front_Bezel', merge(bezelGeos), matBezel);
  bezelGeos.forEach((g) => g.dispose());

  // 6. FRONT GLASS (transparent beveled cover slab)
  const frontGlassGeo = createExtrudedSlab(cfg.w - 0.0016, cfg.h - 0.0016, cfg.r - 0.0008, 0.0007, halfD - 0.00015, 0.00022, 3);
  addNode(doc, scene, 'Front_Glass', frontGlassGeo, matFrontGlass);

  // 7. BACK PANEL (frosted or glossy rear glass)
  const backPanelGeo = createExtrudedSlab(cfg.w - 0.0016, cfg.h - 0.0016, cfg.r - 0.0008, 0.00085, -halfD + 0.00022, 0.00025, 3);
  addNode(doc, scene, 'Back_Panel', backPanelGeo, matBackGlass);

  // 8. CAMERA ISLAND + MULTI-LAYER OPTICAL ASSEMBLIES
  // Remember: viewing back (-Z toward viewer), LEFT = +X!
  const camZBase = -halfD - 0.0002;
  const islandDepth = cfg.layout === 'pro-bar' ? 0.003 : cfg.layout === 'diagonal' ? 0.0024 : 0.0011;
  const islandGeos = [];

  /** @type {Array<{x:number,y:number,r:number}>} */
  let lenses = [];
  let flashPos = { x: 0, y: 0, r: 0.0031 };
  let irPos = null;

  if (cfg.layout === 'pro-bar') {
    // Wide sculpted rounded Pro camera plateau bar across upper back
    const barW = cfg.w - 0.0085;
    const barH = 0.0365;
    const barR = 0.0085;
    const barY = hh - 0.0245;
    const barSlab = createExtrudedSlab(barW, barH, barR, islandDepth, camZBase - islandDepth / 2, 0.0009, 4);
    barSlab.translate(0, barY, 0);
    islandGeos.push(barSlab);

    // Classic triangular trio on the viewer's left (+X)
    lenses = [
      { x: 0.0195, y: barY + 0.0088, r: 0.0072 }, // top-left
      { x: 0.0195, y: barY - 0.0088, r: 0.0072 }, // bottom-left
      { x: 0.0042, y: barY, r: 0.0072 }, // middle-right
    ];
    flashPos = { x: -0.0195, y: barY + 0.0095, r: 0.0032 };
    irPos = { x: -0.0195, y: barY - 0.0092, r: 0.0034 };
  } else if (cfg.layout === 'diagonal') {
    const sqSize = 0.036;
    const sqX = hw - 0.023;
    const sqY = hh - 0.023;
    const sqSlab = createExtrudedSlab(sqSize, sqSize, 0.0086, islandDepth, camZBase - islandDepth / 2, 0.0008, 4);
    sqSlab.translate(sqX, sqY, 0);
    islandGeos.push(sqSlab);

    lenses = [
      { x: sqX + 0.0078, y: sqY + 0.0078, r: 0.0068 },
      { x: sqX - 0.0078, y: sqY - 0.0078, r: 0.0068 },
    ];
    flashPos = { x: sqX - 0.0082, y: sqY + 0.0086, r: 0.0029 };
  } else {
    // 16e: sleek single rear camera ring directly on back glass
    const lx = hw - 0.0175;
    const ly = hh - 0.0185;
    const baseRing = createHollowRing(0.0088, 0.0066, islandDepth, camZBase - islandDepth / 2, 40, 0.0003);
    baseRing.translate(lx, ly, 0);
    islandGeos.push(baseRing);

    lenses = [{ x: lx, y: ly, r: 0.0068 }];
    flashPos = { x: lx - 0.0165, y: ly + 0.0005, r: 0.0029 };
  }

  addNode(doc, scene, 'Back_Cam_Island', merge(islandGeos), matIsland);
  islandGeos.forEach((g) => g.dispose());

  // Build stacked optical lens sub-nodes (exploded independently along -Z in camera zoom!)
  const camOuterZ = camZBase - islandDepth;
  const gGlass = [];
  const gEdge = [];
  const gOuter = [];
  const gLens = [];
  const gAperture = [];
  const gBlack = [];

  for (const lens of lenses) {
    const { x, y, r } = lens;

    // 1. Outermost sapphire cover glass disk
    const cover = createCylinderZ(r * 0.86, 0.00032, camOuterZ - 0.0019, 36);
    cover.translate(x, y, 0);
    gGlass.push(cover);

    // 2. Precision chamfered metallic bezel trim ring
    const edge = createHollowRing(r * 1.02, r * 0.84, 0.0011, camOuterZ - 0.00155, 40, 0.00022);
    edge.translate(x, y, 0);
    gEdge.push(edge);

    // 3. Stepped outer anodized barrel housing
    const outer = createHollowRing(r * 0.96, r * 0.68, 0.0016, camOuterZ - 0.00095, 40, 0.00018);
    outer.translate(x, y, 0);
    gOuter.push(outer);

    // 4. Curved convex glass optical element (Back_Cam_Lens — primary zoom target!)
    const optical = createLensDisc(r * 0.56, 0.00065, camOuterZ - 0.00055, 0.00052);
    optical.translate(x, y, 0);
    gLens.push(optical);

    // 5. Inner metallic aperture baffle ring
    const aperture = createHollowRing(r * 0.64, r * 0.36, 0.00055, camOuterZ - 0.00018, 32, 0.00008);
    aperture.translate(x, y, 0);
    gAperture.push(aperture);

    // 6. Deep matte black barrel cavity disc
    const black = createCylinderZ(r * 0.72, 0.0006, camOuterZ + 0.0002, 32);
    black.translate(x, y, 0);
    gBlack.push(black);
  }

  addNode(doc, scene, 'Back_Cam_Glass', merge(gGlass), matCamGlass);
  addNode(doc, scene, 'Back_Cam_Edge', merge(gEdge), matCamEdge);
  addNode(doc, scene, 'Back_Cam_Outer', merge(gOuter), matCamOuter);
  addNode(doc, scene, 'Back_Cam_Lens', merge(gLens), matCamLens);
  addNode(doc, scene, 'Back_Cam_Aperture', merge(gAperture), matCamAperture);
  addNode(doc, scene, 'Back_Cam_Black', merge(gBlack), matCamBlack);

  [...gGlass, ...gEdge, ...gOuter, ...gLens, ...gAperture, ...gBlack].forEach((g) => g.dispose());

  // Flash diffuser & LED emitter
  const flashBaseZ = cfg.layout === 'single' ? camZBase : camOuterZ;
  const flashGlass = createCylinderZ(flashPos.r, 0.00045, flashBaseZ - 0.0003, 28);
  flashGlass.translate(flashPos.x, flashPos.y, 0);
  addNode(doc, scene, 'Back_Flash_Glass', flashGlass, matFlashGlass);

  const flashLed = createCylinderZ(flashPos.r * 0.72, 0.0005, flashBaseZ - 0.00005, 24);
  flashLed.translate(flashPos.x, flashPos.y, 0);
  addNode(doc, scene, 'Back_Flash_LED', flashLed, matFlashLed);

  // IR / LiDAR sensor on Pro models
  if (irPos) {
    const irDisk = createCylinderZ(irPos.r, 0.00055, camOuterZ - 0.00018, 28);
    irDisk.translate(irPos.x, irPos.y, 0);
    addNode(doc, scene, 'Back_IR_Sensor', irDisk, matIR);
  }

  // Write raw GLB
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const outPath = path.join(RAW_DIR, `${cfg.slug}.glb`);
  await io.write(outPath, doc);
  const stats = fs.statSync(outPath);
  console.log(`Generated raw GLB: ${cfg.slug}.glb (${(stats.size / 1024).toFixed(1)} KB, ${scene.listChildren().length} nodes)`);
}

for (const cfg of MODELS) {
  await buildModel(cfg);
}
console.log('Done generating 4 stand-in GLB models into scripts/.raw-models/');
