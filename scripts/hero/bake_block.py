"""Bake the home-page block (public/hero/block.bin + more.bin + block.json): about 80 m of one Azad Market
street from BhopalMLS, thinned for the browser, with the accessibility pipeline's own outputs for
the same street.

Inputs (under /DATA/pyare/Accessibility; the access file is described in the social-media README):
    data/Bhopal/bhopal_scene_v10_*.h5     the BhopalMLS scenes: xyz, intensity, fine class, instance id
    _work/clouds/bhopal/core_access.npz   stations (width, clearance, W/H/A class), transects, evidence points

The street is covered by two survey paths. Only the first one's stations are used (--max-station),
so every number in block.json comes from one pass.

block.bin, little endian, N records back to back as separate arrays:
    uint16 xyz[3N]   position, (xyz / 65535) * size + min  (metres; x along the street, z up)
    uint16 rgb[N]    camera colour, 5-6-5 bits; 0 = the point has none
    uint8  inten[N]  lidar intensity
    uint8  fine[N]   fine class id (block.json "fine_rgb"); 255 = drawn only in the Access reading
    uint8  inst[N]   0 = no instance colour, else 1 + (instance mod 255)
    uint8  acc[N]    0 = none; 1-5 = access class A0-A3, AU
    uint8  shade[N]  |normal . light|, for shading

The ground, road and buildings are also meshed (Poisson reconstruction, open3d) and handed to
bake_street_view.py, which this script runs at the end; that one writes mesh.bin and street.webp.

    python3 scripts/hero/bake_block.py            # needs numpy, scipy, h5py, open3d; about 4 min
"""
import argparse
import csv
import json
import subprocess
import sys
from pathlib import Path

import h5py
import open3d as o3d
import numpy as np
from scipy.spatial import cKDTree

from faces import in_face

SRC = Path("/DATA/pyare/Accessibility/docs/paper/accessibility/social-media/_work/clouds/bhopal")
ROOT = Path("/DATA/pyare/Accessibility")
H5 = "data/Bhopal/bhopal_scene_v10_train_1234_val_56_test_78.h5"
MAP68 = "data/Bhopal/class_mapping/Bhopal_class_mapping_V13_TRAINING_v10h5.csv"
PALETTE = "docs/paper/bhopal-mls/project-page/shared/assets/bhopal_project_data.json"
MOVING = [29, 30, 31, 62, 63, 64, 65, 66, 67]     # classes dropped as moving, as in the clips
SITE = Path(__file__).resolve().parents[2]
WORK = Path(__file__).resolve().parent / "_work"   # intermediate files, not in git

ap = argparse.ArgumentParser()
ap.add_argument("--src", default=str(SRC))
ap.add_argument("--x0", type=float, default=137.0)       # window along the street, core frame (east, metres)
ap.add_argument("--x1", type=float, default=215.0)
ap.add_argument("--y0", type=float, default=50.0)
ap.add_argument("--y1", type=float, default=70.0)
ap.add_argument("--path", type=int, default=3)             # survey path of the first pass
ap.add_argument("--max-station", type=int, default=20000)  # stations below this index: the first pass (path 3)
ap.add_argument("--half", type=float, default=9.0)       # keep points this far either side of the centerline
ap.add_argument("--top", type=float, default=12.0)       # and this far above the road
ap.add_argument("--target", type=int, default=240000)    # cloud points to keep
ap.add_argument("--more", type=int, default=400000)      # a second batch of points, for large screens
ap.add_argument("--triangles", type=int, default=80000)   # mesh size
ap.add_argument("--out", default=str(SITE / "public/hero"))
a = ap.parse_args()

LIGHT = [0.45, 0.5, 0.74]                  # in the street frame (along, across, up)
SURFACE12 = [0, 2, 3]                       # parents meshed into surfaces: ground, building, road
CUT12 = [2, 8]                              # parents of the near wall the viewer cuts away: building, board
THING12 = [2, 5, 6, 7, 8, 9, 10, 11]        # parents coloured by instance; ground, vegetation, road, wire stay grey
# relative voxel size per parent: thin things keep more points, large flat things fewer
VOX = {0: 1.0, 1: 1.0, 2: 1.3, 3: 0.75, 4: 0.62, 5: 0.5}

acc = np.load(f"{a.src}/core_access.npz", allow_pickle=True)
sxy = acc["st_xy"]
k = np.where((np.arange(len(sxy)) < a.max_station) & (sxy[:, 0] > a.x0) & (sxy[:, 0] < a.x1)
             & (sxy[:, 1] > a.y0) & (sxy[:, 1] < a.y1) & (acc["st_main"] == 1))[0]
k = k[np.argsort(sxy[k, 0])]
st = sxy[k]
st_z = acc["clr_xyz"][k, 2]
st_a = acc["st_a"][k].astype(int)
st_w = acc["st_width"][k]
st_clr = acc["clr_v"][k, 0]
st_bind = acc["st_bind"][k]
print(f"{len(k)} stations, x {st[:, 0].min():.1f}..{st[:, 0].max():.1f}")

# street frame: x along the street (PCA of the stations), origin at their middle, z = 0 on the road
ctr = st.mean(0)
u = np.linalg.svd(st - ctr)[2][0]
u = u if u[0] > 0 else -u
R = np.array([u, [-u[1], u[0]]])            # rows: along, across
z0 = float(np.median(st_z))


def local(p):
    q = np.empty((len(p), 3), np.float32)
    q[:, :2] = (p[:, :2] - ctr) @ R.T
    q[:, 2] = p[:, 2] - z0
    return q


stL = local(np.c_[st, st_z])
tree = cKDTree(stL[:, :2])

# ---- the cloud: the first pass's scenes, at full density ----
names, pid = [""] * 68, np.zeros(68, np.uint8)
for row in csv.DictReader(open(ROOT / MAP68)):
    names[int(row["training_class_code"])], pid[int(row["training_class_code"])] = row["class_name"], int(row["XX"]) - 1
pal = {e["id"]: e["color"] for e in json.load(open(ROOT / PALETTE))["palettes"]["68c"]}
fine_rgb = [pal[i] for i in range(68)]
PEOPLE = [i for i in range(68) if any(w in names[i] for w in ("Human", "Male", "Female", "Child", "Rider"))]
print("people classes:", [names[i] for i in PEOPLE])
origin = acc["origin"]
parts = []
with h5py.File(ROOT / H5, "r") as f:
    cen = f["metadata/center"][:, :3]
    cx, cy = cen[:, 0] - origin[0], cen[:, 1] - origin[1]
    sel = np.where((f["metadata/bhopal_paths"][:] == a.path) & (cx > a.x0 - 8) & (cx < a.x1 + 8)
                   & (cy > a.y0 - 15) & (cy < a.y1 + 15))[0]
    for j in sel:
        n = int(f["scenes/num_points"][j])
        if n == 0:
            continue
        lab = f["scenes/labels"][j, :n]
        ok = (lab >= 0) & (lab < 68) & ~np.isin(lab, MOVING)
        q = local(f["scenes/points"][j, :n].astype(np.float64)[ok] + cen[j] - origin)
        d, near = tree.query(q[:, :2])
        kp = (d < a.half) & (q[:, 0] > stL[0, 0] - 1) & (q[:, 0] < stL[-1, 0] + 1) \
            & (q[:, 2] - stL[near, 2] < a.top) & (q[:, 2] - stL[near, 2] > -1.5)
        parts.append((q[kp], near[kp], lab[ok][kp], f["scenes/intensity"][j, :n][ok][kp],
                      f["scenes/global_ids"][j, :n][ok][kp], f["scenes/normals"][j, :n][ok][kp],
                      f["scenes/rgb"][j, :n][ok][kp]))
P, near, fine, inten, gid, nrm, rgb = (np.concatenate([p[i] for p in parts]) for i in range(7))
has_rgb = rgb.any(1) & ~np.isin(fine, PEOPLE)   # the camera saw only part of the scan; people get no colour
face = in_face(P) & has_rgb                     # a printed face: one flat colour
if face.any():
    rgb[face] = rgb[face].mean(0).astype(rgb.dtype)
print(f"{face.sum():,} points on printed faces flattened")
print(f"camera colour on {has_rgb.mean():.1%} of the points")
# a fixed light from one side and above; the normals' sign is not reliable, so both faces are lit
nl = np.nan_to_num(nrm.astype(np.float32))
nl[:, :2] = nl[:, :2] @ R.T
shade = np.abs(nl @ (np.array(LIGHT) / np.linalg.norm(LIGHT)).astype(np.float32))
shade = (np.clip(shade, 0, 1) * 255).astype(np.uint8)
parent = pid[fine]
lo_i, hi_i = np.percentile(inten, [1, 99])
inten = (np.clip((inten - lo_i) / max(hi_i - lo_i, 1e-6), 0, 1) * 255).astype(np.uint8)
inst = np.unique(gid, return_inverse=True)[1]
print(f"{len(sel)} scenes, {len(P):,} points in the block")


# ---- the surfaces as a mesh: ground, road and buildings (everything else stays points) ----
b_inst_full = np.where(np.isin(parent, THING12), 1 + (inst % 255), 0).astype(np.uint8)
surf = np.isin(parent, SURFACE12)
Ps = P[surf]
pc = o3d.geometry.PointCloud(o3d.utility.Vector3dVector(Ps.astype(np.float64))).voxel_down_sample(0.06)
pc.estimate_normals(o3d.geometry.KDTreeSearchParamHybrid(radius=0.3, max_nn=30))
X6, N6 = np.asarray(pc.points), np.asarray(pc.normals)
to = np.c_[stL[tree.query(X6[:, :2])[1], :2], stL[tree.query(X6[:, :2])[1], 2] + 1.5] - X6
N6[(N6 * to).sum(1) < 0] *= -1               # every normal toward the scanner's path, 1.5 m above the road
pc.normals = o3d.utility.Vector3dVector(N6)
mesh = o3d.geometry.TriangleMesh.create_from_point_cloud_poisson(pc, depth=10)[0]
# Poisson closes the surface where nothing was scanned: keep only what lies on scanned points
far = cKDTree(X6).query(np.asarray(mesh.vertices))[0] > 0.15
mesh.remove_vertices_by_mask(far)
cl, cn, _ = mesh.cluster_connected_triangles()
mesh.remove_triangles_by_mask(np.asarray(cn)[np.asarray(cl)] < 400)   # and no loose scraps
mesh.remove_unreferenced_vertices()
mesh = mesh.simplify_quadric_decimation(a.triangles)
mesh.remove_degenerate_triangles()
mesh.remove_unreferenced_vertices()
mesh.compute_vertex_normals()
MV, MF = np.asarray(mesh.vertices).astype(np.float32), np.asarray(mesh.triangles)
assert len(MV) < 65536, "too many vertices for 16-bit indices: lower --triangles"
src = np.where(surf)[0][cKDTree(Ps).query(MV)[1]]          # each vertex takes its labels from the nearest point
m_fine, m_inst = fine[src], b_inst_full[src]
m_acc = np.where(parent[src] == 3, 1 + st_a[near[src]], 0).astype(np.uint8)
m_shade = (np.clip(0.5 + 0.5 * np.asarray(mesh.vertex_normals) @ (np.array(LIGHT) / np.linalg.norm(LIGHT)), 0, 1) * 255).astype(np.uint8)
print(f"mesh: {len(MV):,} vertices, {len(MF):,} triangles")


def thin(base):
    """One point per voxel, voxel size by parent class; a point with camera colour if the voxel has one."""
    out = []
    for p in np.unique(parent):
        s = np.where(parent == p)[0]
        v = base * VOX.get(int(p), 0.8)
        key = np.floor(P[s] / v).astype(np.int64)
        key = (key[:, 0] * 73856093) ^ (key[:, 1] * 19349663) ^ (key[:, 2] * 83492791)
        o = np.lexsort((~has_rgb[s], key))
        out.append(s[o[np.unique(key[o], return_index=True)[1]]])
    return np.sort(np.concatenate(out))


lo, hi = 0.03, 0.6
for _ in range(18):                          # bisect the voxel size to the point budget
    mid = (lo + hi) / 2
    s = thin(mid)
    lo, hi = (mid, hi) if len(s) > a.target else (lo, mid)
print(f"voxel {mid * 100:.1f} cm -> {len(s):,} points")
# a second batch for large screens: a finer thinning, without the points of the first
lo2, hi2 = 0.015, mid
for _ in range(14):
    mid2 = (lo2 + hi2) / 2
    s2 = thin(mid2)
    lo2, hi2 = (mid2, hi2) if len(s2) > a.target + a.more else (lo2, mid2)
s2 = np.setdiff1d(s2, s)
r2 = rgb[s2].astype(np.uint16)
more = [P[s2],
        np.where(has_rgb[s2], np.maximum(((r2[:, 0] >> 3) << 11) | ((r2[:, 1] >> 2) << 5) | (r2[:, 2] >> 3), 1), 0),
        inten[s2], fine[s2], b_inst_full[s2], np.where(parent[s2] == 3, 1 + st_a[near[s2]], 0), shade[s2]]
print(f"voxel {mid2 * 100:.1f} cm -> {len(s2):,} more points")
P, near, parent, fine, inten, inst, shade = P[s], near[s], parent[s], fine[s], inten[s], inst[s], shade[s]
rgb, has_rgb = rgb[s].astype(np.uint16), has_rgb[s]
rgb565 = np.where(has_rgb, np.maximum(((rgb[:, 0] >> 3) << 11) | ((rgb[:, 1] >> 2) << 5) | (rgb[:, 2] >> 3), 1), 0)

b_inst = np.where(np.isin(parent, THING12) & (inst >= 0), 1 + (inst % 255), 0).astype(np.uint8)
# road points take the access class of their station
b_acc = np.where((parent == 3), 1 + st_a[near], 0).astype(np.uint8)

# ---- what the Access reading adds, as points ----
extra, extra_acc = [], []


def line(p, q, cls, step=0.05):
    n = max(2, int(np.linalg.norm(q - p) / step))
    extra.append(p + (q - p) * np.linspace(0, 1, n)[:, None])
    extra_acc.append(np.full(n, 1 + cls, np.uint8))


# width transects: a rung across the carriageway, one about every 1.5 m, first pass only
T, ti = acc["transects"], acc["transects_idx"]
last = -1e9
for j in range(len(ti)):
    seg = T[ti[j]:(ti[j + 1] if j + 1 < len(ti) else len(T))]
    if len(seg) != 2:
        continue
    q = local(seg)
    mid_ = q.mean(0)
    dd, kk = tree.query(mid_[:2])
    if dd > 1.0 or not (stL[0, 0] < mid_[0] < stL[-1, 0]) or abs(mid_[0] - last) < 1.5:
        continue
    if ti[j] > len(T) * a.max_station / len(sxy) * 1.3:
        continue                              # the second pass's transects come later in the array
    last = mid_[0]
    q[:, 2] = stL[kk, 2] + 0.12
    line(q[0], q[1], st_a[kk])

# clearance: a line above the centerline at the height of the lowest overhead
ok = np.isfinite(st_clr)
prev = None
for j in np.where(ok)[0][::4]:
    top = stL[j] + [0, 0, min(np.nanmin(st_clr[j:j + 4]), 9.0)]   # the lowest of the stations it stands for
    if prev is not None and top[0] - prev[0] < 3:
        line(prev, top, st_a[j], step=0.04)
    prev = top
X = np.concatenate(extra).astype(np.float32)
Xa = np.concatenate(extra_acc)
print(f"{len(X):,} overlay points")

allp = np.concatenate([P, X])
n_cloud, n = len(P), len(allp)
mn, mx = np.minimum(allp.min(0), MV.min(0)), np.maximum(allp.max(0), MV.max(0))
size = mx - mn
q16 = np.round((allp - mn) / size * 65535).astype("<u2")

out = Path(a.out)
out.mkdir(parents=True, exist_ok=True)
with open(out / "block.bin", "wb") as f:
    f.write(q16.tobytes())
    f.write(np.concatenate([rgb565, np.zeros(len(X), np.uint16)]).astype("<u2").tobytes())
    f.write(np.concatenate([inten, np.zeros(len(X), np.uint8)]).astype(np.uint8).tobytes())
    f.write(np.concatenate([fine, np.full(len(X), 255, np.uint8)]).astype(np.uint8).tobytes())
    f.write(np.concatenate([b_inst, np.zeros(len(X), np.uint8)]).tobytes())
    f.write(np.concatenate([b_acc, Xa]).tobytes())
    f.write(np.concatenate([shade, np.zeros(len(X), np.uint8)]).tobytes())

with open(out / "more.bin", "wb") as f:      # the second batch, laid out as block.bin
    f.write(np.round(np.clip((more[0] - mn) / size, 0, 1) * 65535).astype("<u2").tobytes())
    f.write(more[1].astype("<u2").tobytes())
    for arr in more[2:]:
        f.write(arr.astype(np.uint8).tobytes())

# the mesh goes to bake_street_view.py, which gives it its photo texture and writes mesh.bin
WORK.mkdir(exist_ok=True)
np.savez(WORK / "mesh.npz", V=MV, F=MF, N=np.asarray(mesh.vertex_normals).astype(np.float32), fine=m_fine, inst=m_inst,
         acc=m_acc, shade=m_shade, mn=mn, size=size, origin=origin, ctr=ctr, R=R, z0=z0, st=stL,
         window=[a.x0, a.x1, a.y0, a.y1], path=a.path, half=a.half, top=a.top)

A_NAMES = ["none", "ambulance", "fire truck", "aerial appliance", "uncertain"]
share = np.bincount(st_a, minlength=5) / len(st_a)
jw, jc = int(np.nanargmin(st_w)), int(np.nanargmin(st_clr))
meta = dict(
    n=n, n_cloud=n_cloud, n_more=int(len(s2)), min=[round(float(v), 3) for v in mn], size=[round(float(v), 3) for v in size],
    length_m=round(float(stL[-1, 0] - stL[0, 0]), 1),
    mesh=dict(nv=int(len(MV)), nt=int(len(MF))), surface_fine=[i for i in range(68) if pid[i] in SURFACE12],
    fine_rgb=fine_rgb,
    fine_names=["Person" if i in PEOPLE else names[i] for i in range(68)],   # for the label under the lens
    cut_fine=[i for i in range(68) if pid[i] in CUT12],
    colour_share=round(float(has_rgb.mean()), 3),
    classes_present=int(len(np.unique(fine))),
    instances=int(len(np.unique(inst[b_inst > 0]))),
    access=dict(
        stations=int(len(k)),
        share={A_NAMES[i]: round(float(share[i]), 3) for i in range(5)},
        min_width_m=round(float(st_w[jw]), 2),
        min_clearance_m=round(float(st_clr[jc]), 2),
        min_clearance_class=str(st_bind[jc]),
        # where those two are, for the viewer's labels
        min_width_at=[round(float(v), 2) for v in stL[jw]],
        min_clearance_at=[round(float(v), 2) for v in stL[jc] + [0, 0, st_clr[jc]]],
    ),
    # the centerline, for the vehicles the viewer drives along it: x, y, z (metres) and access class 0-4
    stations=[[round(float(v), 2) for v in stL[j]] + [int(st_a[j])] for j in range(0, len(stL), 2)],
    source="BhopalMLS, Azad Market, Bhopal; survey path 3. Access: the accessibility pipeline's step 08 stations.",
)
(out / "block.json").write_text(json.dumps(meta, separators=(",", ":")))
print(json.dumps({k_: v for k_, v in meta.items() if k_ != "fine_rgb"}, indent=1))
print("fine classes:", [names[i] for i in np.unique(fine)])
print(f"block.bin {(out / 'block.bin').stat().st_size / 1e6:.2f} MB")
subprocess.run([sys.executable, str(Path(__file__).with_name("bake_street_view.py")), "--out", str(out)], check=True)
subprocess.run([sys.executable, str(Path(__file__).with_name("bake_street_view.py")), "--out", str(out), "--scale", "2"], check=True)
subprocess.run([sys.executable, str(Path(__file__).with_name("pack.py")), "--out", str(out)], check=True)   # last: smaller files
