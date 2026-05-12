import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

const common = {
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  sourcemap: false,
  logLevel: 'info',
};

await esbuild.build({
  ...common,
  entryPoints: [path.join(root, 'src/background/service-worker.ts')],
  outfile: path.join(root, 'dist/service-worker.js'),
});

await esbuild.build({
  ...common,
  entryPoints: [path.join(root, 'src/content/content.ts')],
  outfile: path.join(root, 'dist/content.js'),
});

console.log('esbuild: service-worker.js + content.js written');
