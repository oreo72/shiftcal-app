import { build } from 'esbuild';
import { mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { transform } from 'lightningcss';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
rmSync('www', { recursive: true, force: true });
mkdirSync('www/fonts', { recursive: true });
await build({
  entryPoints: ['src/app.js'], bundle: true, format: 'esm', minify: true,
  target: ['safari16', 'chrome110'], outfile: 'www/app.js',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
});
// Lower modern CSS (light-dark(), nesting…) so iOS 16 / older Android WebViews render the same colours.
const targets = { safari: 16 << 16, chrome: 110 << 16 };
const html = readFileSync('src/index.html', 'utf8').replace(/<style>([\s\S]*?)<\/style>/, (_, css) => {
  const { code } = transform({ filename: 'app.css', code: Buffer.from(css), minify: true, targets });
  return '<style>' + code.toString() + '</style>';
});
writeFileSync('www/index.html', html);
copyFileSync('node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2', 'www/fonts/cormorant-garamond-latin-600-normal.woff2');
// Web app (PWA) files: icons, manifest, offline service worker.
for (const f of ['icon-180.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest']) copyFileSync('src/pwa/' + f, 'www/' + f);
copyFileSync('docs/privacy.html', 'www/privacy.html');
const files = ['index.html', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  ...readdirSync('www/fonts').map(f => 'fonts/' + f)];
const h = createHash('sha256'); for (const f of files) h.update(readFileSync('www/' + f));
const sw = readFileSync('src/pwa/sw.js', 'utf8')
  .replace('__CACHE__', 'shiftcal-' + pkg.version + '-' + h.digest('hex').slice(0, 10))
  .replace('__FILES__', JSON.stringify(['./', ...files]));
writeFileSync('www/sw.js', sw);
console.log('built www/ v' + pkg.version);
