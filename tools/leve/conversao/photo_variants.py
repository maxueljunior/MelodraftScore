# Item L23m: the photos of sheet-music-photos (docs/LEVE-REGISTRO.md, L23d) as they come, and as a person could
# take them badly, for the advice of leve/src/photoCheck.ts and for homr:
#   python -I photo_variants.py <sheet-music-photos folder> <out folder>
# Writes, for each photo: <name>.jpg (as it is), <name>_dark.jpg (a dim room: a third of the light, with the noise of
# a phone in it), <name>_cut.jpg (the right sixth and the bottom tenth missing), <name>_far50.jpg, _far33.jpg and
# _far20.jpg (the same scene from 2, 3 and 5 times as far: the photo at a half, a third and a fifth of its size), and
# for each a gray copy at most 800 pixels long (<file>.gray: its width and height and the photo's width, as 16-bit
# little-endian numbers, then the bytes), which photo-check-measure.mjs gives to photoCheck.ts as the app would.
import glob, os, struct, sys
import cv2
import numpy as np

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)


def gray(img, path):
    h, w = img.shape[:2]
    s = min(1.0, 800 / max(h, w))
    small = cv2.resize(img, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA) if s < 1 else img
    g = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    with open(path, 'wb') as f:
        f.write(struct.pack('<HHH', g.shape[1], g.shape[0], w) + g.tobytes())


for f in sorted(glob.glob(os.path.join(src, 'scans', '*', 'photos', '*.jpg'))):
    parts = f.replace('\\', '/').split('/')
    name = parts[-3] + '_' + parts[-1][:2]
    img = cv2.imread(f)
    h, w = img.shape[:2]
    rng = np.random.default_rng(len(name))
    dark = np.clip(img.astype(np.float32) * 0.33 + rng.normal(0, 4, img.shape), 0, 255).astype(np.uint8)
    variants = {
        '': img,
        '_dark': dark,
        '_cut': img[: round(h * 0.9), : round(w * 5 / 6)],
        '_far50': cv2.resize(img, (w // 2, h // 2), interpolation=cv2.INTER_AREA),
        '_far33': cv2.resize(img, (w // 3, h // 3), interpolation=cv2.INTER_AREA),
        '_far20': cv2.resize(img, (w // 5, h // 5), interpolation=cv2.INTER_AREA),
    }
    for suffix, v in variants.items():
        path = os.path.join(out, name + suffix + '.jpg')
        cv2.imwrite(path, v, [cv2.IMWRITE_JPEG_QUALITY, 90])
        gray(v, path + '.gray')
    print(name)
