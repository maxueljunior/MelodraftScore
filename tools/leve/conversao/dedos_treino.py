# Item L35b (docs/LEVE-REGISTRO.md, L35b): the small network that reads the digits of the fingerings (FINGERINGS, in
# servico/homr_patch.py), trained here. It learns from digits drawn with the fonts of the computer, as they are printed beside,
# over and under the notes (lines, stems, heads and other digits near them; blurred, dirty and small), and from what stands near
# the notes of pages which have no fingerings (barlines, stems, letters). No page sent by a person is used for it.
#
#   python dedos_treino.py draw <homr package> <n> <seed> <out.npz> [folder of fonts...]   the drawn digits (cv2, PIL)
#   python dedos_treino.py train <drawn.npz>... <others.npz> <net.npz>                      the last drawn one is only for the measure (torch)
#   python dedos_treino.py pack <net.npz> <homr_patch.py>                                   the weights, in 8 bits, in the patch
#
# others.npz: x, the pictures (fingerings.picture, 0 to 255) of what fingerings.found_near and fingerings._in_pieces look at on
# recorded pages without fingerings.
import base64
import glob
import os
import random
import re
import sys
import textwrap

import numpy as np

LAYERS = [f'{layer}.{kind}' for layer in 'abcd' for kind in ('weight', 'bias')]
OTHERS = '6789abcdefghkmnpqrtuvwxyzpimaTACBVE().,:-+*67896789'
FINE = 4  # drawn so many times as large, and then made smaller
FONTS = re.compile(r'(Edwin|FreeSerif|FreeSans|times|georgia|arial|gara|cambria|cen|bod_|pala|bookos|calibri|verdana|constan|sylfaen).*\.(otf|ttf|ttc)$', re.IGNORECASE)


def drawing(font_file, digit, rng):
    """A page's corner with the digit (or another sign) in it, and where it is: gray, left, top, right, bottom."""
    import cv2
    from PIL import Image, ImageDraw, ImageFont

    unit = rng.uniform(10, 24)
    high = rng.uniform(.62, 1.45) * unit
    box = ImageFont.truetype(font_file, 100).getbbox('3')
    font = ImageFont.truetype(font_file, max(8, int(100 * high * FINE / (box[3] - box[1]))))
    side = int(8 * unit) * FINE
    image = Image.new('L', (side, side), 255)
    pen, box, big = ImageDraw.Draw(image), font.getbbox(digit), unit * FINE
    w, h = box[2] - box[0], box[3] - box[1]
    if h < 8 or w < 4:
        return None
    x, y = side / 2 - w / 2, side / 2 - h / 2
    if rng.random() < .6:  # the lines of the staff, and a bar line or a stem
        top = y + h / 2 - rng.uniform(-.5, 4.5) * big
        for k in range(5):
            pen.line([(0, top + k * big), (side, top + k * big)], fill=rng.randint(0, 60), width=max(2, int(rng.uniform(.07, .16) * big)))
        if rng.random() < .3:
            at = x + w + rng.uniform(.3, 1.6) * big
            pen.line([(at, 0), (at, side)], fill=0, width=int(.1 * big))
    if rng.random() < .5:  # the head of a note next to it, or under it
        beside = rng.random() < .6
        cx = x + w + rng.uniform(.75, 1.6) * big if beside else x + w / 2 + rng.uniform(-.4, .4) * big
        cy = y + h / 2 + rng.uniform(-.4, .4) * big if beside else y + h + rng.uniform(.6, 1.4) * big
        pen.ellipse([cx - .62 * big, cy - .46 * big, cx + .62 * big, cy + .46 * big], fill=0)
    if rng.random() < .25:  # another digit over it or under it
        pen.text((x - box[0], y - box[1] + rng.choice([-1, 1]) * rng.uniform(1.08, 1.5) * high * FINE), str(rng.randrange(6)), font=font, fill=0)
    pen.text((x - box[0], y - box[1]), digit, font=font, fill=rng.randint(0, 50))
    turn = cv2.getRotationMatrix2D((side / 2, side / 2), rng.gauss(0, 1.6), 1)
    corners = np.array([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) @ turn[:, :2].T + turn[:, 2]
    gray = cv2.warpAffine(np.asarray(image, np.float32), turn, (side, side), borderValue=255)
    gray = cv2.resize(cv2.GaussianBlur(gray, (0, 0), FINE * rng.uniform(.35, .55)), None, fx=1 / FINE, fy=1 / FINE, interpolation=cv2.INTER_AREA)
    if rng.random() < .5:
        gray = cv2.GaussianBlur(gray, (0, 0), rng.uniform(.3, .075 * unit))
    ink, paper = rng.uniform(0, 110), rng.uniform(190, 255)
    gray = ink + (paper - ink) * (gray / 255) ** rng.uniform(.6, 1.5)
    if rng.random() < .6:
        gray = gray + np.random.normal(0, rng.uniform(1, 16), gray.shape)
    gray = np.clip(gray, 0, 255).astype(np.uint8)
    if rng.random() < .4:
        gray = cv2.imdecode(cv2.imencode('.jpg', gray, [cv2.IMWRITE_JPEG_QUALITY, rng.randint(35, 90)])[1], 0)
    corners /= FINE
    return gray, *corners.min(axis=0), *corners.max(axis=0)


def draw(package, count, seed, out, *folders):
    sys.path.insert(0, package)
    from homr.fingerings import picture

    folders = folders or ('.cache/leve/res/fonts', 'C:/Windows/Fonts', '/usr/share/fonts')
    fonts = [f for folder in folders for f in glob.glob(folder + '/**/*', recursive=True) if FONTS.match(os.path.basename(f))]
    rng = random.Random(int(seed))
    np.random.seed(int(seed))
    pictures, digits = [], []
    while len(pictures) < int(count):
        digit = rng.randrange(6) if rng.random() < .72 else 6
        try:
            drawn = drawing(rng.choice(fonts), str(digit) if digit < 6 else rng.choice(OTHERS), rng)
        except OSError:
            continue
        if drawn is None:
            continue
        gray, left, top, right, bottom = drawn
        off = lambda much, high=bottom - top: rng.gauss(0, much * high)
        box = (round(left + off(.04)), round(top + off(.05)), max(2, round(right - left + off(.05))), max(4, round(bottom - top + off(.06))))
        pictures.append((picture(gray, box) * 255).astype(np.uint8))
        digits.append(digit)
    np.savez_compressed(out, x=np.stack(pictures), y=np.array(digits, np.int8))


def train(*files):
    import torch
    from torch import nn
    from torch.nn import functional as F

    *drawn, measured, others, out = files
    torch.manual_seed(5)
    np.random.seed(5)

    class Net(nn.Module):
        def __init__(self):
            super().__init__()
            self.a, self.b, self.c, self.d = nn.Conv2d(1, 12, 3), nn.Conv2d(12, 24, 3), nn.Linear(24 * 4 * 3, 32), nn.Linear(32, 7)

        def forward(self, x):
            x = F.max_pool2d(F.relu(self.b(F.max_pool2d(F.relu(self.a(x)), 2))), 2)
            return self.d(F.relu(self.c(F.dropout(x.flatten(1), .15, self.training))))

    def moved(x):
        n, by = len(x), torch.zeros(len(x), 2, 3)
        by[:, 0, 0], by[:, 1, 1], by[:, 0, 1] = 1 + torch.randn(n) * .05, 1 + torch.randn(n) * .05, torch.randn(n) * .04
        by[:, :, 2] = torch.randn(n, 2) * .06
        return F.grid_sample(x, F.affine_grid(by, x.shape, align_corners=False), align_corners=False, padding_mode='border')

    pictures = lambda a: torch.from_numpy(a.astype(np.float32) / 255)[:, None]
    sets = [np.load(f) for f in (*drawn, measured)]
    x, y = pictures(np.concatenate([s['x'] for s in sets[:-1]])), torch.from_numpy(np.concatenate([s['y'] for s in sets[:-1]]).astype(np.int64))
    none = np.random.permutation(np.load(others)['x'])
    kept, none = pictures(none[: len(none) // 10]), pictures(none[len(none) // 10 :])
    test, truth = pictures(sets[-1]['x']), torch.from_numpy(sets[-1]['y'].astype(np.int64))
    net, steps = Net(), 12 * len(x) // 256
    by = torch.optim.AdamW(net.parameters(), 3e-3, weight_decay=2e-4)
    speed = torch.optim.lr_scheduler.OneCycleLR(by, 3e-3, total_steps=steps)
    for step in range(1, steps + 1):
        net.train()
        a, b = torch.randint(len(x), (256,)), torch.randint(len(none), (128,))
        loss = F.cross_entropy(net(moved(torch.cat([x[a], none[b]]))), torch.cat([y[a], torch.full((128,), 6)]), label_smoothing=.02)
        by.zero_grad()
        loss.backward()
        by.step()
        speed.step()
        if step % (steps // 5) == 0:
            net.eval()
            with torch.no_grad():
                (sure, said), (sure_none, said_none) = net(test).softmax(1).max(1), net(kept).softmax(1).max(1)
            right, digit = said == truth, truth < 6
            print(step, 'digits right', round(right[digit].float().mean().item(), 4), 'and sure', round((right & (sure > .9))[digit].float().mean().item(), 4),
                  'sure and wrong', round((~right & (sure > .9) & (said < 6)).float().mean().item(), 5), 'others taken for a digit', round(((said_none < 6) & (sure_none > .9)).float().mean().item(), 4), flush=True)
    np.savez(out, **{k: v.numpy() for k, v in net.state_dict().items()})


def pack(net, patch):
    weights, raw, shapes = np.load(net), b'', []
    for name in LAYERS:
        scale = float(np.abs(weights[name]).max() / 127)
        raw += np.round(weights[name] / scale).astype(np.int8).tobytes()
        shapes.append(f'    ({weights[name].shape}, {round(scale, 7)}),\n')
    text = 'SHAPES = [\n' + ''.join(shapes) + ']\nWEIGHTS = """\n' + '\n'.join(textwrap.wrap(base64.b85encode(raw).decode(), 150)) + '\n"""\n'
    source = open(patch, encoding='utf8', newline='').read()
    source, count = re.subn(r'SHAPES = \[\n.*?\n"""\n', lambda _: text, source, count=1, flags=re.DOTALL)
    assert count == 1, 'the patch has no SHAPES and WEIGHTS'
    open(patch, 'w', encoding='utf8', newline='').write(source)


if __name__ == '__main__':
    {'draw': draw, 'train': train, 'pack': pack}[sys.argv[1]](*sys.argv[2:])
