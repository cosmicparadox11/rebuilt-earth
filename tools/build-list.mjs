// Writes PLACES.md: every place with its maker, from data/places.js. Run: node tools/build-list.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import places, { checked } from '../data/places.js';
const SITE = 'https://rebuilt-earth.pages.dev/', root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const esc = t => String(t).replace(/[|[\]<>]/g, c => '\\' + c), link = (t, u) => /^https?:/.test(u || '') ? `[${esc(t)}](${u.replace(/\(/g, '%28').replace(/\)/g, '%29')})` : esc(t);
const by = {}; for (const p of places) (by[p.country || p.place] ||= []).push(p);
const names = Object.keys(by).sort((a, b) => a.localeCompare(b, 'en')), slug = t => t.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').replace(/ /g, '-');
let o = `# All ${places.length} places and their makers\n\nEach place belongs to its maker. Choose a name to see it on the globe, or a maker to visit their page. Links checked ${checked}.\n\n${names.map(n => `[${n}](#${slug(n)})`).join(' · ')}\n`;
for (const n of names) o += `\n## ${n}\n\n| Place | Where | Made by | Shared on |\n|---|---|---|---|\n` + by[n].sort((a, b) => a.title.localeCompare(b.title, 'en')).map(p => `| ${link(p.title, SITE + '#' + p.id)} | ${esc(p.place)} | ${link(p.by, p.byUrl)} | ${p.via ? link(p.via, p.source) : 'Rebuilt Earth'} |`).join('\n') + '\n';
fs.writeFileSync(path.join(root, 'PLACES.md'), o); console.log(places.length, 'places,', names.length, 'headings,', new Set(places.map(p => p.by)).size, 'makers');
