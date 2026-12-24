# Item L23w: photos of pages shown on a monitor, made by calculation (docs/LEVE-REGISTRO.md, L23w), for homr:
#   python -I screen_photos.py <folder with coral.pdf, piano.pdf, cordas.pdf and metais.pdf> <out folder>
# Each page is drawn in the dots of a common monitor (stripes of red, green and blue with black between them), seen by a
# phone of 12 megapixels a little turned and tilted, out of focus by some, with the sensor's one color a pixel put
# together again, sharpened, with noise, as JPEG. Writes 42 photos: <piece><page>_<width>_dots.jpg, the page 650, 900 and
# 1300 dots of the screen wide, with _flat.jpg, the same photo of a page without the dots; and <piece><page>_B<k>.jpg, with
# all of it by chance.
import os
import sys
import zlib

import cv2
import numpy as np
import pypdfium2 as pdfium

W, H = 3024, 4032  # an iPhone's photo standing up
DOT = 9  # each dot of the screen is drawn 9 by 9 before the lens sees it


def corners(shape, roll, yaw, pitch, fill):
    """Where the page's corners are in the photo, twice its size."""
    tall = shape[0] / shape[1]
    r, y, p = np.radians([roll, yaw, pitch])
    turn = (np.array([[np.cos(r), -np.sin(r), 0], [np.sin(r), np.cos(r), 0], [0, 0, 1]])
            @ np.array([[1, 0, 0], [0, np.cos(p), -np.sin(p)], [0, np.sin(p), np.cos(p)]])
            @ np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]]))
    at = np.array([[-.5, -tall / 2, 0], [.5, -tall / 2, 0], [.5, tall / 2, 0], [-.5, tall / 2, 0]]) @ turn.T
    seen = at[:, :2] * (2.2 / (2.2 + at[:, 2:]))
    seen = (seen - seen.mean(0)) * fill * W * 2 / np.ptp(seen[:, 0])
    return np.float32(seen + [W, min(H, np.ptp(seen[:, 1]) / 2 + .08 * H)])


def shoot(page, across, focus, roll, yaw, pitch, seed, fill=.96, light=.75, sharpen=.6, noise=3., dots=True):
    """The photo of a gray page shown `across` dots wide on the screen; `focus`: the lens's blur, in photo pixels."""
    rng = np.random.default_rng(seed)
    rows = round(across * page.shape[0] / page.shape[1])
    shown = (cv2.resize(page, (across, rows), interpolation=cv2.INTER_AREA).astype(np.float32) / 255) ** 2.2
    big = cv2.resize(shown, (across * DOT, rows * DOT), interpolation=cv2.INTER_NEAREST)
    edge = np.float32([[0, 0], [big.shape[1], 0], [big.shape[1], big.shape[0]], [0, big.shape[0]]]) - .5
    view = cv2.getPerspectiveTransform(edge, corners((rows, across), roll, yaw, pitch, fill))
    x = np.arange(big.shape[1]) % DOT
    bright = (np.arange(big.shape[0]) % DOT < 7).astype(np.float32)[:, None] * (9 / 7)
    seen = np.zeros((H, W, 3), np.float32)
    for channel in range(3):  # blue, green, red: the stripes go the other way
        stripe = 3 * (2 - channel)
        lit = big * (((x >= stripe) & (x < stripe + 2)) * np.float32(4.5))[None] * bright if dots else big
        lens = cv2.GaussianBlur(cv2.warpPerspective(lit, view, (W * 2, H * 2), borderValue=.01), (0, 0), focus * 2)
        seen[..., channel] = cv2.resize(lens, (W, H), interpolation=cv2.INTER_AREA)
    seen *= (light * np.linspace(1, .55, H)[:, None] * (1 - .35 * np.linspace(-1, 1, W) ** 2)[None])[..., None].astype(np.float32)
    sensor = seen[..., 1].copy()
    sensor[0::2, 0::2], sensor[1::2, 1::2] = seen[0::2, 0::2, 0], seen[1::2, 1::2, 2]
    sensor = np.clip(sensor, 0, 1) ** (1 / 2.2) * 255 + rng.normal(0, noise, sensor.shape)
    photo = cv2.cvtColor(cv2.cvtColor(np.clip(sensor, 0, 255).astype(np.uint8), cv2.COLOR_BayerRG2BGR), cv2.COLOR_BGR2YCrCb)
    photo[..., 1:] = cv2.GaussianBlur(photo[..., 1:], (0, 0), 2.5)  # a phone keeps little of the fine color
    photo = cv2.cvtColor(photo, cv2.COLOR_YCrCb2BGR).astype(np.float32)
    return np.clip(photo * (1 + sharpen) - sharpen * cv2.GaussianBlur(photo, (0, 0), 1.5), 0, 255).astype(np.uint8)


def main():
    ref, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)

    def page(name):
        sheet = pdfium.PdfDocument(os.path.join(ref, name[:-1] + '.pdf'))[int(name[-1]) - 1]
        return np.asarray(sheet.render(scale=2400 / sheet.get_width()).to_pil().convert('L'))

    for i, name in enumerate(('coral1', 'piano1', 'cordas1', 'metais1')):
        for k, across in enumerate((650, 900, 1300)):
            how = {'roll': (1, -1.5, .5, -.7)[(i + k) % 4], 'yaw': (2, -3, 4, 1)[(i + 2 * k) % 4], 'pitch': (3, 5, -2, 4)[(i + k) % 4],
                   'focus': (.8, 1.1, .7)[(i + k) % 3], 'seed': zlib.crc32(f'{name}{across}'.encode())}
            for dots in (True, False):
                cv2.imwrite(os.path.join(out, f"{name}_{across}_{'dots' if dots else 'flat'}.jpg"), shoot(page(name), across, dots=dots, **how), [1, 92])
    rng = np.random.default_rng(232)
    for name in ('coral2', 'piano2', 'cordas2', 'cordas3', 'metais2', 'metais3'):
        for k, (low, high) in enumerate(((520, 720), (720, 980), (980, 1700))):
            how = {'across': int(rng.integers(low, high)), 'focus': rng.uniform(.5, 1.8), 'roll': rng.uniform(-3, 3), 'yaw': rng.uniform(-6, 6),
                   'pitch': rng.uniform(-6, 6), 'fill': rng.uniform(.8, .99), 'light': rng.uniform(.45, .85), 'sharpen': rng.uniform(.3, 1),
                   'noise': rng.uniform(1, 5), 'seed': int(rng.integers(9999))}
            cv2.imwrite(os.path.join(out, f'{name}_B{k}.jpg'), shoot(page(name), **how), [1, 90])


if __name__ == '__main__':
    main()
