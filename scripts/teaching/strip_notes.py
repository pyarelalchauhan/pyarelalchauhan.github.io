#!/usr/bin/env python3
"""Remove the speaker notes from a browser slide deck built by build_slides_html.py.

The deck inlines the notes as a `NOTES = {...}` object and shows them in a side panel
(N key, "N · notes" button). The published copy needs neither, so this drops the data,
the panel, the button, the key binding and the panel's CSS. Usage: strip_notes.py FILE...
"""
import json
import re
import sys
from pathlib import Path

DROP_LINE_PREFIXES = (
    "#notes",
    "body.notes",
    '<aside id="notes">',
    '<button type="button" id="nt">',
    "const nt = NOTES[i];",
    "document.getElementById('notes-body')",
    "const toggleNotes =",
    "document.getElementById('nt').addEventListener",
    "else if (ev.key === 'n' || ev.key === 'N')",
)


def strip(path: Path) -> None:
    text = path.read_text(encoding="utf-8")
    at = text.find(", NOTES = ")
    if at < 0:
        print(f"{path.name}: no NOTES object found, nothing to do")
        return
    _, end = json.JSONDecoder().raw_decode(text, at + len(", NOTES = "))
    text = text[:at] + text[end:]
    kept = [ln for ln in text.split("\n") if not ln.strip().startswith(DROP_LINE_PREFIXES)]
    text = "\n".join(kept).replace(" · N notes", "")
    for token in ("NOTES", "notes-body", "toggleNotes", "id=\"nt\""):
        assert token not in text, f"{path.name}: {token} still present"
    path.write_text(text, encoding="utf-8")
    print(f"{path.name}: notes removed, {len(text)//1000} kB")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for f in sys.argv[1:]:
        strip(Path(f))
