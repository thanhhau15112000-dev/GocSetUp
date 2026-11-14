import { cp, copyFile, mkdir } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputRoot = resolve(projectRoot, '.cloudflare-assets');
function outputPath(path) {
  const destination = resolve(outputRoot, path);
  const destinationRelative = relative(outputRoot, destination);
  if (destinationRelative === '..' || destinationRelative.startsWith('..' + (process.platform === 'win32' ? '\\' : '/')) || isAbsolute(destinationRelative)) {
    throw new Error('Worker asset path escaped its output directory.');
  }
  return destination;
}

await cp(resolve(projectRoot, 'public'), outputRoot, { recursive: true, force: true });
await cp(resolve(projectRoot, 'src', 'client'), outputPath('src/client'), { recursive: true, force: true });
await cp(resolve(projectRoot, 'src', 'demo-setup'), outputPath('src/demo-setup'), { recursive: true, force: true });

const vendorFiles = [
  ['node_modules/chart.js/dist/chart.umd.min.js', 'vendor/chart/chart.umd.min.js'],
  ['node_modules/three/build/three.module.js', 'vendor/three/build/three.module.js'],
  ['node_modules/three/build/three.core.js', 'vendor/three/build/three.core.js'],
  ['node_modules/three/examples/jsm/controls/OrbitControls.js', 'vendor/three/examples/jsm/controls/OrbitControls.js'],
  ['node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js', 'vendor/three/examples/jsm/geometries/RoundedBoxGeometry.js'],
];

for (const [source, destination] of vendorFiles) {
  const target = outputPath(destination);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(resolve(projectRoot, source), target);
}
