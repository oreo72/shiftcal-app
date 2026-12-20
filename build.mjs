import { build } from 'esbuild';
import { mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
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
console.log('built www/ v' + pkg.version);
