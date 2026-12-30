/**
 * Compresses GLB models with @gltf-transform (dedup, prune, weld, reorder, Draco).
 * Usage:
 *   node scripts/compress-models.mjs [inputDir] [outputDir]
 * Defaults:
 *   inputDir  = scripts/.raw-models (if exists) else public/models
 *   outputDir = public/models
 */

import fs from 'node:fs';
import path from 'node:path';
import draco3d from 'draco3dgltf';
import { MeshoptEncoder } from 'meshoptimizer';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, draco, prune, reorder, weld } from '@gltf-transform/functions';

await MeshoptEncoder.ready;

const defaultIn = fs.existsSync('scripts/.raw-models') ? 'scripts/.raw-models' : 'public/models';
const inputDir = path.resolve(process.argv[2] || defaultIn);
const outputDir = path.resolve(process.argv[3] || 'public/models');

fs.mkdirSync(outputDir, { recursive: true });

const files = fs
  .readdirSync(inputDir)
  .filter((f) => f.toLowerCase().endsWith('.glb'))
  .sort();

if (!files.length) {
  console.error(`No .glb files found in ${inputDir}`);
  process.exit(1);
}

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
  });

let totalBefore = 0;
let totalAfter = 0;

for (const file of files) {
  const inPath = path.join(inputDir, file);
  const outPath = path.join(outputDir, file);
  const before = fs.statSync(inPath).size;
  totalBefore += before;

  const doc = await io.read(inPath);
  await doc.transform(
    dedup(),
    prune({ keepAttributes: true }),
    weld({ tolerance: 0.0001 }),
    reorder({ encoder: MeshoptEncoder }),
    draco({
      method: 'edgebreaker',
      encodeSpeed: 5,
      decodeSpeed: 5,
      quantizePosition: 14,
      quantizeNormal: 10,
      quantizeTexcoord: 12,
    })
  );

  await io.write(outPath, doc);
  const after = fs.statSync(outPath).size;
  totalAfter += after;
  const pct = (((before - after) / before) * 100).toFixed(1);
  console.log(
    `Compressed ${file}: ${(before / 1024).toFixed(1)} KB -> ${(after / 1024).toFixed(1)} KB (${pct}% smaller)`
  );
}

const totalPct = (((totalBefore - totalAfter) / totalBefore) * 100).toFixed(1);
console.log(
  `Total: ${(totalBefore / 1024).toFixed(1)} KB -> ${(totalAfter / 1024).toFixed(1)} KB (${totalPct}% saved)`
);
