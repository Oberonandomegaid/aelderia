"""Draws the plain Genesis Egg (before any infusion): a goose-egg shape, off-white to plain grey.

    python3 tools/build-base-egg.py <folder for the big pictures>

Writes base-egg.png (see-through background) and base-egg-on-grey.png at 1536 x 2048 to that folder,
and the app's own copy to art/eggs/plain.webp.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

W, H = 1536, 2048
rng = np.random.default_rng(7)


def noise(cells_x, cells_y):
    """Smooth random pattern, 0 centred, about -1 to 1."""
    small = Image.fromarray((rng.random((cells_y, cells_x)) * 255).astype(np.uint8))
    return np.asarray(small.resize((1024, 1024), Image.BICUBIC), np.float32) / 127.5 - 1


def main(out):
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    # Egg shape: 1 = half its height. Long and gently tapered, like a goose egg.
    half = 900.0
    v = (y - H / 2) / half
    u = (x - W / 2) / half
    width = 0.70
    inside = np.clip(1 - v * v, 0, None)
    taper = 1 + 0.13 * v
    w = width * np.sqrt(inside) * taper
    z2 = w * w - u * u
    z = np.sqrt(np.clip(z2, 0, None))
    # Surface direction, from the shape u^2 + z^2 = w(v)^2.
    ww = width**2 * (-v * taper**2 + inside * taper * 0.13)
    n = np.stack([u, -ww, z], -1)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)

    # Shell pattern, wrapped round the egg so it bunches up towards the edge.
    lon = np.arcsin(np.clip(u / np.maximum(w, 1e-4), -1, 1)) / np.pi + 0.5
    lat = np.clip(v / 2 + 0.5, 0, 1)
    ix, iy = (lon * 1023).astype(np.int32), (lat * 1023).astype(np.int32)
    wrap = lambda t: t[iy, ix]
    cloud = wrap(0.55 * noise(5, 7) + 0.3 * noise(12, 16) + 0.15 * noise(30, 40))
    grain = wrap(0.6 * noise(220, 300) + 0.4 * noise(420, 560))
    pores = np.clip(wrap(noise(260, 360)) - 0.62, 0, 1) * 2.2

    # Slightly bumpy, matt shell.
    bump = grain * 0.5 + cloud * 0.4
    gy, gx = np.gradient(bump)
    n2 = n.copy()
    n2[..., 0] -= gx * 0.35
    n2[..., 1] -= gy * 0.35
    n2 /= np.maximum(np.linalg.norm(n2, axis=-1, keepdims=True), 1e-6)

    def light(d, wrap_by):
        d = np.array(d, np.float32)
        d /= np.linalg.norm(d)
        return np.clip((n2 @ d + wrap_by) / (1 + wrap_by), 0, 1)

    key = light((-0.55, -0.65, 0.75), 0.25)
    fill = light((0.9, 0.1, 0.35), 0.4)
    under = light((0.1, 1.0, 0.25), 0.2)
    hv = np.array((-0.55, -0.65, 1.75), np.float32)
    hv /= np.linalg.norm(hv)
    shine = np.clip(n2 @ hv, 0, 1)
    shade = 0.40 + 0.60 * key + 0.10 * fill + 0.09 * under
    shade *= 0.74 + 0.26 * np.clip(n[..., 2], 0, 1) ** 0.6

    shell = np.array((222, 219, 211), np.float32)
    tone = 1 + 0.07 * cloud + 0.03 * grain - 0.16 * pores
    rgb = shell * (shade * tone)[..., None]
    rgb *= 1 + (1 - key)[..., None] * np.array((-0.03, -0.005, 0.045), np.float32)  # cooler in shadow
    rgb += (12 * shine**10 + 7 * shine**40)[..., None]
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)

    edge = np.clip((w - np.abs(u)) * half, 0, 1) * np.clip((1 - np.abs(v)) * half * 0.5, 0, 1)
    egg = Image.fromarray(np.dstack([rgb, (edge * 255).astype(np.uint8)]), "RGBA")

    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    egg.save(out / "base-egg.png")

    back = Image.new("RGB", (W, H), (150, 152, 155))
    shadow = Image.new("L", (W // 4, H // 4), 0)
    yy, xx = np.mgrid[0:H // 4, 0:W // 4]
    blob = ((xx - W / 8 - 12) / 118) ** 2 + ((yy - 474) / 20) ** 2 < 1
    shadow = Image.fromarray((blob * 150).astype(np.uint8)).filter(ImageFilter.GaussianBlur(11)).resize((W, H), Image.BICUBIC)
    back.paste((45, 47, 52), (0, 0), shadow)
    back.paste(egg, (0, 0), egg)
    back.save(out / "base-egg-on-grey.png")

    # Cropped close, so it stands on the app's plinth at the same height as the painted eggs.
    box = egg.getbbox()
    crop = egg.crop(box)
    app = Image.new("RGBA", (450, 600))
    crop = crop.resize((round(crop.width * 596 / crop.height), 596), Image.LANCZOS)
    app.paste(crop, ((450 - crop.width) // 2, 2))
    app.save(Path(__file__).resolve().parent.parent / "art/eggs/plain.webp", quality=86, method=6)


if __name__ == "__main__":
    main(sys.argv[1])
