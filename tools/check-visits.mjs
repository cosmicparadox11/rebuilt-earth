// Opens every embeddable place inside the real page and reports the ones that do not appear.
// node tools/check-visits.mjs <part> <parts> [screenshot dir]   (needs serve.mjs running, and puppeteer-core from ../blackhole)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import places from '../data/places.js';
const pp = createRequire(new URL('../../blackhole/package.json', import.meta.url))('puppeteer-core');
const [, , part = 0, parts = 1, dir] = process.argv, mine = places.filter(p => p.embed).filter((_, i) => i % parts == part);
const b = await pp.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 20000, args: ['--use-angle=d3d11', '--mute-audio'] });
let ok = 0;
for (const p of mine) {
  const g = await b.newPage(); await g.setViewport({ width: 900, height: 560 });
  try {
    await g.goto(`http://localhost:5178/#${p.id}/inside`, { waitUntil: 'domcontentloaded' });
    let r; for (let i = 0; i < 8; i++) {
      await new Promise(s => setTimeout(s, 700)); const f = g.frames().find(f => f.parentFrame() === g.mainFrame());
      r = f && await Promise.race([f.evaluate(() => ({ u: location.href, n: document.querySelectorAll('canvas').length, t: (document.body?.innerText || '').trim().slice(0, 80) })).catch(e => ({ e: e.message.slice(0, 60) })), new Promise(s => setTimeout(() => s({ busy: 1, u: f.url() }), 2500))]);
      if (r && (r.n || r.busy || r.t)) break;
    }
    if (dir) await g.screenshot({ path: `${dir}/${p.id}.jpg`, type: 'jpeg', quality: 60 }).catch(() => {});
    if (!r || r.u?.startsWith('chrome-error') || !(r.n || r.t || r.busy)) console.log('BLANK', p.id, JSON.stringify(r)); else { ok++; if (/404|not found|denied|refused/i.test(r.t || '')) console.log('LOOK', p.id, r.t); }
  } catch (e) { console.log('ERROR', p.id, e.message.slice(0, 80)); }
  await g.close().catch(() => {});
}
console.log(`part ${part}: ${ok}/${mine.length} appeared`); await b.close();
