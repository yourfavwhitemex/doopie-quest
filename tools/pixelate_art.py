# Turns illustrations into 16-bit-style pixel art.
# Each output pixel covers a block of the original: if enough of the block is outline it becomes ink, otherwise it takes
# the median colour of the block's non-outline pixels. That keeps 1-pixel outlines and avoids coloured fringes. Colours
# are then limited to N (no dithering) and snapped to 15-bit (5 bits per channel).
# Usage: python3 tools/pixelate_art.py IN OUT WIDTH [COLOURS] [--keep-alpha] [--line 0.22]
import sys
import numpy as np
import warnings; warnings.filterwarnings("ignore", category=RuntimeWarning)
from PIL import Image

INK = (33, 24, 41)

def pixelate(src, dst, width, colours=40, keep_alpha=False, line=0.22, dark=78):
    im = Image.open(src).convert('RGBA')
    f = 4
    h = max(1, round(im.height * width / im.width))
    big = np.asarray(im.resize((width * f, h * f), Image.LANCZOS)).astype(np.float32)
    rgb, a = big[..., :3], big[..., 3]
    lum = rgb @ np.array([0.299, 0.587, 0.114], np.float32)
    blocks = rgb.reshape(h, f, width, f, 3).transpose(0, 2, 1, 3, 4).reshape(h, width, f * f, 3)
    lb = lum.reshape(h, f, width, f).transpose(0, 2, 1, 3).reshape(h, width, f * f)
    ab = a.reshape(h, f, width, f).transpose(0, 2, 1, 3).reshape(h, width, f * f)
    isdark = lb < dark
    frac = isdark.mean(2)
    out = np.zeros((h, width, 3), np.float32)
    # median of non-dark pixels (fall back to all pixels)
    masked = np.where(isdark[..., None], np.nan, blocks)
    med = np.nanmedian(masked, axis=2)
    allmed = np.median(blocks, axis=2)
    out = np.where(np.isnan(med), allmed, med)
    inkmask = frac >= line
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGB')
    q = img.quantize(colors=colours, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    q = np.asarray(q).astype(np.int32)
    q = (np.round(q / 255 * 31) * 255 // 31).astype(np.uint8)
    q[inkmask] = INK
    res = Image.fromarray(q, 'RGB').convert('RGBA')
    if keep_alpha:
        res.putalpha(Image.fromarray(((ab.mean(2) > 110) * 255).astype(np.uint8), 'L'))
    res.save(dst, lossless=True, quality=100, method=6) if dst.endswith('.webp') else res.save(dst, optimize=True)

if __name__ == '__main__':
    a = sys.argv
    cols = int(a[4]) if len(a) > 4 and not a[4].startswith('--') else 40
    line = float(a[a.index('--line') + 1]) if '--line' in a else 0.22
    pixelate(a[1], a[2], int(a[3]), cols, '--keep-alpha' in a, line)
