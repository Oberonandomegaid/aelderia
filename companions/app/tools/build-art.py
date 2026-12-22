#!/usr/bin/env python3
"""Make the app's small picture files from art that already exists.

Sources: pictures in this repository (one-shots, god symbols) and the pictures already
used in the three companion books (the author's public image repositories, linked from
companions/*/homebrewery-source.md). Output: companions/app/art/*.webp, sized for phones.

Run from the repository root:  python3 companions/app/tools/build-art.py
Needs Pillow with WebP. Downloads book pictures into a temporary folder.
"""
import io, os, sys, tempfile, urllib.request
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
OUT = os.path.join(ROOT, 'companions', 'app', 'art')
CACHE = os.path.join(tempfile.gettempdir(), 'ys-art-src')

GE = 'https://raw.githubusercontent.com/Omegaoliverid/Public-images/main/Genesis-Eggs/'
AF = 'https://raw.githubusercontent.com/Omegaoliverid/Arcane-Forge-/929584c986ec54a4163f99de0b38b8aff455d61a/'
AP = 'https://raw.githubusercontent.com/Omegaoliverid/Ampersand-s-Apothecary/52ab9f0ae9aedf06de291046c81bc2611d183a48/'


def src(ref):
    """A repo path, or a URL (downloaded once)."""
    if not ref.startswith('http'):
        return Image.open(os.path.join(ROOT, ref))
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, ref.rsplit('/', 1)[1])
    if not os.path.exists(p):
        with urllib.request.urlopen(ref) as r, open(p, 'wb') as f:
            f.write(r.read())
    return Image.open(p)


def find_url(book, name):
    """Book picture URLs live in the book's source; look one up by file name."""
    import re
    text = open(os.path.join(ROOT, 'companions', book, 'homebrewery-source.md'), encoding='utf-8').read()
    m = re.search(r'https://[^)\s"\']+/' + re.escape(name), text)
    if not m:
        sys.exit(f'Not found in {book}: {name}')
    return m.group(0)


def fit(im, w, h, focus=(0.5, 0.5)):
    """Crop to w:h around a focus point, then resize."""
    im = im.convert('RGBA') if im.mode in ('RGBA', 'LA', 'P') else im.convert('RGB')
    sw, sh = im.size
    target = w / h
    if sw / sh > target:
        cw, ch = int(sh * target), sh
    else:
        cw, ch = sw, int(sw / target)
    x = int(max(0, min(sw - cw, focus[0] * sw - cw / 2)))
    y = int(max(0, min(sh - ch, focus[1] * sh - ch / 2)))
    return im.crop((x, y, x + cw, y + ch)).resize((w, h), Image.LANCZOS)


def save(im, rel, q=72):
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    im.save(p, 'WEBP', quality=q, method=6)
    print(f'{rel}: {os.path.getsize(p) // 1024} KB')


WIDE = (800, 500)  # 16:10 door and chapter pictures

# ---------- Contents page: one picture per chapter ----------
save(fit(src(find_url('genesis-eggs', 'cover-elemental-egg.png')), *WIDE, (0.5, 0.42)), 'chapters/genesis-egg.webp')
save(fit(src(find_url('arcane-forge', 'af-16-1.jpg')), *WIDE), 'chapters/arcane-forge.webp')
save(fit(src('oneshots/this-and-that/img/amp-counter.jpg'), *WIDE), 'chapters/apothecaria.webp')
save(fit(src('oneshots/great-archives/egg/img/archives-bg.webp'), *WIDE, (0.5, 0.4)), 'chapters/annals.webp')
# The Hallowed Halls: four of the approved god symbols in a square block, so the phone's square crop shows all four.
row = Image.new('RGB', WIDE, (20, 15, 10))
for i, g in enumerate(['aurelune', 'isthara', 'sylvara', 'thalvyr']):
    s = src(f'companions/app/rooms/halls-art/{g}.jpg').convert('RGB').resize((210, 210), Image.LANCZOS)
    row.paste(s, (185 + (i % 2) * 220, 30 + (i // 2) * 220))
save(row, 'chapters/hallowed-halls.webp')

# ---------- Room doors ----------
save(fit(src(find_url('arcane-forge', 'af-15-v2.jpg')), *WIDE), 'doors/forge.webp')
save(fit(src(find_url('arcane-forge', 'af-35.jpg')), *WIDE, (0.5, 0.45)), 'doors/armoury.webp')
save(fit(src(find_url('arcane-forge', 'af-13.jpg')), *WIDE, (0.5, 0.55)), 'doors/inventory.webp')
save(fit(src('oneshots/this-and-that/img/amp-workbench.jpg'), 1000, 400), 'doors/table.webp')
save(fit(src(find_url('apothecaria', 'apo-harvest.jpg')), *WIDE), 'doors/satchel.webp')
save(fit(src(find_url('apothecaria', 'apo-herbarium.jpg')), *WIDE), 'doors/diary.webp')

# ---------- Genesis eggs that match an Aspect (3:4) ----------
EGG = (450, 600)
save(fit(src('oneshots/great-archives/egg/img/egg.webp'), *EGG), 'eggs/fire.webp')
for aspect, name, focus in [
    ('infernal', 'vexigar-egg.jpg', (0.5, 0.5)),
    ('celestial', 'seraphiel-crystal.jpg', (0.5, 0.5)),
    ('dream', 'somnius-egg.jpg', (0.5, 0.5)),
    ('illusion', 'mirrith-egg.jpg', (0.5, 0.5)),
    ('chrono', 'chronis-egg.jpg', (0.5, 0.5)),
]:
    save(fit(src(find_url('genesis-eggs', name)), *EGG, focus), f'eggs/{aspect}.webp')

# ---------- Book samples ----------
save(fit(src(find_url('genesis-eggs', 'bramblegut-adult.png')), 600, 450, (0.5, 0.3)), 'samples/bramblegut.webp')
save(fit(src(find_url('arcane-forge', 'af-18.jpg')), 600, 450), 'samples/giantbreakers-wrath.webp')
save(fit(src(find_url('apothecaria', 'apo-mishap.jpg')), *WIDE), 'samples/mishap.webp')

# ---------- Apothecaria plant plates (2:3), two per affinity ----------
PLANTS = ['Pyrebark', 'Flameleaf', 'Snowmoss', 'Rimevine', 'Flashthorn', 'Thunderbloom', 'Wanevine', 'Gravepetal',
          'Aurastem', 'Dawnsroot', 'Mistspores', 'Lucid Bulb', 'Stoneleaf', 'Marblepod', 'Lagoon Thorn', 'Mistleaf',
          'Windreed Thorn', 'Skywhorl Petal', 'Nightfang Root', 'Weepblossom', 'Bloodberry', 'Hellsap', 'Umbral Bloom',
          'Thoughtseed', 'Mystvine', 'Manaberry']
slug = lambda t: ''.join(c if c.isalnum() else '-' for c in t.lower()).strip('-')
for i, name in enumerate(PLANTS):
    save(fit(src(find_url('apothecaria', f'apo-{15 + i}.jpg')), 400, 600), f'plants/{slug(name)}.webp', q=70)

# ---------- Library: book covers (2:3), the same pictures the history pages use ----------
COVERS = {
    'great-archives': 'cover.jpg', 'dead-shall-rise': 'cover.jpg', 'fortress-that-walked': 'cover.jpg',
    'last-breath-of-mercy': 'cover.jpg', 'drowned-bell': 'cover.jpg', 'hollow-chain': 'cover.jpg',
    'brewmasters-debt': 'cover.jpg', 'sky-that-failed': 'cover.jpg', 'monolith-beneath-ice': 'cover.jpg',
    'library-childhood-dreams': 'cover.jpg', 'thirteenth-tide': 'cover.jpg', 'valtair-inheritance': 'cover.jpg',
    'prison-without-doors': 'full-port.jpg', 'crimson-dawn': 'cover.jpg', 'hangover-in-hell': 'cover.jpg',
    'isoldes-vigilance': 'cover.jpg', 'lunar-wolf': 'cover.jpg', 'singing-bone': 'cover.jpg',
    'this-and-that': 'cover.jpg', 'troll-bridge': 'cover.jpg',
}
COVER = (240, 360)
for pid, f in COVERS.items():
    save(fit(src(f'oneshots/{pid}/img/{f}'), *COVER), f'covers/{pid}.webp', q=70)
save(fit(src(find_url('genesis-eggs', 'cover-elemental-egg.png')), *COVER), 'covers/genesis-eggs.webp', q=70)
save(fit(src(find_url('arcane-forge', 'af-01.jpg')), *COVER), 'covers/arcane-forge.webp', q=70)
save(fit(src(find_url('apothecaria', 'apo-cover.jpg')), *COVER), 'covers/apothecaria.webp', q=70)
