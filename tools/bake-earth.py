"""Bakes data/earth/* for the globe from assets/earth (see SOURCES.md there): land colour, sea floor and relief.
Works one hemisphere at a time to stay under about 1.5 GB of memory. Clouds: bake-clouds.py."""
from pathlib import Path
import json, numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parents[1]; E = ROOT.parents[1] / 'assets/earth'; OUT = ROOT / 'data/earth'; OUT.mkdir(exist_ok=True)
W, H, PAD = 8192, 4096, 8
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def fit(a, w, h): return np.asarray(Image.fromarray(a.astype('f4')).resize((w, h), Image.BICUBIC))
def save(a, name, **k): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(OUT / name, **k)
raw = (E / 'etopo.dods').read_bytes(); i = raw.index(b'Data:\n') + 14
z = np.frombuffer(raw, '>f4', 1800 * 3600, i).reshape(1800, 3600)[::-1].astype('f4')      # row 0 = north
# coast drawn from outlines, so it stays sharp close up
src = (ROOT / 'tools/land.js').read_text('utf8'); m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
for poly in json.loads(src[src.index('['):src.rindex(']') + 1]):
    for i, ring in enumerate(poly): d.polygon([((x + 180) / 360 * W, (90 - y) / 180 * H) for x, y in ring], fill=0 if i else 255)
mask = gaussian_filter(np.asarray(m).astype('f4') / 255, .7); big = fit(z, W, H); lat = np.radians(np.linspace(90, -90, H))[:, None].astype('f4')
# sea: pale shelves, deep blue basins, ridges and trenches picked out by a hill shade
stops = [0, 60, 200, 1500, 3500, 5000, 7000]; cols = np.array([[62, 146, 170], [38, 116, 156], [24, 88, 142], [17, 66, 128], [11, 44, 100], [7, 30, 78], [4, 18, 54]]) / 255
im = Image.new('RGB', (W, H)); half = W // 2
for n, side in enumerate(('west', 'east')):
    span = np.arange(n * half - PAD, (n + 1) * half + PAD) % W; b = big[:, span]
    gy, gx = np.gradient(gaussian_filter(b, 1.2)); relief = np.clip(1 + (gx / np.maximum(np.cos(lat), .15) + gy) * .0011, .55, 1.6)[:, PAD:-PAD]; b = b[:, PAD:-PAD]; a = mask[:, n * half:(n + 1) * half]
    rgb = np.asarray(Image.open(E / f'rebuilt-earth/bluemarble-{side}.jpg').convert('RGB')).astype('f4') / 255
    g = rgb.mean(-1); lake = None; res = np.empty((H, half, 3), 'u1'); shelf = sm(8, 25, b) * (lat < np.radians(-62)) * (1 - a)     # shelf: floating ice
    col = [np.clip(g + (rgb[..., c] - g) * 1.12, 0, 1) ** .84 for c in range(3)]; del rgb
    lake = sm(.13, .05, np.maximum(np.maximum(col[0], col[1]), col[2])); dep = np.clip(-b, 0, 7000)
    for c in range(3):
        sea = np.interp(dep, stops, cols[:, c]).astype('f4') * relief; sea = sea * (1 - shelf) + (.93, .95, .97)[c] * shelf
        land = col[c] * (1 - lake) + (.055, .19, .34)[c] * lake
        res[..., c] = np.clip(sea * (1 - a) + land * a, 0, 1) * 255 + .5
    im.paste(Image.fromarray(res), (n * half, 0))
for w, q in ((8192, 80), (4096, 80), (2048, 72)): im.resize((w, w // 2), Image.LANCZOS).save(OUT / f'ground-{w}.webp', quality=q, method=4)
# slope east / slope north / water, for lighting in the shader
w, h = 4096, 2048; hz = gaussian_filter(np.maximum(fit(z, w, h), 0), .5); la = np.radians(np.linspace(90, -90, h))[:, None]
gy, gx = np.gradient(hz); px = 40030e3 / w; sx = gx / (px * np.maximum(np.cos(la), .1)); sy = -gy / px
enc = lambda s: .5 + .5 * np.sign(s) * np.minimum(np.abs(s) / .12, 1) ** .5                 # fine steps where the slope is gentle
save(np.stack([enc(sx), enc(sy), 1 - fit(mask, w, h)], -1), 'relief.jpg', quality=88, subsampling=0)
save((np.clip(fit(gaussian_filter(z, 1), 2048, 1024), 0, 6500) / 6500) ** .5, 'height.png', optimize=True)
for f in sorted(OUT.iterdir()): print(f.name, round(f.stat().st_size / 1e6, 2), 'MB')
