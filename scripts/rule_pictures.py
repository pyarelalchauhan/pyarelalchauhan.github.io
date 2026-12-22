"""Wrong-and-right pictures for the rule pages and the two posts.

Each picture is one SVG with two panels: the mistake on the left, the fix on the right.
make_rule_pages.py calls write_all(), which saves them to public/blog/research-craft/img/.
The posts show them with a markdown image line under the rule; the rule pages embed them.
All examples are invented for illustration.
"""
import math, os

RED, TEAL, INK, GREY, PALE, LINE = "#b93a2c", "#0f766e", "#16241f", "#8a9a95", "#d5dedb", "#c3cfcb"
W, H = 330, 186  # one panel


def t(x, y, s, size=11, fill=INK, weight=400, anchor="start"):
    return f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{s}</text>'


def r(x, y, w, h, fill=PALE, stroke="none", rx=0, sw=1):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" rx="{rx}"/>'


def ln(x1, y1, x2, y2, stroke=GREY, sw=1, dash=""):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{stroke}" stroke-width="{sw}"{d}/>'


def poly(pts, stroke, sw=2, dash=""):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<polyline points="{" ".join(f"{x},{y}" for x, y in pts)}" fill="none" stroke="{stroke}" stroke-width="{sw}"{d} stroke-linejoin="round"/>'


def title(lines, size=13):
    lines = [lines] if isinstance(lines, str) else lines
    return "".join(t(16, 26 + i * (size + 4), s, size, INK, 700) for i, s in enumerate(lines))


def bars(vals, fills, x0=40, base=160, top=70, bw=38, gap=22, labels=None, values=False, vmin=0, vmax=None):
    vmax = vmax or max(vals)
    out = [ln(x0 - 10, base, x0 + len(vals) * (bw + gap), base, GREY)]
    for i, v in enumerate(vals):
        h = (v - vmin) / (vmax - vmin) * (base - top)
        x = x0 + i * (bw + gap)
        out.append(r(x, base - h, bw, h, fills[i]))
        if labels: out.append(t(x + bw / 2, base + 14, labels[i], 10, INK, 400, "middle"))
        if values: out.append(t(x + bw / 2, base - h - 5, v, 12, INK, 700, "middle"))
    return "".join(out)


def textlines(x, y, widths, gap=13, h=5, fill=PALE):
    return "".join(r(x, y + i * gap, w, h, fill, rx=2) for i, w in enumerate(widths))


CURVES = [[(30, 150), (90, 120), (150, 95), (210, 80), (262, 72)],
          [(30, 155), (90, 138), (150, 122), (210, 112), (262, 106)],
          [(30, 158), (90, 150), (150, 143), (210, 139), (262, 136)]]


def c1():
    v = [84, 71, 62]
    a = title("Results", 15) + bars(v, [GREY] * 3, labels=["small", "medium", "large"])
    b = title(["The smallest model keeps the most", "accuracy at a new site"]) + \
        bars(v, [TEAL, PALE, PALE], labels=["small", "medium", "large"], values=True, top=84)
    return a, b, "The title names a topic", "The title states the point as a sentence"


def c4():
    a = title("Method", 15)
    for i, ws in enumerate([[250, 180], [230, 120], [260, 200, 90]]):
        y = 48 + i * 44
        a += f'<circle cx="22" cy="{y + 3}" r="2.5" fill="{GREY}"/>' + textlines(32, y, ws)
    b = title("Three steps turn a scan into a label")
    for i, s in enumerate(["Scan", "Features", "Label"]):
        x = 22 + i * 104
        b += r(x, 76, 78, 44, "#fff", TEAL, 6, 1.5) + t(x + 39, 103, s, 12, INK, 600, "middle")
        if i < 2:
            b += ln(x + 80, 98, x + 100, 98, INK, 1.5) + f'<path d="M{x+100},98 l-6,-4 v8 z" fill="{INK}"/>'
    b += t(61, 142, "one image", 10, GREY, 400, "middle") + t(165, 142, "no labels needed", 10, GREY, 400, "middle") + t(269, 142, "per pixel", 10, GREY, 400, "middle")
    return a, b, "A list of sentences to read", "A diagram of the parts, with a few words"


def c10():
    cols = ["#0072b2", "#e69f00", "#009e73"]
    names = ["Site A", "Site B", "Site C"]
    axes = ln(30, 40, 30, 162) + ln(30, 162, 300, 162)
    a = axes + "".join(poly(p, c) for p, c in zip(CURVES, cols)) + r(226, 34, 86, 58, "#fff", LINE, 3)
    a += "".join(ln(234, 48 + i * 16, 252, 48 + i * 16, cols[i], 2) + t(258, 52 + i * 16, names[i], 10) for i in range(3))
    b = axes + "".join(poly(p, c) + t(p[-1][0] + 6, p[-1][1] + 4, n, 11, c, 700) for p, c, n in zip(CURVES, cols, names))
    return a, b, "A colour key the audience must match", "Each label sits beside its line"


def c11():
    v = [52, 61, 84, 58, 66]
    lab = ["A", "B", "C", "D", "E"]
    a = bars(v, ["#0072b2", "#e69f00", "#009e73", "#cc79a7", "#d55e00"], x0=36, bw=36, gap=20, labels=lab, top=40)
    b = bars(v, [PALE, PALE, TEAL, PALE, PALE], x0=36, bw=36, gap=20, labels=lab, top=40) + t(166, 34, "84", 13, TEAL, 700, "middle")
    return a, b, "Every bar has a colour, none has a meaning", "Colour marks the one bar you are talking about"


def e1():
    a = ""
    for i in range(10):
        a += ln(14, 18 + i * 16, 316, 18 + i * 16, LINE, .7)
        for j in range(9):
            a += r(20 + j * 33, 24 + i * 16, 22 if i else 26, 4, GREY if i == 0 else PALE, rx=1) if i < 9 else ""
    b = title("Our model closes most of the gap")
    for i, (n, v, bold) in enumerate([("Baseline", "71", 0), ("Ours", "84", 1), ("Trained on site", "86", 0)]):
        y = 76 + i * 34
        b += t(30, y, n, 16, TEAL if bold else INK, 700 if bold else 400) + t(290, y, v, 16, TEAL if bold else INK, 700 if bold else 400, "end") + ln(24, y + 11, 300, y + 11, LINE)
    return a, b, "The paper's table, pasted", "Rebuilt with only the rows you discuss"


def e3():
    a = ""
    for i in range(9): a += ln(30, 34 + i * 16, 300, 34 + i * 16, LINE, .7) + ln(26, 34 + i * 16, 30, 34 + i * 16)
    for i in range(14): a += ln(30 + i * 20.7, 34, 30 + i * 20.7, 162, LINE, .7) + ln(30 + i * 20.7, 162, 30 + i * 20.7, 166)
    extra = [[(30, 140), (90, 128), (150, 133), (210, 120), (262, 124)], [(30, 132), (90, 140), (150, 110), (210, 126), (262, 96)]]
    for p, c in zip(CURVES + extra, ["#0072b2", "#e69f00", "#009e73", "#cc79a7", "#d55e00"]): a += poly(p, c, 1.5)
    a += r(150, 40, 110, 62, "#fff", GREY, 0) + "".join(textlines(176, 48 + i * 11, [70], h=4) + ln(156, 50 + i * 11, 170, 50 + i * 11, GREY, 2) for i in range(5))
    a += ln(30, 34, 30, 162) + ln(30, 162, 300, 162)
    b = ln(30, 40, 30, 162) + ln(30, 162, 300, 162)
    b += poly(CURVES[0], TEAL, 3) + t(268, 76, "Ours", 12, TEAL, 700) + poly(CURVES[2], GREY, 3) + t(268, 140, "Baseline", 12, GREY, 700)
    return a, b, "Grid, five curves, a key over the data", "Two curves, two labels, nothing else"


def e4():
    v = [71, 84]
    a = ln(40, 40, 40, 160) + "".join(ln(36, 160 - i * 24, 40, 160 - i * 24) + t(32, 164 - i * 24, i * 20, 9, GREY, 400, "end") for i in range(6))
    a += bars(v, [GREY, GREY], x0=80, bw=60, gap=50, labels=["Baseline", "Ours"], top=40, vmax=100)
    b = bars(v, [PALE, TEAL], x0=80, bw=60, gap=50, labels=["Baseline", "Ours"], values=True, top=40, vmax=100)
    return a, b, "The audience reads values off the axis", "The values are written on the bars"


def f1():
    axes = ln(30, 40, 30, 162) + ln(30, 162, 300, 162)
    a = axes + poly(CURVES[0], "#c0392b") + poly(CURVES[1], "#27ae60")
    a += r(206, 120, 90, 34, "#fff", LINE, 3) + ln(212, 131, 228, 131, "#c0392b", 2) + t(234, 135, "Ours", 10) + ln(212, 145, 228, 145, "#27ae60", 2) + t(234, 149, "Baseline", 10)
    b = axes + poly(CURVES[0], "#0072b2", 2.5) + poly(CURVES[1], "#e69f00", 2.5, "6 4")
    b += "".join(f'<circle cx="{x}" cy="{y}" r="4" fill="#0072b2"/>' for x, y in CURVES[0]) + "".join(r(x - 4, y - 4, 8, 8, "#e69f00") for x, y in CURVES[1])
    b += t(270, 68, "Ours", 11, "#0072b2", 700) + t(270, 102, "Baseline", 11, "#b97c00", 700)
    return a, b, "Told apart by red and green alone", "Colour, line style, marker and label"


def _lum(c):
    v = [int(c[i:i + 2], 16) for i in (1, 3, 5)]
    g = round(.2126 * v[0] + .7152 * v[1] + .0722 * v[2])
    return f"#{g:02x}{g:02x}{g:02x}"


def _ramp(idn, stops, y, grey=False):
    s = "".join(f'<stop offset="{i / (len(stops) - 1):.3f}" stop-color="{_lum(c) if grey else c}"/>' for i, c in enumerate(stops))
    return f'<defs><linearGradient id="{idn}">{s}</linearGradient></defs>' + r(24, y, 282, 40, f"url(#{idn})", LINE, 3)


def f5():
    jet = ["#00007f", "#0000ff", "#00ffff", "#ffff00", "#ff0000", "#7f0000"]
    vir = ["#440154", "#3b528b", "#21918c", "#5ec962", "#fde725"]
    lab = lambda s1, s2: t(24, 34, s1, 10, GREY) + t(24, 110, s2, 10, GREY) + t(24, 172, "low", 10, GREY) + t(306, 172, "high", 10, GREY, 400, "end")
    a = lab("Rainbow, in colour", "The same map in grey: dark, light, dark") + _ramp("j1", jet, 40) + _ramp("j2", jet, 116, True)
    b = lab("Viridis, in colour", "The same map in grey: darker to lighter, steadily") + _ramp("v1", vir, 40) + _ramp("v2", vir, 116, True)
    return a, b, "Lightness rises and falls, inventing edges", "Lightness rises steadily with the value"


def b2():
    a = title("Outline", 15) + "".join(t(28, 58 + i * 24, s, 13) for i, s in enumerate(["1. Introduction", "2. Related work", "3. Method", "4. Results", "5. Conclusion"]))
    b = title("The same model fails in the next hospital")
    for i, (n, mark, c) in enumerate([("Hospital A", "read correctly", TEAL), ("Hospital B", "missed", RED)]):
        x = 26 + i * 148
        b += r(x, 50, 130, 86, "#eef2f1", c, 6, 2) + f'<circle cx="{x + 65}" cy="88" r="22" fill="{PALE}"/><circle cx="{x + 72}" cy="82" r="6" fill="{c}"/>'
        b += t(x + 65, 152, n, 11, INK, 700, "middle") + t(x + 65, 166, mark, 10, c, 600, "middle")
    return a, b, "Opens on a list every talk could show", "Opens on the problem, with an example"


def f2():
    v, names = [27, 25, 24, 24], ["A", "B", "C", "D"]
    cols = ["#0072b2", "#e69f00", "#009e73", "#cc79a7"]
    a, ang = "", -math.pi / 2
    for val, c, n in zip(v, cols, names):
        a2 = ang + val / 100 * 2 * math.pi
        x1, y1, x2, y2 = 165 + 68 * math.cos(ang), 96 + 68 * math.sin(ang), 165 + 68 * math.cos(a2), 96 + 68 * math.sin(a2)
        a += f'<path d="M165,96 L{x1:.1f},{y1:.1f} A68,68 0 0 1 {x2:.1f},{y2:.1f} z" fill="{c}" stroke="#fff" stroke-width="1.5"/>'
        m = (ang + a2) / 2
        a += t(165 + 40 * math.cos(m), 100 + 40 * math.sin(m), n, 12, "#fff", 700, "middle")
        ang = a2
    b = ln(60, 30, 60, 160)
    for i, (val, n) in enumerate(zip(v, names)):
        y = 40 + i * 30
        b += t(48, y + 14, n, 12, INK, 700, "end") + r(60, y, val * 8, 20, TEAL if i == 0 else GREY) + t(66 + val * 8, y + 14, f"{val}%", 11, INK, 600)
    return a, b, "Angles and areas: which slice is largest?", "Lengths on one scale: the order is plain"


def f6():
    v, lab = [82, 88], ["Baseline", "Ours"]
    ax = lambda lo: ln(50, 36, 50, 160) + "".join(ln(46, 160 - i * 40, 50, 160 - i * 40) + t(42, 164 - i * 40, round(lo + i * (100 - lo) / 3), 9, GREY, 400, "end") for i in range(4))
    a = ax(79) + bars(v, [GREY, TEAL], x0=90, bw=60, gap=50, labels=lab, values=True, top=40, vmin=79, vmax=100)
    b = ax(0) + bars(v, [GREY, TEAL], x0=90, bw=60, gap=50, labels=lab, values=True, top=40, vmin=0, vmax=100)
    return a, b, "The axis starts at 79: a 6-point gap looks like 3 times", "The axis starts at 0: the gap looks like what it is"


PICTURES = {"talk-B2": b2, "talk-C1": c1, "talk-C4": c4, "talk-C10": c10, "talk-C11": c11, "talk-E1": e1,
            "talk-E3": e3, "talk-E4": e4, "talk-F1": f1, "talk-F5": f5,
            "paper-F2": f2, "paper-F4": c11, "paper-F6": f6, "paper-F7": e3}


def svg(fn):
    a, b, ca, cb = fn()
    panel = lambda x, g: f'<g transform="translate({x},16)">{r(0, 0, W, H, "#fff", LINE, 6)}{g}</g>'
    cap = lambda x, mark, word, c, s: t(x + 2, 226, f"{mark} {word}", 13, c, 700) + t(x + 2, 244, s, 11.5, INK)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 260" font-family="Inter,Helvetica,Arial,sans-serif">'
            f'{r(0, 0, 720, 260, "#f4f7f6", rx=10)}{panel(20, a)}{panel(370, b)}'
            f'{cap(20, "✗", "Wrong", RED, ca)}{cap(370, "✓", "Right", TEAL, cb)}</svg>')


def write_all(outdir):
    os.makedirs(outdir, exist_ok=True)
    for name, fn in PICTURES.items():
        open(f"{outdir}/{name}.svg", "w", encoding="utf8").write(svg(fn))
    return {name: fn()[2:] for name, fn in PICTURES.items()}


if __name__ == "__main__":
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    print(len(write_all(f"{here}/public/blog/research-craft/img")), "pictures written")
