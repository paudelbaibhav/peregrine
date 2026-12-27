#!/bin/bash
# One stretch of a film on one of GitHub's computers: job.sh "<options for all>" "<scene:from:to and its own options>" <folder for what comes out>
set -e; OPT="$1"; JOB="$2"; OUT="$3"; mkdir -p "$OUT"; S=${JOB%%:*}; for o in $OPT $JOB; do case $o in w=*) W=${o#w=};; h=*) H=${o#h=};; every=*) EV=${o#every=};; crf=*) CRF=${o#crf=};; spp=*) SPP=${o#spp=};; esac; done
if [ "$S" = f_hospital ]; then      # (the corridor: Blender)
  R=${JOB%% *}; A=$(echo $R | cut -d: -f2); B=$(echo $R | cut -d: -f3); pip install -q bpy==5.3.1 ; EV=${EV:-1}
  node tools/film/blender/dump.mjs f_hospital "$A" "${B:-999}" /tmp/s.json; PEOPLE=$PWD/tools/film/people/bin python3 tools/film/blender/hospital.py /tmp/s.json /tmp/pics "${W:-1920}" "${H:-1080}" "${SPP:-64}" "$EV" | grep -v '^Fra\|^Saved\|^$'
  ffmpeg -v error -y -r $((24 / EV)) -pattern_type glob -i '/tmp/pics/*.png' -c:v libx264 -preset medium -crf "${CRF:-15}" -pix_fmt yuv420p "$OUT/${S}_$(printf %04.0f "$(echo "$A * 10" | bc)").mp4"
elif [ "$S" = sound ]; then N=$(echo $JOB | cut -d: -f2); mkdir -p /tmp/snd; GLENV=$HOME/glenv PEOPLE=$PWD/tools/film/people/bin xvfb-run -a node --expose-gc tools/film/film.mjs w=64 h=36 q=medium sound=1 $N:0:1 out=/tmp/snd; cp /tmp/snd/*.json "$OUT"; ffmpeg -v error -y -f f32le -ar 48000 -ac 2 -i /tmp/snd/$N.f32 -c:a flac -sample_fmt s32 "$OUT/$N.flac"
else GLENV=$HOME/glenv PEOPLE=$PWD/tools/film/people/bin xvfb-run -a node --expose-gc tools/film/film.mjs $OPT $JOB out="$OUT"; fi; ls -la "$OUT"
