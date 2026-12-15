/**
 * Bundle the production build into one self-contained HTML document (all JS
 * and CSS inlined) for sharing as a single file / hosted preview.
 * Output: build/battles.html
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'dist';
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const assets = readdirSync(join(dist, 'assets'));
const js = assets.filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(dist, 'assets', f), 'utf8')).join('\n');
const css = assets.filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(dist, 'assets', f), 'utf8')).join('\n');

const out = html
  .replace(/<script[^>]*type="module"[^>]*src=[^>]*><\/script>/gi, '')
  .replace(/<link[^>]+rel="modulepreload"[^>]*>/gi, '')
  .replace(/<link[^>]+href="[^"]*assets\/[^"]+\.css"[^>]*>/gi, '')
  // function replacers: the bundle contains `$'`, `$&` etc., which a replacement string would expand
  .replace('</head>', () => `<style>\n${css}\n</style>\n</head>`)
  .replace('</body>', () => `<script type="module">\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>\n</body>`);

if (!out.startsWith('<!DOCTYPE html>')) throw new Error('output must start with <!DOCTYPE html>');
mkdirSync('build', { recursive: true });
writeFileSync('build/battles.html', out);
const mb = (Buffer.byteLength(out) / 1024 / 1024).toFixed(2);
console.log(`build/battles.html  ${mb} MB`);
if (Buffer.byteLength(out) > 16 * 1024 * 1024) console.log('WARNING: over 16 MB');
