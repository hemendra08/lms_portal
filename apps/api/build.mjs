import { build } from 'esbuild';

await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  outfile: 'dist/index.mjs',
  sourcemap: true,
  banner: {
    // Allow CommonJS dependencies (e.g. Fastify plugins) to call require() inside ESM output
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  plugins: [
    {
      name: 'externalize-npm-packages',
      setup(pluginBuild) {
        pluginBuild.onResolve({ filter: /.*/ }, (args) => {
          if (args.kind === 'entry-point') return null;
          // Bundle relative imports and internal @learnsphere/* workspace packages
          if (
            args.path.startsWith('.') ||
            args.path.startsWith('/') ||
            /^[a-zA-Z]:/.test(args.path) ||
            args.path.startsWith('@learnsphere/')
          ) {
            return null;
          }
          return { path: args.path, external: true };
        });
      },
    },
  ],
});
