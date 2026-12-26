"""Makes places/kailasa/kailasa.bin for the web viewer from assets/kailasa/kailasa_complete.blend, which is only read, never saved.
blender -b assets/kailasa/kailasa_complete.blend --python-exit-code 1 -P threejs/recreations-map/tools/export-kailasa.py
Meshes are slimmed, get the stone colour and ambient shading of the Blender materials per vertex, and keep the full model's normals."""
import bpy, json, gzip, time, sys, re
import numpy as np
from pathlib import Path
from mathutils.kdtree import KDTree
from mathutils import Vector
OUT = Path(__file__).resolve().parents[1] / 'places/kailasa'; T0 = time.time()
log = lambda *a: print('>>', round(time.time() - T0), *a, flush=True)
sc = bpy.data.scenes['8 hero']; bpy.context.window.scene = sc
# triangles to keep
KEEP = {'Hall': 330e3, 'Tower': 330e3, 'Gopuram': 190e3, 'Shrines': 130e3, 'Nandi pavilion': 110e3, 'Victory pillars': 60e3, 'Story ledges': 50e3, 'Hill': 90e3,
        'Cliff N': 80e3, 'Cliff S': 80e3, 'Cliff E': 36e3, 'Gallery N': 70e3, 'Gallery S': 70e3, 'Gallery E': 26e3, 'Court floor': 40e3, 'Court steps': 24e3, 'Roof lotus': 16e3, 'Nandi floor': 12e3, 'Plain': 60e3}
SRC = [(r'fig|ravana', 1500), (r'nandi', 9000), (r'elephant', 5000), (r'lion', 1800), (r'niche|shala|kuta', 700), (r'pillar', 900), (r'pilaster', 260), (r'kudu', 260), (r'merlon', 80), (r'rock', 400)]
PLANT = re.compile(r'^(tree|bush|dry tree)'); GRASS = re.compile(r'^(turf|tuft)')
for o in sc.objects:
    if GRASS.match(o.name.replace('Site ', '')) or PLANT.match(o.name.replace('Site ', '')): o['plant'] = 1
dg = bpy.context.evaluated_depsgraph_get()
inst, meshes, r = {}, {}, np.random.default_rng(4)
for i in dg.object_instances:
    if not i.is_instance: continue
    n = i.object.name; m = np.array(i.matrix_world, dtype=np.float32)[:3]
    d = np.hypot(m[0, 3], m[1, 3] - 30)
    if PLANT.match(n) and d > 480: continue
    if GRASS.match(n) and (d > 110 or r.random() > (.16 if n.startswith('turf') else .55)): continue
    inst.setdefault(i.object.original.data.name, []).append(m); meshes[i.object.original.data.name] = n
log('instances', {meshes[k]: len(v) for k, v in inst.items()})
log('faces', {meshes[k]: len(bpy.data.meshes[k].polygons) for k in inst})

def co(me):
    a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def tris(me):
    me.calc_loop_triangles(); a = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', a); return a.reshape(-1, 3)
def vnorm(v, t):
    n = np.zeros_like(v, np.float64); f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for k in range(3):
        for a in range(3): n[:, a] += np.bincount(t[:, k], f[:, a], len(v))
    return (n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)).astype(np.float32)
def slim(me, target, name):
    n = tris(me); full = len(n)
    new = me.copy(); o = bpy.data.objects.new('web ' + name, new); sc.collection.objects.link(o)
    if full > target:
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / full; m.use_collapse_triangulate = True
        g = bpy.context.evaluated_depsgraph_get(); new = bpy.data.meshes.new_from_object(o.evaluated_get(g)); o.modifiers.clear(); o.data = new
    v0 = co(me); n0 = vnorm(v0, n); v = co(new)
    if full > target:
        step = max(1, len(v0) // 700000); kd = KDTree(len(range(0, len(v0), step)))
        for j, k in enumerate(range(0, len(v0), step)): kd.insert(v0[k], k)
        kd.balance(); idx = np.fromiter((kd.find(p)[1] for p in v), np.int64, len(v)); nn = n0[idx]
        own = vnorm(v, tris(new)); bad = (nn * own).sum(1) < .3; nn[bad] = own[bad]
    else: nn = n0
    return o, nn

static, S = [o for o in sc.objects if o.type == 'MESH' and not o.modifiers and not o.hide_render and len(o.data.polygons)], []
cache = Path(sys.argv[sys.argv.index('--cache') + 1]) if '--cache' in sys.argv else None
old = np.load(cache, allow_pickle=True)['S'] if cache and cache.exists() else None
for k, o in enumerate(static):
    if old is None:
        w, nn = slim(o.data, KEEP.get(o.name, 8000), o.name); mw = np.array(o.matrix_world, np.float32)
        S.append((o.name, o.data.materials[0].name, co(w.data) @ mw[:3, :3].T + mw[:3, 3], tris(w.data), nn @ np.linalg.inv(mw[:3, :3]))); bpy.data.objects.remove(w); log('slim', o.name, len(S[-1][3]))
    o.hide_render = o.hide_viewport = True
if old is not None: S = [tuple(x) for x in old]
elif cache:
    keep = np.empty(len(S), object)
    for k, x in enumerate(S): keep[k] = x
    np.savez(cache, S=keep)
for o in sc.objects:
    if o.get('plant') or (o.type == 'MESH' and 'Volume' in o.name): o.hide_render = o.hide_viewport = True
# one joined mesh, so Cycles prepares the scene only once for colour and once for shading
mats = sorted({x[1] for x in S}); sizes = np.cumsum([0] + [len(x[2]) for x in S]); V_ = np.concatenate([x[2] for x in S]); T_ = np.concatenate([x[3] + sizes[k] for k, x in enumerate(S)]); N_ = np.concatenate([x[4] for x in S])
me = bpy.data.meshes.new('bake'); me.vertices.add(len(V_)); me.vertices.foreach_set('co', V_.ravel()); me.loops.add(T_.size); me.loops.foreach_set('vertex_index', T_.ravel().astype(np.int32)); me.polygons.add(len(T_)); me.polygons.foreach_set('loop_start', np.arange(0, T_.size, 3, dtype=np.int32))
for m in mats: me.materials.append(bpy.data.materials[m])
me.polygons.foreach_set('material_index', np.concatenate([np.full(len(x[3]), mats.index(x[1]), np.int32) for x in S])); me.update(); me.normals_split_custom_set_from_vertices(N_.astype(np.float32))
big = bpy.data.objects.new('bake', me); sc.collection.objects.link(big); log('joined', len(T_))
sc.render.engine = 'CYCLES'; c = sc.cycles; c.use_denoising = False
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for d in p.devices: d.use = d.type == 'OPTIX'
c.device = 'GPU'; sc.render.use_motion_blur = False; sc.render.bake.target = 'VERTEX_COLORS'; sc.world.light_settings.distance = 14
for o in bpy.context.selected_objects: o.select_set(False)
big.select_set(True); bpy.context.view_layer.objects.active = big; baked = {}
for kind in ('col', 'ao'):
    me.color_attributes.active_color = me.color_attributes.new(kind, 'FLOAT_COLOR', 'POINT')
    c.samples = 12 if kind == 'col' else 64
    if kind == 'col': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
    else: bpy.ops.object.bake(type='AO')
    a = np.empty(len(V_) * 4, np.float32); me.color_attributes[kind].data.foreach_get('color', a); baked[kind] = a.reshape(-1, 4)[:, :3]; log('baked', kind, baked[kind].mean(0).round(3))

blob, head = [], {'meshes': [], 'sets': []}; size = 0
def put(a, delta=False):
    """byte planes of (delta) values: they squeeze much better"""
    global size
    a = np.asarray(a)
    if delta:
        d = np.diff(a.astype(np.int64), axis=0, prepend=np.zeros((1,) + a.shape[1:], np.int64)).T.ravel(); z = ((d << 1) ^ (d >> 63)).astype(np.uint32)
        b = z.view(np.uint8).reshape(-1, 4).T[:(4 if z.max() > 0xffffff else 3)]; out = b.tobytes(); info = [size, len(z), len(b)]
    else: out = a.tobytes(); out += b'\0' * (-len(out) % 4); info = [size, a.size, 0]
    if delta: out += b'\0' * (-len(out) % 4)
    blob.append(out); size += len(out); return info
def morton(q):
    q = q.astype(np.uint64); r = np.zeros(len(q), np.uint64)
    for b in range(10):
        for a in range(3): r |= ((q[:, a] >> np.uint64(b)) & np.uint64(1)) << np.uint64(3 * b + a)
    return r
def octa(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); x, y = n[:, 0].copy(), n[:, 1].copy(); f = n[:, 2] < 0
    x[f], y[f] = (1 - np.abs(n[f, 1])) * np.where(n[f, 0] >= 0, 1, -1), (1 - np.abs(n[f, 0])) * np.where(n[f, 1] >= 0, 1, -1)
    return np.round(np.stack([x, y], 1) * 127 + 128).clip(0, 255).astype(np.int32)
def pack(name, v, t, n, col, ao):
    lo, hi = v.min(0), v.max(0); s = np.maximum(hi - lo, 1e-6); q = np.round((v - lo) / s * 65535).astype(np.int64)
    t = t[np.argsort(morton((q[t].mean(1) / 64).astype(np.int64)))]
    u, first = np.unique(t.ravel(), return_index=True); order = u[np.argsort(first)]; new = np.zeros(len(v), np.int64); new[order] = np.arange(len(order)); t = new[t]
    v, q, n = v[order], q[order], n[order]; rgb = np.round(np.sqrt(col[order].clip(0, 1)) * 255).astype(np.int32); a = np.round(ao[order].clip(0, 1) * 255).astype(np.int32)[:, None]
    return dict(name=name, lo=lo.tolist(), size=s.tolist(), verts=len(v), tris=len(t), pos=put(q, 1), idx=put(t.ravel()[:, None], 1), oct=put(octa(n), 1), col=put(np.hstack([rgb, a]), 1))
pts, cols, aos, SOLID = [], [], [], []
for k, (name, _, v, t, nn) in enumerate(S):
    col, ao = baked['col'][sizes[k]:sizes[k + 1]], baked['ao'][sizes[k]:sizes[k + 1], 0]; SOLID.append((v, t))
    head['meshes'].append(pack(name, v, t, nn, col, ao)); log('packed', name, 'col', col.mean(0).round(3), 'ao', ao.mean().round(2))
    if name not in ('Plain', 'Hill', 'Court floor') and 'Void' not in name: q = r.random(len(v)) < .3; pts.append(v[q]); cols.append(col[q]); aos.append(ao[q])
pts, cols, aos = map(np.concatenate, (pts, cols, aos)); kd = KDTree(len(pts))
for i, q in enumerate(pts): kd.insert(q, i)
kd.balance()
def leaves(me, share):
    """keep a share of the separate leaves and enlarge them to hold the same cover"""
    v, t = co(me), tris(me); mi = np.empty(len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('material_index', mi)
    leafy = np.array(['Leaves' in m.name or 'Grass' in m.name or 'Lawn' in m.name for m in me.materials])[mi]
    par = np.arange(len(v))
    for _ in range(40):
        m = par[t].min(1); o = par.copy()
        for k in range(3): np.minimum.at(par, t[:, k], m)
        if (o == par).all(): break
    ids = np.unique(par[t[leafy][:, 0]]); keep = np.zeros(len(v), bool); keep[ids[r.random(len(ids)) < share]] = True
    c = np.zeros_like(v); cnt = np.maximum(np.bincount(par, minlength=len(v)), 1)
    for a in range(3): c[:, a] = np.bincount(par, v[:, a], len(v)) / cnt
    lv = c[par] + (v - c[par]) * share ** -.5; isl = np.zeros(len(v), bool); isl[t[leafy].ravel()] = True
    v = np.where(isl[:, None], lv, v); t2 = t[leafy & keep[par[t[:, 0]]]]; return v, t2, t[~leafy]
for key, ms in inst.items():
    n = meshes[key]; me = bpy.data.meshes[key]; M = np.array(ms, np.float32)
    if PLANT.match(n) or GRASS.match(n):
        full = len(tris(me)); share = min(1, (1400 if n.startswith('tree') else 700 if PLANT.match(n) else 72) / full)
        v, tl, tb = leaves(me, share)
        for part, t in (('leaf', tl), ('bark', tb)):
            if not len(t): continue
            if part == 'bark' and len(t) > 900:
                bm = bpy.data.meshes.new('b'); bm.from_pydata(co(me).tolist(), [], t.tolist()); w, nn = slim(bm, 900, 'bark'); vv, tt = co(w.data), tris(w.data)
            else: vv, tt = v, t; nn = vnorm(vv, tt)
            one = np.ones((len(vv), 3), np.float32); head['sets'].append(dict(kind=part, count=len(M), m=put(M), **pack(n, vv, tt, nn, one, one[:, 0])))
        log('plant', n, full, '->', len(tl), len(tb), 'x', len(M)); continue
    w, nn = slim(me, next(k for rx, k in SRC if re.search(rx, n)), n); v = co(w.data); one = np.ones((len(v), 3), np.float32); mid = (v.min(0) + v.max(0)) / 2
    tint = np.zeros((len(M), 4), np.float32); wt = tris(w.data)
    for m in M:
        if m[2, 3] < 4: SOLID.append((v @ m[:, :3].T + m[:, 3], wt))
    for i, m in enumerate(M):
        q = [k for _, k, _ in kd.find_n(Vector(m[:, :3] @ mid + m[:, 3]), 48)]; tint[i, :3] = np.median(cols[q], 0); tint[i, 3] = np.percentile(aos[q], 75)
    head['sets'].append(dict(kind='stone', count=len(M), m=put(M), tint=put(np.round(tint.clip(0, 1) ** .5 * 255).astype(np.uint8)), **pack(n, v, tris(w.data), nn, one, one[:, 0]))); log('set', n, len(w.data.polygons), 'x', len(M))
# where a visitor can stand: -1 blocked, else floor height. Tested against the web meshes and stone carvings only.
from mathutils.bvhtree import BVHTree
x0, y0, st, nx, ny = -31, -60, .25, 248, 620; grid = np.full((ny, nx), -1, np.int32); vs, ts, base = [], [], 0
for v, t in SOLID:
    z = v[:, 2]; low = t[(z[t].min(1) < 3) & (np.abs(v[t][:, :, 0]).max(1) < 40) & (v[t][:, :, 1].min(1) > -75) & (v[t][:, :, 1].max(1) < 110)]
    if len(low): vs.append(v); ts.append(low + base); base += len(v)
vs, ts = np.concatenate(vs), np.concatenate(ts); u, inv = np.unique(ts.ravel(), return_inverse=True); bvh = BVHTree.FromPolygons(vs[u].tolist(), inv.reshape(-1, 3).tolist()); log('ground tree', len(ts))
for j in range(ny):
    for i in range(nx):
        hit, nor, _, _ = bvh.ray_cast(Vector((x0 + i * st, y0 + j * st, 1.75)), Vector((0, 0, -1)), 4)
        if not hit or abs(nor.z) < .2 or hit.z > .75: continue
        inside = near = 0  # seeing the back of a surface means standing inside rock
        for d in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (.7, .7, 0), (-.7, .7, 0), (.7, -.7, 0), (-.7, -.7, 0)):
            for up in (.9, 1.6):
                h, n, _, far = bvh.ray_cast(Vector((x0 + i * st, y0 + j * st, hit.z + up)), Vector(d), 40)
                if h: inside += n.dot(Vector(d)) > 0; near += far < .12
        if inside < 6 and not near: grid[j, i] = int((hit.z + 2) * 80)
head['grid'] = dict(x=x0, y=y0, step=st, nx=nx, ny=ny, h=put(grid.astype(np.int16)))
log('grid open', (grid >= 0).mean().round(2))
h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4)
(OUT / 'kailasa.bin').write_bytes(gzip.compress(np.uint32(len(h)).tobytes() + h + b''.join(blob), 9, mtime=0))
log('done', (OUT / 'kailasa.bin').stat().st_size / 1e6, 'MB', 'tris', sum(m['tris'] for m in head['meshes']), '+', sum(m['tris'] * m['count'] for m in head['sets']))
