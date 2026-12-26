"""Bakes data/earth/clouds-*.webp from two satellites' pictures of one day (assets/earth/SOURCES.md)."""
from pathlib import Path
import json, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
ROOT = Path(__file__).resolve().parents[1]; E = ROOT.parents[1] / 'assets/earth'; OUT = ROOT / 'data/earth'; W, H = 4096, 2048
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def fit(a, w, h): return np.asarray(Image.fromarray(a.astype('f4')).resize((w, h), Image.BICUBIC))
def save(a, name, q): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(OUT / name, quality=q, method=5)
src = (ROOT / 'tools/land.js').read_text('utf8'); m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
for poly in json.loads(src[src.index('['):src.rindex(']') + 1]):
    for i, ring in enumerate(poly): d.polygon([((x + 180) / 360 * W, (90 - y) / 180 * H) for x, y in ring], fill=0 if i else 255)
mask = gaussian_filter(np.asarray(m).astype('f4') / 255, .7)
raw = (E / 'etopo.dods').read_bytes(); i = raw.index(b'Data:\n') + 14
z = fit(np.frombuffer(raw, '>f4', 1800 * 3600, i).reshape(1800, 3600)[::-1], W, H)
dark = lambda f, w: np.asarray(Image.open(E / 'rebuilt-earth' / f).convert('RGB').resize((w, H), Image.BOX)).min(-1).astype('f4') / 255
ground = np.concatenate([dark(f'bluemarble-{s}.jpg', W // 2) for s in ('west', 'east')], 1)
# the darker of the two drops the sun glint; the ground's own brightness is taken off
c = np.minimum(dark('viirs-snpp-2024-09-22.jpg', W), dark('viirs-noaa20-2024-09-22.jpg', W))
la = np.linspace(90, -90, H)[:, None]
c = sm(.2, .95, c - gaussian_filter(ground, 1.5) * mask * .75) * sm(80, 70, la)
ice = np.maximum(mask, sm(8, 25, z)) * sm(-60, -64, la); c = (c * (1 - ice)).astype('f4')      # bare ice sheet; the sea ice around it stays
# the satellite day starts and ends at the date line: blend across it
k = 60; t = np.linspace(0, 1, k)[None]; t = .5 + .5 * t * t * (3 - 2 * t); L, R = c[:, :k].copy(), c[:, -k:][:, ::-1].copy()
c[:, :k] = L * t + R * (1 - t); c[:, -k:] = (R * t + L * (1 - t))[:, ::-1]
save(c, 'clouds-4096.webp', 78); save(fit(c, 2048, 1024), 'clouds-2048.webp', 76)
