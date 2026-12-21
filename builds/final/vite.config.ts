import { createHash } from 'node:crypto';
import { copyFileSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vite';

const root = import.meta.dirname;

/** The number on the home screen: when this copy was built, e.g. 2026.12.21-1734. */
const now = new Date(), two = (n: number) => String(n).padStart(2, '0');
const stamp = `${now.getFullYear()}.${two(now.getMonth() + 1)}.${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`;

/** Fold the script and styles into index.html so it opens straight from a folder, then place it next to the README. */
function onePage(): Plugin {
  return {
    name: 'one-page',
    apply: 'build',
    writeBundle(options) {
      const dir = options.dir!;
      let html = readFileSync(join(dir, 'index.html'), 'utf8');
      const read = (href: string) => readFileSync(join(dir, href), 'utf8');
      html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, href) => `<style>${read(href)}</style>`);
      html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, src) => `<script type="module">${read(src).replace(/<\/script/g, '<\\/script')}</script>`);
      if (/(src|href)="[^"]*assets\//.test(html)) throw new Error('something was not folded into index.html');
      writeFileSync(join(dir, 'index.html'), html);
      rmSync(join(dir, 'assets'), { recursive: true, force: true });
      const version = createHash('sha256').update(html).digest('hex').slice(0, 12);
      writeFileSync(join(dir, 'sw.js'), readFileSync(join(dir, 'sw.js'), 'utf8').replace('__VERSION__', version));
      for (const f of readdirSync(dir)) copyFileSync(join(dir, f), resolve(root, f));
    },
  };
}

export default defineConfig({
  root: resolve(root, 'src'),
  base: './',
  define: { __BUILD__: JSON.stringify(stamp) },
  plugins: [preact(), onePage()],
  build: { outDir: resolve(root, '.build'), emptyOutDir: true, target: 'safari15', cssTarget: 'safari15', assetsInlineLimit: 4_000_000, modulePreload: false },
});
