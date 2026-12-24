# Item L23t: the files at the edges of what the conversion service takes, for bordas-measure.mjs, made inside the service's
# image (homr's Python, ffmpeg):  bordas_make.py <folder with coral.pdf and coral.wav> <out folder>
import io
import os
import subprocess
import sys

import cv2
import numpy as np
import pypdfium2 as pdfium
from PIL import Image, ImageDraw

ref, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
at = lambda name: os.path.join(out, name)  # noqa: E731
rng = np.random.default_rng(1)


def ff(*args):
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', *args], check=True)


# --- audio
ff('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', '20', at('silence.wav'))
ff('-f', 'lavfi', '-i', 'sine=f=440:r=44100:d=1', at('one-second.wav'))
ff('-f', 'lavfi', '-i', 'sine=f=440:r=44100:d=0.05', at('blink.wav'))
ff('-f', 'lavfi', '-i', 'anoisesrc=r=44100:d=10:a=0.2', at('noise.wav'))
music = os.path.join(ref, 'coral.wav')
ff('-i', music, '-t', '12', '-c:a', 'pcm_s16le', at('short.wav'))
ff('-i', music, '-t', '12', '-ac', '1', '-ar', '8000', '-c:a', 'pcm_u8', at('mono-8k.wav'))
ff('-i', music, '-t', '12', '-ar', '96000', '-c:a', 'flac', '-sample_fmt', 's32', at('stereo-96k.flac'))
ff('-i', music, '-t', '12', '-af', 'pan=5.1|c0=c0|c1=c1|c2=c0|c3=0*c0|c4=c0|c5=c1', '-c:a', 'flac', at('six-channels.flac'))
ff('-i', music, '-t', '12', '-q:a', '5', '-write_xing', '0', at('vbr-no-length.mp3'))
ff('-i', music, '-t', '12', '-q:a', '5', '-id3v2_version', '3', '-metadata', 'title=Coral', at('vbr.mp3'))
wav = bytearray(open(at('short.wav'), 'rb').read())
wav[4:8] = wav[wav.find(b'data') + 4:wav.find(b'data') + 8] = b'\xff\xff\xff\xff'
open(at('no-size.wav'), 'wb').write(wav)
open(at('no-sound.wav'), 'wb').write(wav[:wav.find(b'data') + 8])
# headers that tell less than there is: 12 minutes which say 10 seconds
ff('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '720', '-c:a', 'flac', at('long-says-short.flac'))
data = bytearray(open(at('long-says-short.flac'), 'rb').read())
data[21:26] = bytes([data[21] & 0xf0]) + (441000).to_bytes(4, 'big')
open(at('long-says-short.flac'), 'wb').write(data)
ff('-f', 'lavfi', '-i', 'sine=f=440:r=44100:d=720', '-q:a', '9', at('long-says-short.mp3'))
data = bytearray(open(at('long-says-short.mp3'), 'rb').read())
tag = max(data[:4000].find(b'Xing'), data[:4000].find(b'Info'))
data[tag + 8:tag + 12] = (383).to_bytes(4, 'big')
open(at('long-says-short.mp3'), 'wb').write(data)
open(at('text.mp3'), 'wb').write(b'ID3\x04\x00\x00\x00\x00\x00\x00' + b'#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXTINF:5,\nshort.wav\n#EXT-X-ENDLIST\n')

# --- images
page = pdfium.PdfDocument(os.path.join(ref, 'coral.pdf'))[0].render(scale=200 / 72).to_pil().convert('RGB')
page.save(at('page.png'))
page.convert('LA').save(at('page-gray-alpha.png'))
page.convert('P').save(at('page-palette.png'))
page.convert('CMYK').save(at('page-cmyk.jpg'), quality=90)
Image.fromarray((np.asarray(page.convert('L')).astype(np.uint16) * 257)).save(at('page-16-bits.png'))
turned = page.transpose(Image.Transpose.ROTATE_90)  # (stored lying down, and EXIF says how to stand it up)
exif = Image.Exif()
exif[0x0112] = 6
turned.save(at('page-exif-turned.jpg'), quality=92, exif=exif)
page.transpose(Image.Transpose.ROTATE_180).save(at('page-upside-down.png'))
big = page.resize((6400, round(6400 * page.height / page.width)), Image.Resampling.LANCZOS)
big.save(at('page-60-megapixels.jpg'), quality=85, progressive=True)
Image.new('RGB', (1654, 2339), 'white').save(at('white.png'))
Image.new('RGB', (1, 1), 'white').save(at('one-pixel.png'))
cv2.imwrite(at('no-music.jpg'), cv2.GaussianBlur(rng.integers(0, 255, (1500, 2000, 3), np.uint8), (0, 0), 25))
words = Image.new('RGB', (1654, 2339), 'white')
draw = ImageDraw.Draw(words)
for y in range(150, 2200, 45):
    draw.text((150, y), 'The quick brown fox jumps over the lazy dog, and nobody sings about it. ' * 2, fill='black', font_size=26)
words.save(at('only-words.png'))
strip = Image.new('RGB', (page.width, page.height * 5), 'white')
for i in range(5):
    strip.paste(page, (0, i * page.height))
strip.save(at('screens-in-a-strip.png'))
Image.new('RGB', (200, 60000), 'white').save(at('ribbon-tall.png'))
Image.new('RGB', (60000, 200), 'white').save(at('ribbon-wide.png'))
data = open(at('page.png'), 'rb').read()
open(at('cut.png'), 'wb').write(data[:len(data) // 2])

# --- PDF
def pdf(name, boxes, extra=b''):
    objects = [b'<< /Type /Catalog /Pages 2 0 R >>',
               b'<< /Type /Pages /Kids [%s] /Count %d >>' % (b' '.join(b'%d 0 R' % (i + 3) for i in range(len(boxes))), len(boxes)),
               *[b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] >>' % box for box in boxes]]
    f = io.BytesIO()
    f.write(b'%PDF-1.4\n')
    places = []
    for i, o in enumerate(objects):
        places.append(f.tell())
        f.write(b'%d 0 obj\n%s\nendobj\n' % (i + 1, o))
    xref = f.tell()
    f.write(b'xref\n0 %d\n0000000000 65535 f \n' % (len(objects) + 1) + b''.join(b'%010d 00000 n \n' % p for p in places))
    f.write(b'trailer\n<< /Size %d /Root 1 0 R %s >>\nstartxref\n%d\n%%%%EOF\n' % (len(objects) + 1, extra, xref))
    open(at(name), 'wb').write(f.getvalue())


pdf('blank.pdf', [(595, 842)])
pdf('no-pages.pdf', [])
pdf('many-pages.pdf', [(595, 842)] * 400)
pdf('huge-page.pdf', [(14400, 14400)])
pdf('tiny-page.pdf', [(10, 10)])
pdf('ribbon.pdf', [(20, 14400)])
pdf('locked.pdf', [(595, 842)], b'/Encrypt << /Filter /Standard /V 1 /R 2 /P -4 /O <%s> /U <%s> >> /ID [<00> <00>]' % (b'ab' * 32, b'cd' * 32))
data = open(os.path.join(ref, 'coral.pdf'), 'rb').read()
open(at('cut.pdf'), 'wb').write(data[:len(data) // 3])
# the page scanned and put in a PDF at one point for each pixel, as many programs do
sheet = page.resize((2480, 3508), Image.Resampling.LANCZOS)
sheet.save(at('scan-72-dpi.pdf'), resolution=72)
print(len(os.listdir(out)), 'files')
