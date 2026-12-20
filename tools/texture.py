"""Turn a painted texture into a seamless tile for the ground renderer.

    python tools/texture.py <raw.png> <out.webp> --size 480x854 --axes y     # road: tiles vertically
    python tools/texture.py <raw.png> <out.webp> --size 512x512 --axes xy    # verge: tiles both ways

Each axis is made continuous by crossfading the edges with a copy rolled by half the image, so the
wrap seam disappears while the middle keeps the original painting. Needs Pillow and numpy.
"""
import argparse, os
import numpy as np
from PIL import Image


def seamless(im, axes):
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    for ax in axes:
        axis = 0 if ax == 'y' else 1
        n = a.shape[axis]
        rolled = np.roll(a, n // 2, axis=axis)
        d = np.abs(np.arange(n) - n / 2)
        w = np.clip((d - n * 0.22) / (n * 0.2), 0, 1)   # edges take the rolled copy, which is continuous across the wrap
        w = w[:, None, None] if axis == 0 else w[None, :, None]
        a = a * (1 - w) + rolled * w
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--size', default='512x512', help='WxH of the output tile')
    ap.add_argument('--axes', default='xy', help='y (road), x, or xy (verge)')
    ap.add_argument('--quality', type=int, default=86)
    o = ap.parse_args()
    w, h = (int(v) for v in o.size.lower().split('x'))
    tile = seamless(Image.open(o.src).resize((w, h), Image.LANCZOS), o.axes)
    tile.save(o.out, 'WEBP', quality=o.quality, method=6)
    print(o.out, tile.size, os.path.getsize(o.out) // 1024, 'KB')
