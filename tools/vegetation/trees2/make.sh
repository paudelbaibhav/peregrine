#!/bin/sh
# Every step from grown tree to game, after sprays.py and bark.py:   PY=<python with numpy, scipy, Pillow> GLENV=<folder with gl> sh make.sh <work folder with sp/ and bk/>
set -e; H=$(cd "$(dirname "$0")" && pwd); G=$(cd "$H/../../.." && pwd); W=$1
"$PY" "$H/atlas.py" leaves "$W/sp" > "$W/atlas.log"
for t in broad_3 broad_7 bush_1 bush_2 pine_1 pine_2 pine_5 sal_1; do echo $t; done | xargs -P 4 -I{} "$PY" "$H/grow.py" "$W/sp" "$W/grown" {}
xvfb-run -a node "$H/cards.mjs" "$W/grown" "$W/sp" "$W/cards"
"$PY" "$H/atlas.py" cards "$W/cards"; "$PY" "$H/atlas.py" ship "$W/sp" "$W/bk" "$W/cards" "$G/vegetation"
cp "$W"/grown/*.glb "$G/vegetation/"; "$PY" "$H/list.py" "$W/cards/cards.json" "$G/vegetation/trees.json"
