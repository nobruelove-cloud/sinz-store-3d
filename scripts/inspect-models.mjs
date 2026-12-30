/**
 * Inspects actual node names, bounding dimensions, materials, and extensions
 * of every .glb file in public/models/ (or a custom directory argument).
 */

import fs from 'node:fs';
import path from 'node:path';
import draco3d from 'draco3dgltf';
import { MeshoptDecoder } from 'meshoptimizer';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';

await MeshoptDecoder.ready;

const targetDir = path.resolve(process.argv[2] || 'public/models');
if (!fs.existsSync(targetDir)) {
  console.error(`Directory not found: ${targetDir}`);
  process.exit(1);
}

const files = fs
  .readdirSync(targetDir)
  .filter((f) => f.toLowerCase().endsWith('.glb'))
  .sort();

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'meshopt.decoder': MeshoptDecoder,
  });

for (const file of files) {
  const fullPath = path.join(targetDir, file);
  const sizeKb = (fs.statSync(fullPath).size / 1024).toFixed(1);
  const doc = await io.read(fullPath);
  const root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];
  const bounds = getBounds(scene);
  const extNames = root.listExtensionsUsed().map((e) => e.extensionName);

  console.log(`\n=== ${file} (${sizeKb} KB) ===`);
  console.log(`Extensions: ${extNames.length ? extNames.join(', ') : 'none'}`);
  console.log(
    `Size (m): W=${(bounds.max[0] - bounds.min[0]).toFixed(4)} H=${(bounds.max[1] - bounds.min[1]).toFixed(4)} D=${(bounds.max[2] - bounds.min[2]).toFixed(4)}`
  );
  console.log(
    `Center (m): X=${((bounds.max[0] + bounds.min[0]) / 2).toFixed(4)} Y=${((bounds.max[1] + bounds.min[1]) / 2).toFixed(4)} Z=${((bounds.max[2] + bounds.min[2]) / 2).toFixed(4)}`
  );
  console.log(`Materials: ${root.listMaterials().length}`);
  console.log('Nodes:');

  const walk = (node, depth = 0) => {
    const pad = '  '.repeat(depth + 1);
    const mesh = node.getMesh();
    const verts = mesh
      ? mesh.listPrimitives().reduce((acc, p) => acc + (p.getAttribute('POSITION')?.getCount() || 0), 0)
      : 0;
    console.log(`${pad}- ${node.getName() || '(unnamed)'}${mesh ? ` [${verts} verts]` : ''}`);
    for (const child of node.listChildren()) walk(child, depth + 1);
  };
  for (const child of scene.listChildren()) walk(child);
}
