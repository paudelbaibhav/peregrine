#!/bin/sh
# the roads, then the land that carries them
cd "$(dirname "$0")/../.." && node tools/world/loop.mjs /tmp/loop.json && python3 tools/world/make_net.py && node tools/world/roadpts.mjs /tmp/net.json && python3 tools/world/make_land.py && python3 tools/world/tea.py
