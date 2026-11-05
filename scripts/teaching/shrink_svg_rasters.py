#!/usr/bin/env python3
"""Shrink the raster images embedded in slide SVGs.

The lecture decks are one SVG per slide (pdftocairo output). Paper-figure crops are
embedded as 300-dpi PNGs, which makes a few slides several megabytes. For the website
copy every embedded PNG is re-encoded: opaque images become JPEG (quality 88, no chroma
subsampling so text stays sharp) when that is smaller, images with transparency stay
PNG, and anything wider than MAX_SIDE pixels is downscaled first. The <image> width and
height attributes are left alone: they define the box the raster is drawn into, so the
slide layout does not change.

Usage: shrink_svg_rasters.py DIR [DIR ...]
"""
import base64
import io
import re
import sys
from pathlib import Path

from PIL import Image

MAX_SIDE = 2000
JPEG_QUALITY = 88
PAT = re.compile(r'xlink:href="data:image/png;base64,([A-Za-z0-9+/=\s]+)"')


def shrink(data: bytes) -> tuple[bytes, str]:
    """Return (bytes, 'png'|'jpeg') for the smallest acceptable encoding."""
    im = Image.open(io.BytesIO(data))
    im.load()
    if max(im.size) > MAX_SIDE:
        s = MAX_SIDE / max(im.size)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    transparent = False
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        transparent = im.convert("RGBA").getchannel("A").getextrema()[0] < 255
    candidates = []
    if transparent:
        buf = io.BytesIO()
        im.save(buf, "PNG", optimize=True)
        candidates.append((buf.getvalue(), "png"))
    else:
        rgb = im.convert("RGB")
        jpg = io.BytesIO()
        rgb.save(jpg, "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True, subsampling=0)
        candidates.append((jpg.getvalue(), "jpeg"))
        png = io.BytesIO()
        rgb.save(png, "PNG", optimize=True)
        candidates.append((png.getvalue(), "png"))
    best = min(candidates, key=lambda c: len(c[0]))
    return best if len(best[0]) < len(data) else (data, "png")


def process(svg: Path) -> tuple[int, int]:
    text = svg.read_text(encoding="utf-8")

    def repl(m: re.Match) -> str:
        raw = base64.b64decode("".join(m.group(1).split()))
        try:
            out, kind = shrink(raw)
        except Exception as e:  # keep the original on any decode trouble
            print(f"  {svg.name}: kept one image as is ({e})", file=sys.stderr)
            return m.group(0)
        return f'xlink:href="data:image/{kind};base64,{base64.b64encode(out).decode()}"'

    new = PAT.sub(repl, text)
    before, after = len(text.encode()), len(new.encode())
    if new != text:
        svg.write_text(new, encoding="utf-8")
    return before, after


def main(dirs: list[str]) -> None:
    total_before = total_after = 0
    for d in dirs:
        files = sorted(Path(d).glob("*.svg"))
        b = a = 0
        for f in files:
            fb, fa = process(f)
            b += fb
            a += fa
        total_before += b
        total_after += a
        print(f"{d}: {len(files)} slides, {b/1e6:.1f} MB -> {a/1e6:.1f} MB")
    print(f"total: {total_before/1e6:.1f} MB -> {total_after/1e6:.1f} MB")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1:])
