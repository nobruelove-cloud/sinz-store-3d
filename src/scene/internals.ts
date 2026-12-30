import * as THREE from 'three';

function createRoundedBoxGeometry(w: number, h: number, d: number, r: number): THREE.ExtrudeGeometry {
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw * 0.45, hh * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + rad, -hh);
  shape.lineTo(hw - rad, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  shape.lineTo(hw, hh - rad);
  shape.quadraticCurveTo(hw, hh, hw - rad, hh);
  shape.lineTo(-hw + rad, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  shape.lineTo(-hw, -hh + rad);
  shape.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelThickness: d * 0.14,
    bevelSize: rad * 0.12,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -d / 2);
  geo.computeVertexNormals();
  return geo;
}

function createBatteryLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b1f26';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle brushed dark foil sheen
  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, 'rgba(255,255,255,0.06)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(255,255,255,0.04)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Clean minimalist illustration typography — no fabricated mAh values
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 34, canvas.width - 56, canvas.height - 68);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '700 44px Figtree, system-ui, sans-serif';
  ctx.fillText('BATERAI', 58, 130);

  ctx.fillStyle = 'rgba(130,185,232,0.92)';
  ctx.font = '600 26px "JetBrains Mono", monospace';
  ctx.fillText('ILUSTRASI', 58, 174);

  ctx.fillStyle = 'rgba(255,255,255,0.48)';
  ctx.font = '500 22px Figtree, system-ui, sans-serif';
  ctx.fillText('Komponen internal', 58, 650);
  ctx.fillText('hanya sebagai visual', 58, 682);

  // Minimal geometric battery charge icon
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(58, 260, 120, 62);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(182, 278, 12, 26);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createPcbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c4f3b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Fine copper trace network
  ctx.strokeStyle = 'rgba(145, 212, 178, 0.36)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 24; i++) {
    const y = 24 + i * 20;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(140 + ((i * 37) % 180), y);
    ctx.lineTo(165 + ((i * 37) % 180), y + (i % 2 === 0 ? 12 : -12));
    ctx.lineTo(512, y + (i % 2 === 0 ? 12 : -12));
    ctx.stroke();
  }

  // Gold vias and SMD pad rows
  ctx.fillStyle = '#d4af64';
  for (let x = 28; x < 490; x += 36) {
    for (let y = 36; y < 480; y += 44) {
      if ((x + y) % 3 === 0) {
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(x - 3, y - 6, 6, 12);
      }
    }
  }

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText('PCB · ILUSTRASI', 24, 480);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds an illustrative internal assembly (battery, logic board PCB, EMI shields,
 * SoC package, Taptic Engine, and wireless charging coil ring) sized proportionally
 * to the loaded GLB model's real bounding box.
 */
export function buildIllustrativeInternals(size: THREE.Vector3, center: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Illustrative_Internals';

  const w = size.x * 0.84;
  const h = size.y * 0.86;
  const thick = Math.max(size.z * 0.24, 0.0022);

  // 1. L-shaped / rectangular dark battery cell with label texture
  const batW = w * 0.64;
  const batH = h * 0.56;
  const batMat = new THREE.MeshStandardMaterial({
    color: 0x222730,
    metalness: 0.48,
    roughness: 0.42,
  });
  const battery = new THREE.Mesh(createRoundedBoxGeometry(batW, batH, thick, w * 0.04), batMat);
  battery.position.set(center.x - w * 0.14, center.y - h * 0.06, center.z);
  group.add(battery);

  // Front crisp label plate on battery
  const batLabelTex = createBatteryLabelTexture();
  const batLabelMat = new THREE.MeshStandardMaterial({
    map: batLabelTex,
    roughness: 0.45,
    metalness: 0.25,
  });
  const batLabel = new THREE.Mesh(new THREE.PlaneGeometry(batW * 0.86, batH * 0.88), batLabelMat);
  batLabel.position.set(center.x - w * 0.14, center.y - h * 0.06, center.z + thick * 0.68);
  group.add(batLabel);

  // 2. Green logic board PCB (upper area + right rail strip)
  const pcbTex = createPcbTexture();
  const pcbMat = new THREE.MeshStandardMaterial({
    map: pcbTex,
    color: 0x16805c,
    metalness: 0.28,
    roughness: 0.46,
  });
  const pcbTop = new THREE.Mesh(
    createRoundedBoxGeometry(w * 0.9, h * 0.23, thick * 0.52, w * 0.03),
    pcbMat
  );
  pcbTop.position.set(center.x, center.y + h * 0.34, center.z);
  group.add(pcbTop);

  const pcbSide = new THREE.Mesh(
    createRoundedBoxGeometry(w * 0.21, h * 0.56, thick * 0.48, w * 0.02),
    pcbMat
  );
  pcbSide.position.set(center.x + w * 0.33, center.y - h * 0.06, center.z);
  group.add(pcbSide);

  // 3. Brushed EMI shield cans & SoC silicon package on logic board
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0xcbd1d8,
    metalness: 0.9,
    roughness: 0.28,
  });
  const chipDarkMat = new THREE.MeshStandardMaterial({
    color: 0x181c22,
    metalness: 0.4,
    roughness: 0.35,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd3a858,
    metalness: 0.92,
    roughness: 0.25,
  });

  const shieldMain = new THREE.Mesh(new THREE.BoxGeometry(w * 0.28, h * 0.12, thick * 0.38), shieldMat);
  shieldMain.position.set(center.x - w * 0.14, center.y + h * 0.34, center.z + thick * 0.4);
  group.add(shieldMain);

  const soc = new THREE.Mesh(new THREE.BoxGeometry(w * 0.2, h * 0.095, thick * 0.42), chipDarkMat);
  soc.position.set(center.x + w * 0.22, center.y + h * 0.34, center.z + thick * 0.42);
  group.add(soc);

  const connectorStrip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.06, h * 0.16, thick * 0.32), goldMat);
  connectorStrip.position.set(center.x + w * 0.33, center.y + h * 0.02, center.z + thick * 0.36);
  group.add(connectorStrip);

  // Side EMI shields along vertical PCB rail
  for (let i = 0; i < 3; i++) {
    const sm = new THREE.Mesh(new THREE.BoxGeometry(w * 0.14, h * 0.09, thick * 0.3), shieldMat);
    sm.position.set(center.x + w * 0.33, center.y - h * (0.1 + i * 0.11), center.z + thick * 0.35);
    group.add(sm);
  }

  // 4. Taptic Engine & lower speaker module block
  const taptic = new THREE.Mesh(
    createRoundedBoxGeometry(w * 0.48, h * 0.11, thick * 0.85, w * 0.025),
    new THREE.MeshStandardMaterial({ color: 0x3b414c, metalness: 0.72, roughness: 0.34 })
  );
  taptic.position.set(center.x - w * 0.18, center.y - h * 0.4, center.z);
  group.add(taptic);

  const speaker = new THREE.Mesh(
    createRoundedBoxGeometry(w * 0.32, h * 0.11, thick * 0.85, w * 0.025),
    new THREE.MeshStandardMaterial({ color: 0x262a31, metalness: 0.35, roughness: 0.55 })
  );
  speaker.position.set(center.x + w * 0.28, center.y - h * 0.4, center.z);
  group.add(speaker);

  // 5. Rear copper magnetic charging coil ring (visible on -Z back face during explode!)
  const coilMat = new THREE.MeshStandardMaterial({
    color: 0xc27a48,
    metalness: 0.88,
    roughness: 0.28,
  });
  const coilRing = new THREE.Mesh(new THREE.TorusGeometry(w * 0.31, w * 0.024, 12, 48), coilMat);
  coilRing.position.set(center.x, center.y - h * 0.04, center.z - thick * 0.72);
  group.add(coilRing);

  const coilAlignBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.036, h * 0.12, thick * 0.12), coilMat);
  coilAlignBar.position.set(center.x, center.y - h * 0.27, center.z - thick * 0.72);
  group.add(coilAlignBar);

  group.visible = false;
  return group;
}
