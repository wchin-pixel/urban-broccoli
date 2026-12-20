"""Turn art on a flat background into trimmed, transparent WebP sprites for js/art.js.

  python tools/cutout.py in.png out.webp [--height 320] [--bg ff00ff] [--tol 90]
  python tools/cutout.py sheet.png out_dir --split name1,name2,... [--height 200]
  python tools/cutout.py sky.png out.webp --backdrop --crop-bottom 0.85 --width 1120
  python tools/cutout.py turnaround.jpg back.webp --crop 664,0,982,524 --bg b2b0bb --tol 24 --holes 8

Background removal flood-fills from the image border, so background-coloured pixels inside the
figure survive. Edge spill is cleaned for magenta (ff00ff) and green (00ff00) backgrounds; use green for
pink or purple subjects. Sprites are trimmed so the feet sit on the bottom edge (they're drawn bottom-centred).
--split cuts a horizontal sheet into one sprite per figure, left to right.
--ai uses a segmentation model plus colour key instead of the flood fill: use it for painted art with
glows, smoke, uneven backgrounds or background-coloured pockets (needs rembg, see remove_bg_ai).
Needs Pillow: python -m pip install --user pillow
"""
import argparse, os
from collections import deque
from PIL import Image


def hex_rgb(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def remove_bg(im, bg, tol, holes):
    im = im.convert('RGBA'); w, h = im.size; px = im.load()
    t2, h2 = tol * tol, holes * holes
    dist2 = lambda p: (p[0] - bg[0]) ** 2 + (p[1] - bg[1]) ** 2 + (p[2] - bg[2]) ** 2
    near = lambda p: dist2(p) <= t2
    seen = bytearray(w * h); q = deque()
    for x in range(w):
        q.append((x, 0)); q.append((x, h - 1))
    for y in range(h):
        q.append((0, y)); q.append((w - 1, y))
    # enclosed gaps (between an arm and the body) don't touch the border: seed them from near-exact bg pixels
    if holes:
        for y in range(h):
            for x in range(w):
                if dist2(px[x, y]) <= h2: q.append((x, y))
    while q:
        x, y = q.popleft(); i = y * w + x
        if seen[i] or not near(px[x, y]): continue
        seen[i] = 1; px[x, y] = (0, 0, 0, 0)
        if x > 0: q.append((x - 1, y))
        if x < w - 1: q.append((x + 1, y))
        if y > 0: q.append((x, y - 1))
        if y < h - 1: q.append((x, y + 1))
    # soften the edge: pixels touching the background get partial alpha and lose the bg tint
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if not a: continue
            if any(0 <= x + dx < w and 0 <= y + dy < h and seen[(y + dy) * w + x + dx] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                d = ((r - bg[0]) ** 2 + (g - bg[1]) ** 2 + (b - bg[2]) ** 2) ** 0.5
                k = max(0.0, min(1.0, (d - tol) / (tol * 1.5)))
                if bg == (255, 0, 255):
                    spill = min(r, b) - g
                    if spill > 0: r -= spill // 2; b -= spill // 2
                elif bg == (0, 255, 0):
                    spill = g - max(r, b)
                    if spill > 0: g -= spill // 2
                px[x, y] = (r, g, b, int(255 * (0.35 + 0.65 * k)))
    return im


def remove_bg_ai(im, tol):
    """Segmentation mask (rembg, birefnet) intersected with a colour key, then edge despill.
    Handles soft glows, uneven backgrounds and background pockets that the flood fill misses.
    Needs: python -m pip install "rembg[cpu]" numpy (and the MSVC runtime on Windows)."""
    import numpy as np
    from PIL import ImageFilter
    from rembg import remove, new_session
    rgb = im.convert('RGB'); a = np.asarray(rgb).astype(np.float32)
    border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    bg = np.median(border, axis=0)                              # the actual background colour, even if it isn't pure
    mask = np.asarray(remove(rgb, session=new_session('birefnet-general-lite'), only_mask=True)).astype(np.float32) / 255
    d = np.sqrt(((a - bg) ** 2).sum(-1))
    alpha = np.minimum(mask, np.clip((d - tol * 0.45) / tol, 0, 1))
    alpha[alpha < 0.04] = 0
    al = Image.fromarray((alpha * 255).astype(np.uint8))
    edge = (alpha < 0.98) | (np.asarray(al.filter(ImageFilter.MinFilter(7))) < 128)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    if bg[1] < bg[0] and bg[1] < bg[2]:                         # magenta-ish background
        spill = np.clip(np.minimum(r, b) - g, 0, None) * edge
        r -= spill * 0.75; b -= spill * 0.75
    elif bg[1] > bg[0] and bg[1] > bg[2]:                       # green-ish background
        spill = np.clip(g - np.maximum(r, b), 0, None) * edge
        g -= spill * 0.85
    out = np.dstack([np.clip(a, 0, 255), alpha * 255]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def fit(im, height=None, width=None):
    im = im.crop(im.getbbox())
    if height and im.height > height: im = im.resize((round(im.width * height / im.height), height), Image.LANCZOS)
    if width and im.width > width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    return im


def split(im, names):
    """Cut a sheet into figures separated by fully transparent columns, left to right."""
    a = im.getchannel('A'); w, h = im.size; cols = [any(a.getpixel((x, y)) for y in range(0, h, 2)) for x in range(w)]
    spans, start = [], None
    for x, c in enumerate(cols + [False]):
        if c and start is None: start = x
        elif not c and start is not None:
            if x - start > 8: spans.append((start, x))
            start = None
    if len(spans) != len(names): raise SystemExit(f'found {len(spans)} figures, expected {len(names)}')
    return [(n, im.crop((x0, 0, x1, h))) for n, (x0, x1) in zip(names, spans)]


def save(im, path):
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    im.save(path, 'WEBP', quality=88, method=6)
    print(f'{path}  {im.width}x{im.height}  {os.path.getsize(path) // 1024} KB')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--height', type=int); ap.add_argument('--width', type=int)
    ap.add_argument('--bg', default='ff00ff'); ap.add_argument('--tol', type=int, default=90)
    ap.add_argument('--holes', type=int, default=40, help='also clear enclosed pockets this close to the bg colour (0 = off)')
    ap.add_argument('--split'); ap.add_argument('--backdrop', action='store_true')
    ap.add_argument('--crop', help='x0,y0,x1,y1: use only this box of the source (e.g. one view of a turnaround)')
    ap.add_argument('--crop-bottom', type=float, default=1.0, help='backdrop: keep this fraction from the top')
    ap.add_argument('--ai', action='store_true', help='segmentation-model cutout (best for painted art with glows); needs rembg')
    o = ap.parse_args()
    im = Image.open(o.src)
    if o.crop: im = im.crop(tuple(int(v) for v in o.crop.split(',')))
    if o.backdrop:
        im = im.convert('RGB'); im = im.crop((0, 0, im.width, round(im.height * o.crop_bottom)))
        if o.width: im = im.resize((o.width, round(im.height * o.width / im.width)), Image.LANCZOS)
        save(im, o.out)
    else:
        im = remove_bg_ai(im, o.tol) if o.ai else remove_bg(im, hex_rgb(o.bg), o.tol, o.holes)
        if o.split:
            for n, part in split(im, o.split.split(',')): save(fit(part, o.height, o.width), os.path.join(o.out, n + '.webp'))
        else:
            save(fit(im, o.height, o.width), o.out)
