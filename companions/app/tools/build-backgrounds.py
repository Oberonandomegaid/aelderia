#!/usr/bin/env python3
"""Make the app's background pictures (art/backgrounds/*.webp) from the original PNGs.

The originals (1024 x 1536, made in ChatGPT) are kept in the project files, not in this repo.
Careful: on 23 Dec 2026 the stray sun rays on the moon were painted out of the finished .webp files
(ap-front/table/satchel, af-* and mk-market-square). The original PNGs still have them, so rebuilding brings them back.
Run:  python3 companions/app/tools/build-backgrounds.py <folder with the PNGs>
File names follow the art brief: <app>-<view>-<setting>.png, e.g. ge-egg-tavern.png.
"""
import os, sys
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art', 'backgrounds')
W, H = 768, 1152  # sharp enough at phone sizes, light to download


def main(src):
    os.makedirs(OUT, exist_ok=True)
    for name in sorted(os.listdir(src)):
        if not name.lower().endswith('.png'):
            continue
        im = Image.open(os.path.join(src, name)).convert('RGB').resize((W, H), Image.LANCZOS)
        dest = os.path.join(OUT, name[:-4] + '.webp')
        im.save(dest, 'WEBP', quality=66, method=6)
        print(f'{name} -> {os.path.getsize(dest) // 1024} KB')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
