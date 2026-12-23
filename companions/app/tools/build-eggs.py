"""Puts the painted Genesis Eggs into the app: the plain egg and one for each of the 25 Aspects.

    python3 tools/build-eggs.py <folder of "Genesis Egg - NN Name.png"> [labelled sheet.png]

The big pictures are painted one by one, so their edges differ by a few pixels. Each egg is lined up with the
plain one and given exactly its outline, so the app can fade one shell into the other with no double edge.
The script stops if an egg has a background or sits well out of line, and says which Aspects are missing.
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

APP = Path(__file__).resolve().parent.parent
OUT = APP / "art/eggs"
SIZE = (450, 600)
PLAIN = "Uninfused Base"
LIMIT = 0.02  # how far an egg's edge may sit from the plain egg's, as a share of the picture's height


def aspects():
    """The Aspect names, in the app's own order."""
    rules = (APP / "rooms/genesis-egg.rules.js").read_text(encoding="utf-8")
    block = re.search(r"ASPECT_FAMILIES = \{(.*?)\n\};", rules, re.S).group(1)
    return [name for names in re.findall(r"\[(.*?)\]", block) for name in re.findall(r"'(.*?)'", names)]


def outline(egg):
    """The egg's edges as shares of the picture, ignoring faint specks."""
    box = egg.getchannel("A").point(lambda a: 255 if a > 128 else 0).getbbox()
    return [box[0] / egg.width, box[1] / egg.height, box[2] / egg.width, box[3] / egg.height]


def fitted(egg, home, outline_mask):
    """The egg moved and sized onto the plain egg's outline (home, in pixels), then cut to it."""
    w, h = egg.size
    left, top, right, bottom = (edge * size for edge, size in zip(outline(egg), (w, h, w, h)))
    across, down = (right - left) / (home[2] - home[0]), (bottom - top) / (home[3] - home[1])

    def placed(scale):
        # scale 1 lines the edges up; a little more spreads the shell past them, to fill any gap underneath
        a, b = across / scale, down / scale
        x = (left + right) / 2 - a * (home[0] + home[2]) / 2
        y = (top + bottom) / 2 - b * (home[1] + home[3]) / 2
        return egg.transform(outline_mask.size, Image.AFFINE, (a, 0, x, 0, b, y), Image.BICUBIC)

    shell = placed(1.05)
    shell.alpha_composite(placed(1.025))
    shell.alpha_composite(placed(1))
    shell.putalpha(outline_mask)
    return shell


def main(folder, sheet=None):
    found = {}
    for path in sorted(Path(folder).rglob("*.png")):
        name = re.fullmatch(r"Genesis Egg - \d\d (.+)", path.stem)
        if name:
            found[name.group(1)] = Image.open(path).convert("RGBA")
    if PLAIN not in found:
        sys.exit("The plain egg (Genesis Egg - 00 Uninfused Base.png) is not in that folder.")
    names = aspects()
    unknown = sorted(set(found) - set(names) - {PLAIN})
    if unknown:
        sys.exit(f"Not Aspects in the app: {', '.join(unknown)}")

    home = outline(found[PLAIN])
    problems = []
    for name, egg in found.items():
        if egg.getchannel("A").getpixel((0, 0)) > 8:
            problems.append(f"{name}: the background is not see-through")
        elif max(abs(a - b) for a, b in zip(outline(egg), home)) > LIMIT:
            problems.append(f"{name}: not the same outline as the plain egg")
    if problems:
        sys.exit("\n".join(problems))

    plain = found[PLAIN]
    w, h = plain.size
    mask = plain.getchannel("A").point(lambda a: 0 if a < 32 else a)
    edges = [edge * size for edge, size in zip(home, (w, h, w, h))]
    height = (edges[3] - edges[1]) * 1.016
    width = height * SIZE[0] / SIZE[1]
    middle_x, middle_y = (edges[0] + edges[2]) / 2, (edges[1] + edges[3]) / 2
    crop = (middle_x - width / 2, middle_y - height / 2, middle_x + width / 2, middle_y + height / 2)

    small = {}
    for name in [PLAIN, *names]:
        if name not in found:
            continue
        small[name] = fitted(found[name], edges, mask).resize(SIZE, Image.LANCZOS, box=crop)
        path = OUT / ("plain.webp" if name == PLAIN else f"{name.lower()}.webp")
        small[name].save(path, quality=72, method=6)
        print(f"{path.name:18} {path.stat().st_size / 1024:5.0f} KB")
    missing = [name for name in names if name not in found]
    print(f"{len(names) - len(missing)} of {len(names)} Aspects." + (f" Missing: {', '.join(missing)}" if missing else ""))

    if sheet:
        make_sheet([PLAIN, *names], small, sheet)


def make_sheet(names, small, path):
    """One picture of every egg with its name, for looking the set over."""
    columns, cell_w, cell_h = 6, 300, 420
    rows = -(-len(names) // columns)
    page = Image.new("RGB", (columns * cell_w, rows * cell_h), (28, 36, 52))
    draw = ImageDraw.Draw(page)
    font = ImageFont.load_default(26)
    for i, name in enumerate(names):
        x, y = i % columns * cell_w, i // columns * cell_h
        label = "Plain egg" if name == PLAIN else f"{i}. {name}"
        if name in small:
            egg = small[name].resize((255, 340), Image.LANCZOS)
            page.paste(egg, (x + 22, y + 18), egg)
        else:
            draw.text((x + cell_w / 2, y + 188), "not here yet", font=font, fill=(130, 140, 160), anchor="mm")
        draw.text((x + cell_w / 2, y + 388), label, font=font, fill=(236, 227, 207), anchor="mm")
    page.save(path)


if __name__ == "__main__":
    main(*sys.argv[1:3])
