"""Printed faces in the block: places where a hoarding or poster shows a face. Both bake scripts
flatten the colour there, in the points and in the photo texture, so no face is published.

Each entry is a box in the street frame of bake_block.py: which side of the street (the sign of y),
and the range along the street (x) and above the road (z), in metres. Add a box when a rebake with a
different window brings a new poster into view; check public/hero/street.webp by eye.
"""
import numpy as np

FACES = [
    dict(side=-1, x=(-7.2, -4.2), z=(4.0, 7.4)),   # advertising hoarding on the first floor
]


def in_face(p):
    """Mask of the points p (N x 3, street frame) that lie in one of the boxes."""
    m = np.zeros(len(p), bool)
    for f in FACES:
        m |= (p[:, 1] * f["side"] > 0) & (p[:, 0] > f["x"][0]) & (p[:, 0] < f["x"][1]) \
            & (p[:, 2] > f["z"][0]) & (p[:, 2] < f["z"][1])
    return m
