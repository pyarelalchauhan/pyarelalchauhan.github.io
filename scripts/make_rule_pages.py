#!/usr/bin/env python3
"""Build the two standalone rule pages in public/blog/research-craft/ from the blog posts' markdown.

Usage: PRESENTATION_RULES_TOOLS=/path/to/presentation-rules/tools python3 scripts/make_rule_pages.py

The rule texts come from the two posts in content/blog/, so edit a rule there and re-run.
The talk page also takes each rule's evidence label and our keep/adapt/drop decision from the
presentation-rules tools folder (compiled_rules.json, our_rules.json, summary_data/).
Each page is one self-contained file: the two fonts in scripts/fonts/ are embedded in it.
"""
import re, json, html, glob, os, sys, base64
import rule_pictures

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = f"{SITE}/public/blog/research-craft"
PRES = os.environ.get("PRESENTATION_RULES_TOOLS") or sys.exit("set PRESENTATION_RULES_TOOLS")
SITE_URL = "https://pyarelalchauhan.github.io"


def inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r"\1", s)
    s = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)
    s = re.sub(r"\*(.+?)\*", r"<i>\1</i>", s)
    return s.strip()


SEP = "\x1f"  # marks an example or picture line nested under a rule


def examples(rest):
    """Split a rule's text into its explanation, its wrong and right examples, and its picture."""
    x, *subs = rest.split(SEP)
    ex, pic = [], None
    for s in subs:
        s = s.strip()
        m = re.match(r"!\[(.*)\]\(.*/([\w-]+\.svg)\)$", s)
        if m:
            data = base64.b64encode(open(f"{OUT}/img/{m.group(2)}", "rb").read()).decode()
            pic = {"alt": html.escape(m.group(1)), "src": "data:image/svg+xml;base64," + data}
        else:
            k, _, body = s.partition(": ")
            ex.append({"k": k[0].lower(), "t": inline(body)})
    return {"x": inline(x), **({"ex": ex} if ex else {}), **({"pic": pic} if pic else {})}


def blocks(text):
    """Split a section body into blocks: list items and paragraphs, each joined to one line."""
    out, cur = [], []
    for line in text.split("\n"):
        if not line.strip():
            if cur: out.append(" ".join(cur)); cur = []
        elif re.match(r"^\s+- (Wrong:|Right:|!\[)", line):
            cur.append(SEP + line.strip()[2:])
        elif re.match(r"^(- |\d+\. )", line):
            if cur: out.append(" ".join(cur))
            cur = [line.strip()]
        elif line.startswith(("|", ">", "#")):
            if cur: out.append(" ".join(cur)); cur = []
        else:
            cur.append(line.strip())
    if cur: out.append(" ".join(cur))
    return out


def sections(md, pat):
    parts = re.split(r"^## (.+)$", md, flags=re.M)
    for i in range(1, len(parts), 2):
        if re.match(pat, parts[i]):
            yield parts[i].strip(), parts[i + 1]


RULE = re.compile(r"^- \*\*([A-Z]{1,2}\d+)\. (.+?)\*\*\s*(.*)$")


def rules_in(body):
    rs = []
    for b in blocks(body):
        m = RULE.match(b)
        if m:
            code, title, rest = m.groups()
            assert not (rest[:1] == "," or rest[:1].islower()), f"{code}: the bold title must be a whole sentence"
            title = re.sub(r"\s*\(tested[^)]*\)", "", title)
            rs.append({"c": code, "t": inline(title), **examples(rest)})
    return rs


rule_pictures.write_all(f"{OUT}/img")


def paper():
    md = open(f"{SITE}/content/blog/paper-writing-rules.md", encoding="utf8").read()
    secs = []
    for title, body in sections(md, r"Step \d\d"):
        m = re.match(r"Step (\d\d): (.+)", title)
        job = re.search(r"\*\*The job\.\*\*\s*(.+?)\n\n", body, flags=re.S)
        srcs = re.search(r"\*\*Sources\.\*\*\s*(.+?)\n\n", body, flags=re.S)
        rs = rules_in(body)
        if m.group(1) == "11":
            para = body.split("### Paragraphs")[1].split("### Punctuation")[0]
            for i, b in enumerate([b for b in blocks(para) if b.startswith("- ")], 1):
                mm = re.match(r"^- \*\*(.+?)\*\*\s*(.*)$", b)
                rs.append({"c": f"P{i}", "t": inline(mm.group(1)), **examples(mm.group(2))})
            pun = body.split("### Punctuation")[1].split("### Parked")[0]
            for i, b in enumerate([b for b in blocks(pun) if b.startswith("- ")], 1):
                t, _, x = b[2:].partition(":")
                rs.append({"c": f"Q{i}", "t": inline(t.rstrip(".") + "."), "x": inline(x)})
        assert job, title
        secs.append({"id": m.group(1), "name": m.group(2),
                     "lead": inline(" ".join(job.group(1).split())),
                     "src": inline(" ".join(srcs.group(1).split())) if srcs else "",
                     "rules": rs})
    return {
        "key": "paper-writing-rules",
        "title": "Paper-writing rules",
        "motto": "The points are fixed. The words are variable.",
        "blurb": "Fifteen steps, from the one-sentence key point to the response to reviewers, with the rules for each.",
        "how": ["Open the step for the part of the paper you are writing, and read its job line.",
                "Check your draft against each rule. The red and green lines under a rule show the mistake and the fix. Tick a rule when you can point at the sentence that satisfies it.",
                "Not sure where to start? <b>Draw a rule</b> picks one unticked rule for you to check."],
        "unit": "Step", "post": f"{SITE_URL}/blog/paper-writing-rules",
        "sections": secs,
    }


# What we did with a rule in our own 45-minute seminar, where it was not kept as written.
OURS = {
    "A2": "One premise, carried by about three points.",
    "A5": "Our deck was cut from a larger one, so this became a check: the titles alone must tell this talk's story (C2).",
    "B2": "The roadmap comes after the motivation, and returns at each section change with the current part marked.",
    "B6": "One spoken closing line per section. No separate recap slides.",
    "B9": "The last slide closes the loop back to the opening and stays up during questions.",
    "C4": "A table counts as the graphic when the numbers are the point.",
    "C7": "At most four pointers on a slide, none wrapping to a second line.",
    "C8": "The sentence title already does this, and as a separate rule it pulls towards more text.",
    "C9": "Settled once by the theme, not slide by slide.",
    "C15": "Institute branding stays where the theme puts it; the evidence against a logo is weak.",
    "D1": "Stated as a share of the slide: nothing under about 1/22 of its height, which is 24 point on a standard slide.",
    "D3": "A dark ground is allowed for 3D renders and video, with light labels.",
    "E6": "Panels stay together when comparing them is the message, as in a before and after.",
    "E9": "Only the large results tables qualify.",
    "F2": "Used for our own charts. A dataset's published class colours stay as published, always with labels.",
    "F3": "The sources' advice on microscopy images is left out.",
    "G1": "Count ideas, not slides or build steps: about one idea per minute.",
    "G2": "A rehearsed time of at most 40 of the 45 minutes, with two or three slides marked as skippable.",
    "I3": "The mark is already on the slide, so no laser is needed.",
    "I8": "Tested in lessons, and not suited to a committee seminar.",
    "J2": "One author's remark, and J1 covers it.",
    "J4": "Tested on the real machine in the real room. A PDF and a copy with embedded video are the fallbacks.",
}
# What the evidence does and does not show.
EVID = {
    "A2": "Bourne says three points. Peyton Jones and Lortie say one.",
    "A4": "The study is a survey of what annoys audiences, not a test of what helps them understand.",
    "C1": "One experiment, and it changed four things at once: sentence title, graphic in place of bullets, half the words, stepwise reveals. Understanding of the process improved; recall of plain facts did not.",
    "C4": "Tested as part of the same package as C1, so its separate effect is unknown.",
    "C5": "The effect of removing text is small, and reverses for short text and for second-language listeners. A rule against sentences, not against words.",
    "C7": "The numbers are rules of thumb. Six traces to a TEDx talk, four to one reading of working-memory research.",
    "C10": "The best-supported design rule here: pooled effects of 0.72 and 0.63 in teaching materials.",
    "C11": "Added objects such as pointing hands lowered scores in three cited studies, so prefer a highlight.",
    "C12": "Peyton Jones would reveal stepwise only for a punchline or a staged process.",
    "C15": "The evidence against a static logo is weak (effect 0.19).",
    "D1": "Sources range from over 20 point to 28. 24 is kept as the floor for everything.",
    "E8": "Segmenting has pooled evidence in teaching materials: 0.35 on transfer, 0.42 on retention.",
    "E9": "Written for five-minute talks, where the limit is one such slide.",
    "F3": "About 8% of men and 0.5% of women have a colour-vision deficiency.",
    "G1": "The sources disagree on the number. Settle it by timing a rehearsal.",
    "H1": "From a survey in which unrehearsed speakers were among the reported annoyances.",
    "H6": "People picked the better of two slides about 80% of the time, but gave a correct reason only two-thirds of the time.",
    "I1": "From a survey: reading word for word is one of the three flaws audiences find most annoying.",
    "I8": "Tested in lessons, not in research talks.",
    "J4": "From a survey in which equipment failure was among the reported annoyances.",
}
SURVEY = {"A4", "H1", "I1", "J4"}


def talk():
    md = open(f"{SITE}/content/blog/presentation-rules.md", encoding="utf8").read()
    ours = json.load(open(f"{PRES}/our_rules.json"))["rules"]
    comp = json.load(open(f"{PRES}/compiled_rules.json"))
    src = {}
    for f in glob.glob(f"{PRES}/summary_data/*.json"):
        d = json.load(open(f))
        for i, r, w, b in d["rules"]:
            src[i] = (b, d["n"])
    order = ["Tested", "Evidence cited", "Consensus", "Experience"]
    secs = []
    for title, body in sections(md, r"[A-J]\. "):
        lead = re.search(r"^\*(.+?)\*", body.strip())
        rs = rules_in(body)
        for r in rs:
            c = r["c"]
            frm = next(x["from"] for t in comp["themes"] for x in t["rules"] if x["id"] == c)
            b = min((src[i][0] for i in frm), key=order.index)
            r["lv"] = 4 - order.index(b)
            r["b"] = "Tested by survey" if c in SURVEY else b
            r["n"] = len({src[i][1] for i in frm})
            r["d"] = ours[c]["d"]
            assert (r["d"] == "keep") == (c not in OURS), c
            if c in OURS: r["o"] = html.escape(OURS[c], quote=False)
            if c in EVID: r["e"] = html.escape(EVID[c], quote=False)
        secs.append({"id": title[0], "name": title[3:], "lead": inline(lead.group(1)), "src": "", "rules": rs})
    assert not (set(OURS) | set(EVID)) - {r["c"] for s in secs for r in s["rules"]}
    return {
        "key": "presentation-rules",
        "title": "Research-talk rules",
        "motto": "Say less. Show what you say.",
        "blurb": "Seventy-six rules from nineteen sources, in ten themes. Each rule shows how well it is supported, and what we changed for our own 45-minute seminar.",
        "how": ["Use themes A and B before you make slides, C to F while you build them, and G to J in the last week.",
                "Go through the deck slide by slide. The red and green examples and the pictures show the mistake and the fix. Tick a rule when every slide passes it.",
                "Not sure where to start? <b>Draw a rule</b> picks one unticked rule for you to check."],
        "unit": "Theme", "post": f"{SITE_URL}/blog/presentation-rules",
        "evidence": True, "sections": secs,
    }


TEMPLATE = r"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>__TITLE__</title>
<style>
@font-face{font-family:Lora;font-weight:400 700;font-style:normal;font-display:swap;src:url(data:font/woff2;base64,__LORA__) format("woff2")}
@font-face{font-family:Inter;font-weight:100 900;font-style:normal;font-display:swap;src:url(data:font/woff2;base64,__INTER__) format("woff2")}
:root{
  --page:#ffffff;--rail:#eef3f1;--ink:#14201c;--body:#2f3b37;--quiet:#5d6b66;--rule:#d5dedb;
  --teal:#0f766e;--teal-soft:#d9efeb;--mark:#ffe45c;--pencil:#b93a2c;--field:#f6f9f8;--wrong:#fbeeeb;
  --serif:Lora,"Iowan Old Style",Charter,Georgia,serif;--sans:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
}
@media (prefers-color-scheme:dark){:root{
  --page:#0f1513;--rail:#151d1a;--ink:#edf2ef;--body:#cbd5d0;--quiet:#93a19b;--rule:#2a3531;
  --teal:#5eead4;--teal-soft:#16332e;--mark:#8a7400;--pencil:#f08a7a;--field:#151d1a;--wrong:#34201c;
}}
*{box-sizing:border-box}
[hidden]{display:none!important}
html{scroll-behavior:smooth;scroll-padding-top:84px}
body{margin:0;background:var(--page);color:var(--ink);font:400 15px/1.5 var(--sans);-webkit-font-smoothing:antialiased}
button,input{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--teal);outline-offset:2px;border-radius:4px}
.app{display:grid;grid-template-columns:272px minmax(0,1fr);min-height:100vh}

/* index rail */
.rail{background:var(--rail);position:sticky;top:0;height:100vh;overflow-y:auto;padding:28px 18px 24px 24px;border-right:1px solid var(--rule)}
.rail .name{font:700 19px/1.2 var(--serif);margin:0}
.total{margin:14px 0 20px}
.total b{font:600 13px/1 var(--sans);font-variant-numeric:tabular-nums}
.total span{color:var(--quiet);font-size:13px}
.bar{height:6px;border-radius:6px;background:var(--rule);margin-top:8px;overflow:hidden}
.bar i{display:block;height:100%;width:0;background:var(--teal);transition:width .3s}
.rail ol{list-style:none;margin:0;padding:0}
.rail a{display:grid;grid-template-columns:30px 1fr auto;gap:4px;align-items:baseline;padding:7px 10px;margin:1px 0 1px -10px;border-radius:8px;color:var(--body);text-decoration:none;font-size:14px}
.rail a:hover{background:var(--page)}
.rail a.on{background:var(--page);color:var(--ink);font-weight:600;box-shadow:inset 3px 0 0 var(--teal)}
.rail a .k{font-weight:600;color:var(--teal);font-variant-numeric:tabular-nums}
.rail a .n{font-size:12px;color:var(--quiet);font-variant-numeric:tabular-nums}
.rail a.full .n{color:var(--teal);font-weight:600}
.rail .help{margin:22px 0 0;font-size:13px;line-height:1.55;color:var(--body)}
.rail .help a{display:inline;padding:0;margin:0;color:var(--teal);text-decoration:underline;font-size:inherit}
kbd{font:600 11px/1 var(--sans);border:1px solid var(--rule);border-bottom-width:2px;border-radius:4px;padding:2px 5px;background:var(--page)}

/* reading column */
main{padding:0 clamp(20px,5vw,72px) 80px;min-width:0}
.col{max-width:740px}
.head{padding:64px 0 30px}
h1{font:700 clamp(40px,6.2vw,68px)/1 var(--serif);letter-spacing:-.02em;margin:0}
.motto{font:500 clamp(19px,2.4vw,24px)/1.35 var(--serif);margin:26px 0 0}
.motto span{background:linear-gradient(transparent 58%,var(--mark) 58%,var(--mark) 92%,transparent 92%);padding:0 3px;margin:0 -3px}
.blurb{font:400 18px/1.6 var(--serif);color:var(--body);margin:22px 0 0;max-width:60ch}
.how{margin:22px 0 0;padding:14px 18px 14px 40px;background:var(--rail);border-radius:10px;font:400 15px/1.55 var(--sans);color:var(--body);max-width:62ch}
.how li{padding-left:4px}.how li+li{margin-top:6px}.how li::marker{font-weight:700;color:var(--teal)}.how b{color:var(--ink);font-weight:600}
.keyhead{margin:22px 0 0;font-size:13.5px;color:var(--quiet)}
.keyrow{display:flex;flex-wrap:wrap;gap:8px 22px;margin:8px 0 0;font-size:13.5px;color:var(--quiet)}
.keyrow span{display:inline-flex;align-items:center;gap:7px}

.tools{position:sticky;top:0;z-index:4;background:var(--page);padding:12px 0;border-bottom:1px solid var(--rule);display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.tools input[type=search]{flex:1 1 200px;min-width:0;height:38px;padding:0 14px;border:1px solid var(--rule);border-radius:8px;background:var(--field)}
.btn{height:38px;padding:0 13px;border:1px solid var(--rule);border-radius:8px;background:var(--page);font-weight:600;font-size:13.5px;cursor:pointer;white-space:nowrap;text-decoration:none;display:inline-flex;align-items:center;color:var(--ink)}
.btn:hover{border-color:var(--teal)}
.btn[aria-pressed=true]{background:var(--teal-soft);border-color:var(--teal);color:var(--teal)}
.btn.go{background:var(--teal);border-color:var(--teal);color:var(--page)}
.more{position:relative}
.more menu{position:absolute;right:0;top:44px;margin:0;padding:6px;list-style:none;background:var(--page);border:1px solid var(--rule);border-radius:10px;box-shadow:0 12px 30px rgba(15,40,35,.16);min-width:190px;display:none}
.more.open menu{display:block}
.more menu button,.more menu a{display:block;width:100%;text-align:left;padding:9px 10px;border:0;border-radius:6px;background:none;font-size:14px;cursor:pointer;text-decoration:none;color:var(--ink)}
.more menu button:hover,.more menu a:hover{background:var(--rail)}

/* a step or theme */
.sec{padding:52px 0 0}
.sechead{display:grid;grid-template-columns:auto 1fr;column-gap:18px;align-items:end;padding-bottom:16px;border-bottom:2px solid var(--ink)}
.num{font:700 64px/.82 var(--serif);color:var(--teal);letter-spacing:-.03em}
.sechead h2{font:700 30px/1.1 var(--serif);margin:0;letter-spacing:-.01em}
.sechead .sub{font-size:13px;color:var(--quiet);margin:0 0 4px;font-variant-numeric:tabular-nums}
.lead{font:400 18px/1.6 var(--serif);color:var(--body);margin:16px 0 0}
.src{font-size:13px;line-height:1.55;color:var(--quiet);margin:10px 0 0}
.src i{font-style:normal}

/* one rule */
.rules{list-style:none;margin:10px 0 0;padding:0}
.r{display:grid;grid-template-columns:28px 46px minmax(0,1fr);column-gap:8px;padding:20px 0 21px;border-bottom:1px solid var(--rule)}
.r input{appearance:none;width:22px;height:22px;margin:3px 0 0;border:1.5px solid var(--quiet);border-radius:5px;background:var(--page);cursor:pointer;display:grid;place-content:center}
.r input:hover{border-color:var(--teal)}
.r input:checked{background:var(--teal);border-color:var(--teal)}
.r input:checked::after{content:"";width:11px;height:6px;border:solid var(--page);border-width:0 0 2.5px 2.5px;transform:translateY(-1.5px) rotate(-45deg)}
.code{font:600 14px/28px var(--sans);color:var(--teal);font-variant-numeric:tabular-nums}
.r h3{font:600 20px/1.4 var(--serif);margin:0;letter-spacing:-.005em}
.r h3 label{cursor:pointer;background:linear-gradient(var(--mark),var(--mark)) no-repeat 0 62%/0% 46%;transition:background-size .45s cubic-bezier(.3,.7,.2,1);box-decoration-break:clone;-webkit-box-decoration-break:clone;padding:0 2px;margin:0 -2px}
.r.done h3 label{background-size:100% 46%}
.r p{font:400 17px/1.62 var(--serif);color:var(--body);margin:7px 0 0;max-width:64ch}
.r p i{font-style:italic}
.r:last-child{border-bottom:0}
.meta{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;margin-top:11px;font-size:13px;color:var(--quiet)}
.ev{display:inline-flex;align-items:center;gap:7px;font-weight:600;color:var(--body)}
.pips{display:inline-flex;gap:3px}
.pips i{width:7px;height:13px;border-radius:2px;border:1.5px solid var(--teal)}
.pips i.f{background:var(--teal)}
.r p.note{margin:9px 0 0;padding:0 0 0 12px;border-left:2px solid var(--rule);font:400 14px/1.55 var(--sans);color:var(--body);max-width:66ch}
.note b{font-weight:600;color:var(--ink)}
.note.ours{border-color:var(--teal)}
.note.drop{border-color:var(--pencil)}
.note.drop b{color:var(--pencil)}

.ex{display:grid;gap:5px;margin:12px 0 0;max-width:66ch}
.ex div{display:grid;grid-template-columns:76px 1fr;gap:4px;font:400 14.5px/1.5 var(--sans);color:var(--ink);padding:7px 12px 7px 10px;border-left:3px solid var(--pencil);border-radius:0 6px 6px 0;background:var(--wrong)}
.ex div b{font-weight:700;color:var(--pencil);white-space:nowrap}
.ex div.g{border-color:var(--teal);background:var(--teal-soft)}
.ex div.g b{color:var(--teal)}
.picwrap{overflow-x:auto;margin:12px 0 0;max-width:640px}
.pic{display:block;width:100%;min-width:600px;height:auto;border:1px solid var(--rule);border-radius:10px}
.titles .ex,.titles .picwrap{display:none}

/* titles-only view */
.titles .r{padding:11px 0}
.titles .r p,.titles .meta,.titles .lead,.titles .src{display:none}
.titles .r h3{font-size:17.5px}
.titles .sec{padding-top:36px}

.empty{display:none;padding:60px 0;font:400 18px/1.5 var(--serif);color:var(--quiet)}
footer{margin-top:64px;padding-top:18px;border-top:2px solid var(--ink);font-size:13.5px;color:var(--quiet);max-width:740px}
footer a{color:var(--teal)}

/* the drawn rule */
dialog{border:0;padding:0;border-radius:6px;width:min(600px,92vw);background:var(--page);color:var(--ink);box-shadow:0 30px 80px rgba(8,30,26,.45)}
dialog::backdrop{background:rgba(10,24,21,.6)}
.drawn{padding:30px 34px 26px;animation:deal .32s cubic-bezier(.2,.8,.2,1)}
@keyframes deal{from{transform:translateY(18px) rotate(-1.5deg);opacity:0}}
.drawn .where{font-size:13.5px;color:var(--quiet);margin:0;display:flex;justify-content:space-between;border-bottom:2px solid var(--pencil);padding-bottom:10px}
.drawn .where b{color:var(--teal);font-weight:600}
.drawn h3{font:700 28px/1.28 var(--serif);margin:22px 0 0;letter-spacing:-.01em}
.drawn p{font:400 18px/1.6 var(--serif);color:var(--body);margin:14px 0 0}
.drawn .acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:26px}

@media (max-width:900px){
  .app{display:block}
  .rail{position:sticky;top:0;z-index:5;height:auto;padding:10px 14px;border-right:0;border-bottom:1px solid var(--rule);display:flex;gap:12px;align-items:center;overflow:hidden}
  .rail .name,.rail .help,.total span,.bar{display:none}
  .total{margin:0;white-space:nowrap}
  .rail ol{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;flex:1}
  .rail a{display:flex;gap:6px;margin:0;white-space:nowrap;padding:6px 10px}
  .rail a .n{display:none}
  .rail a.on{box-shadow:inset 0 -3px 0 var(--teal)}
  .tools{position:static}
  .head{padding-top:36px}
  html{scroll-padding-top:60px}
  .r{grid-template-columns:28px minmax(0,1fr)}
  .code{grid-column:2;line-height:1.2;margin-top:6px}
  .r>div{grid-column:2}
  .num{font-size:48px}.sechead h2{font-size:25px}
}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}html{scroll-behavior:auto}}
@media print{
  .rail,.tools,dialog{display:none!important}.app{display:block}main{padding:0}
  body{font-size:11pt}.head{padding-top:0}.r{break-inside:avoid;padding:9pt 0}.sechead{break-after:avoid}
  .r h3{font-size:12.5pt}.r p{font-size:10.5pt}.r input{border-color:#000}
}
</style>
</head>
<body>
<div class="app">
<nav class="rail" aria-label="Sections">
  <p class="name" id="rname"></p>
  <div class="total"><b id="count"></b> <span>rules ticked</span><div class="bar"><i id="meter"></i></div></div>
  <ol id="index"></ol>
  <p class="help">Your ticks are saved in this browser, on this device only.<br><br>Keys: <kbd>/</kbd> search &nbsp; <kbd>D</kbd> draw a rule<br><br><span id="postlink"></span></p>
</nav>
<main>
  <div class="col">
    <header class="head">
      <h1 id="title"></h1>
      <p class="motto"><span id="motto"></span></p>
      <p class="blurb" id="blurb"></p>
      <ol class="how" id="how"></ol>
      <p class="keyhead" id="keyhead" hidden>The bars under each rule show its strongest support:</p>
      <div class="keyrow" id="key"></div>
    </header>
    <div class="tools">
      <input type="search" id="q" placeholder="Search the rules" aria-label="Search the rules">
      <button class="btn go" id="drawBtn" title="Show one unticked rule, picked at random">Draw a rule</button>
      <button class="btn" id="titlesBtn" aria-pressed="false" title="Hide the explanations and show one line per rule">Titles only</button>
      <button class="btn" id="testedBtn" aria-pressed="false" hidden title="Show only the rules that a study has tested">Tested only</button>
      <div class="more" id="more">
        <button class="btn" id="moreBtn" aria-haspopup="true" aria-expanded="false">More options</button>
        <menu>
          <li><button id="hideBtn">Hide ticked rules</button></li>
          <li><button id="printBtn">Print</button></li>
          <li><a id="dl" download>Download this page</a></li>
          <li><button id="resetBtn">Clear all ticks</button></li>
        </menu>
      </div>
    </div>
    <div id="body"></div>
    <p class="empty" id="empty">No rule matches. Clear the search, or switch off a filter.</p>
    <footer><span id="foot"></span> This file works offline: save it and open it anywhere.</footer>
  </div>
</main>
</div>
<dialog id="dlg" aria-label="A rule drawn at random"><div class="drawn" id="drawn"></div></dialog>
<script id="data" type="application/json">__DATA__</script>
<script>
const D = JSON.parse(document.getElementById('data').textContent);
const KEY = 'rules:' + D.key, $ = id => document.getElementById(id);
let done = new Set(JSON.parse(localStorage.getItem(KEY) || '[]'));
let hide = false, testedOnly = false;
const all = D.sections.flatMap(s => s.rules.map(r => ({...r, s})));
const plain = h => h.replace(/<[^>]+>/g, '');

document.title = D.title;
$('title').textContent = $('rname').textContent = D.title;
$('motto').textContent = D.motto; $('blurb').textContent = D.blurb;
$('how').innerHTML = D.how.map(h => '<li>' + h + '</li>').join('');
$('postlink').innerHTML = $('foot').innerHTML = 'The reasons and sources are in <a href="' + D.post + '">the full post</a>.';
$('dl').href = location.href.split('#')[0].split('?')[0]; $('dl').download = D.key + '.html';

const pips = lv => '<span class="pips" aria-hidden="true">' + [1,2,3,4].map(i => `<i class="${i<=lv?'f':''}"></i>`).join('') + '</span>';
if (D.evidence) {
  $('testedBtn').hidden = false; $('keyhead').hidden = false;
  $('key').innerHTML = [[4,'Tested: a study was run'],[3,'Evidence cited: points to research'],[2,'Consensus: common advice'],[1,'Experience: the authors\' advice only']]
    .map(([l,t]) => `<span>${pips(l)}${t}</span>`).join('');
}
function extras(r){
  let h = '';
  if (r.ex) h += '<div class="ex">' + r.ex.map(e => e.k === 'w' ? `<div><b>✗ Wrong</b><span>${e.t}</span></div>` : `<div class="g"><b>✓ Right</b><span>${e.t}</span></div>`).join('') + '</div>';
  if (r.pic) h += `<div class="picwrap" tabindex="0"><img class="pic" alt="${r.pic.alt}" src="${r.pic.src}"></div>`;
  if (r.b) h += `<div class="meta"><span class="ev">${pips(r.lv)}${r.b}</span><span>${r.n} source${r.n>1?'s':''}</span></div>`;
  if (r.e) h += `<p class="note"><b>Evidence.</b> ${r.e}</p>`;
  if (r.o) h += r.d === 'drop' ? `<p class="note drop"><b>We dropped it.</b> ${r.o}</p>` : `<p class="note ours"><b>In our talk.</b> ${r.o}</p>`;
  return h;
}
$('index').innerHTML = D.sections.map(s =>
  `<li><a href="#s-${s.id}" id="ix-${s.id}"><span class="k">${s.id}</span><span>${s.name}</span><span class="n" id="n-${s.id}"></span></a></li>`).join('');
$('body').innerHTML = D.sections.map(s => `
  <section class="sec" id="s-${s.id}" aria-labelledby="h-${s.id}">
    <div class="sechead"><span class="num" aria-hidden="true">${s.id}</span>
      <div><p class="sub">${D.unit} ${s.id}, ${s.rules.length} rules</p><h2 id="h-${s.id}">${s.name}</h2></div></div>
    ${s.lead ? `<p class="lead">${s.lead}</p>` : ''}${s.src ? `<p class="src">Sources: ${s.src}</p>` : ''}
    <ol class="rules">${s.rules.map(r => `
      <li class="r" id="r-${r.c}">
        <input type="checkbox" id="c-${r.c}" data-c="${r.c}" aria-label="${r.c} checked">
        <span class="code">${r.c}</span>
        <div><h3><label for="c-${r.c}">${r.t}</label></h3>${r.x ? `<p>${r.x}</p>` : ''}${extras(r)}</div>
      </li>`).join('')}</ol>
  </section>`).join('');

function apply(){
  const q = $('q').value.trim().toLowerCase();
  let shown = 0;
  D.sections.forEach(s => {
    let n = 0, d = 0;
    s.rules.forEach(r => {
      const el = $('r-' + r.c), isDone = done.has(r.c);
      if (isDone) d++;
      el.classList.toggle('done', isDone); $('c-' + r.c).checked = isDone;
      const text = plain([r.c, r.t, r.x, r.b||'', r.e||'', r.o||'', ...(r.ex||[]).map(e => e.t)].join(' ')).toLowerCase();
      const ok = (!q || text.includes(q)) && !(hide && isDone) && !(testedOnly && r.lv !== 4);
      el.hidden = !ok; if (ok) n++;
    });
    $('s-' + s.id).hidden = n === 0; shown += n;
    $('n-' + s.id).textContent = d + '/' + s.rules.length;
    $('ix-' + s.id).classList.toggle('full', d === s.rules.length);
  });
  $('empty').style.display = shown ? 'none' : 'block';
  $('count').textContent = done.size + ' of ' + all.length;
  $('meter').style.width = (100 * done.size / all.length) + '%';
}
const save = () => localStorage.setItem(KEY, JSON.stringify([...done]));
function draw(){
  let pool = all.filter(r => !done.has(r.c) && !(testedOnly && r.lv !== 4));
  if (!pool.length) pool = all;
  const r = pool[Math.floor(Math.random() * pool.length)];
  $('drawn').innerHTML = `<p class="where"><span>${D.unit} ${r.s.id}, ${r.s.name}</span><b>${r.c}</b></p>
    <h3>${r.t}</h3>${r.x ? `<p>${r.x}</p>` : ''}${r.ex ? '<div class="ex">' + r.ex.map(e => e.k === 'w' ? `<div><b>✗ Wrong</b><span>${e.t}</span></div>` : `<div class="g"><b>✓ Right</b><span>${e.t}</span></div>`).join('') + '</div>' : ''}
    <div class="acts"><button class="btn" id="goto">Show in list</button><button class="btn" id="tick">Tick this rule</button><button class="btn go" id="again">Draw another</button></div>`;
  const dlg = $('dlg'); if (!dlg.open) dlg.showModal();
  $('drawn').style.animation = 'none'; void $('drawn').offsetWidth; $('drawn').style.animation = '';
  $('again').onclick = draw;
  $('tick').onclick = () => { done.add(r.c); save(); apply(); draw(); };
  $('goto').onclick = () => { dlg.close(); $('r-' + r.c).scrollIntoView({block: 'center'}); $('c-' + r.c).focus(); };
}
apply();
$('body').addEventListener('change', e => { const c = e.target.dataset.c; if (!c) return;
  e.target.checked ? done.add(c) : done.delete(c); save(); apply(); });
$('q').addEventListener('input', apply);
$('drawBtn').onclick = draw;
const toggle = (id, fn) => $(id).onclick = e => { const v = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', v); fn(v); };
toggle('titlesBtn', v => document.body.classList.toggle('titles', v));
toggle('testedBtn', v => { testedOnly = v; apply(); });
$('moreBtn').onclick = () => { const o = $('more').classList.toggle('open'); $('moreBtn').setAttribute('aria-expanded', o); };
document.addEventListener('click', e => { if (!$('more').contains(e.target)) $('more').classList.remove('open'); });
$('hideBtn').onclick = e => { hide = !hide; e.target.textContent = hide ? 'Show ticked rules' : 'Hide ticked rules'; apply(); };
$('printBtn').onclick = () => window.print();
$('resetBtn').onclick = () => { if (done.size && confirm('Clear all ' + done.size + ' ticks?')) { done.clear(); save(); apply(); } };
$('dlg').addEventListener('click', e => { if (e.target === $('dlg')) $('dlg').close(); });
document.addEventListener('keydown', e => {
  if (e.target.matches('input[type=search]') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === '/') { e.preventDefault(); $('q').focus(); }
  if (e.key === 'd' || e.key === 'D') { e.preventDefault(); draw(); }
});
const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) {
  document.querySelectorAll('.rail a.on').forEach(a => a.classList.remove('on'));
  const a = $('ix-' + e.target.id.slice(2)); a.classList.add('on');
  if (innerWidth <= 900) a.scrollIntoView({block: 'nearest', inline: 'center'});
}}), {rootMargin: '-15% 0px -75% 0px'});
D.sections.forEach(s => spy.observe($('s-' + s.id)));
</script>
</body>
</html>
"""

b64 = lambda f: base64.b64encode(open(f"{SITE}/scripts/fonts/{f}", "rb").read()).decode()
os.makedirs(OUT, exist_ok=True)
for d in (paper(), talk()):
    n = sum(len(s["rules"]) for s in d["sections"])
    empty = [r["c"] for s in d["sections"] for r in s["rules"] if not r["x"]]
    page = (TEMPLATE.replace("__TITLE__", d["title"])
            .replace("__LORA__", b64("lora-latin.woff2")).replace("__INTER__", b64("inter-latin.woff2"))
            .replace("__DATA__", json.dumps(d, ensure_ascii=False).replace("</", "<\\/")))
    p = f"{OUT}/{d['key']}.html"
    open(p, "w", encoding="utf8").write(page)
    print(f"{d['key']}.html: {len(d['sections'])} sections, {n} rules, {len(page)//1024} KB; no explanation: {empty or 'none'}")
