# Item L23b: what server.mjs needs to know of the files before they wait in line, read apart from the service (a broken
# or hostile file can only take this process down): the pages of a PDF, the size of each image, the length of an audio
# file. Prints one JSON line: {"pages": n}, {"images": [{"width", "height"}]}, {"seconds": s}, or {"error": ...}.
#   probe.py pdf <file> | probe.py image <file>... | probe.py audio <file>
# Runs with homr's Python (pypdfium2 and Pillow) and ffmpeg (audio_in.py).
import json
import os
import sys


def answer(value):
    print(json.dumps(value))
    sys.exit(0)


kind, files = sys.argv[1], sys.argv[2:]
try:  # L23t: should the memory end, this process goes, not the service
    with open("/proc/self/oom_score_adj", "w") as f:
        f.write("1000")
except OSError:
    pass
try:
    if kind == "pdf":
        import pypdfium2 as pdfium

        pdf = pdfium.PdfDocument(files[0])  # a broken or locked PDF raises here
        pages = len(pdf)
        pdf.close()
        answer({"pages": pages})
    elif kind == "image":
        from PIL import Image

        Image.MAX_IMAGE_PIXELS = None  # the service compares the size with its own limit
        images = []
        for path in files:
            with Image.open(path) as image:
                # (L38b: MPO is a phone's JPEG with a second picture after it: the first one is what is read, one page)
                if image.format not in ("PNG", "JPEG", "MPO"):
                    answer({"error": "unsupported_format"})
                width, height = image.size
                if width * height <= 60e6:
                    image.load()  # a cut or broken image raises here
                images.append({"width": width, "height": height})
        answer({"images": images})
    elif kind == "audio":
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import audio_in

        if audio_in.header(files[0]) is None:
            answer({"error": "unsupported_format"})
        answer({"seconds": audio_in.seconds(files[0])})
    else:
        answer({"error": "unknown_kind"})
except SystemExit:
    raise
except Exception as error:  # noqa: BLE001 - any failure to read is "invalid"
    answer({"error": "invalid", "type": type(error).__name__})
