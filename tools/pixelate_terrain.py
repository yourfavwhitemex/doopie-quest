# Turns the painted terrain textures into 16-bit tiles: 128x128, 7 colours each, no dithering, small specks removed.
# Usage: python3 tools/pixelate_terrain.py SRC_DIR assets/terrain
import sys, glob, os
from PIL import Image, ImageFilter
src, dst = sys.argv[1], sys.argv[2]
for f in sorted(glob.glob(os.path.join(src, '*.jpg'))):
    im = Image.open(f).convert('RGB').resize((128, 128), Image.LANCZOS)
    q = im.quantize(colors=7, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB').filter(ImageFilter.ModeFilter(3))
    q.save(os.path.join(dst, os.path.basename(f).replace('.jpg', '.png')), optimize=True)
