// Builds data/places.js: curated list + city list, with every link checked. Run: node tools/build-data.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import curated from './curated.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140 Safari/537.36' };
const places = curated.map(([id, title, place, country, lat, lon, by, byUrl, url, via, source, model, kind, note, top, mode]) =>
  ({ id, title, place, country, lat, lon, by, byUrl, url, via, source, model, kind, note, top: top || 0, mode: mode || 'visit' }));
const MODEL = { dubai: 'tower', sydney: 'opera', 'san-francisco': 'bridge', niseko: 'mountain', paris: 'tower', london: 'tower', kazan: 'castle', granada: 'castle', seville: 'church', seattle: 'tower', toronto: 'tower', auckland: 'tower', taipei: 'tower', 'st-louis': 'arch', copenhagen: 'castle', montreux: 'mountain', 'hong-kong': 'skyline', warsaw: 'tower', tehran: 'arch' };
const NOTE = {
  'new-york': 'The original that began the wave: Manhattan on foot, by car, by bicycle or by helicopter.', singapore: 'Marina Bay with tropical storms, haze and a great many trees.',
  guangzhou: 'Zhujiang New Town and the Canton Tower along the Pearl River.', 'hong-kong': 'Hong Kong Island and Kowloon, drawn from the city’s own building records.', shenzhen: 'The Nanshan and Futian skyline at true scale.',
  copenhagen: 'Built from real building data, with facades taken from aerial photographs.', ede: 'A Dutch town from its old church to the woods at its edge.', geneva: 'The lake and the centre on their real relief, with trams running to the real timetable.',
  helsinki: 'Senate Square, the cathedral and the harbour, wrapped in the city’s own photographs.', valencia: 'The old town, the Túria gardens and the City of Arts and Sciences at true scale.', zurich: 'The inner city and lakefront at true scale, on real terrain.',
  oslo: 'Real terrain from the fjord to Ekeberg, with every mapped tree.', barcelona: 'The Eixample with its cut corners and inner courtyards, plus the old city.', calgary: 'Downtown and the Bow River, with the Peace Bridge across it.',
  'san-francisco': 'Market Street, real hills and sea fog.', toronto: 'Downtown and the waterfront at golden hour.', auckland: 'The central city on its real, laser-measured relief.' };
// Cities that look realistic or close to it. The rest of the list is games, driving challenges, cartoons, pixel art or bare blocks.
const KEEP = new Set(['new-york', 'guangzhou', 'hong-kong', 'shenzhen', 'singapore', 'copenhagen', 'ede', 'geneva', 'helsinki', 'valencia', 'zurich', 'oslo', 'barcelona', 'calgary', 'san-francisco', 'toronto', 'auckland']);
const TOP = new Set(['new-york', 'geneva', 'singapore', 'auckland', 'helsinki', 'toronto']);
for (const c of JSON.parse(fs.readFileSync(path.join(here, 'slop-cities.json'))).places) c.entries.forEach((e, i) => {
  if (!e.links.play || !KEEP.has(i ? `${c.id}-${i + 1}` : c.id)) return;
  e.author ||= 'maker not named'; e.authorUrl ||= e.links.source || e.links.play;
  const own = e.flags.includes('own engine'), hack = e.flags.includes('githack');
  places.push({ id: i ? `${c.id}-${i + 1}` : c.id, title: c.city + (i ? `, by ${e.author.replace('@', '')}` : ''), place: c.city, country: c.country || '', lat: c.lat, lon: c.lon, by: e.author.replace('@', ''), byUrl: e.authorUrl, url: e.links.play,
    via: e.links.tweet ? 'X' : 'GitHub', source: e.links.tweet || e.links.source || e.links.play, model: MODEL[c.id] || 'skyline', kind: 'city',
    note: ((!i && NOTE[c.id]) || (own ? `${c.city} rebuilt for the browser on its maker’s own engine.` : `${c.city} rebuilt for the browser, in the family that grew from mrdoob’s Slop New York.`)) + (hack ? ' Press “Open the page” on the first screen.' : ''),
    top: !i && TOP.has(c.id) ? 1 : 0, mode: 'visit' });
});
// These load on their own page but stall inside ours, so they open in a new tab.
const OWN_TAB = new Set(['ride-sf', 'jerusalem-3d']);
// Places kept on this computer: no web check, only that the file is there.
const dead = [], local = p => !/^https?:/.test(p.url);
await Promise.all(places.map(async p => {
  if (p.mode === 'watch') { p.embed = p.via === 'YouTube'; return; }
  if (local(p)) { p.embed = true; p.status = fs.existsSync(path.join(here, '..', p.url)) ? 200 : 404; if (p.status !== 200) dead.push(`${p.id} missing ${p.url}`); return; }
  for (let t = 0; t < 2; t++) try {
    const r = await fetch(p.url, { headers: UA, signal: AbortSignal.timeout(15000) }); r.body?.cancel();
    const x = r.headers.get('x-frame-options'), fa = (r.headers.get('content-security-policy') || '').match(/frame-ancestors([^;]*)/)?.[1];
    p.embed = !x && !(fa && !/\*(\s|$)/.test(fa.trim())) && p.url.startsWith('https') && !OWN_TAB.has(p.id); p.status = r.status; break;
  } catch (e) { p.status = e.name; }
  if (p.status !== 200 && p.status !== 404 && p.status !== 410) console.log("retry later:", p.id, p.status);
  if (p.status !== 200) dead.push(`${p.id} ${p.status} ${p.url}`);
}));
const good = places.filter(p => p.mode === 'watch' || p.status === 200); good.forEach(p => delete p.status);
if (new Set(good.map(p => p.id)).size !== good.length) throw Error('duplicate id');
fs.writeFileSync(path.join(here, '../data/places.js'), '// Generated by tools/build-data.mjs\nexport const checked = ' + JSON.stringify(new Date().toISOString().slice(0, 10)) + ';\nexport default [\n' + good.map(p => JSON.stringify(p)).join(',\n') + '\n];\n');
console.log(good.length, 'places,', good.filter(p => p.embed).length, 'embeddable\nnot reachable:\n' + dead.join('\n'));
