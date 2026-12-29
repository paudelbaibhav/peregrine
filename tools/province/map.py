"""The picture of map.mjs as the file the game loads: python3 tools/province/map.py"""
import os
from PIL import Image
Image.MAX_IMAGE_PIXELS = None; Image.open('/tmp/pvmap.ppm').save(os.path.join(os.path.dirname(__file__), '../../worlds/sudurpashchim/map.webp'), quality=72, method=6)
