# Item L28: photos to load the conversion service with, made from L23a's demo PDFs (.cache/conversao/ref): the first page of
# each as a phone would take it (12 megapixels, a little turned, the light falling to one side, grain). Never anybody's own.
#   .cache/conversao/py/Scripts/python tools/leve/conversao/carga_fotos.py <output folder>
import pathlib
import sys

import numpy as np
import pypdfium2 as pdfium
from PIL import Image

out = pathlib.Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(28)
for i, name in enumerate(['coral', 'piano', 'cordas', 'metais']):
    page = pdfium.PdfDocument(f'.cache/conversao/ref/{name}.pdf')[0]
    sheet = page.render(scale=2750 / page.get_width()).to_pil().convert('L')
    photo = Image.new('L', (3024, 4032), 70)
    photo.paste(sheet, ((3024 - sheet.width) // 2, max(0, (4032 - sheet.height) // 2)))
    photo = photo.rotate([0.8, -1.1, 0.5, -0.6][i], resample=Image.BICUBIC, fillcolor=70)
    x = np.asarray(photo, dtype=np.float32)
    light = np.linspace(1.0, 0.72, x.shape[1], dtype=np.float32)[None, :]
    x = np.clip(x * light * 0.94 + rng.normal(0, 3, x.shape), 0, 255).astype('uint8')
    Image.merge('RGB', [Image.fromarray(x), Image.fromarray((x * 0.98).astype('uint8')), Image.fromarray((x * 0.92).astype('uint8'))]).save(out / f'{name}.jpg', quality=82)
    print(name, (out / f'{name}.jpg').stat().st_size // 1024, 'KB')
