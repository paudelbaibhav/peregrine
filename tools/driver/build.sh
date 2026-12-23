#!/bin/bash
# The whole driver from nothing. Needs: a Python 3.13 venv with bpy 5.3.1, scipy, numpy, pillow; MPFB (makehumancommunity/mpfb2) as the
# extension user_default/mpfb. Sizes of the cabin: cabin.json. The cloth takes 10 minutes and only needs redoing when the seat or the
# hands' places change by more than a few centimetres; the rest takes a minute and a half.
cd "$(dirname "$0")"; P=${PY:-../venv/bin/python}; set -e
$P s1_body.py; $P hand.py; [ "$1" = cloth ] && $P s3_cloth.py 2 b 8
$P s4_helmet.py; $P s5_uv.py; $P s6_geo.py b; $P s7_paint.py 2048; $P s8_colour.py; $P s9_export.py
