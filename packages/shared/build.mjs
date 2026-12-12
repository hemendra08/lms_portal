import { build } from 'esbuild';

const sharedConfig = {
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  packages: 'external',
  sourcemap: true,
};

await Promise.all([
  build({
    ...sharedConfig,
    format: 'esm',
    outfile: 'dist/index.mjs',
  }),
  build({
    ...sharedConfig,
    format: 'cjs',
    outfile: 'dist/index.cjs',
  }),
]);
