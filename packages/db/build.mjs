import { build } from 'esbuild';

const dbConfig = {
  entryPoints: ['src/index.ts', 'src/schema/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  packages: 'external',
  sourcemap: true,
  outdir: 'dist',
};

await Promise.all([
  build({
    ...dbConfig,
    format: 'esm',
    outExtension: { '.js': '.mjs' },
  }),
  build({
    ...dbConfig,
    format: 'cjs',
    outExtension: { '.js': '.cjs' },
  }),
]);
