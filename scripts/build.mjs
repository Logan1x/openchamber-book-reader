import { build } from 'esbuild';

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'panel/main.js',
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  legalComments: 'none',
  loader: { '.woff2': 'dataurl' },
  logLevel: 'warning',
});

await build({
  entryPoints: ['service/main.ts'],
  outfile: 'service/main.cjs',
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node20',
  minify: false,
  logLevel: 'warning',
});

console.log('built panel/main.js and service/main.cjs');
