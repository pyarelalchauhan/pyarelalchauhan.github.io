#!/usr/bin/env bash
# Copy the DSE411 point-transformer lectures into public/teaching/dse411.
#
# Source: the course repo (default /DATA/pyare/DSE411_3D-Deep-Learning-and-Applications).
# Published: the browser slide decks, the PTv3 explainer, the concept lessons and the
# animations. Left out on purpose: paper PDFs and lecture PDFs (the index links to arXiv
# instead), LaTeX sources, the speaker notes (stripped out of the decks), the Manning book figures (concepts/fig/book/*.png;
# the lessons show a captioned placeholder in their place) and the build tooling
# (code/, outputs/, pages/, partials/, tools/). The embedded figure rasters in the slide
# SVGs are then shrunk for the web. index.html in the destination is hand-written and is
# never touched here.
#
# Usage: scripts/teaching/build-dse411.sh [path-to-course-repo]
set -euo pipefail
SRC="${1:-/DATA/pyare/DSE411_3D-Deep-Learning-and-Applications}"
HERE="$(cd "$(dirname "$0")/../.." && pwd)"
DEST="$HERE/public/teaching/dse411"
mkdir -p "$DEST/Lectures/Supervise_Learning" "$DEST/concepts"

rsync -a --delete \
  --exclude '.DS_Store' --exclude '._*' --exclude '__pycache__' \
  --exclude 'fig/book/*.png' \
  --exclude 'code/' --exclude 'outputs/' --exclude 'pages/' --exclude 'partials/' \
  --exclude 'tools/' --exclude 'build.py' \
  "$SRC/concepts/" "$DEST/concepts/"

rsync -a --delete \
  --include 'PTv3_lecture1_slides.html' --include 'PTv3_lecture2_slides.html' \
  --include 'PTv3_explainer.html' \
  --include 'slides/***' --include 'slides_lecture2/***' \
  --exclude '*' \
  "$SRC/Lectures/Supervise_Learning/" "$DEST/Lectures/Supervise_Learning/"

python3 "$HERE/scripts/teaching/strip_notes.py" \
  "$DEST"/Lectures/Supervise_Learning/PTv3_lecture*_slides.html

python3 "$HERE/scripts/teaching/shrink_svg_rasters.py" \
  "$DEST/Lectures/Supervise_Learning/slides" "$DEST/Lectures/Supervise_Learning/slides_lecture2"

echo "published size:"; du -sh "$DEST"/* | sed 's/^/  /'
