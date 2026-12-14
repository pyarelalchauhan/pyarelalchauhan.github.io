"""Second step of the home-page block: project the survey's photographs onto the mesh
(public/hero/street.webp, and with --scale 2 the two walls alone at twice the resolution,
street_hi.webp) and write the mesh with its texture coordinates (public/hero/mesh.bin).
bake_block.py runs this at the end; it can also be run alone after it.

Inputs:
    scripts/hero/_work/mesh.npz      the mesh and the street frame, from bake_block.py
    the BhopalMLS scene HDF5         all points of the survey path, for occlusion and the people mask
    scenes.json (QoL Interface)      camera position, forward and up of every calibrated 90-degree photo
    B3S*_Image/<id>_fused.png        the photos, 1024 x 1024 (Accessibility_VLM)

People are never used as a colour source, and printed faces (faces.py) are flattened to one colour. A pixel is dropped if a scanned point labelled as a person
(or as moving) projects near it, or if an image segmentation model (DeepLabV3, torchvision) marks it
as a person; both masks are widened. What the photos do not cover takes the scanner's own point colour,
and what that does not cover either stays empty.

The texture is an atlas of three flat charts: the two sides of the street (along x height) and the
ground (along x across). Where surfaces overlap in a chart, the one nearest the street (or the
highest, on the ground) gets the texels.

mesh.bin, little endian:
    uint16 xyz[3V]   position, (xyz / 65535) * size + min, as block.bin
    uint16 uv[2V]    texture coordinate / 65535; v from the top of the image
    uint16 tri[3T]   vertex indices
    uint8  fine[V], inst[V], acc[V], shade[V]   as block.bin, from the nearest scanned point; shade from the mesh normal
"""
import argparse
import csv
import json
from pathlib import Path

import h5py
import numpy as np
import torch
import torchvision
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

from faces import in_face

ROOT = Path("/DATA/pyare/Accessibility")
H5 = "data/Bhopal/bhopal_scene_v10_train_1234_val_56_test_78.h5"
MAP68 = "data/Bhopal/class_mapping/Bhopal_class_mapping_V13_TRAINING_v10h5.csv"
MOVING = [29, 30, 31, 62, 63, 64, 65, 66, 67]
SITE = Path(__file__).resolve().parents[2]
WORK = Path(__file__).resolve().parent / "_work"

ap = argparse.ArgumentParser()
ap.add_argument("--out", default=str(SITE / "public/hero"))
ap.add_argument("--scenes", default="/NFSDISK1/pyare/QoL/Interface/app/web/street3d/data/scenes.json")
ap.add_argument("--images", default="/SSDDISK/pyare/Accessibility_VLM/LiDAR_Image_IS/Arjun_Image_LiDAR_Scene/Bhopal_3")
ap.add_argument("--width", type=int, default=2048)      # atlas width, px (about 4 cm a texel)
ap.add_argument("--scale", type=int, default=1)        # 2: only the two walls, at twice the resolution, to street_hi.webp
ap.add_argument("--tol", type=float, default=0.3)       # a texel is seen if it is this close to the nearest scanned point on its ray, m
a = ap.parse_args()
out = Path(a.out)

M = np.load(WORK / "mesh.npz")
V, F, VN, mn, size = M["V"], M["F"], M["N"], M["mn"], M["size"]
ctr, R, z0, origin = M["ctr"], M["R"], float(M["z0"]), M["origin"]


def local(p):
    """UTM minus the cloud origin -> the street frame (x along, y across, z up from the road)."""
    q = np.empty((len(p), 3), np.float32)
    q[:, :2] = (p[:, :2] - ctr) @ R.T
    q[:, 2] = p[:, 2] - z0
    return q


def turn(d):
    q = np.array(d, np.float64)
    q[:2] = R @ q[:2]
    return q / np.linalg.norm(q)


# ---- charts: one per side of the street, one for the ground ----
tri = V[F]
fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9)
cen = tri.mean(1)
chart = np.where(np.abs(fn[:, 2]) > 0.7, 2, np.where(cen[:, 1] > 0, 0, 1))
for _ in range(4):                                       # fewer, longer seams: each triangle takes its neighbours' vote
    votes = np.zeros((len(V), 3), np.int32)
    np.add.at(votes, (F.ravel(), np.repeat(chart, 3)), 1)
    chart = votes[F].sum(1).argmax(1)
key, inv = np.unique(F * 3 + chart[:, None], return_inverse=True)   # a vertex on a seam is split
vi, vc = key // 3, key % 3
F2 = inv.reshape(-1, 3)
V2 = V[vi]
print(f"{len(V2):,} vertices after the seams ({len(V):,} before)")
assert len(V2) < 65536, "too many vertices for 16-bit indices"

K = a.scale                                             # the same layout, K times as fine
s = (a.width - 2) / size[0]                             # px per metre, before K
hw, hg = int(np.ceil(size[2] * s)) + 2, int(np.ceil(size[1] * s)) + 2
W, Hh = a.width * K, (2 * hw + hg) * K
row0 = np.array([0, hw, 2 * hw])


def to_px(p, c):
    u = 1 + (p[:, 0] - mn[0]) * s
    v = np.where(c == 2, 1 + (p[:, 1] - mn[1]) * s, 1 + (mn[2] + size[2] - p[:, 2]) * s) + row0[c]
    return u * K, v * K


uv = np.stack(to_px(V2, vc), 1)

# ---- each texel's point on the mesh: dense samples of the triangles, one kept per texel ----
t2 = uv[F2]
area = 0.5 * np.abs(np.cross(t2[:, 1] - t2[:, 0], t2[:, 2] - t2[:, 0]))
if K > 1:
    area[chart == 2] = -1                                # the fine texture is of the walls only
rep = np.repeat(np.arange(len(F2)), np.where(area < 0, 0, np.ceil(area * 4).astype(int) + 3))
rng = np.random.default_rng(0)
b1, b2 = rng.random(len(rep)), rng.random(len(rep))
flip = b1 + b2 > 1
b1[flip], b2[flip] = 1 - b1[flip], 1 - b2[flip]
P3 = V2[F2[rep, 0]] * (1 - b1 - b2)[:, None] + V2[F2[rep, 1]] * b1[:, None] + V2[F2[rep, 2]] * b2[:, None]
su, sv = to_px(P3, chart[rep])
pix = np.clip(sv.astype(int), 0, Hh - 1) * W + np.clip(su.astype(int), 0, W - 1)
rank = np.where(chart[rep] == 2, -P3[:, 2], np.abs(P3[:, 1]))   # ground: the highest; a side: the nearest the street
o = np.lexsort((rank, pix))
first = o[np.unique(pix[o], return_index=True)[1]]
T_pix, T_xyz, T_n = pix[first], P3[first].astype(np.float64), fn[rep[first]]
print(f"atlas {W} x {Hh}, {len(T_pix):,} texels on the mesh, {len(V2):,} vertices")

# ---- every scanned point of the path, for what hides what and where people stand ----
names = [""] * 68
for row in csv.DictReader(open(ROOT / MAP68)):
    names[int(row["training_class_code"])] = row["class_name"]
PEOPLE = sorted(set(MOVING) | {i for i in range(68) if any(w in names[i] for w in ("Human", "Male", "Female", "Child", "Rider"))})
x0, x1, y0, y1 = M["window"]
pts, isp, rgbs, lab_all = [], [], [], []
with h5py.File(ROOT / H5, "r") as f:
    cen_ = f["metadata/center"][:, :3]
    cx, cy = cen_[:, 0] - origin[0], cen_[:, 1] - origin[1]
    sel = np.where((f["metadata/bhopal_paths"][:] == int(M["path"])) & (cx > x0 - 25) & (cx < x1 + 25)
                   & (cy > y0 - 25) & (cy < y1 + 25))[0]
    for j in sel:
        n = int(f["scenes/num_points"][j])
        if n == 0:
            continue
        lab = f["scenes/labels"][j, :n]
        pts.append(local(f["scenes/points"][j, :n].astype(np.float64) + cen_[j] - origin))
        isp.append(np.isin(lab, PEOPLE))
        rgbs.append(f["scenes/rgb"][j, :n])
        lab_all.append(lab)
pts, isp, rgbs, lab_all = np.concatenate(pts), np.concatenate(isp), np.concatenate(rgbs), np.concatenate(lab_all)
print(f"{len(pts):,} scanned points, {isp.sum():,} on people or moving objects")

# ---- the photos ----
dev = "cuda" if torch.cuda.is_available() else "cpu"
seg = torchvision.models.segmentation.deeplabv3_resnet50(weights="DEFAULT").eval().to(dev)
norm = torchvision.transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
D = 512 * K                                              # depth, mask and colour are all taken at this size
views = []                                               # per photo: the texels it sees, their colour, their score
used = 0
for sc in json.load(open(a.scenes))["scenes"]:
    for fr in sc["frames"]:
        C = local((np.array(sc["origin_utm"]) + fr["camera"] - origin)[None])[0].astype(np.float64)
        if not (mn[0] - 12 < C[0] < mn[0] + size[0] + 12):
            continue
        path = Path(a.images) / sc["id"] / f"{sc['id']}_Image" / f"{fr['id']}_fused.png"
        if not path.exists():
            continue
        fw, up = turn(fr["forward"]), turn(fr["up"])
        rt = np.cross(fw, up)
        up = np.cross(rt, fw)
        foc = D / 2 / np.tan(np.radians(fr["fov_deg"]) / 2)

        def project(p):
            d = p - C
            z = d @ fw
            ok = z > 0.3
            u = np.full(len(p), -1.0)
            v = np.full(len(p), -1.0)
            u[ok] = D / 2 + foc * (d[ok] @ rt) / z[ok]
            v[ok] = D / 2 - foc * (d[ok] @ up) / z[ok]
            return u, v, z, ok & (u >= 0) & (u < D - 1) & (v >= 0) & (v < D - 1)

        # nearest scanned point on every ray, and where the scan has people
        u, v, z, ok = project(pts.astype(np.float64))
        iu, iv, zz, pp = u[ok].astype(int), v[ok].astype(int), z[ok], isp[ok]
        o = np.argsort(-zz)
        depth = np.full((D, D), np.inf)
        for dv in range(2 * K):
            for du in range(2 * K):
                depth[np.minimum(iv[o] + dv, D - 1), np.minimum(iu[o] + du, D - 1)] = zz[o]
        depth = ndimage.minimum_filter(depth, 2 * K + 1)
        people = np.zeros((D, D), bool)
        people[iv[pp], iu[pp]] = True
        people = ndimage.binary_dilation(people, iterations=7 * K)
        # and where the image itself shows a person
        img = Image.open(path).convert("RGB")
        with torch.no_grad():
            x = norm(torchvision.transforms.functional.to_tensor(img)).unsqueeze(0).to(dev)
            m = (seg(x)["out"][0].argmax(0) == 15).cpu().numpy()
        m = np.array(Image.fromarray(m).resize((D, D), Image.NEAREST))
        people |= ndimage.binary_dilation(m, iterations=9 * K)
        im = np.asarray(img.resize((D, D), Image.LANCZOS), np.float32)

        u, v, z, ok = project(T_xyz)
        k = np.where(ok)[0]
        iu, iv = np.round(u[k]).astype(int), np.round(v[k]).astype(int)
        view = (C - T_xyz[k]) / np.linalg.norm(C - T_xyz[k], axis=1, keepdims=True)
        cosv = np.abs((T_n[k] * view).sum(1))
        seen = (z[k] < depth[iv, iu] + a.tol) & np.isfinite(depth[iv, iu]) & ~people[iv, iu] & (cosv > 0.2) & (z[k] < 22)
        score = np.where(seen, cosv / np.maximum(z[k], 2.0), 0)
        w = score > 0
        # bilinear sample
        uu, vv = u[k][w], v[k][w]
        a0, b0 = np.floor(uu).astype(int), np.floor(vv).astype(int)
        fu, fv = (uu - a0)[:, None], (vv - b0)[:, None]
        c = (im[b0, a0] * (1 - fu) + im[b0, a0 + 1] * fu) * (1 - fv) + (im[b0 + 1, a0] * (1 - fu) + im[b0 + 1, a0 + 1] * fu) * fv
        views.append((k[w], c.astype(np.float32), score[w].astype(np.float32)))
        used += 1

# ---- blend: every texel is a mean of the photos that see it, weighted steeply toward the best view,
# after each photo's brightness is pulled toward what the others show of the same texels ----
best = np.zeros(len(T_pix), np.float32)
for k, c, sc_ in views:
    np.maximum.at(best, k, sc_)
gain = np.ones(len(views))
LUM = np.array([0.299, 0.587, 0.114], np.float32)
for it in range(7):
    col = np.zeros((len(T_pix), 3), np.float32)
    wsum = np.zeros(len(T_pix), np.float32)
    for g, (k, c, sc_) in zip(gain, views):
        w = (sc_ / best[k]) ** 6 * sc_
        np.add.at(col, k, c * (g * w)[:, None])
        np.add.at(wsum, k, w)
    col /= np.maximum(wsum, 1e-9)[:, None]
    if it == 6:
        break
    for i, (k, c, sc_) in enumerate(views):
        mine, theirs = c @ LUM, col[k] @ LUM
        ok_ = (mine > 25) & (mine < 235)                 # not the blown or the black pixels
        if ok_.sum() > 500:
            gain[i] = np.clip(np.median(theirs[ok_] / mine[ok_]), 0.6, 1.6)
    gain /= np.exp(np.mean(np.log(gain)))                # the overall brightness stays
col = np.clip(col, 0, 255)
photo = best > 0
print(f"{used} photos; they colour {photo.mean():.1%} of the texels; gains {gain.min():.2f}..{gain.max():.2f}")

# ---- what no photo saw: the scanner's own colour of the nearest point, people excluded ----
src = rgbs.any(1) & ~isp
tree = cKDTree(pts[src])
d, j = tree.query(T_xyz[~photo], distance_upper_bound=0.25)
hit = np.isfinite(d)
scan = np.zeros(len(T_pix), bool)
scan[np.where(~photo)[0][hit]] = True
col[np.where(~photo)[0][hit]] = rgbs[src][j[hit]]
print(f"the scanner's colour fills another {scan.mean():.1%}; {1 - photo.mean() - scan.mean():.1%} stay empty")

done = photo | scan
face = in_face(T_xyz) & done                             # a printed face: one flat colour
if face.any():
    col[face] = col[face].mean(0)
print(f"{face.sum():,} texels on printed faces flattened")

atlas = np.zeros((Hh * W, 3), np.float32)
has = np.zeros(Hh * W, bool)
atlas[T_pix[done]] = np.maximum(col[done], 10)           # pure black means empty
has[T_pix[done]] = True
atlas, has = atlas.reshape(Hh, W, 3), has.reshape(Hh, W)
# spread the colour five texels (20 cm) outward: it closes the small holes, and the edges of the
# charts do not sample black
idx = ndimage.distance_transform_edt(~has, return_distances=True, return_indices=True)
near = idx[0] <= 5 * K
atlas[near & ~has] = atlas[idx[1][0], idx[1][1]][near & ~has]
meta = json.loads((out / "block.json").read_text())
if K > 1:                                                # the walls alone, for the drive: nothing else changes
    Image.fromarray(atlas[:2 * hw * K].astype(np.uint8)).save(out / "street_hi.webp", quality=80, method=6)
    meta["mesh"]["hi"] = [W, 2 * hw * K]
    meta["mesh"]["wall_v"] = round(2 * hw * K / Hh, 6)   # the walls' share of the atlas, from its top
    (out / "block.json").write_text(json.dumps(meta, separators=(",", ":")))
    print(f"street_hi.webp {W} x {2 * hw * K}, {(out / 'street_hi.webp').stat().st_size / 1e6:.2f} MB")
    raise SystemExit
Image.fromarray(atlas.astype(np.uint8)).save(out / "street.webp", quality=84, method=6)

with open(out / "mesh.bin", "wb") as f:
    f.write(np.round((V2 - mn) / size * 65535).astype("<u2").tobytes())
    f.write(np.round(uv / [W, Hh] * 65535).astype("<u2").tobytes())
    f.write(F2.astype("<u2").tobytes())
    for arr in ("fine", "inst", "acc", "shade"):
        f.write(M[arr][vi].astype(np.uint8).tobytes())

keep = {k_: meta["mesh"][k_] for k_ in ("hi", "wall_v") if k_ in meta.get("mesh", {})}   # from a --scale 2 run
meta["mesh"] = dict(keep, nv=int(len(V2)), nt=int(len(F2)), atlas=[W, Hh], photos=used,
                    photo_share=round(float(photo.mean()), 3), scan_share=round(float(scan.mean()), 3))
(out / "block.json").write_text(json.dumps(meta, separators=(",", ":")))
print(f"mesh.bin {(out / 'mesh.bin').stat().st_size / 1e6:.2f} MB, street.webp {(out / 'street.webp').stat().st_size / 1e6:.2f} MB")
