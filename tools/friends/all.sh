#!/bin/sh
# the light copy of every car, as another player sees it (friends.js), made again from its model, four at a time:  sh tools/friends/all.sh
for f in cars/*.js; do m=$(sed -n "s/^  model: '\.\/\(.*\)',.*/\1/p" "$f"); id=$(sed -n "s/.*id: '\([a-z]*\)', file: '$(basename "$f")'.*/\1/p" cars/index.js); [ -n "$m" ] && [ -n "$id" ] && [ "$id" != roadster ] && echo "$m cars/${id}_friend.bin friend"; done | xargs -P 4 -L 1 node tools/traffic/make_cars.mjs
