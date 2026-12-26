// Makes upload/ with only the files the public needs. Run: node tools/pack.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'upload');
const SITE = 'https://rebuilt-earth.pages.dev/', base = new URL(SITE).pathname;
fs.rmSync(out, { recursive: true, force: true });
for (const f of ['index.html', '404.html', 'style.css', 'main.js', 'models.js', 'earth.js', 'favicon.svg', 'share.jpg', 'data', 'fonts', 'places', 'vendor']) fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true });
const edit = (f, fn) => fs.writeFileSync(path.join(out, f), fn(fs.readFileSync(path.join(out, f), 'utf8')));
edit('404.html', t => t.replaceAll('href="/', `href="${base}`)); // where the site sits in its address
edit('index.html', t => t.replace('content="share.jpg"', `content="${SITE}share.jpg"`).replace('<link rel="icon"', `<meta property="og:url" content="${SITE}">\n<meta property="og:type" content="website">\n<meta name="twitter:card" content="summary_large_image">\n<link rel="canonical" href="${SITE}">\n<link rel="icon"`));
// Private words, one per line, that must never be in the public files. Kept on this computer only.
const words = fs.existsSync(path.join(root, '.private-words')) ? fs.readFileSync(path.join(root, '.private-words'), 'utf8').split(/\s+/).filter(Boolean) : [];
const PRIVATE = new RegExp(['C:[\\\\/]+Users', '@gmail\\.com', 'localhost', ...words].join('|'), 'i');
let n = 0, mb = 0, big = 0; const secret = [];
for (const f of fs.readdirSync(out, { recursive: true })) { if (f.startsWith('.git')) continue; const p = path.join(out, f), s = fs.statSync(p); if (!s.isFile()) continue; n++; mb += s.size / 1048576; big = Math.max(big, s.size / 1048576); if (PRIVATE.test(fs.readFileSync(p, 'latin1'))) secret.push(f); }
console.log(`${n} files, ${mb.toFixed(1)} MB, largest ${big.toFixed(1)} MB (limit 25)`); if (big > 25 || secret.length) { console.log('PROBLEM', secret); process.exitCode = 1; }
