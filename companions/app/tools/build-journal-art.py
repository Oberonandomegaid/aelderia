#!/usr/bin/env python3
"""Make the cover, contents and Library pictures from the original PNGs.

The originals (made in ChatGPT) are kept in the project files, not in this repo.
Careful: on 23 Dec 2026 the stray sun rays on the moon were painted out of the finished .webp files
(every picture here). The original PNGs still have them, so rebuilding brings them back.
Run:  python3 companions/app/tools/build-journal-art.py <folder with the PNGs>
Expected names: ys-desk-tall, ys-desk-wide, ys-journal-cover, ys-chapter-adventures, lib-hero (.png).
"""
import os, sys
from PIL import Image

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art')

# name -> (output path, width, height, quality); pictures are cropped to fill, centred
JOBS = {
    'ys-desk-tall': ('backgrounds/ys-desk-tall.webp', 768, 1152, 66),
    'ys-desk-wide': ('backgrounds/ys-desk-wide.webp', 1440, 810, 66),
    'ys-journal-cover': ('backgrounds/ys-journal-cover.webp', 680, 1020, 74),
    'ys-chapter-adventures': ('chapters/adventures.webp', 800, 500, 72),
    'lib-hero': ('backgrounds/lib-hero.webp', 1200, 800, 68),
}


def fill(im, w, h):
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))


def main(src):
    for name, (out, w, h, q) in JOBS.items():
        path = os.path.join(src, name + '.png')
        if not os.path.exists(path):
            print('missing', name)
            continue
        dest = os.path.join(ART, out)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        fill(Image.open(path).convert('RGB'), w, h).save(dest, 'WEBP', quality=q, method=6)
        print(f'{name} -> {out} {os.path.getsize(dest) // 1024} KB')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
