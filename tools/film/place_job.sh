#!/bin/bash
# one share of a film's places: tools/film/place_job.sh <film> <shots or -> <out>: writes down the acting (perform.js), asks for the shots' places (dump.js) and packs them (pack.py)
F=$1; S=$2; O=$3; R=$(cd $(dirname $0)/../..; pwd); mkdir -p $O/acts $O/places /tmp/xd /tmp/set; cd $R; export PEOPLE=$R/tools/film/people/bin
(echo "const JOB = { scene: '$F', out: '/tmp/set' };"; cat tools/film/perform.js) > /tmp/perform.js
KEEP=1 DIR=/tmp/xd GLENV=$HOME/glenv xvfb-run -a node --expose-gc --max-old-space-size=11000 tools/film/film.mjs w=960 h=540 q=ultra > /tmp/xd.log 2>&1 &
until grep -q "s ready" /tmp/xd.log; do sleep 2; kill -0 $! 2>/dev/null || { tail -20 /tmp/xd.log; exit 1; }; done; grep "s ready" /tmp/xd.log
run() { cp $1 /tmp/xd/.t; mv /tmp/xd/.t /tmp/xd/$2.js; until [ -f /tmp/xd/$2.js.out ]; do sleep 1; pgrep -f film.mjs >/dev/null || { tail -20 /tmp/xd.log; exit 1; }; done; sleep .5; cut -c1-300 /tmp/xd/$2.js.out; grep -q "^ERR" /tmp/xd/$2.js.out && exit 1; rm /tmp/xd/$2.js.out; }
run /tmp/perform.js a; gzip -c /tmp/set/$F.act.json > $O/acts/$F.act.json.gz; gzip -c /tmp/set/$F.act.bin > $O/acts/$F.act.bin.gz
[ "$S" = "-" ] && { touch /tmp/xd/quit; exit 0; }
ACTS=$O/acts python3 tools/film/blender/film.py $F cams /tmp/cams.json || exit 1
for s in ${S//,/ }; do python3 -c "import json; J=[j for j in json.load(open('/tmp/cams.json')) if j['name']=='${F}_$s']; print('const JOB = '+json.dumps(J[0])+';' if J else '')" > /tmp/j.js; [ $(wc -c < /tmp/j.js) -lt 5 ] && continue; cat tools/film/dump.js >> /tmp/j.js; run /tmp/j.js b; python3 tools/film/pack.py /tmp/set ${F}_$s $O/places 320 2>&1 | grep MB; rm -f /tmp/set/${F}_${s}*; done; touch /tmp/xd/quit
