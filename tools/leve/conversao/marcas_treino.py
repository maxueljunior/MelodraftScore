# Item L35 (docs/LEVE-REGISTRO.md, L35): the two small networks that tell how loud a place is ("mf") and which sign is over or under a note (MARKS, in
# servico/homr_patch.py), trained here. They learn from signs drawn with the music fonts of the app, as they are printed (near heads,
# stems, lines, slurs and other signs; blurred, larger and smaller), and, for what is none of them, from letters and other signs and from
# what stands near the notes of pages of OpenScore (CC0). No page sent by a person is used for them.
#
#   python marcas_treino.py draw <homr package> word|sign <n> <seed> <out.npz> [folder of fonts]    the drawn signs (cv2, PIL)
#   python marcas_treino.py train word|sign <drawn.npz>... <pages.npz> <net.npz>                     the last drawn one is only for the measure (torch)
#   python marcas_treino.py pack <word.npz> <sign.npz> <file>                                        the weights, in 8 bits, in the patch
#
# pages.npz: x, the pictures of what was looked at on real pages, and y, what each one is.
import base64
import glob
import os
import random
import re
import sys
import textwrap

import numpy as np

LAYERS = [f'{layer}.{kind}' for layer in 'abcd' for kind in ('weight', 'bias')] + ['e.weight', 'e.bias']
MUSIC = ('leland/Leland.otf', 'leland/LelandText.otf', 'bravura/Bravura.otf', 'bravura/BravuraText.otf', 'mscore/MScore.otf', 'mscore/MScoreText.otf', 'finalemaestro/FinaleMaestro.otf',
         'finalebroadway/FinaleBroadway.otf', 'gootville/Gootville.otf', 'petaluma/Petaluma.otf', 'musejazz/MuseJazz.otf')
LETTERS = re.compile(r'(Edwin|FreeSerif|FreeSans|times|georgia|arial|gara|cambria|bod_|pala|bookos|calibri|verdana|constan).*\.(otf|ttf|ttc)$', re.IGNORECASE)
LETTER = dict(zip('pmfrszn', range(0xE520, 0xE527)))
WHOLE = {'pppp': 0xE529, 'ppp': 0xE52A, 'pp': 0xE52B, 'mp': 0xE52C, 'mf': 0xE52D, 'ff': 0xE52F, 'fff': 0xE530, 'ffff': 0xE531, 'fp': 0xE534, 'fz': 0xE535, 'sf': 0xE536, 'sfp': 0xE537,
         'sfpp': 0xE538, 'sfz': 0xE539, 'sffz': 0xE53B, 'rf': 0xE53C, 'rfz': 0xE53D}
SIGN = [(1, 0xE4A2), (1, 0xE4A3), (2, 0xE4A4), (2, 0xE4A5), (3, 0xE4A0), (3, 0xE4A1), (4, 0xE4AC), (5, 0xE4AD), (6, 0xE4A6), (6, 0xE4A7), (6, 0xE4A8), (6, 0xE4A9),
        (7, 0xE4C0), (8, 0xE4C1)]
OTHER_SIGNS = [0xE0A2, 0xE0A3, 0xE0A4, 0xE1E7, 0xE240, 0xE241, 0xE242, 0xE243, 0xE260, 0xE261, 0xE262, 0xE4E3, 0xE4E4, 0xE4E5, 0xE4E6, 0xE4E7, 0xE566, 0xE567, 0xE56C, 0xE56D, 0xE610, 0xE612, 0xE614,
               0xE4CE, 0xE4D1, 0xE883, 0xE884, 0xE882, 0xE880, 0xE520, 0xE522, 0xE521, 0xE524, 0xE525, 0xE050, 0xE062, 0xE630, 0xE650, 0xE655, 0xE084, 0xE083]
TEXT = ('cresc. dim. rit. dolce a tempo poco espress. pizz. arco Solo Tutti legato sempre piu meno mosso molto rall. Violin Flute Horn and the for love my me so of sun sea fair from '
        'mf. map far pop stuff puff off up sing la-- ri- -men amp spf fm zip fps mmm sss pr sp 1. 2. 12 24 35 3 4 5 8 C7 Am Gm Fmaj7 D.C. D.S. Fine A B p. f. m. s. z').split(' ')
WORDS = 'is in I ein Lied di-vi- -ne wird Li- -be see_ me__ A tri- zing A- mir, still If it I__ light ist mein - -- i j ; : ! Fine C7 li -ti'.split(' ')
FINE = 4


def fonts_of(folder):
    from PIL import ImageFont

    return [(f, ImageFont.truetype(f'{folder}/{f}', 400)) for f in MUSIC if os.path.exists(f'{folder}/{f}')]


def has(font, code, cache={}):  # noqa: B006
    key = font.path, code
    if key not in cache:
        mask, empty = font.getmask(chr(code)), font.getmask(chr(0xF8FE))
        cache[key] = mask.size[0] > 3 and (mask.size != empty.size or bytes(mask) != bytes(empty))
    return cache[key]


class Sheet:
    """A corner of a page, drawn four times as large."""

    def __init__(self, unit, rng):
        from PIL import Image, ImageDraw

        self.unit, self.rng, self.big = unit, rng, unit * FINE
        self.side = int(16 * self.big)
        self.image = Image.new('L', (self.side, self.side), 255)
        self.pen = ImageDraw.Draw(self.image)

    def ink(self):
        return 255 - np.asarray(self.image, np.int32)

    def put(self, font_file, text, x, y, size=1.):
        """Its middle at x, y (staff spaces from the middle of the sheet). Gives its box, or None."""
        from PIL import ImageFont

        font = ImageFont.truetype(font_file, max(8, int(4 * self.big * size)))
        box = font.getbbox(text)
        w, h = box[2] - box[0], box[3] - box[1]
        if w < 2 or h < 2 or w > self.side * .8:
            return None
        left, top = self.side / 2 + x * self.big - w / 2, self.side / 2 + y * self.big - h / 2
        self.pen.text((left - box[0], top - box[1]), text, font=font, fill=0)
        return left, top, left + w, top + h

    def head(self, x, y, stem=None):
        b, c = self.big, self.side / 2
        self.pen.ellipse([c + (x - .6) * b, c + (y - .46) * b, c + (x + .6) * b, c + (y + .46) * b], fill=0)
        if stem:
            sx = c + (x + (.55 if stem < 0 else -.55)) * b
            self.pen.line([(sx, c + y * b), (sx, c + (y + stem) * b)], fill=0, width=max(2, int(.11 * b)))

    def line(self, x0, y0, x1, y1, thick):
        b, c = self.big, self.side / 2
        self.pen.line([(c + x0 * b, c + y0 * b), (c + x1 * b, c + y1 * b)], fill=0, width=max(2, int(thick * b)))

    def arc(self, x, y, wide, high, over):
        b, c = self.big, self.side / 2
        box = [c + (x - wide / 2) * b, c + (y - high) * b, c + (x + wide / 2) * b, c + (y + high) * b]
        self.pen.arc(box, *((185, 355) if over else (5, 175)), fill=0, width=max(2, int(.15 * b)))

    def seen(self):
        import cv2

        rng = self.rng
        gray = cv2.GaussianBlur(np.asarray(self.image, np.float32), (0, 0), FINE * rng.uniform(.3, .55))
        gray = cv2.resize(gray, None, fx=1 / FINE, fy=1 / FINE, interpolation=cv2.INTER_AREA)
        if rng.random() < .5:
            gray = cv2.GaussianBlur(gray, (0, 0), rng.uniform(.3, .05 * self.unit + .3))
        return 255 * (gray / 255) ** rng.uniform(.6, 1.6)


def pieces(gray):
    import cv2

    count, labels, stats, _ = cv2.connectedComponentsWithStats((gray < 150).astype(np.uint8), connectivity=8)
    return [tuple(int(v) for v in s[:4]) for s in stats[1:count] if s[4] >= 3]


def around(sheet, x, y):
    """What may be near a sign which is at x, y: a head under or over it, a slur, a beam."""
    rng = sheet.rng
    way = rng.choice([-1, 1])
    if rng.random() < .6:
        sheet.head(x + rng.uniform(-.2, .2), y + way * rng.uniform(1, 2.6), rng.choice([None, 3.5 * way, -3.5 * way]) if rng.random() < .6 else None)
    if rng.random() < .25:
        sheet.arc(x + rng.uniform(-3, 3), y - way * rng.uniform(.5, 1.6), rng.uniform(4, 12), rng.uniform(.5, 1.6), rng.random() < .5)
    if rng.random() < .15:
        sheet.line(x - 3, y + way * rng.uniform(.9, 2), x + 3, y + way * rng.uniform(.9, 2), .5)
    if rng.random() < .25:
        sheet.head(x + rng.choice([-1, 1]) * rng.uniform(1.6, 3), y + rng.uniform(-1.5, 1.5))


def notes_there(sheet, music):
    """Notes with their accidentals, rests and slurs, which are no word."""
    rng = sheet.rng
    font, drawn = rng.choice(music)
    way = rng.choice([-1, 1])
    for k in range(rng.randint(1, 2)):
        x, y = k * rng.uniform(1.6, 3), rng.uniform(-.6, .6)
        sheet.head(x, y, 3.5 * way if rng.random() < .8 else None)
        if rng.random() < .35:
            sheet.head(x, y + rng.choice([-1, 1]), None)
        if rng.random() < .6:
            code = rng.choice([0xE260, 0xE261, 0xE262, 0xE262, 0xE263])
            if has(drawn, code):
                sheet.put(f'{sheet.folder}/{font}', chr(code), x - rng.uniform(1.2, 1.5), y)
        if rng.random() < .3:
            sheet.line(x - .95, y + rng.choice([0, .5, -.5]), x + .95, y, .14)
    if rng.random() < .3:
        sheet.arc(1, -way * rng.uniform(.6, 1.2), rng.uniform(3, 7), rng.uniform(.6, 1.5), way > 0)
    c, b = sheet.side / 2, sheet.big
    return c - 2.6 * b, c - 2.5 * b, c + 3.8 * b, c + 2.5 * b


def scraps(sheet, music, letters):
    """What is left near a note and looks like a sign: a slur without where the lines of the staff were, a bracket, dashes, letters."""
    rng = sheet.rng
    roll, c, b = rng.random(), sheet.side / 2, sheet.big
    if roll < .4:
        sheet.put(rng.choice(letters), rng.choice(WORDS), rng.uniform(-1, 1), 0, rng.uniform(.35, .65))
    elif roll < .75:
        over = rng.random() < .5
        sheet.arc(rng.uniform(-3, 3), rng.uniform(-.8, .8), rng.uniform(3, 14), rng.uniform(.5, 1.8), over)
        sheet.head(rng.uniform(-1, 1), (1 if over else -1) * rng.uniform(.5, 1.8), rng.choice([None, 3.5, -3.5]))
        first, thick = rng.uniform(-1, 0), rng.uniform(.14, .3)
        for k in range(-4, 6):
            y = c + (first + k) * b
            sheet.pen.rectangle([0, y - thick * b / 2, sheet.side, y + thick * b / 2], fill=255)
    elif roll < .85:
        way, y = rng.choice([-1, 1]), rng.uniform(-.2, .2)
        sheet.line(-rng.uniform(.5, 4), y, rng.uniform(0, 1), y + rng.uniform(-.3, .3), .12)
        sheet.line(rng.uniform(.6, 1), y, rng.uniform(.6, 1), y + way, .12)
    elif roll < .95:
        wide, gap = rng.uniform(.1, 1), rng.uniform(.5, 1.5)
        for k in range(-5, 6):
            sheet.line(k * (wide + gap), 0, k * (wide + gap) + wide, 0, rng.uniform(.1, .16))
    else:
        sheet.line(0, 0, rng.uniform(2, 6), 0, rng.uniform(.06, .14))
    return c - b, c - 1.2 * b, c + b, c + 1.2 * b


def sample_word(sheet, music, letters, loud):
    rng = sheet.rng
    roll = rng.random()
    if roll < .68:
        font, drawn = rng.choice(music)
        word = rng.choice(loud[1:])
        text = ''.join(chr(LETTER[c]) for c in word)
        if word in WHOLE and rng.random() < .5 and has(drawn, WHOLE[word]):
            text = chr(WHOLE[word])
        if not all(has(drawn, ord(c)) for c in text):
            return None
        box, what = sheet.put(f'{sheet.folder}/{font}', text, 0, 0, rng.uniform(.8, 1.2)), loud.index(word)
    elif roll < .9:
        box, what = sheet.put(rng.choice(letters), rng.choice(TEXT), 0, 0, rng.uniform(.35, .85) if rng.random() < .9 else rng.uniform(.9, 1.5)), 0
    elif roll < .95:
        return [(tuple(v / FINE for v in notes_there(sheet, music)), 0)]
    else:
        font, drawn = rng.choice(music)
        text = ''.join(chr(rng.choice(OTHER_SIGNS)) for _ in range(rng.randint(1, 3)))
        if not all(has(drawn, ord(c)) for c in text):
            return None
        box, what = sheet.put(f'{sheet.folder}/{font}', text, 0, 0, rng.uniform(.6, 1)), 0
    if box is None:
        return None
    x0, x1 = (box[0] - sheet.side / 2) / sheet.big, (box[2] - sheet.side / 2) / sheet.big
    if rng.random() < .3:  # a hairpin, or a word, next to it
        at, way = (x1 + rng.uniform(.5, 1.5), 1) if rng.random() < .5 else (x0 - rng.uniform(.5, 1.5), -1)
        if rng.random() < .6:
            a, b = (0, .6) if rng.random() < .5 else (.6, 0)
            for s in (-1, 1):
                sheet.line(at, s * a, at + way * 5, s * b, .13)
        else:
            sheet.put(rng.choice(letters), rng.choice(TEXT), at + way * 1.5, 0, rng.uniform(.4, .6))
    if rng.random() < .3:
        sheet.head(rng.uniform(-3, 3), rng.choice([-1, 1]) * rng.uniform(2.2, 3.5))
    if rng.random() < .15:
        sheet.arc(rng.uniform(-3, 3), rng.choice([-1, 1]) * rng.uniform(2, 3.5), rng.uniform(4, 12), rng.uniform(.5, 1), rng.random() < .5)
    return [((box[0] / FINE, box[1] / FINE, box[2] / FINE, box[3] / FINE), what)]


def sample_sign(sheet, music, letters):
    rng = sheet.rng
    roll, folder = rng.random(), sheet.folder
    if roll < .62:
        font, drawn = rng.choice(music)
        what, code = rng.choice(SIGN)
        if not has(drawn, code):
            return None
        box = sheet.put(f'{folder}/{font}', chr(code), 0, 0, rng.uniform(.75, 1.25))
        if box is None:
            return None
        if rng.random() < .25:  # another one over it or under it
            high = (box[3] - box[1]) / sheet.big
            more = rng.choice(SIGN[:12])[1]
            if has(drawn, more):
                sheet.put(f'{folder}/{font}', chr(more), 0, rng.choice([-1, 1]) * (high / 2 + rng.uniform(.5, 1)), 1)
        around(sheet, 0, 0)
    elif roll < .82:
        return [(tuple(v / FINE for v in scraps(sheet, music, letters)), -1)]
    elif roll < .9:  # the dot after a note, or those of a repeat; a ledger line
        what, kind = 0, rng.random()
        if kind < .6:
            b, c, r = sheet.big, sheet.side / 2, rng.uniform(.17, .25)
            sheet.pen.ellipse([c - r * b, c - r * b, c + r * b, c + r * b], fill=0)
            sheet.head(-rng.uniform(1, 1.5), rng.uniform(-.55, .55), rng.choice([None, 3.5, -3.5]))
        else:
            sheet.line(-.95, 0, .95, 0, rng.uniform(.13, .2))
            sheet.head(0, rng.choice([-1, 1]) * rng.uniform(.95, 1.05))
        box = (sheet.side / 2 - .4 * sheet.big, sheet.side / 2 - .4 * sheet.big, sheet.side / 2 + .4 * sheet.big, sheet.side / 2 + .4 * sheet.big)
    else:
        font, drawn = rng.choice(music)
        code = rng.choice(OTHER_SIGNS)
        if not has(drawn, code):
            return None
        what, box = 0, sheet.put(f'{folder}/{font}', chr(code), 0, 0, rng.uniform(.6, 1.1))
        if box is not None:
            around(sheet, 0, 0)
    if box is None:
        return None
    return [(tuple(v / FINE for v in box), what)]


def draw(package, kind, count, seed, out, folder='.cache/leve/res/fonts'):
    sys.path.insert(0, package)
    from homr.printed_marks import LOUD, SIGN as SHAPE, WORD, picture

    music = fonts_of(folder)
    letters = [f for one in (folder, 'C:/Windows/Fonts', '/usr/share/fonts') for f in glob.glob(one + '/**/*', recursive=True) if LETTERS.match(os.path.basename(f))]
    rng = random.Random(int(seed))
    pictures, answers = [], []
    while len(pictures) < int(count):
        sheet = Sheet(rng.uniform(9, 22), rng)
        sheet.folder = folder
        try:
            made = sample_word(sheet, music, letters, LOUD) if kind == 'word' else sample_sign(sheet, music, letters)
        except OSError:
            continue
        if made is None:
            continue
        gray, unit = sheet.seen(), sheet.unit
        (x0, y0, x1, y1), what = made[0]
        found = [p for p in pieces(gray) if p[0] + p[2] / 2 > x0 - .15 * unit and p[0] + p[2] / 2 < x1 + .15 * unit and p[1] + p[3] / 2 > y0 - .15 * unit and p[1] + p[3] / 2 < y1 + .15 * unit]
        if not found:
            continue
        if what < 0:  # any one of them
            boxes = [(*p, 0) for p in rng.sample(found, 1)]
        elif kind == 'word':  # all its letters
            a, b = min(p[0] for p in found), min(p[1] for p in found)
            c, d = max(p[0] + p[2] for p in found), max(p[1] + p[3] for p in found)
            if c - a > (x1 - x0) * 1.3 or d - b > (y1 - y0) * 1.3:
                continue
            boxes = [(a, b, c - a, d - b, what)]
        else:  # its largest piece, and the smaller ones (the dot of a fermata), which are nothing
            found.sort(key=lambda p: -p[2] * p[3])
            if found[0][2] > (x1 - x0) + .5 * unit or found[0][3] > (y1 - y0) + .5 * unit:
                continue
            boxes = [(*found[0], what), *((*p, 0) for p in found[1:3])]
        for a, b, w, h, answer in boxes:
            off = lambda: rng.gauss(0, .03) * unit
            pictures.append((picture(gray.astype(np.float32), a + (w - 1) / 2 + off(), b + (h - 1) / 2 + off(), unit * rng.uniform(.94, 1.06), WORD if kind == 'word' else SHAPE) * 255).astype(np.uint8))
            answers.append(answer)
    np.savez_compressed(out, x=np.stack(pictures), y=np.array(answers, np.int8))


def train(kind, *files):
    import torch
    from torch import nn
    from torch.nn import functional as F

    *drawn, measured, pages, out = files
    torch.manual_seed(5)
    np.random.seed(5)
    sets = [np.load(f) for f in (*drawn, measured)]
    real = np.load(pages) if pages != '-' else None
    size, classes = sets[0]['x'].shape[1:], 20 if kind == 'word' else 9

    class Net(nn.Module):
        def __init__(self):
            super().__init__()
            a, b, c, d = (10, 20, 28, 32) if kind == 'word' else (10, 16, 24, 24)
            self.a, self.b, self.c = nn.Conv2d(1, a, 3), nn.Conv2d(a, b, 3), nn.Conv2d(b, c, 3)
            with torch.no_grad():
                wide = self.seen(torch.zeros(1, 1, *size)).shape[1]
            self.d, self.e = nn.Linear(wide, d), nn.Linear(d, classes)

        def seen(self, x):
            x = F.max_pool2d(F.relu(self.b(F.max_pool2d(F.relu(self.a(x)), 2))), 2)
            return F.relu(self.c(x)).flatten(1)

        def forward(self, x):
            return self.e(F.relu(self.d(F.dropout(self.seen(x), .15, self.training))))

    def moved(x):
        n, by = len(x), torch.zeros(len(x), 2, 3)
        by[:, 0, 0], by[:, 1, 1], by[:, 0, 1] = 1 + torch.randn(n) * .04, 1 + torch.randn(n) * .04, torch.randn(n) * .03
        by[:, :, 2] = torch.randn(n, 2) * torch.tensor([.02, .04])
        return F.grid_sample(x, F.affine_grid(by, x.shape, align_corners=False), align_corners=False, padding_mode='border')

    pictures = lambda a: torch.from_numpy(a.astype(np.float32) / 255)[:, None]
    x, y = pictures(np.concatenate([s['x'] for s in sets[:-1]])), torch.from_numpy(np.concatenate([s['y'] for s in sets[:-1]]).astype(np.int64))
    test, truth = pictures(sets[-1]['x']), torch.from_numpy(sets[-1]['y'].astype(np.int64))
    if real is not None:
        order = np.random.permutation(len(real['x']))
        rx, ry = pictures(real['x'][order]), torch.from_numpy(real['y'][order].astype(np.int64))
        cut = len(rx) // 10
        kept, kept_y, rx, ry = rx[:cut], ry[:cut], rx[cut:], ry[cut:]
    net, steps = Net(), 14 * len(x) // 256
    by = torch.optim.AdamW(net.parameters(), 3e-3, weight_decay=2e-4)
    speed = torch.optim.lr_scheduler.OneCycleLR(by, 3e-3, total_steps=steps)
    print('weights', sum(p.numel() for p in net.parameters()), 'steps', steps, flush=True)
    for step in range(1, steps + 1):
        net.train()
        a = torch.randint(len(x), (256,))
        bx, want = x[a], y[a]
        if real is not None:
            b = torch.randint(len(rx), (192,))
            bx, want = torch.cat([bx, rx[b]]), torch.cat([want, ry[b]])
        loss = F.cross_entropy(net(moved(bx)), want, label_smoothing=.02)
        by.zero_grad()
        loss.backward()
        by.step()
        speed.step()
        if step % (steps // 5) == 0:
            net.eval()
            with torch.no_grad():
                for name, tx, ty in [('drawn', test, truth)] + ([('pages', kept, kept_y)] if real is not None else []):
                    sure, said = net(tx).softmax(1).max(1)
                    is_one, right = ty > 0, said == ty
                    print(step, name, 'signs right', round(right[is_one].float().mean().item(), 4), 'and sure', round((right & (sure > .8))[is_one].float().mean().item(), 4),
                          'another sign', round((~right & (said > 0) & (sure > .8))[is_one].float().mean().item(), 4), 'nothing taken for one', round(((said > 0) & (sure > .8))[~is_one].float().mean().item(), 5), flush=True)
    np.savez(out, **{k: v.numpy() for k, v in net.state_dict().items()})


def pack(word, sign, patch):
    source = open(patch, encoding='utf8', newline='').read()
    for kind, net in (('WORD', word), ('SIGN', sign)):
        weights, raw, shapes = np.load(net), b'', []
        for name in LAYERS:
            scale = float(np.abs(weights[name]).max() / 127)
            raw += np.round(weights[name] / scale).astype(np.int8).tobytes()
            shapes.append(f'    ({weights[name].shape}, {round(scale, 7)}),\n')
        text = f'{kind}_SHAPES = [\n' + ''.join(shapes) + f']\n{kind}_WEIGHTS = """\n' + '\n'.join(textwrap.wrap(base64.b85encode(raw).decode(), 150)) + '\n"""\n'
        source, count = re.subn(rf'{kind}_SHAPES = \[\n.*?\n"""\n', lambda _: text, source, count=1, flags=re.DOTALL)  # noqa: B023
        assert count == 1, f'no {kind}_SHAPES and {kind}_WEIGHTS there'
    open(patch, 'w', encoding='utf8', newline='').write(source)


if __name__ == '__main__':
    {'draw': draw, 'train': train, 'pack': pack}[sys.argv[1]](*sys.argv[2:])
