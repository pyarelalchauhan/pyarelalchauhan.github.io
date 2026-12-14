"""Pack the hero's binary files for the web, in place: block.bin, more.bin and mesh.bin.

The point files are reordered along a space-filling curve, their positions rounded to about a
centimetre and stored as differences, each byte of each field in its own run, and the whole is
gzipped; that is about a third of the size. The viewer undoes it (unpack() in HeroBlock.tsx) and
gets back the layout bake_block.py describes. mesh.bin is only gzipped. A file that is already
packed is left alone, so this can be run again.
"""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("--out", default="public/hero")
a = ap.parse_args()
out = Path(a.out)
meta = json.loads((out / "block.json").read_text())
SHIFT = np.array([3, 5, 5], np.uint16)        # bits dropped from x, y, z: about 1 cm on each
ATTR = 2                                       # bits dropped from intensity and shade


def spread(v):
    v = v.astype(np.uint64) & 0xFFFF
    for s, m in ((32, 0x1F00000000FFFF), (16, 0x1F0000FF0000FF), (8, 0x100F00F00F00F00F), (4, 0x10C30C30C30C30C3), (2, 0x1249249249249249)):
        v = (v | (v << np.uint64(s))) & np.uint64(m)
    return v


def planes(v):
    return (v & 255).astype(np.uint8).tobytes() + (v >> 8).astype(np.uint8).tobytes()


def points(name, n):
    p = out / name
    b = p.read_bytes()
    if b[:2] == b"\x1f\x8b":
        return print(f"{name}: already packed")
    assert len(b) == 13 * n, name
    xyz = np.frombuffer(b, "<u2", 3 * n).reshape(n, 3)
    rgb = np.frombuffer(b, "<u2", n, 6 * n)
    rest = np.frombuffer(b, np.uint8, 5 * n, 8 * n).reshape(5, n).copy()   # intensity, class, object, access, shade
    q = xyz >> SHIFT
    o = np.argsort(spread(xyz[:, 0]) | (spread(xyz[:, 1]) << np.uint64(1)) | (spread(xyz[:, 2]) << np.uint64(2)), kind="stable")
    d = np.diff(q[o].astype(np.int32), axis=0, prepend=0)
    zz = ((d << 1) ^ (d >> 31)).astype(np.uint16)                          # small numbers either way
    rest = rest[:, o]
    for k in (0, 4):
        rest[k] = rest[k] >> ATTR << ATTR
    body = b"".join(planes(zz[:, c]) for c in range(3)) + planes(rgb[o]) + rest.tobytes()
    p.write_bytes(gzip.compress(body, 9, mtime=0))
    print(f"{name}: {len(b) / 1e6:.2f} -> {p.stat().st_size / 1e6:.2f} MB")


points("block.bin", meta["n"])
points("more.bin", meta["n_more"])
p = out / "mesh.bin"
b = p.read_bytes()
if b[:2] != b"\x1f\x8b":
    p.write_bytes(gzip.compress(b, 9, mtime=0))
    print(f"mesh.bin: {len(b) / 1e6:.2f} -> {p.stat().st_size / 1e6:.2f} MB")
meta["pack"] = dict(shift=SHIFT.tolist())
(out / "block.json").write_text(json.dumps(meta, separators=(",", ":")))
