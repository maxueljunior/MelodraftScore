# Item L23b: what server.mjs needs to know of the files before they wait in line, read apart from the service (a broken
# or hostile file can only take this process down): the pages of a PDF, the size of each image, the length of an audio
# file. Prints one JSON line: {"pages": n}, {"images": [{"width", "height"}]}, {"seconds": s}, or {"error": ...}.
#   probe.py pdf <file> | probe.py image <file>... | probe.py audio <file>
# Runs with homr's Python (pypdfium2 and Pillow) and ffprobe.
import json
import subprocess
import sys


def answer(value):
    print(json.dumps(value))
    sys.exit(0)


kind, files = sys.argv[1], sys.argv[2:]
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
                if image.format not in ("PNG", "JPEG"):
                    answer({"error": "unsupported_format"})
                width, height = image.size
                if width * height <= 60e6:
                    image.load()  # a cut or broken image raises here
                images.append({"width": width, "height": height})
        answer({"images": images})
    elif kind == "audio":
        run = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=format_name,duration:stream=codec_type",
                              "-of", "json", files[0]], capture_output=True, text=True, timeout=50)
        data = json.loads(run.stdout or "{}")
        names = set(data.get("format", {}).get("format_name", "").split(","))
        audio = any(stream.get("codec_type") == "audio" for stream in data.get("streams", []))
        if run.returncode != 0 or not audio or not names & {"mp3", "wav", "flac"}:
            answer({"error": "unsupported_format"})
        answer({"seconds": float(data["format"].get("duration") or 0)})
    else:
        answer({"error": "unknown_kind"})
except SystemExit:
    raise
except Exception as error:  # noqa: BLE001 - any failure to read is "invalid"
    answer({"error": "invalid", "type": type(error).__name__})
