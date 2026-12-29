import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, relative } from 'node:path';

function buildOfflineWorker() {
  return {
    name: 'seriestracker-offline',
    apply: 'build' as const,
    closeBundle() {
      const dir = resolve('dist');
      function list(folder: string): string[] {
        return readdirSync(folder, { withFileTypes: true }).flatMap(e =>
          e.isDirectory() ? list(resolve(folder, e.name)) : [resolve(folder, e.name)]);
      }
      const assets = list(dir).filter(f => !/[/\\](sw\.js|_headers|_routes\.json)$/.test(f)).sort();
      const hash = createHash('sha256');
      // Include worker source to change the cache key when worker logic changes.
      const template = readFileSync(resolve('worker-template.js'), 'utf8');
      hash.update(template);
      for (const f of assets) { hash.update(relative(dir, f)); hash.update(readFileSync(f)); }
      const rev = hash.digest('hex').slice(0, 24);
      const names = assets.map(f => './' + relative(dir, f).replaceAll('\\', '/'));
      if (!names.includes('./index.html') || !names.includes('./manifest.webmanifest') || !names.some(n => n.endsWith('.js'))) throw new Error('Incomplete PWA build');
      const worker = template.replace('__REVISION__', rev).replace('__PRECACHE_ASSETS__', JSON.stringify(names));
      writeFileSync(resolve(dir, 'sw.js'), worker);
    }
  };
}
export default defineConfig({
  base: './',
  plugins: [react(), buildOfflineWorker()],
  build: { outDir: 'dist', emptyOutDir: true, sourcemap: false },
});
