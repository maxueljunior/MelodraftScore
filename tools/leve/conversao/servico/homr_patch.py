# Items L23d, L23d3, L23m and others: small changes to homr 1.0.0 (AGPL-3.0, https://github.com/liebharc/homr), applied after
# pip installs it (L23m's, L23n's and L23o's are at the end: the page of a photo straightened, the title and composer,
# where each page begins, how sure homr was of each note; L23w's, the dots of a screen; and L23x's, the parts' names;
# L27's, how far it is, said as it goes; L23o5's, the staffs of the other side of the sheet; L32's, where a system ends;
# L33's, the tempo printed over the first staff; L36's, the light on the page, and a page held at an angle; L42's, the
# measures which do not fill their time, read again; L43c's, the time signature a score goes on in; L44's, the
# measures left blank in one staff, and the two hands of a piano whose brace can't be seen; L44b's, the rests of many
# measures; L42c's, the numbers of a book of exercises and the C of a time signature; and
# L35b's, the texts of the staffs and the fingerings; L32b's, whose each staff is when some are hidden; and
# L50's, the tempos, names, loudness and slurs of a score of several movements, and its lines as on the page; L23y's,
# the words that are sung; L23w2's, the staffs found twice; L60's, two pages on one sheet; L61's, the tablature under a staff;
# L23n2's, where the bar lines are; and L35's, how loud, the hairpins and the articulations of a clean page, found in the
# picture):
#   python -I homr_patch.py [<the homr package folder>]     (without the folder: the homr this Python imports)
#
# Why (docs/LEVE-REGISTRO.md, L23d): when a staff is hidden in some systems of a page, homr reads the staffs across
# systems as parts (staff_parsing._assign_parts), but only if each smaller system fits into the largest one in one way.
# A lead sheet whose bass staff is hidden after the intro (the "All Dudes" demo: systems of 2, 2, 1, 1... single
# staffs) fits both ways, so homr read every staff as a system of its own, one after the other: the bass of the intro
# came after the melody, and the piano had 48 measures instead of 37 (16% of the notes by measure). The change: the
# staffs of a smaller system took the ones of the largest which start with the same clef, if that was unique.
#
# Why L32b (docs/LEVE-REGISTRO.md, L32b): with two parts of the same clef it was not unique, and the page was read staff
# by staff, all one after the other in the first part: a concerto of 240 measures had 528. Now HIDDEN_STAFFS says which
# part every staff is, by the name printed beside it, its clef and the order of the parts, which are kept from page to
# page. The staffs of a system always play together, also when nothing tells which parts they are, and the parts which a
# system or a page does not show rest there.
#
# Why L23d3 (docs/LEVE-REGISTRO.md, L23d3): a thin bar line right next to a note, as the one before the pickup of the
# "Vamp" on page 1 of "Mister Gallagher" (sheet-music-photos), is lost by both models: the transformer reads the two
# measures as one, and the segmentation drops the line because a 10 px piece of it was taken for the stem of the note
# 3 px away (main.py drops a bar line which touches a stem). Every measure after it moved by one (41.9% by measure).
# The change: (1) such a line, which only touches stems shorter than half of it and in its own column, is kept apart
# as a "thin" bar line; (2) after the transformer, a bar line of the segmentation which goes through both staffs of a
# grand staff, which the reading has not, goes into the reading between the two chords on its sides, only if the
# reading puts them right at the line (1.5 staff spaces at most), with no bar of the reading between them, and if
# the measure of the reading is then longer than its usual measure or ends before a repeat or double bar line (a
# pickup). Measured on 173 pages (L23d3): it adds only this bar line. Anything else stays as homr reads it, and the
# number recognition sees the bar lines it saw before.
import importlib.util
import os
import sys

MARK_L23D3 = '# Melodraft L23d3'

REPLACEMENTS = [
    # Callable for the type of read()
    ('import itertools\nimport math\n', 'import itertools\nimport math\nfrom collections.abc import Callable  # Melodraft L23d\n'),
    # Each staff is read once, also when its clef is needed first, to tell which part it is (L32b)
    ('''    parts = [tuple(range(len(row.staffs))) for row in staffs]
    if len({len(staff.staffs) for staff in staffs}) > 1:
        # The voices are read across systems, a system with fewer staffs hides some
        assigned = _assign_parts(staffs)
        if assigned is None:
''', '''    parts = [tuple(range(len(row.staffs))) for row in staffs]
    regions = StaffRegions(staffs)
    readings: dict[int, list[EncodedSymbol]] = {}  # Melodraft L23d: each staff is read once

    def read(staff: Staff) -> list[EncodedSymbol]:
        if id(staff) not in readings:
            readings[id(staff)] = parse_staff_image(
                debug, len(readings), staff, image, regions, config, page_to_input_image
            )
        return readings[id(staff)]

    if len({len(staff.staffs) for staff in staffs}) > 1:
        # The voices are read across systems, a system with fewer staffs hides some
        assigned = _assign_parts(staffs)
        if assigned is None:
'''),
    ('''    results: dict[tuple[int, int], list[EncodedSymbol]] = {}
    regions = StaffRegions(staffs)
''', '''    results: dict[tuple[int, int], list[EncodedSymbol]] = {}
'''),
    ('''            result_staff = parse_staff_image(
                debug, i, staff, image, regions, config, page_to_input_image
            )
''', '''            result_staff = read(staff)  # Melodraft L23d
'''),
]


THIN_AFTER = """    bar_line_boxes = detect_bar_lines(bar_lines_or_rests, average_note_head_height)
"""

MAIN_L23D3 = [
    # (1) The thin bar lines: the stems they touch are shorter than half of them and in their own column
    (THIN_AFTER, THIN_AFTER + """    # Melodraft L23d3: a thin bar line right next to a note, a piece of which was taken for its stem
    thin_bar_lines = detect_bar_lines(
        [
            line
            for line in symbols.bar_lines
            if not line.is_overlapping_with_any(all_noteheads)
            and line.is_overlapping_with_any(all_stems)
            and all(
                not line.is_overlapping(stem)
                or (
                    stem.size[1] < 0.5 * line.size[1]
                    and abs(stem.center[0] - line.center[0]) < 0.25 * average_note_head_height
                )
                for stem in all_stems
            )
        ],
        average_note_head_height,
    )
    for line in thin_bar_lines:
        line.melodraft_thin = True
"""),
    ("""    add_bar_lines_to_staffs(staffs, bar_line_boxes)
""", """    add_bar_lines_to_staffs(staffs, bar_line_boxes + thin_bar_lines)  # Melodraft L23d3
"""),
]

MISSED = '''def _is_bar_token(symbol: EncodedSymbol) -> bool:  # Melodraft L23d3
    return "barline" in symbol.rhythm or "repeat" in symbol.rhythm


def _is_timed_token(symbol: EncodedSymbol) -> bool:  # Melodraft L23d3
    return symbol.rhythm.startswith(("note", "rest")) and "G" not in symbol.rhythm.split("_")[-1]


def _token_x(symbol: EncodedSymbol) -> float | None:  # Melodraft L23d3
    if symbol.coordinates is None:
        return None
    center = np.asarray(symbol.coordinates, dtype=np.float64).reshape(-1)
    if len(center) < 2 or math.isnan(center[0]):  # noqa: PLR2004
        return None
    return float(center[0])


def _chord_spans(symbols: list[EncodedSymbol]) -> list[tuple[int, int]]:  # Melodraft L23d3
    """The first and last index of each chord: timed symbols joined by "chord" tokens."""
    result = []
    i = 0
    while i < len(symbols):
        if not _is_timed_token(symbols[i]):
            i += 1
            continue
        j = i
        while j + 2 < len(symbols) and symbols[j + 1].rhythm == "chord":
            j += 2
        result.append((i, j))
        i = j + 1
    return result


def _chord_length(symbols: list[EncodedSymbol], span: tuple[int, int]) -> Fraction:  # Melodraft L23d3
    lengths = [
        symbols[k].get_duration().fraction
        for k in range(span[0], span[1] + 1)
        if _is_timed_token(symbols[k])
    ]
    return min(lengths) if lengths else Fraction(0)


def _without_thin_bar_lines(staff: Staff) -> Staff:  # Melodraft L23d3
    """The staff as homr saw it: the number recognition doesn't see the thin bar lines."""
    result = copy.copy(staff)
    result.symbols = [
        s for s in staff.symbols if not getattr(getattr(s, "box", None), "melodraft_thin", False)
    ]
    return result


def _add_missed_bar_lines(symbols: list[EncodedSymbol], staff: Staff) -> list[EncodedSymbol]:
    """
    Melodraft L23d3: a bar line which the segmentation sees through both staffs of a grand
    staff, but which the transformer didn't read, e.g. a thin bar line right next to the
    note of a pickup. It goes between the two chords of the reading on its sides, if the
    reading puts them right at the line, with no bar of the reading between them, and if
    the measure of the reading is then longer than its usual measure or the line starts a
    pickup before a repeat or double bar line. Otherwise the reading stays as it is.
    """
    lines = constants.number_of_lines_on_a_staff
    grid = [p for p in staff.grid if len(p.y) == 2 * lines]
    if not staff.is_grandstaff or not grid or not symbols:
        return symbols
    boundary = float(np.median([(p.y[lines - 1] + p.y[lines]) / 2 for p in grid]))
    unit = float(staff.average_unit_size)
    clusters: list[list[BarLine]] = []
    for line in sorted(
        (s for s in staff.symbols if isinstance(s, BarLine)), key=lambda s: s.center[0]
    ):
        if clusters and line.center[0] - clusters[-1][-1].center[0] < unit:
            clusters[-1].append(line)
        else:
            clusters.append([line])
    timed = [
        (i, x)
        for i, symbol in enumerate(symbols)
        if _is_timed_token(symbol)
        for x in [_token_x(symbol)]
        if x is not None
    ]
    bars_x = [x for s in symbols if _is_bar_token(s) for x in [_token_x(s)] if x is not None]
    spans = _chord_spans(symbols)
    measure_lengths = []
    previous = -1
    for k in [*[k for k, s in enumerate(symbols) if _is_bar_token(s)], len(symbols)]:
        length = sum(
            (_chord_length(symbols, span) for span in spans if previous < span[0] < k),
            Fraction(0),
        )
        if length > 0:
            measure_lengths.append(length)
        previous = k
    usual = sorted(measure_lengths)[len(measure_lengths) // 2] if measure_lengths else Fraction(0)
    added: list[tuple[int, EncodedSymbol]] = []
    for cluster in clusters:
        if not (
            any(c.center[1] < boundary for c in cluster)
            and any(c.center[1] >= boundary for c in cluster)
        ):
            continue
        x = float(np.mean([c.center[0] for c in cluster]))
        if any(abs(bar - x) < 2 * unit for bar in bars_x):
            continue
        left = [(i, tx) for i, tx in timed if tx < x]
        right = [(i, tx) for i, tx in timed if tx >= x]
        if not left or not right:
            continue
        last_left = max(i for i, _ in left)
        first_right = min(i for i, _ in right)
        if last_left > first_right or any(
            _is_bar_token(symbols[k]) for k in range(last_left, first_right)
        ):
            continue
        if any(a <= last_left <= b and a <= first_right <= b for a, b in spans):
            continue
        x_left = max(tx for i, tx in left if i == last_left)
        x_right = min(tx for i, tx in right if i == first_right)
        if (x - x_left) / unit > 1.5 or (x_right - x) / unit > 1.5:  # noqa: PLR2004
            continue
        previous_bar = max((k for k in range(last_left) if _is_bar_token(symbols[k])), default=-1)
        next_bar = min(
            (k for k in range(first_right, len(symbols)) if _is_bar_token(symbols[k])),
            default=len(symbols),
        )
        before = sum(
            (_chord_length(symbols, s) for s in spans if previous_bar < s[0] <= last_left),
            Fraction(0),
        )
        after = sum(
            (_chord_length(symbols, s) for s in spans if first_right <= s[0] < next_bar),
            Fraction(0),
        )
        ends = symbols[next_bar].rhythm if next_bar < len(symbols) else ""
        if before <= 0 or after <= 0:
            continue
        if not (before + after > usual or ends.startswith(("repeat", "doublebarline", "bolddouble"))):
            continue
        end = next((b for a, b in spans if a <= last_left <= b), last_left)
        y = float(np.mean([c.center[1] for c in cluster]))
        added.append((end + 1, EncodedSymbol("barline", coordinates=(x, y))))
        eprint("A bar line of the segmentation which the transformer didn't read, at", round(x))
    for position, symbol in sorted(added, key=lambda a: a[0], reverse=True):
        symbols.insert(position, symbol)
    return symbols


'''

STAFF_PARSING_L23D3 = [
    ('import itertools\nimport math\n',
     'import copy  # Melodraft L23d3\nimport itertools\nimport math\nfrom fractions import Fraction  # Melodraft L23d3\n'),
    ('from homr.model import MultiStaff, Staff\n',
     'from homr.model import BarLine, MultiStaff, Staff  # Melodraft L23d3: BarLine\n'),
    ('def parse_staff_image(\n', MISSED + 'def parse_staff_image(\n'),
    ('''    result = read_numbers(staff_image, result, transformed_staff)
''', '''    result = read_numbers(staff_image, result, _without_thin_bar_lines(transformed_staff))  # Melodraft L23d3
    result = _add_missed_bar_lines(result, transformed_staff)  # Melodraft L23d3
'''),
]

# Item L23m (docs/LEVE-REGISTRO.md, L23m): a photo of a page held at an angle, or taken from the side, is read badly or
# not at all: homr's autocrop only cuts the photo to the box around the paper, and a page turned 14 degrees failed in
# 4 of 5 photos (no staff found). Before the autocrop, the sheet of paper is found (its four corners: the largest
# four-sided outline among the paper's color and the photo's edges, with paper inside and something else around it)
# and the photo is turned into the page seen from straight above. When no such outline is found (a scan, a page that
# fills the photo or runs out of it, a bent page), or the page lies almost square in the photo (a corner less than 3%
# of the page off its box), the photo goes on as it was, so a scan or PDF reads as before. The positions of the notes
# in the image (imgpos) still point into the photo as it was sent.
MARK_L23M = '# Melodraft L23m'

STRAIGHTEN = '''# Melodraft L23m: the sheet of paper found and seen from straight above (docs/LEVE-REGISTRO.md, L23m)
_PAGE_SIDE = 800


def _page_corners(quad: NDArray) -> NDArray:
    """The four corners in the order top left, top right, bottom right, bottom left."""
    total, diff = quad.sum(1), quad[:, 0] - quad[:, 1]
    return np.float32(
        [quad[np.argmin(total)], quad[np.argmax(diff)], quad[np.argmax(total)], quad[np.argmin(diff)]]
    )


def _page_quad(contour: NDArray, height: int, width: int) -> NDArray | None:
    """The four corners of an outline which can be a sheet of paper, or None."""
    hull = cv2.convexHull(contour)
    hull_area = cv2.contourArea(hull)
    if hull_area < 0.15 * height * width:
        return None
    perimeter = cv2.arcLength(hull, True)
    for epsilon in (0.01, 0.015, 0.02, 0.03, 0.04, 0.05):
        approx = cv2.approxPolyDP(hull, epsilon * perimeter, True)
        if len(approx) == 4:
            break
    else:
        return None
    quad = approx.reshape(4, 2).astype(np.float32)
    if not 0.9 * hull_area <= cv2.contourArea(quad) <= 1.1 * hull_area:
        return None
    quad = _page_corners(quad)
    for i in range(4):
        a, b, c = quad[i - 1], quad[i], quad[(i + 1) % 4]
        v1, v2 = a - b, c - b
        # corners between about 70 and 110 degrees
        if abs(float(np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-6))) > 0.35:
            return None
    # a corner on the edge of the photo: the page runs out of it, or fills it
    margin = 3
    if any(x < margin or y < margin or x > width - 1 - margin or y > height - 1 - margin for x, y in quad):
        return None
    return quad


def find_page(img: NDArray) -> NDArray | None:
    """
    The corners (top left, top right, bottom right, bottom left) of the sheet of paper in
    the photo, or None when it isn't seen whole on something else.
    """
    height, width = img.shape[:2]
    scale = _PAGE_SIDE / max(height, width)
    if min(height, width) * scale < 12:  # Melodraft L23t: a strip, not a page
        return None
    small = cv2.resize(img, (round(width * scale), round(height * scale)), interpolation=cv2.INTER_AREA)
    sh, sw = small.shape[:2]
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
    saturation = hsv[:, :, 1]
    value = cv2.GaussianBlur(hsv[:, :, 2], (5, 5), 0)
    threshold, _ = cv2.threshold(value, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    k = max(3, round(min(sh, sw) / 40)) | 1
    close, opening = np.ones((k, k), np.uint8), np.ones((5, 5), np.uint8)
    # Where to look for the outline: bright paper without color; paper as bright as the middle of the photo;
    # the edges of the photo, joined a little and more
    bright = ((value >= threshold) & (saturation < 60)).astype(np.uint8) * 255
    cy, cx = sh // 2, sw // 2
    middle = (slice(cy - sh // 6, cy + sh // 6), slice(cx - sw // 6, cx + sw // 6))
    middle_value, middle_saturation = np.percentile(value[middle], 75), np.percentile(saturation[middle], 50)
    like_middle = ((value > 0.85 * middle_value) & (saturation < middle_saturation + 15)).astype(np.uint8) * 255
    edges = cv2.Canny(cv2.GaussianBlur(gray, (5, 5), 0), 30, 90)
    masks = [
        (cv2.morphologyEx(cv2.morphologyEx(bright, cv2.MORPH_CLOSE, close), cv2.MORPH_OPEN, opening), cv2.RETR_EXTERNAL),
        (cv2.morphologyEx(cv2.morphologyEx(like_middle, cv2.MORPH_CLOSE, close), cv2.MORPH_OPEN, opening), cv2.RETR_EXTERNAL),
        (cv2.dilate(edges, np.ones((3, 3), np.uint8)), cv2.RETR_LIST),
        (cv2.dilate(edges, np.ones((7, 7), np.uint8)), cv2.RETR_LIST),
    ]
    best: tuple[float, NDArray] | None = None
    ring_width = max(5, round(0.015 * max(sh, sw)))
    for mask, mode in masks:
        contours = cv2.findContours(mask, mode, cv2.CHAIN_APPROX_SIMPLE)[0]
        for contour in sorted(contours, key=cv2.contourArea, reverse=True)[:8]:
            quad = _page_quad(contour, sh, sw)
            if quad is None:
                continue
            # Paper inside, and not around it (a box inside the page has paper around it)
            inside = np.zeros((sh, sw), np.uint8)
            cv2.fillConvexPoly(inside, quad.astype(np.int32), 255)
            ring = cv2.dilate(inside, np.ones((3 * ring_width, 3 * ring_width), np.uint8))
            ring[cv2.dilate(inside, np.ones((ring_width, ring_width), np.uint8)) > 0] = 0
            is_inside = inside > 0
            paper_value = np.percentile(value[is_inside], 75)
            paper_saturation = np.percentile(saturation[is_inside], 50)
            paper = (value > 0.75 * paper_value) & (saturation < paper_saturation + 20)
            if paper[is_inside].mean() < 0.55 or (np.any(ring) and paper[ring > 0].mean() > 0.5):
                continue
            area = cv2.contourArea(quad)
            if best is None or area > best[0]:
                best = (area, quad)
    return None if best is None else best[1] / scale


def straighten_page(img: NDArray) -> tuple[NDArray, Callable[[tuple[float, float]], tuple[float, float]]]:
    """
    The sheet of paper of the photo seen from straight above, and the mapping of its
    points back into the photo; the photo as it is when the sheet isn't found.
    """
    quad = find_page(img)
    if quad is None:
        return img, lambda point: point
    # A page lying almost square in the photo (a scan on its scanner's glass, a photo from right above) is left to
    # homr's autocrop and staff dewarping, as before: only a corner 3% of the page or more off the page's box turns it
    # (scans: 0.4% to 1.8%; photos with the page whole: 2.8% to 5.5%; tilted: 19% to 25%)
    left, top = quad.min(0)
    right, bottom = quad.max(0)
    box = np.float32([[left, top], [right, top], [right, bottom], [left, bottom]])
    if np.abs(quad - box).max() < 0.03 * max(right - left, bottom - top):
        return img, lambda point: point
    top_left, top_right, bottom_right, bottom_left = quad
    width = round(max(np.linalg.norm(top_right - top_left), np.linalg.norm(bottom_right - bottom_left)))
    height = round(max(np.linalg.norm(bottom_left - top_left), np.linalg.norm(bottom_right - top_right)))
    target = np.float32([[0, 0], [width - 1, 0], [width - 1, height - 1], [0, height - 1]])
    matrix = cv2.getPerspectiveTransform(quad, target)
    page = cv2.warpPerspective(
        img, matrix, (width, height), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE
    )
    back = np.linalg.inv(matrix)
    eprint("Found the sheet of paper, seen from above:", [[round(float(v)) for v in c] for c in quad])

    def mapping(point: tuple[float, float]) -> tuple[float, float]:
        x, y, w = back @ np.array([point[0], point[1], 1.0])
        return float(x / w), float(y / w)

    return page, mapping


'''

AUTOCROP_L23M = [
    ('import cv2\nimport numpy as np\n',
     'from collections.abc import Callable  # Melodraft L23m\n\nimport cv2\nimport numpy as np\n'),
    ('from homr.type_definitions import NDArray\n',
     'from homr.simple_logging import eprint  # Melodraft L23m\nfrom homr.type_definitions import NDArray\n'),
    ('def autocrop_with_offset(', STRAIGHTEN + 'def autocrop_with_offset('),
]

MAIN_L23M = [
    ('from homr.autocrop import autocrop_with_offset\n',
     'from homr.autocrop import autocrop_with_offset, straighten_page  # Melodraft L23m\n'),
    ('''    image, crop_top_left = autocrop_with_offset(image)
    cropped_shape = image.shape
''', '''    image, undo_straighten = straighten_page(image)  # Melodraft L23m
    image, crop_top_left = autocrop_with_offset(image)
    cropped_shape = image.shape
'''),
    ('''        undo_resize(cropped_shape, predictions.preprocessed.shape), undo_crop(*crop_top_left)
    )''', '''        undo_resize(cropped_shape, predictions.preprocessed.shape),
        undo_crop(*crop_top_left),
        undo_straighten,  # Melodraft L23m
    )'''),
]

# Item L23m, the title and composer: homr's title (with --no-title off: RapidOCR reads the text above the top staff,
# and the box nearest the middle, then the tallest, is the title) is kept only when it is also the tallest text there,
# has 4 letters or more, and the top staff is 13% of the page's width or more below the top (a first page's head), so a
# page from inside a score (a chord name, "To Coda", a page number) has none. The composer is new, and only with a
# title: the text on the right half above the top staff that reads as a name ("Marc Sabatella", "VICTOR HERBERT."), or
# follows "Music by" or "By" (on the same line or on the next), and not "Words by" alone, an arranger, nor a word of the music ("Vamp",
# "dim."). Item L23m2: accents count as letters, and other alphabets give no title: one with a letter that is not Latin
# (RapidOCR reads capitals in Greek or Hebrew as a mixture), and one in capitals that Cyrillic and Greek share with
# Latin ("POMAHC" for a Russian romance) unless the composer's name is Latin. Nor is it a title when RapidOCR was little
# sure of it, or when it only says how or by whom the music is played ("Violin I", "atempo", "REFRAIN."), as the text
# above an inner page or a part often does, or has the publisher's line in it. The composer goes in the MusicXML as <creator type="composer">, which
# MuseScore's import puts in the score's header, as it does the work-title as the title (docs/LEVE-REGISTRO.md, L23m and
# L23m2, has the pages measured). The browser runs these same rules (homr-web/melodraft_ocr.py).
TITLE = '''

class _Title(str):  # Melodraft L23m: the title, with the composer found with it
    composer = ""


_LATIN = "A-Za-z\\u00c0-\\u00d6\\u00d8-\\u00f6\\u00f8-\\u024f\\u1e00-\\u1eff"  # Melodraft L23m2: with the accents
_NOT_A_TITLE = set(  # Melodraft L23m2: words of the music, not of its name (without accents)
    """adagio allegro allegretto andante andantino moderato largo larghetto lento presto prestissimo vivace vivo maestoso
    grave tempo atempo primo istesso listesso rubato giusto marziale cantabile dolce dolcissimo espressivo espress espr
    legato staccato marcato risoluto animato agitato tranquillo grazioso scherzando sostenuto con moto mosso brio fuoco
    spirito anima espressione non troppo tanto molto poco piu meno assai quasi sempre rit ritard ritardando
    rall rallentando accel accelerando cresc crescendo dim diminuendo decresc morendo smorzando calando sotto voce mezza
    mezzo forte piano pianissimo fortissimo sfz solo tutti soli pizz arco sordino capo segno coda fine dal volti subito
    simile ped pedal corda corde senza slowly slow fast moderately lively brightly medium swing marcia
    chorus refrain verse intro introduction interlude bridge vamp patter till ready ending lib
    tune score conductor part parts accompaniment accomp acc schluss 1st 2nd 3rd 4th iii the and per"""
    .split()
)
_INSTRUMENTS = set(  # Melodraft L23m2
    """violin violino violine viola cello violoncello bass basso contrabass flute flauto flote oboe clarinet klarinette
    bassoon fagott horn corno trumpet trompete cornet tromba trombone posaune tuba drums percussion timpani harp harfe arpa
    organ orgel guitar guitarra guitare gitarre ukulele soprano alto tenor baritone voice voices vocal canto gesang
    singstimme chant klavier strings"""
    .split()
)
_NOT_A_TITLE |= _INSTRUMENTS


_LOUDNESS = {"f", "ff", "p", "pp", "mf", "mp", "sf", "sfz", "fp"}  # Melodraft L23t
_LOOK_ALIKE = {"ci", "ce", "co", "il", "it", "lt", "ft", "rt", "nu", "bh", "eo"}  # letters read one for the other


def _is_direction(word: str) -> bool:  # Melodraft L23t
    \"\"\"A word of the music, also one with a letter read wrong ("Sihluss" for "Schluss"), or several which lost
    their spaces, with how loud after them ("pocof", "conmoto").\"\"\"
    if word in _NOT_A_TITLE:
        return True
    if len(word) >= 7 and any(
        len(other) == len(word)
        and len(wrong := [a + b for a, b in zip(word, other, strict=True) if a != b]) == 1
        and "".join(sorted(wrong[0])) in _LOOK_ALIKE
        for other in _NOT_A_TITLE
    ):
        return True
    ends = {0}
    for end in range(3, len(word) + 1):
        if any(end - start >= 3 and word[start:end] in _NOT_A_TITLE for start in ends):
            ends.add(end)
    return any(end and (end == len(word) or word[end:] in _LOUDNESS) for end in ends)


def _only_directions(text: str) -> bool:  # Melodraft L23m2
    import re
    import unicodedata

    plain = "".join(c for c in unicodedata.normalize("NFKD", text.lower()) if not unicodedata.combining(c))
    words = [word for word in re.findall(r"[a-z0-9]+", plain) if len(word) > 2]
    if any(word in ("publication", "copyright", "published") for word in words):
        return True  # the publisher's line, read together with the title
    return all(_is_direction(word) for word in words) or words[0] in ("tempo", "chorus", "refrain")


def _composer_name(text: str) -> str:  # Melodraft L23m
    import re

    text = re.sub(r"[\\s.,]+op\\b.*$|^\\s*(?:par|por)\\s", "", text, flags=re.IGNORECASE)  # "Lack.Op. 12", "par M. Ravel"
    name = re.sub(rf"^[^{_LATIN}]+|[^{_LATIN}.]+$", "", text).rstrip(".").strip()
    name = re.sub(rf"\\.(?=[{_LATIN}])", ". ", name)  # Melodraft L23o6: "F.Schubert"
    words = name.split()
    if re.search(r"\\b(?:maior|menor|major|minor|majeur|mineur|dur|moll|mayor)\\b", name.lower()):
        return ""  # Melodraft L23o6: "ESCALA DE LA MENOR"
    if not 2 <= len(words) <= 4 or not all(re.fullmatch(rf"[{_LATIN}][{_LATIN}.'-]*", word) for word in words):
        return ""
    initials = all(re.fullmatch(r"[A-Z]\\.", word) for word in words[:-1]) and len(words[-1]) >= 4  # Melodraft L23o6
    if sum(len(word) >= 3 for word in words) < 2 and not (initials and not _is_direction(words[-1].lower())):
        return ""
    if any(word[0].islower() and word.lower() not in ("de", "da", "do", "dos", "das", "di", "du", "del", "della", "la", "le",
           "van", "von", "der", "den", "ten", "ter", "af", "av", "y", "e", "d'") for word in words) or _only_directions(name):
        return ""  # "sotto voce", "vieille chanson"
    return name


def _is_instruction(text: str) -> bool:  # Melodraft L23x
    """A note to the player printed over a staff, and not a title: it begins with a footnote's mark ("(*) Deixar os
    dedos..."), or numbers its ways ("1) Com todo o arco 2) Na ponta"; L23o6), or is a sentence of six words or more, most
    without a capital, with a comma or a period in it."""
    import re

    words = re.findall(rf"[{_LATIN}]+", text)
    small = sum(word[0].islower() for word in words)
    loud = sum(word.isupper() for word in words) if small > 3 else 0  # L23o6: "tocar a ESCALA DE SOL MAIOR"
    return bool(re.match(r"\\W*\\*", text)) or len(re.findall(r"\\d\\S?\\)", text)) > 1 or (
        len(words) >= 6 and small > 0.6 * (len(words) - loud) and bool(re.search(rf"[{_LATIN})][,.;:](\\s|$)", text))
    )


def _lesson_name(ranked: list[TextBox], width: int) -> "TextBox | None":  # Melodraft L23o3
    """The name of a lesson, in capitals and in the middle, with instructions to the player under it, which may be as
    tall and as centered. There a word of the music ("STACCATO") is the name too. L23o5: the headings of the book may be
    over it, taller; the name is the first line of those closest to the music, with no room between them."""
    import re

    notes = [text for text in ranked if _is_instruction(text.text)]
    if not notes:
        return None
    last = max(text.top for text in notes)
    first = min(note.top for note in notes)
    # (L23o6: two lines of a note may be read as one, twice as tall)
    tallest = max([min(note.height for note in notes), *(t.height for t in ranked if t.top >= first and t not in notes)])

    def heads(text: TextBox) -> bool:
        capitals = sum(letter.isupper() for letter in text.text) >= 4 and text.text == text.text.upper()
        # L23o6: in a photo that cuts a side of the page, in the middle of the other headings
        under = sum(abs(text.center - other.center) < 0.02 * width and other.text.isupper() for other in ranked) > 2
        middle = under or abs(text.center - width / 2) < 0.05 * width
        sure = getattr(text, "sure", 1.0) >= 0.9 and not _is_instruction(text.text)
        initials = re.search(r"\\b[A-Z]\\. ", text.text)  # ("J. S. BACH")
        return capitals and middle and sure and not initials and text.top < last and text.height >= 0.8 * tallest

    name = None
    for text in sorted(filter(heads, ranked), key=lambda text: -text.top):
        if name is not None and name.top - text.top > 2.2 * text.height:
            break
        name = text
    return name


def _melodraft_title(ranked: list[TextBox], width: int, top: float, end: float = 0) -> "_Title":  # Melodraft L23m
    import re

    # Melodraft L23o6: the rings of a notebook, read as a letter or two over and over in a tall box ("wllllll")
    rings = [text for text in ranked if text.height > 1.5 * text.width and len(text.text) > 2 >= len(set(text.text))]
    ranked = [text for text in ranked if text not in rings] or ranked
    lesson = _lesson_name(ranked, width)  # Melodraft L23o3
    if lesson:
        ranked = [lesson, *(text for text in ranked if text is not lesson)]
    head = max((text for text in ranked if not _is_instruction(text.text)), key=lambda text: text.height, default=ranked[0])
    shared = min(head.right, ranked[0].right) - max(head.left, ranked[0].left)
    over = head.top < ranked[0].top and shared > 0.5 * min(head.width, ranked[0].width)
    if not lesson and over and abs(head.center - width / 2) < 0.2 * width:  # Melodraft L23o6: a subtitle nearer the middle
        ranked = [head, *(text for text in ranked if text is not head)]
    text = ranked[0].text.strip().strip('"').strip().lstrip(",.;: ")
    tallest = bool(lesson) or all(ranked[0].height >= t.height or _is_instruction(t.text) for t in ranked)
    latin = re.findall(rf"[{_LATIN}]", text)
    others = [letter for letter in text if letter.isalpha() and letter not in latin and letter not in "\\u00aa\\u00ba"]
    letters = len(latin) >= 4 and not others
    room = top >= 0.13 * width
    sure = getattr(ranked[0], "sure", 1.0) >= 0.65 and letters and (bool(lesson) or not _only_directions(text))
    sure = sure and not _is_instruction(ranked[0].text)  # Melodraft L23x
    if not (tallest and sure and room):
        eprint("Title not kept:", repr(text), "tallest", tallest, "a title", sure, "room above the staffs", room)
        return _Title("")
    title = _Title(text)
    # Melodraft L23o6: not another heading over or under the title
    apart = [text for text in ranked if abs(text.center - ranked[0].center) > 0.05 * width]
    right = sorted((text for text in apart if text.left > width / 2), key=lambda text: text.top)
    for index, text in enumerate(right):
        words = text.text.strip()
        lower = words.lower()
        if re.search(r"\\bwords\\b", lower) and "music" not in lower:
            continue
        if re.search(r"\\barr\\b|\\barranged\\b", lower):
            continue
        if re.search(r"\\bby\\s*$", lower):
            name = _composer_name(right[index + 1].text) if index + 1 < len(right) else ""
        else:
            after = re.search(r"\\bby\\b\\s*(.*)$", words, re.IGNORECASE)
            name = _composer_name(after.group(1) if after else words)
        if name:
            title.composer = name
            eprint("Found composer:", name)
            break
    if not title.composer:  # Melodraft L23o6: a surname alone, where the first staff ends and under the title
        for text in right:
            word, sure = text.text.strip(), getattr(text, "sure", 1.0) >= 0.9 and text.top > ranked[0].top
            surname = re.fullmatch(rf"[{_LATIN}]{{5,}}", word) and word.istitle() and not _is_direction(word.lower())
            if surname and sure and abs(text.right - end) < 0.06 * width:
                title.composer = word
                eprint("Found composer:", word)
    if not title.composer and not re.sub("[ABCEHIKMNOPTXYZ]", "", "".join(latin)):  # Melodraft L23m2
        eprint("Title not kept:", repr(str(title)), "may be Cyrillic or Greek")
        return _Title("")
    return title
'''

TITLE_DETECTION_L23M = [
    ('    return ranked[0].text\n',
     '    return _melodraft_title(ranked, image.shape[1], top_staff.min_y, top_staff.max_x)  # Melodraft L23m\n'),
    ('\n\ndef download_ocr_weights() -> None:', TITLE + '\n\ndef download_ocr_weights() -> None:'),
    # Item L23m2: how sure RapidOCR is of each text, and the least sure of those joined
    ('    texts = _merge_texts(texts)\n',
     '    for text, score in zip(texts, ocr_results.scores or (), strict=False):  # Melodraft L23m2\n'
     '        text.sure = score\n    texts = _merge_texts(texts)\n'),
    ('        self.text = self.text + " " + other.text\n',
     '        self.text = self.text + " " + other.text\n'
     '        self.sure = min(getattr(self, "sure", 1.0), getattr(other, "sure", 1.0))  # Melodraft L23m2\n'),
    # Item L23m2: RapidOCR draws the strip above the staff larger, up to a shorter side of 736 pixels, before it looks for
    # text; 544 finds the same titles in less memory, which matters most in the browser (the same number on both sides).
    ('    _reader = RapidOCR()\n', '    _reader = RapidOCR(params=OCR_PARAMS)\n'),
    ('_reader: RapidOCR | None = None\n',
     '_reader: RapidOCR | None = None\nOCR_PARAMS = {"Det.limit_side_len": 544}  # Melodraft L23m2\n'),
]

MUSIC_XML_L23M = [
    ('''    root.append(build_identification())
''', '''    root.append(build_identification())
    composer = getattr(title, "composer", "")  # Melodraft L23m: the composer found with the title
    if composer:
        creator = ET.Element("creator", type="composer")
        creator.text = composer
        root[-1].insert(0, creator)
'''),
]

# Item L23n (docs/LEVE-REGISTRO.md, L23n): the app shows the photo or PDF next to the score, and marks in it the measure
# selected, by the position homr gives each note (<!-- imgpos: x, y -->). Two things were missing for a score of several
# pages or of a PDF: the pages were joined by reading each one's MusicXML without its comments, and a PDF's positions
# count from the crop of the page, not from the page. Now the comments are kept, and the first measure of each page, in
# each part, says <!-- imgpage: page x y width height -->: the page (from 0, a page without music counted), the corner
# of the crop in the page as it was drawn, and that drawing's size (0 0 0 0 for an image). The music is the same.
MARK_L23N = '# Melodraft L23n'

PDF_UTILS_L23N = [
    ('from homr.autocrop import autocrop\n',
     'from homr.autocrop import autocrop_with_offset  # Melodraft L23n\n\n'
     '# Melodraft L23n: where each page drawn was cropped (x, y) and its size before that, by its PNG\n'
     'PAGE_CROPS: dict[str, tuple[int, int, int, int]] = {}\n'),
    ('            cv2.imwrite(output_path, autocrop(bgr))\n',
     '            crop, (x, y) = autocrop_with_offset(bgr)  # Melodraft L23n\n'
     '            PAGE_CROPS[output_path] = (x, y, bgr.shape[1], bgr.shape[0])\n'
     '            cv2.imwrite(output_path, crop)\n'),
]

RELIEUR_L23N = [
    ('def get_children_of_type(element, tag_):\n',
     '''def parse_with_comments(path: str) -> ET.ElementTree:  # Melodraft L23n
    parser = ET.XMLParser(target=ET.TreeBuilder(insert_comments=True))  # noqa: S314
    return ET.parse(path, parser=parser)  # noqa: S314


def mark_page(path: str, page: int, crop: tuple[int, int, int, int]) -> None:  # Melodraft L23n
    """Says in the first measure of each part which page of the original it begins."""
    tree = parse_with_comments(path)
    for part in tree.getroot().findall("part"):
        measure = part.find("measure")
        if measure is not None:
            measure.insert(0, ET.Comment(f" imgpage: {page} {' '.join(str(v) for v in crop)} "))
    tree.write(path, encoding="UTF-8", xml_declaration=True)


def get_children_of_type(element, tag_):
'''),
    ('    m = ET.parse(main_file).getroot()  # noqa: S314\n',
     '    m = parse_with_comments(main_file).getroot()  # Melodraft L23n\n'),
    ('        b = ET.parse(f).getroot()  # noqa: S314\n',
     '        b = parse_with_comments(f).getroot()  # Melodraft L23n\n'),
]

MAIN_L23N = [
    ('from homr.pdf_utils import render_pdf_to_image\n',
     'from homr.pdf_utils import PAGE_CROPS, render_pdf_to_image  # Melodraft L23n\n'),
    ('from homr.relieur import process_concat\n',
     'from homr.relieur import mark_page, process_concat  # Melodraft L23n\n'),
    ('    for image_file in images:\n', '    for page, image_file in enumerate(images):  # Melodraft L23n\n'),
    ('''            times = last_time_signatures(ET.parse(xml_path).getroot())  # noqa: S314
''', '''            times = last_time_signatures(ET.parse(xml_path).getroot())  # noqa: S314
            mark_page(xml_path, page, PAGE_CROPS.get(image_file, (0, 0, 0, 0)))  # Melodraft L23n
'''),
]

# Item L23o (docs/LEVE-REGISTRO.md, L23o): the app marks the notes homr was least sure of, to check only them. The
# decoder writes a note as five choices (rhythm, pitch, accidental, staff, plus the ones that don't change the note), each
# the likeliest: the note's confidence is the product of the probabilities of the first four, times the lesser of the
# rhythm's of the symbols before and after it (where a symbol was missed, its neighbours are unsure). A rhythm's is
# counted out of 0.9, which is as sure as homr gets of one (it was trained with smoothed labels). It goes after the
# note's position, <!-- sure: 0 to 1000 -->; the app has the limit (leve/src/doubts.ts). The music is the same.
MARK_L23O = '# Melodraft L23o'

DECODER_L23O = [
    ('            symbols.append(symbol)\n', '''            # Melodraft L23o: how sure the decoder was of the symbol, and of the rhythms around it
            rhythm_sure = min(1.0, _probability(rhythmsp) / 0.9)
            symbol.melodraft_sure = [
                rhythm_sure * _probability(pitchsp) * _probability(liftsp) * _probability(positionsp),
                symbols[-1].melodraft_sure[-1] if symbols else 1.0,
                1.0,
                rhythm_sure,
            ]
            if symbols:
                symbols[-1].melodraft_sure[2] = rhythm_sure
            symbols.append(symbol)
'''),
    ('class ScoreDecoder', '''def _probability(output: NDArray) -> float:  # Melodraft L23o
    """The probability of the choice made: the largest of the last step's."""
    last = output[:, -1, :].reshape(-1).astype(np.float64)
    odds = np.exp(last - last.max())
    return float(odds.max() / odds.sum())


class ScoreDecoder'''),
]

BUILDER_L23O = [
    ('            note.image_position = (round(x), round(y))\n',
     '''            note.image_position = (round(x), round(y))
        sure = getattr(symbol, "melodraft_sure", None)  # Melodraft L23o
        if sure is not None:
            note.melodraft_sure = int(1000 * sure[0] * min(sure[1], sure[2]))
'''),
]

WRITER_L23O = [
    ('''        xml.append(ET.Comment(f" imgpos: {x}, {y} "))
''', '''        xml.append(ET.Comment(f" imgpos: {x}, {y} "))
    if getattr(note, "melodraft_sure", None) is not None:  # Melodraft L23o
        xml.append(ET.Comment(f" sure: {note.melodraft_sure} "))
'''),
]

# Item L23m3 (docs/LEVE-REGISTRO.md, L23m3): a page which fills the photo, or a bent one, has no four corners for L23m's
# straightening, and homr then loses staffs or reads their measures out of order (it flattens each staff on its own, but
# only after it has found and grouped them on the crooked page). Now the staffs found say how the page lies: one smooth
# surface through all of them, and the slope of the stems and bar lines, turn the photo into the flat page, and the
# staffs are found once more on it. Only when a staff climbs or falls by FLAT_FROM staff spaces or more; less than that
# homr reads as well without it, and a second look costs time; twice that when the photo cuts the beginning of most
# staffs (their clefs). The positions (imgpos) still point into the photo sent.
MARK_L23M3 = '# Melodraft L23m3'

FLATTEN = '''# Melodraft L23m3: the page flattened by its staffs (docs/LEVE-REGISTRO.md, L23m3)
FLAT_FROM = 7  # staff spaces a staff climbs, falls or bends by, from which the page is flattened
FLAT_FROM_CUT = 14  # the same when the photo cuts the beginning of most staffs
_FLAT_SOURCE_WIDTH = 2400  # homr reads the page 1920 pixels wide: more of a large photo is only memory


class FlatPage:
    """
    Where each point (u, v) of the flat page is in the photo, both in pixels of the page homr analysed (width, height):
      y = v + the sum of X^p (a_p0 + a_p1 V + a_p2 V^2), p from 1 to 4: the curve of the staff at the height v
      x = u + V (b0 + b1 U + b2 V): the direction of the stems and bar lines
    with X, U and V counted from the middle of the page, in page widths.
    """

    def __init__(self, width: int, height: int) -> None:
        self.width, self.height = width, height
        self.curve = np.zeros((4, 1))
        self.slant = np.zeros(3)
        self.box = (0.0, 0.0, float(width), float(height))
        self.drift = 0.0

    def to_photo(self, u: NDArray, v: NDArray) -> tuple[NDArray, NDArray]:
        across, down = (u - self.width / 2) / self.width, (v - self.height / 2) / self.width
        x = u + self.width * down * (self.slant[0] + self.slant[1] * across + self.slant[2] * down)
        return x, v + self.width * (_flat_terms((x - self.width / 2) / self.width, down, self.curve.shape[1]) @ self.curve.ravel())

    def flatten(self, photo: NDArray) -> tuple[NDArray, Callable[[tuple[float, float]], tuple[float, float]]]:
        """The flat page, and the mapping of its points back into the photo."""
        full = photo.shape[1] / self.width
        if photo.shape[1] > _FLAT_SOURCE_WIDTH:
            size = (_FLAT_SOURCE_WIDTH, round(photo.shape[0] * _FLAT_SOURCE_WIDTH / photo.shape[1]))
            photo = cv2.resize(photo, size, interpolation=cv2.INTER_AREA)
        scale = photo.shape[1] / self.width
        left, top, right, bottom = self.box
        width, height = round((right - left) * scale), round((bottom - top) * scale)
        # the surface is smooth: worked out every 16 pixels, and in between by interpolation
        columns, rows = max(2, width // 16), max(2, height // 16)
        u = left + (np.arange(columns) + 0.5) * (right - left) / columns
        v = top + (np.arange(rows) + 0.5) * (bottom - top) / rows
        map_x, map_y = (
            cv2.resize(((part + 0.5) * scale - 0.5).astype(np.float32), (width, height), interpolation=cv2.INTER_LINEAR)
            for part in self.to_photo(*np.meshgrid(u, v))
        )
        # outside the photo, plain paper: its last pixels drawn on would look like staff lines
        some = photo[::16, ::16].reshape(-1, photo.shape[2])
        light = some.sum(1)
        paper = [float(c) for c in np.median(some[light >= np.median(light)], 0)]
        page = cv2.remap(photo, map_x, map_y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=paper)

        def mapping(point: tuple[float, float]) -> tuple[float, float]:
            x, y = self.to_photo(
                np.float64(left + (point[0] + 0.5) * (right - left) / width),
                np.float64(top + (point[1] + 0.5) * (bottom - top) / height),
            )
            return float((x + 0.5) * full - 0.5), float((y + 0.5) * full - 0.5)

        return page, mapping


def _flat_terms(across: NDArray, down: NDArray, powers: int) -> NDArray:
    return np.stack([across**p * down**q for p in (1, 2, 3, 4) for q in range(powers)], -1)


def _stem_slopes(stems: NDArray, unit: float) -> NDArray:
    """x, y and dx/dy of each long thin upright mark of the segmentation: stems and bar lines."""
    count, labels, stats, centers = cv2.connectedComponentsWithStats((stems > 0).astype(np.uint8), connectivity=8)
    result = []
    for i in range(1, count):
        x, y, w, h, area = stats[i]
        if h < 2.5 * unit or area > 0.9 * unit * h or w > 0.6 * h:
            continue
        ys, xs = np.nonzero(labels[y : y + h, x : x + w] == i)
        dy, dx = ys - ys.mean(), xs - xs.mean()
        slope = float((dy * dx).sum() / (dy * dy).sum())
        if np.sqrt(np.mean((dx - slope * dy) ** 2)) <= 0.3 * unit:
            result.append((centers[i][0], centers[i][1], slope))
    return np.array(result, float).reshape(-1, 3)


def find_flat_page(staffs: list[Staff], stems: NDArray, height: int, width: int) -> FlatPage | None:
    """How the page lies, by its staffs; None when it is flat enough, or they don't agree."""
    lines = [np.array([(p.x, np.mean(p.y)) for p in staff.grid], float) for staff in staffs]
    lines = [line for line in lines if len(line) >= 5]
    if len(lines) < 2:
        return None
    unit = float(np.median([staff.average_unit_size for staff in staffs]))
    flat = FlatPage(width, height)
    across = [(line[:, 0] - width / 2) / width for line in lines]
    # the height of each staff in the middle of the page, first by its own line or parabola
    at = np.array([
        np.polyval(np.polyfit(x, line[:, 1] / width, 2 if np.ptp(x) > 0.3 else 1), np.clip(0, x.min(), x.max()))
        for x, line in zip(across, lines, strict=True)
    ])
    staff_of = np.concatenate([np.full(len(x), k) for k, x in enumerate(across)])
    xs, ys = np.concatenate(across), np.concatenate([line[:, 1] / width for line in lines])
    powers, middle = min(3, len(lines) - 1), height / 2 / width
    # little weight against bends the staffs don't show, more for the finer ones
    ridge = np.diag([1e-6 * len(xs) * a * b for a in (1, 3, 30, 100) for b in (1, 0.3, 0.6)[:powers]])
    curve, off = np.zeros(4 * powers), np.zeros(len(xs))
    for _ in range(12):
        terms = _flat_terms(xs, at[staff_of] - middle, powers)
        weights = 1 / np.maximum(1, np.abs(off) * width / (0.3 * unit))
        weighted = (terms * weights[:, None]).T
        curve = np.linalg.solve(weighted @ terms + ridge, weighted @ (ys - at[staff_of]))
        off = ys - at[staff_of] - terms @ curve
        for k in range(len(lines)):
            shift = np.median(off[staff_of == k])
            at[k] += shift
            off[staff_of == k] -= shift
    bends = _flat_terms(xs, at[staff_of] - middle, powers) @ curve
    off = ys - at[staff_of] - bends
    flat.curve = curve.reshape(4, powers)
    flat.drift = float(max(np.ptp(bends[staff_of == k]) for k in range(len(lines))) * width / unit)
    # without its clef a staff is a guess, which a second look changes more than it corrects
    cut = sum(line[0, 0] < 1.5 * unit for line in lines) > len(lines) / 2
    apart = np.sqrt(np.mean(np.minimum(np.abs(off) * width / unit, 3) ** 2))
    # (Melodraft L23o6: a page far from level is found in pieces, which agree less)
    if flat.drift < (FLAT_FROM_CUT if cut else FLAT_FROM) or apart > max(0.6, 0.045 * flat.drift):
        return None

    slopes = _stem_slopes(stems, unit)
    if len(slopes) >= 12:
        down = (slopes[:, 1] - height / 2) / width
        terms = np.stack([np.ones(len(slopes)), (slopes[:, 0] - width / 2) / width, 2 * down], -1)
        weights = np.ones(len(slopes))
        for _ in range(15):
            weighted = (terms * weights[:, None]).T
            flat.slant = np.linalg.solve(
                weighted @ terms + 2e-4 * len(slopes) * np.diag([0, 1, 1]), weighted @ slopes[:, 2]
            )
            weights = 1 / np.maximum(1, np.abs(slopes[:, 2] - terms @ flat.slant) / 0.015)

    # What to keep: the width of the staffs with a margin, and all the photo has above and below them
    u, v = np.meshgrid(np.linspace(-0.2 * width, 1.2 * width, 141), np.linspace(-0.3 * height, 1.3 * height, 161))
    x, y = flat.to_photo(u, v)
    first = max(0, min(line[0, 0] for line in lines) - 0.07 * width)
    last = min(width - 1, max(line[-1, 0] for line in lines) + 0.05 * width)
    among = (v >= at.min() * width) & (v <= at.max() * width) & (x >= first) & (x <= last)
    if not among.any():
        return None
    left, right = u[among].min(), u[among].max()
    kept = (u >= left) & (u <= right) & (x >= 0) & (x <= width - 1) & (y >= 0) & (y <= height - 1)
    top, bottom = v[kept].min(), v[kept].max()
    inside = (u >= left) & (u <= right) & (v >= top) & (v <= bottom)
    # a surface which folds over itself, or draws a part of the page much larger, is not a sheet of paper
    stretch_x = np.gradient(x, axis=1) / (u[0, 1] - u[0, 0])
    stretch_y = np.gradient(y, axis=0) / (v[1, 0] - v[0, 0])
    if min(stretch_x[inside].min(), stretch_y[inside].min()) < 0.4:
        return None
    flat.box = (float(left), float(top), float(right), float(bottom))
    return flat


'''

STAFF_DEWARPING_L23M3 = [
    ('import cv2\nimport numpy as np\n',
     'from collections.abc import Callable  # Melodraft L23m3\n\nimport cv2\nimport numpy as np\n'),
    ('def warp_image_randomly(', FLATTEN + 'def warp_image_randomly('),
]

MAIN_L23M3 = [
    ('from homr.staff_parsing import parse_staffs\n',
     'from homr.staff_dewarping import FlatPage, find_flat_page  # Melodraft L23m3\n'
     'from homr.staff_parsing import parse_staffs\n'),
    ('''    image_path: str, enable_debug: bool, enable_cache: bool, segnet_use_gpu: bool
) -> tuple[InputPredictions, Debug, PointMapping]:
''', '''    image_path: str, enable_debug: bool, enable_cache: bool, segnet_use_gpu: bool,
    flat: FlatPage | None = None,  # Melodraft L23m3
) -> tuple[InputPredictions, Debug, PointMapping]:
'''),
    ('''    image, crop_top_left = autocrop_with_offset(image)
''', '''    image, crop_top_left = autocrop_with_offset(image)
    image, undo_flatten = flat.flatten(image) if flat else (image, lambda point: point)  # Melodraft L23m3
'''),
    ('''        undo_crop(*crop_top_left),
''', '''        undo_flatten,  # Melodraft L23m3
        undo_crop(*crop_top_left),
'''),
    ('''def detect_single_staffs(image_path: str, config: ProcessingConfig) -> SingleStaffs:
    predictions, debug, to_input_image = load_and_preprocess_predictions(
        image_path, config.enable_debug, config.enable_cache, config.segnet_use_gpu
    )
''', '''def detect_single_staffs(
    image_path: str, config: ProcessingConfig, flat: FlatPage | None = None  # Melodraft L23m3
) -> SingleStaffs:
    predictions, debug, to_input_image = load_and_preprocess_predictions(
        image_path, config.enable_debug, config.enable_cache, config.segnet_use_gpu, flat
    )
'''),
    ('''def group_staffs(predictions: InputPredictions, staffs: list[Staff]) -> list[MultiStaff]:
''', '''def detect_flat_staffs(image_path: str, config: ProcessingConfig) -> SingleStaffs:  # Melodraft L23m3
    """The staffs of the page, found again on the flat page when they show it bent or held at an angle."""
    single = detect_single_staffs(image_path, config)
    try:
        flat = find_flat_page(single.staffs, single.predictions.stems_rest, *single.predictions.staff.shape[:2])
        if flat is None:
            return single
        eprint("The page is bent or at an angle, by", round(flat.drift, 1), "staff spaces: flattened by its staffs")
        again = detect_single_staffs(image_path, config, flat)
    except (NoStaffDetectedError, np.linalg.LinAlgError, cv2.error) as e:
        eprint("Not flattened:", e)
        return single
    # Melodraft L23o6: fewer staffs, but more of them, is a page whose staffs were found in pieces
    seen = [sum((s.max_x - s.min_x) / s.average_unit_size for s in found.staffs) for found in (single, again)]
    if len(again.staffs) < len(single.staffs) and seen[1] < 1.1 * seen[0]:
        eprint("Fewer staffs on the flat page: the photo is read as it was", [round(float(v)) for v in seen])
        return single
    eprint("Staffs:", len(single.staffs), "on the photo,", len(again.staffs), "on the flat page", [round(float(v)) for v in seen])
    return again


def group_staffs(predictions: InputPredictions, staffs: list[Staff]) -> list[MultiStaff]:
'''),
    ('''    single = detect_single_staffs(image_path, config)
    debug, staffs = single.debug, single.staffs
''', '''    single = detect_flat_staffs(image_path, config)  # Melodraft L23m3
    debug, staffs = single.debug, single.staffs
'''),
]

# Item L23t (docs/LEVE-REGISTRO.md, L23t), the review: (1) a title that could not be read, or took too long, leaves the
# score without one, and no longer ends the conversion; (2) a page is drawn from a PDF with 40 megapixels at most (a sheet
# scanned at one point for each pixel gave 151; homr then reads it 1920 pixels wide), and what is left of a photo or page
# is not read when it is TALLEST times as tall as wide (1920 pixels wide, it would take more memory than there is) or
# only a line (32 pixels tall), nor is a sheet of paper looked for in such a strip; (3) an error says its kind and its
# place, which is all the service writes in its log.
MARK_L23T = '# Melodraft L23t'

PDF_UTILS_L23T = [
    ('import os\n', 'import math  # Melodraft L23t\nimport os\n'),
    ('def render_pdf_to_image(', 'PAGE_PIXELS = 40e6  # Melodraft L23t\n\n\ndef render_pdf_to_image('),
    ('            bitmap = page.render(scale=scale)\n',
     '            width, height = page.get_size()  # Melodraft L23t\n'
     '            bitmap = page.render(scale=min(scale, math.sqrt(PAGE_PIXELS / max(1.0, width * height))))\n'),
]

MAIN_L23T = [
    ('class PredictedSymbols:\n', 'TALLEST = 8  # Melodraft L23t\n\n\nclass PredictedSymbols:\n'),
    ('''    cropped_shape = image.shape
    image = resize_image(image)
    preprocessed''', '''    cropped_shape = image.shape
    if image.shape[0] > TALLEST * image.shape[1] or image.shape[1] > 60 * image.shape[0]:  # Melodraft L23t
        raise NoStaffDetectedError("A strip, not a page")
    image = resize_image(image)
    preprocessed'''),
    ('''            title = title_future.result(60)
''', '''            try:
                title = title_future.result(60)
            except Exception as e:  # Melodraft L23t: a score without its title, not no score
                eprint("The title could not be read:", type(e).__name__)
                title = ""
'''),
    ('''            eprint(f"An error occurred while processing {image_file}: {e}")
            raise
''', '''            eprint(f"An error occurred while processing {image_file}: {e}")
            place, at = e.__traceback__, ""  # Melodraft L23t: the last place in homr's own code
            while place is not None:
                name = place.tb_frame.f_code.co_filename.replace("\\\\", "/")
                if "/homr/" in name.replace("/opt/homr/", ""):
                    at = f"{os.path.basename(name)}:{place.tb_lineno}"
                place = place.tb_next
            eprint(f"{type(e).__name__} at {at}")
            raise
'''),
]

# Item L23w (docs/LEVE-REGISTRO.md, L23w): a photo of a screen shows the dots of the screen, as strong as the staff lines of
# a page drawn there, and homr then lost measures (28% of the notes of an iPhone's photo of a monitor; the same photos
# without the dots, 12 megapixels too, are read whole). The page is made 1920 pixels wide before homr looks at it, and the
# dots are then 2 to 5 pixels apart: a pattern all over the page, which paper does not have (at most 0.0067 of its
# brightness, in 430 photos and scanned pages; the weakest screen that spoiled a reading, 0.015). Only when it is there,
# the page is blurred by half of that distance, which takes the dots away and leaves the staff lines; any other photo or
# page stays as it is, bit by bit.
MARK_L23W = '# Melodraft L23w'

SCREEN = '''

DOTS_FROM = 0.01  # Melodraft L23w: how strong the pattern is, of the paper's brightness


def smooth_screen(image: NDArray) -> NDArray:  # Melodraft L23w
    """The page without the dots of the screen it was photographed on; any other page as it is."""
    size = 256
    height, width = image.shape[:2]
    if min(height, width) < size:
        return image
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    window = np.outer(np.hanning(size), np.hanning(size)).astype(np.float32)
    down, across = np.meshgrid(np.abs(np.fft.fftfreq(size)), np.fft.rfftfreq(size), indexing="ij")
    rate = np.hypot(across, down)
    # up to 5 pixels apart, and not one above the other: so are the staff lines
    looked = (rate > 0.2) & (rate <= 0.55) & (across > 0.35 * down)
    seen = []
    for y in np.linspace(0, height - size, max(1, min(8, height // size))).astype(int):
        for x in np.linspace(0, width - size, max(1, min(6, width // size))).astype(int):
            tile = gray[y : y + size, x : x + size].astype(np.float32)
            light = max(1.0, float(tile.mean()))
            waves = np.abs(np.fft.rfft2((tile - light) * window)) * looked
            at = int(waves.argmax())
            seen.append((light, waves.flat[at] * 2 / window.sum() / light, 1 / max(0.2, rate.flat[at])))
    tiles = np.array(seen)
    tiles = tiles[tiles[:, 0] >= 0.4 * tiles[:, 0].max()]  # not what is dark around the page
    # the dots are everywhere, also where nothing is printed; the pattern of close stems isn't
    if np.percentile(tiles[:, 1], 25) < DOTS_FROM:
        return image
    apart = np.median(tiles[:, 2])
    eprint("The dots of a screen,", round(float(apart), 1), "pixels apart: smoothed")
    return cv2.GaussianBlur(image, (0, 0), max(1.0, 0.5 * float(apart)))
'''

COLOR_ADJUST_L23W = [
    ('import cv2\n\nfrom homr.type_definitions import NDArray\n',
     'import cv2\nimport numpy as np  # Melodraft L23w\n\nfrom homr.simple_logging import eprint\n'
     'from homr.type_definitions import NDArray\n' + SCREEN),
]

MAIN_L23W = [
    ('''    image = resize_image(image)
    preprocessed''', '''    image = color_adjust.smooth_screen(resize_image(image))  # Melodraft L23w
    preprocessed'''),
]

# Item L23x (docs/LEVE-REGISTRO.md, L23x): homr calls every part "Voice", or "Piano" with two staves. Now the text printed
# to the left of the first system's staffs, read by the title's reader (RapidOCR) on the first page with music, names the
# parts, and the one of a later system gives the abbreviations. A wrong name is worse than "Voice", so a text counts only
# at the middle of its staff, read with little doubt, and when it names an instrument or a voice in one of the languages
# below (a lesson's or a measure's number, a tempo or a scribble does not), or when every staff of the system has such a
# text beside it (the characters of an opera); an abbreviation only when its letters are in the name in the same order.
# The systems are grouped before the title is read, not after, and the later pages, whose titles were dropped, are not
# read for one any more.
MARK_L23X = '# Melodraft L23x'

NAMES = '''

_PLAYERS = _INSTRUMENTS | set(  # Melodraft L23x: the instruments and voices, without accents
    """violins violas violini viole violon violons violines violinen bratsche bratschen alti cellos violoncelli violoncelle
    violoncelles violoncellos violoncelo violoncelos contrabasses contrabassi contrabasso contrabaixo contrabajo
    contrebasse contrebasses kontrabass kontrabasse baixo bajo basse bassi basses flutes flauti flauta flautas floten piccolo
    ottavino flautim flautin oboes oboi hautbois oboen clarinets clarinetto clarinetti clarinete clarinetes clarinette
    clarinettes klarinetten bassoons fagotto fagotti fagote fagotes fagot basson bassons fagotte contrabassoon kontrafagott
    horns corni cor cors trompa trompas horner trumpets trombe trompeta trompetas trompette trompettes trompeten
    cornets cornetto corneta kornett flugelhorn fliscorne trombon trombones tromboni posaunen tubas euphonium bombardino saxophone
    saxophones sax saxofone saxofono saxofon saxophon tympani timpano pauken timpanos marimba xylophone vibraphone glockenspiel celesta harpa
    harpe piano pianoforte
    fortepiano keyboard cravo harpsichord cembalo clavecin clave organo orgao orgue accordion acordeao akkordeon
    guitars violao violoes chitarra banjo mandolin mandolino bandolim lute sopranos altos tenors tenore tenori tenores contralto alt fiddle
    contraltos mezzo baritono barytono baryton bariton baritones bas sopran sopranes voz vozes voces voix voce voci stimme
    coro choir chor choeur melody melodia melodie recorder recorders blockflote cavaquinho ob fl picc cl
    clar kl klar bsn bn fg fag hn hr cor tpt trp tr tbn trb pos tba tb timp pk hrp gtr pno pf vln vlns vl vn vni viol
    vla vlas va br vc vcl vcs vlc cb cbs db kb sop ten bar mar xyl vib glock cel org acc euph"""
    .split()
)
# The app opens a part of one of these names with a drum's staff, where the notes homr read change places: no name
_DRUMS = set(
    """drum drums drumset percussion percussao percusion percussioni percussione perc bateria batteria batterie schlagzeug
    schlagwerk snare caixa cymbal cymbals triangle triangulo triangolo tambourine tamburo tambor tam gong bongo bongos conga timbales
    congas claves cowbell maracas cajon guiro shaker castanets kit block blocks tom toms""".split()
)
# what a name may have beside an instrument: which one, in what key
_BESIDE = set("in e et und y and the 1st 2nd 3rd 4th i ii iii iv v vi a b bb c d eb f g h es as si sib mi mib la do fa".split())


def _name_words(text: str) -> list[str]:  # Melodraft L23x
    import re
    import unicodedata

    plain = "".join(c for c in unicodedata.normalize("NFKD", text.lower()) if not unicodedata.combining(c))
    return re.findall(r"[a-z]+|[0-9]+", plain)


def _part_name(text: str, sure: float, short: bool = False) -> str:  # Melodraft L23x
    """The name of a part in the text beside its staff, or none."""
    import re

    text = " ".join(text.split()).strip(" ,;:-_|'")
    # "Violin l" and "Violinll" for "Violin I" and "Violin II"
    numeral = re.fullmatch(rf"([{_LATIN}]+\\.?) ?([Il|]{{1,3}})", text)
    if numeral and "".join(_name_words(numeral[1])) in _PLAYERS and "".join(_name_words(text)) not in _PLAYERS:
        text = f"{numeral[1]} {'I' * len(numeral[2])}"
    words = _name_words(text)
    foreign = any(letter.isalpha() and not re.match(rf"[{_LATIN}]", letter) for letter in text)
    if not words or foreign or not _DRUMS.isdisjoint(words) or len(text) > 40 or not (text[0].isupper() or text[0].isdigit()):
        return ""
    if any(word.isdigit() and not 1 <= int(word) <= 8 for word in words):
        return ""  # a lesson's number, or "Fl.12" for "Fl. 1 2"
    text = re.sub(r"\\b([ABDEG])b\\b", "\\\\1\u266d", text)  # "Bb Trumpet"
    text = re.sub(r"\\.(?=\\w)", ". ", text)  # "Cl.1"
    if short:
        text = re.sub(r"^([FKV])I(?![A-Za-z])", r"\\1l", text)  # "VI. 1" and "KI." for "Vl. 1" and "Kl."
        return text if sure >= 0.6 and len(text) <= 12 else ""
    others = [word for word in words if word not in _PLAYERS and word not in _BESIDE and not word.isdigit()]
    if not any(word in _PLAYERS for word in words) or sure < (0.9 if others else 0.8) or any(map(_is_direction, others)):
        return ""
    return text


def _short_name(text: str, sure: float, name: str) -> str:  # Melodraft L23x
    """The abbreviation read beside a later system, when it is one of this name: "Vln. I" of "Violin I"."""
    short = _part_name(text, sure, short=True)
    letters, whole = "".join(_name_words(short)), "".join(_name_words(name))
    left = iter(whole)
    if not letters or letters[0] != whole[0] or not all(letter in left for letter in letters):
        return ""
    return short


def _names_from(first: list[tuple[str, float]], later: list[tuple[str, float]]) -> list[tuple[str, str]]:  # Melodraft L23x
    """The name and the abbreviation of each part ("" without one), from the texts beside a system and a later one."""
    names = [_part_name(text, sure) for text, sure in first]
    words = ["".join(_name_words(text)) for text, _ in first]
    if "".join(words) in ("satb", "sab", "ssa", "ssaa", "ttbb"):
        names = [text for text, _ in first]  # a page from inside a choral score: the voices by their letters
    elif len(first) > 1 and all(
        sure >= 0.95 and text[:1].isupper() and len(word) >= 3 and word.isalpha() and not _only_directions(text)
        and _DRUMS.isdisjoint(_name_words(text))
        for (text, sure), word in zip(first, words, strict=True)
    ):
        names = [name or text for name, (text, _) in zip(names, first, strict=True)]
    short = [_short_name(text, sure, name) if name else "" for name, (text, sure) in zip(names, later, strict=True)]
    return list(zip(names, short, strict=True))


def _texts_beside(image: np.ndarray, staffs: list[Staff]) -> list[tuple[str, float]]:  # Melodraft L23x
    """The text to the left of each staff of a system, at its middle, and how sure RapidOCR was of it."""
    none = [("", 0.0)] * len(staffs)
    unit = float(np.median([staff.average_unit_size for staff in staffs]))
    lines = [staff.grid[0].y for staff in staffs]  # the staff's lines where it begins
    edges = [float(staff.min_x) for staff in staffs]
    top, bottom = max(0, int(lines[0][0] - 3 * unit)), int(lines[-1][-1] + 3 * unit)
    if min(edges) < 2 * unit:
        return none
    beside = image[top:bottom, : int(max(edges))].copy()
    # in a photo the staffs begin one further than the other: what is past each one's beginning is music
    begins = np.interp(np.arange(beside.shape[0]) + top, [(line[0] + line[-1]) / 2 for line in lines], edges)
    music = np.arange(beside.shape[1])[None, :] > begins[:, None]
    beside[music] = np.median(beside.reshape(-1, beside.shape[2]), axis=0)
    read = _reader(beside)
    if not isinstance(read, RapidOCROutput) or read.boxes is None or read.txts is None:
        return none
    texts = [TextBox(text, box) for box, text in zip(read.boxes, read.txts, strict=True)]
    for text, score in zip(texts, read.scores or (), strict=False):
        text.sure = score
    texts = [text for text in _merge_texts(texts) if unit <= text.height <= 6 * unit]
    found = []
    for staff, line in zip(staffs, lines, strict=True):
        reach = 0 if staff.is_grandstaff else 1.5 * unit
        own = [text for text in texts if line[0] - reach <= top + (text.top + text.bottom) / 2 <= line[-1] + reach]
        own.sort(key=lambda text: text.top)
        if own and abs(top + (own[0].top + own[-1].bottom) / 2 - (line[0] + line[-1]) / 2) <= 2.5 * unit:
            sure = min(getattr(text, "sure", 1.0) for text in own)
            found.append((" ".join(text.text.strip() for text in own), float(sure)))
        else:
            found.append(("", 0.0))
    return found


def _read_names(debug: Debug, systems: list[list[Staff]]) -> list[tuple[str, str]]:  # Melodraft L23x
    """The parts' names, when the first system has every part: then its staffs are the parts, in this order."""
    most = max(len(staffs) for staffs in systems)
    if len(systems[0]) != most:
        return []
    first = _texts_beside(debug.original_image, systems[0])
    if not any(text for text, _ in first):
        return []
    later = next((staffs for staffs in systems[1:] if len(staffs) == most), None)
    names = _names_from(first, _texts_beside(debug.original_image, later) if later else [("", 0.0)] * most)
    eprint("Texts beside the staffs:", first, "the parts' names:", names)
    return names


def _detect_title_and_names(debug: Debug, top_staff: Staff, systems: list[list[Staff]]) -> "_Title":  # Melodraft L23x
    found = _detect_title_task(debug, top_staff)
    title = _Title(found)
    title.composer = getattr(found, "composer", "")
    try:
        title.names = _read_names(debug, systems)
    except Exception as e:  # noqa: BLE001 (a score without the parts' names, not without its title)
        eprint("The names of the parts could not be read:", repr(e))
    return title
'''

TITLE_DETECTION_L23X = [
    ('\n\ndef download_ocr_weights() -> None:', NAMES + '\n\ndef download_ocr_weights() -> None:'),
    ('def detect_title(debug: Debug, top_staff: Staff) -> Future[str]:\n',
     'def detect_title(debug: Debug, top_staff: Staff, systems: list[list[Staff]]) -> Future[str]:  # Melodraft L23x\n'),
    ('    return _executor.submit(_detect_title_task, debug, top_staff)\n',
     '    return _executor.submit(_detect_title_and_names, debug, top_staff, systems)  # Melodraft L23x\n'),
    ('    composer = ""\n\n\n_LATIN', '    composer = ""\n    names: tuple = ()  # Melodraft L23x\n\n\n_LATIN'),
]

MAIN_L23X = [
    ('''    if config.title_detection:
        title_future = detect_title(debug, staffs[0])
    else:
        title_future = Future()
        title_future.set_result("")

    multi_staffs = group_staffs(single.predictions, staffs)
''', '''    multi_staffs = repair_systems(debug, group_staffs(single.predictions, staffs))  # Melodraft L23x: before the title
    if config.title_detection:
        title_future = detect_title(debug, staffs[0], [row.staffs for row in multi_staffs])
    else:
        title_future = Future()
        title_future.set_result("")
'''),
    ('        multi_staffs = repair_systems(debug, multi_staffs)\n',
     '        if config.read_staff_positions:  # Melodraft L23x: the others were repaired before the title\n'
     '            multi_staffs = repair_systems(debug, multi_staffs)\n'),
    ('            xml_paths.append(xml_path)\n',
     '            xml_paths.append(xml_path)\n'
     '            config.title_detection = False  # Melodraft L23x: a score has the title and the names of its first page\n'),
]

# The instrument by its name too, only of those which sound as they are written: homr writes no transposition.
MUSIC_XML_L23X = [
    ('def _part_metadata(', '''_SOUNDS = {  # Melodraft L23x: MusicXML's sound, the MIDI program (from 1), and the names, without accents
    ("voice.soprano", 53): "soprano", ("voice.alto", 53): "alto contralto", ("voice.tenor", 53): "tenor tenore",
    ("voice.bass", 53): "bass basso baixo bajo basse",
    ("strings.violin", 41): "violin violins violino violine violon violini violines",
    ("strings.viola", 42): "viola violas bratsche", ("strings.cello", 43): "cello violoncello violoncellos violoncelo violoncelle",
    ("wind.flutes.flute", 74): "flute flutes flauta flauto flote", ("wind.reed.oboe", 69): "oboe oboes hautbois",
    ("wind.reed.bassoon", 71): "bassoon bassoons fagott fagote fagotto basson",
    ("brass.trombone", 58): "trombone posaune", ("brass.tuba", 59): "tuba",
}


def name_parts(part_list: ET.Element, names: list[tuple[str, str]]) -> None:  # Melodraft L23x
    """The names read beside the first system, when there is one for each part; a part without one stays as it was."""
    from homr.title_detection import _name_words  # noqa: PLC0415

    parts = part_list.findall("score-part")
    if len(parts) != len(names):
        return
    words = [[word for word in _name_words(name) if not word.isdigit() and word not in ("i", "ii", "iii", "iv")] for name, _ in names]
    choir = any(word in (["soprano"], ["tenor"], ["tenore"]) for word in words)
    for part, (name, short), its in zip(parts, names, words, strict=True):
        if not name:
            continue
        written = part.find("part-name")
        written.text = name
        if short:
            abbreviation = ET.Element("part-abbreviation")
            abbreviation.text = short
            part.insert(list(part).index(written) + 1, abbreviation)
        part.find("score-instrument/instrument-name").text = name
        sound = part.find("score-instrument/instrument-sound")
        if sound.text != "voice" or len(its) != 1:  # ("Bass Clarinet" is no bass)
            continue
        for (its_sound, program), known in _SOUNDS.items():
            # ("Alto" and "Bass" are voices only next to a soprano or a tenor)
            if its[0] in known.split() and (choir or not its_sound.startswith("voice.")):
                sound.text = its_sound
                part.find("midi-instrument/midi-program").text = str(program)


def _part_metadata('''),
    ('    root.append(build_part_list([part.has_two_staves for part in parts]))\n',
     '    root.append(build_part_list([part.has_two_staves for part in parts]))\n'
     '    name_parts(root[-1], getattr(title, "names", ()))  # Melodraft L23x\n'),
]

# Item L23o3 (docs/LEVE-REGISTRO.md, L23o3): a phone held flat above a page does not know which way is up, so its photo may
# say it is upright and lie on its side or be upside down: homr then found no staff, or read the page backwards (3% to 31%
# of the notes, and as sure of them as of good ones). Now a photo whose long thin lines run down is turned a quarter
# before anything else; and when most of the staffs found don't begin with a clef, the page is looked at upside down too,
# and kept so when most of them do then. A page read upright at once costs nothing more. The positions (imgpos) are of the
# page as it was read: <!-- imgturn: 1 to 3 -->, after imgpage, says by how many quarters, counterclockwise, the original
# was turned, and the app turns it as well (leve/src/original.ts).
MARK_L23O3 = '# Melodraft L23o3'

TURN = '''# Melodraft L23o3: which way up the page is (docs/LEVE-REGISTRO.md, L23o3)
def lines_run_down(img: NDArray) -> bool:
    \"\"\"The long thin lines of ink (the staffs') go from the top to the bottom of the image, and not across it.\"\"\"
    height, width = img.shape[:2]
    scale = min(1.0, 1200 / min(max(height, width), 2 * min(height, width)))
    size = (max(1, round(width * scale)), max(1, round(height * scale)))
    # (a sheet held at an angle has its lines neither across nor down)
    small, _ = straighten_page(cv2.resize(img, size, interpolation=cv2.INTER_AREA))
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    ink = (cv2.blur(gray, (15, 15)).astype(np.int16) - gray > 10).astype(np.uint8)
    across = int(cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((1, 40), np.uint8)).sum())
    down = int(cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((40, 1), np.uint8)).sum())
    return down > 1.15 * across


def turn_page(img: NDArray, quarters: int) -> NDArray:
    \"\"\"The image turned by quarters, counterclockwise.\"\"\"
    return np.ascontiguousarray(np.rot90(img, quarters)) if quarters else img


def turn_crop(
    crop: tuple[int, int, int, int], height: int, width: int, quarters: int
) -> tuple[int, int, int, int]:
    \"\"\"A PDF page's crop (x, y and the size of the whole page) once the page is turned; height and width: the crop's.\"\"\"
    x, y, page_width, page_height = crop
    if not page_width:
        return crop
    for _ in range(quarters):
        x, y, page_width, page_height = y, page_width - x - width, page_height, page_width
        height, width = width, height
    return x, y, page_width, page_height


'''

AUTOCROP_L23O3 = [('def autocrop_with_offset(', TURN + 'def autocrop_with_offset(')]

UPRIGHT = '''# Melodraft L23o3: how each image read was turned (quarters, counterclockwise), and its height and width as sent
PAGE_TURNS: dict[str, tuple[int, int, int]] = {}


def share_with_clefs(single: SingleStaffs | None) -> float:  # Melodraft L23o3
    \"\"\"The share of the staffs that begin with a clef, and don't end with one.\"\"\"
    if single is None:
        return -1.0
    ink, begun = single.predictions.clefs_keys > 0, 0
    for staff in single.staffs:
        unit = staff.average_unit_size
        rows = ink[max(0, round(staff.min_y - 2 * unit)) : round(staff.max_y + 2 * unit)]
        begin = rows[:, max(0, round(staff.min_x - 2 * unit)) : max(1, round(staff.min_x + 5 * unit))].sum()
        end = rows[:, max(0, round(staff.max_x - 5 * unit)) : max(1, round(staff.max_x + 2 * unit))].sum()
        begun += bool(begin >= unit * unit and begin >= 2 * end)
    return begun / len(single.staffs)


def detect_upright_staffs(image_path: str, config: ProcessingConfig) -> SingleStaffs:  # Melodraft L23o3
    \"\"\"The staffs of the page, turned when the photo is on its side or upside down.\"\"\"
    image = cv2.imread(image_path)
    side = int(image is not None and lines_run_down(image))
    found: dict[int, SingleStaffs | None] = {}

    def look(turn: int) -> float:
        PAGE_TURNS[image_path] = (turn, *(image.shape[:2] if image is not None else (0, 0)))
        try:
            found[turn] = detect_single_staffs(image_path, config)
        except NoStaffDetectedError:
            found[turn] = None
        return share_with_clefs(found[turn])

    best, share = side, look(side)
    if share < 0.5:
        other = look(side + 2)
        eprint("Few staffs begin with a clef:", round(share, 2), "of them; upside down", round(other, 2))
        if other >= 0.5 and other >= share + 0.25:
            best = side + 2
    if found[best] is None and side:  # (not a page on its side after all)
        best = 0
        look(0)
    PAGE_TURNS[image_path] = (best, *PAGE_TURNS[image_path][1:])
    if best:
        eprint("The page was turned by", best, "quarters")
    single = found[best]
    if single is None:
        raise NoStaffDetectedError("No staffs found")
    return single


'''

MAIN_L23O3 = [
    ('from homr.autocrop import autocrop_with_offset, straighten_page  # Melodraft L23m\n',
     'from homr.autocrop import (  # Melodraft L23o3: the turns\n'
     '    autocrop_with_offset,\n    lines_run_down,\n    straighten_page,\n    turn_crop,\n    turn_page,\n)\n'),
    ('    image, undo_straighten = straighten_page(image)  # Melodraft L23m\n',
     '    image = turn_page(image, PAGE_TURNS.get(image_path, (0,))[0])  # Melodraft L23o3\n'
     '    image, undo_straighten = straighten_page(image)  # Melodraft L23m\n'),
    ('def detect_flat_staffs(', UPRIGHT + 'def detect_flat_staffs('),
    ('    single = detect_single_staffs(image_path, config)\n    try:\n        flat =',
     '    single = detect_upright_staffs(image_path, config)  # Melodraft L23o3\n    try:\n        flat ='),
    ('            mark_page(xml_path, page, PAGE_CROPS.get(image_file, (0, 0, 0, 0)))  # Melodraft L23n\n',
     '            turn, *size = PAGE_TURNS.get(image_file, (0, 0, 0))  # Melodraft L23o3\n'
     '            crop = turn_crop(PAGE_CROPS.get(image_file, (0, 0, 0, 0)), *size, turn)\n'
     '            mark_page(xml_path, page, crop, turn)  # Melodraft L23n\n'),
]

RELIEUR_L23O3 = [
    ('def mark_page(path: str, page: int, crop: tuple[int, int, int, int]) -> None:  # Melodraft L23n\n',
     'def mark_page(path: str, page: int, crop: tuple[int, int, int, int], turn: int = 0) -> None:  # Melodraft L23n, L23o3\n'),
    ('''            measure.insert(0, ET.Comment(f" imgpage: {page} {' '.join(str(v) for v in crop)} "))
''', '''            if turn:  # Melodraft L23o3
                measure.insert(0, ET.Comment(f" imgturn: {turn} "))
            measure.insert(0, ET.Comment(f" imgpage: {page} {' '.join(str(v) for v in crop)} "))
'''),
]

# Item L27: how far homr is, for the person who waits: a line in stderr, "melodraft: {json}", as each page begins, once its
# staffs are found (where each one is on the page as it was sent, or turned as homr read it) and as each staff is read
# (progress.mjs reads them, on the service and in the browser). A grand staff is read at once and counts as its two staffs.
MARK_L27 = 'Melodraft L27'

SIMPLE_LOGGING_L27 = [
    ('import sys\n', 'import json  # Melodraft L27\nimport sys\n'),
    ('def eprint(', '''def progress(**what: Any) -> None:  # Melodraft L27
    print("melodraft: " + json.dumps(what, separators=(",", ":")), file=sys.stderr, flush=True)  # noqa: T201


def eprint('''),
]

STAFF_PARSING_L27 = [
    ('from homr.simple_logging import eprint\n', 'from homr.simple_logging import eprint, progress  # Melodraft L27\n'),
    ('def parse_staffs(\n', '''def _staff_outline(staff: Staff, place: PointMapping) -> list[float]:  # Melodraft L27
    """The staff's outline as x, y, x, y... in parts of the page: its top from left to right, its bottom back."""
    points = [staff.grid[round(i * (len(staff.grid) - 1) / 4)] for i in range(5)]
    room = 1.5 * float(staff.average_unit_size)
    outline = [(p.x, min(p.y) - room) for p in points] + [(p.x, max(p.y) + room) for p in reversed(points)]
    return [round(min(1.0, max(0.0, float(v))), 4) for point in outline for v in place(point)]


def parse_staffs(
'''),
    ('''    page_to_input_image: PointMapping = identity,
) -> list[list[EncodedSymbol]]:
''', '''    page_to_input_image: PointMapping = identity,
    place_on_page: PointMapping | None = None,  # Melodraft L27
) -> list[list[EncodedSymbol]]:
'''),
    ('''    def read(staff: Staff) -> list[EncodedSymbol]:
        if id(staff) not in readings:
''', '''    numbers: dict[int, int] = {}

    def tell_staffs(rows: list[MultiStaff]) -> None:  # Melodraft L27
        every = [staff for row in rows for staff in row.staffs]
        numbers.clear()
        numbers.update({id(staff): i for i, staff in enumerate(every)})
        if place_on_page is None:
            return
        progress(
            step="staffs",
            count=[2 if staff.is_grandstaff else 1 for staff in every],
            at=[_staff_outline(s, lambda p: place_on_page(page_to_input_image(p))) for s in every],
        )

    tell_staffs(staffs)

    def read(staff: Staff) -> list[EncodedSymbol]:
        if id(staff) not in readings:
            if id(staff) in numbers:  # Melodraft L27
                progress(step="read", staff=numbers[id(staff)])
'''),
]

MAIN_L27 = [
    ('from homr.simple_logging import eprint\n', 'from homr.simple_logging import eprint, progress  # Melodraft L27\n'),
    ('def process_image(\n', '''def place_on_page(image_path: str) -> PointMapping:  # Melodraft L27
    """From the image homr read (turned) to parts of the page as it was sent, turned the same way."""
    turn, height, width = PAGE_TURNS[image_path]
    x, y, page_width, page_height = turn_crop(PAGE_CROPS.get(image_path, (0, 0, 0, 0)), height, width, turn)
    if not page_width:
        x, y = 0, 0
        page_width, page_height = (height, width) if turn % 2 else (width, height)
    return lambda point: ((point[0] + x) / page_width, (point[1] + y) / page_height)


def process_image(
'''),
    ('''        result_staffs = parse_staffs(
''', '''        if not config.read_staff_positions:  # Melodraft L27
            progress(step="turn", turn=PAGE_TURNS[image_path][0])
        result_staffs = parse_staffs(
'''),
    ('''            page_to_input_image=to_input_image,
        )

        if not config.read_staff_positions:
''', '''            page_to_input_image=to_input_image,
            place_on_page=None if config.read_staff_positions else place_on_page(image_path),
        )

        progress(step="write")  # Melodraft L27
        if not config.read_staff_positions:
'''),
    ('''        eprint("=========================================")
        try:
            xml_path = process_image(''', '''        eprint("=========================================")
        progress(step="page", page=page + 1, pages=len(images))  # Melodraft L27
        try:
            xml_path = process_image('''),
]

# Item L23o5 (docs/LEVE-REGISTRO.md, L23o5): thin paper lets the staffs printed on the other side of the sheet show
# through, and homr reads them as music: measures of chords that are not there, and no title, as it looks for it above the
# first staff. Such a staff is much paler than the ones of the page, in its lines and in everything else on it. Both are
# measured against the paper beside them, so a shadow over a part of the page changes neither, and against the staffs of
# the same page, so a pale print keeps its own. Done before anything else looks at the staffs.
MARK_L23O5 = '# Melodraft L23o5'

THROUGH = '''# Melodraft L23o5: the staffs of the other side of the sheet (docs/LEVE-REGISTRO.md, L23o5)
THROUGH_LINES = 0.4  # how dark a staff's lines are, of the darkest staff's on the page, under which it may be one of those
THROUGH_INK = 0.5  # and the same of the darkest ink on it: a staff of this side with worn lines still has black notes


def staff_ink(staff: Staff, gray: NDArray) -> tuple[float, float]:
    """How much darker than the paper beside them the lines of a staff are, and its darkest ink: 0 to 1."""
    height, width = gray.shape
    unit = float(staff.average_unit_size)
    across = np.arange(max(0, int(staff.min_x)), min(width, int(staff.max_x)), 3)
    at, rows = [p.x for p in staff.grid], np.array([p.y for p in staff.grid])
    near, half, lines = max(1, round(0.2 * unit)), round(0.5 * unit), []
    for line in rows.T:
        y = np.round(np.interp(across, at, line)).astype(int)
        inside = (y >= half + near) & (y < height - half - near)
        x, y = across[inside], y[inside]
        ink = np.min([gray[y + d, x] for d in range(-near, near + 1)], axis=0).astype(float)
        paper = np.maximum(gray[y - half, x], gray[y + half, x]).astype(float)
        lines.append(1 - ink / np.maximum(paper, 1))
    if not sum(len(line) for line in lines):
        return 1.0, 1.0
    # from its first line to its last, along them: the text or the notes just over or under it are not its own
    top, bottom = np.interp(across, at, rows[:, 0]), np.interp(across, at, rows[:, -1])
    down = np.linspace(-0.05, 1.05, 50)[:, None]
    darkest, paper = np.percentile(gray[np.clip(top + down * (bottom - top), 0, height - 1).astype(int), across], (5, 80))
    return float(np.median(np.concatenate(lines))), float(1 - darkest / max(paper, 1))


def printed_here(staffs: list[Staff], image: NDArray) -> list[Staff]:
    """The staffs without those that only show through the paper."""
    if len(staffs) < 2:
        return staffs
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    seen = [staff_ink(staff, gray) for staff in staffs]
    lines, ink = (max(values) for values in zip(*seen, strict=True))
    kept = [s for s, (a, b) in zip(staffs, seen, strict=True) if a >= THROUGH_LINES * lines or b >= THROUGH_INK * ink]
    if len(kept) < len(staffs):
        eprint(len(staffs) - len(kept), "staffs only show through the paper:", [(round(a, 2), round(b, 2)) for a, b in seen])
    return kept


'''

MAIN_L23O5 = [
    ('def detect_single_staffs(\n', THROUGH + 'def detect_single_staffs(\n'),
    ("""    if len(staffs) == 0:
        raise NoStaffDetectedError("No staffs found")

    debug.write_bounding_boxes_alternating_colors("staffs", staffs)
""", """    if len(staffs) == 0:
        raise NoStaffDetectedError("No staffs found")
    staffs = printed_here(staffs, predictions.original)  # Melodraft L23o5

    debug.write_bounding_boxes_alternating_colors("staffs", staffs)
"""),
]

# Item L23o6 (docs/LEVE-REGISTRO.md, L23o6): thirteen photos of the pages of a violin book. (1) A fingering of 3 over two or four
# notes was read as a triplet: in a measure of one voice that only fits its time signature without some of its triplets,
# they are notes as written. (2) A footnote which shows how a sign is played, a small staff at the bottom of the page with
# an "=" between two pieces, or a small and short one beside the title, was read as measures of the piece. (3) One pair of
# staffs taken for a system, with doubt, on a page whose other staffs all stand alone, stands alone too. And in the steps
# above, the title and composer (L23m) and the flat page (L23m3). (4) A false staff no longer ends the whole conversion.
MARK_L23O6 = '# Melodraft L23o6'

VOCABULARY_L23O6 = [
    ('def _only_keep_lower_staff_if_there_is_a_clef(', '''def _straight_by_the_time(chords: list[list[EncodedSymbol]]) -> list[list[EncodedSymbol]]:  # Melodraft L23o6
    """A fingering over the notes ("3") may be read as a triplet: the measures of one voice which only fit their time
    signature with some of their triplets as plain notes have them so, as few as it takes."""
    measures, time = _group_into_measures(chords), Fraction(0)
    for number, measure in enumerate(measures):
        for symbol in (symbol for chord in measure for symbol in chord):
            signature = re.match(r"timeSignature(\\d+)/(\\d+)", symbol.rhythm)
            if signature:
                time = Fraction(int(signature[1]), int(signature[2]))
        runs: list[list[int]] = []
        for i, chord in enumerate(measure):
            if any(symbol.is_tuplet() for symbol in chord):
                if runs and runs[-1][-1] == i - 1:
                    runs[-1].append(i)
                else:
                    runs.append([i])
        played = [s for chord in measure for s in chord if s.rhythm.startswith(("note", "rest"))]
        voices = len({s.position for s in played}) > 1 or any(
            len({s.get_duration().fraction for s in chord if s in played}) > 1 for chord in measure
        )
        if not time or not 0 < len(runs) < 7 or voices or _get_duration_of_measure(measure) == time:  # noqa: PLR2004
            continue
        for some in (some for count in range(1, len(runs) + 1) for some in itertools.combinations(runs, count)):
            plain = {i for run in some for i in run}
            straight = [_remove_tuplets([chord])[0] if i in plain else chord for i, chord in enumerate(measure)]
            if _get_duration_of_measure(straight) == time:
                eprint("Triplets which do not fit the time signature, in measure", number + 1)
                measures[number] = straight
                break
    return _flatten_measures(measures)


def _only_keep_lower_staff_if_there_is_a_clef('''),
    ('        chords = _fix_over_eager_tuplets(chords)\n',
     '        chords = _straight_by_the_time(_fix_over_eager_tuplets(chords))  # Melodraft L23o6\n'),
]

FOOTNOTE = '''# Melodraft L23o6: the footnotes with music (docs/LEVE-REGISTRO.md, L23o6)
def is_footnote(staff: Staff, above: Staff, gray: NDArray) -> bool:
    """A staff smaller than the one above it, with "=" in a gap of its lines: how a sign of the piece is played."""
    unit = float(staff.average_unit_size)
    if unit > 0.93 * above.average_unit_size:
        return False
    across = np.arange(max(0, int(staff.min_x)), min(gray.shape[1], int(staff.max_x)))
    ends = [np.interp(across, [p.x for p in staff.grid], [p.y[line] for p in staff.grid]) for line in (0, -1)]
    down = np.arange(-0.125, 1.126, 0.025)[:, None]  # 10 rows for each space, from half a space over the staff
    rows = np.clip(ends[0] + down * (ends[1] - ends[0]), 0, gray.shape[0] - 1).astype(int)
    strip = gray[rows, across].astype(float)
    light = np.percentile(strip, 80, axis=0)[None].astype(np.float32)  # of each column: a photo has shadows
    ink = strip < 0.8 * cv2.blur(light, (int(4 * unit) | 1, 1))
    empty = np.flatnonzero(~ink[2:9].any(0) & ~ink[42:49].any(0))  # neither the first line nor the last
    for gap in np.split(empty, np.flatnonzero(np.diff(empty) > 1) + 1):
        if not 0.8 * unit <= len(gap) <= 4 * unit:
            continue
        bars = ink[:, gap].mean(1) > 0.3
        starts = np.flatnonzero(np.diff(bars.astype(int), prepend=0) == 1)
        if len(starts) != 2 or not 10 <= starts[0] < starts[1] <= 35 or not 4 <= starts[1] - starts[0] <= 14:  # noqa: PLR2004
            continue
        first, second = (ink[start : start + 3, gap].any(0) for start in starts)
        if bars.sum() <= 12 and (first & second).sum() >= 0.7 * ink[10:40, gap].any(0).sum():  # noqa: PLR2004
            return True
    return False


def without_examples(staffs: list[Staff], image: NDArray, read: NDArray) -> list[Staff]:
    """The staffs of the piece: not a small and short one beside the title (a scale to play first), nor a footnote.
    The others are painted over in the image which the notes are read from: they reach into the piece of a neighbor."""
    every = staffs
    if len(staffs) > 3:  # noqa: PLR2004
        unit = float(np.median([staff.average_unit_size for staff in staffs]))
        width = float(np.median([staff.max_x - staff.min_x for staff in staffs]))
        kept = [s for s in staffs if s.average_unit_size > 0.85 * unit or s.max_x - s.min_x > 0.5 * width]
        if len(kept) < len(staffs):
            eprint(len(staffs) - len(kept), "small staffs are examples, not a part of the piece")
            staffs = kept
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    while len(staffs) > 1 and is_footnote(staffs[-1], max(staffs[-3:-1], key=lambda s: s.average_unit_size), gray):
        eprint("The last staff is a footnote, not a part of the piece")
        staffs = staffs[:-1]
    for staff in every:
        if not any(staff is one for one in staffs):
            beyond = 3.5 * staff.average_unit_size
            edge = [(p.x, p.y[0] - beyond) for p in staff.grid] + [(p.x, p.y[-1] + beyond) for p in staff.grid[::-1]]
            edge = [(x + (beyond if x > staff.grid[0].x else -beyond) / 2, y) for x, y in edge]
            shape = cv2.fillPoly(np.zeros(read.shape[:2], np.uint8), [np.array(edge, np.int32)], 1) > 0
            read[shape] = np.percentile(read[shape], 70) if shape.any() else 0
    return staffs


'''

STAFF_PARSING_L23O6 = [
    ("""            readings[id(staff)] = parse_staff_image(
                debug, len(readings), staff, image, regions, config, page_to_input_image
            )
""", """            try:
                readings[id(staff)] = parse_staff_image(
                    debug, len(readings), staff, image, regions, config, page_to_input_image
                )
            except cv2.error as e:  # Melodraft L23o6: a false staff with nothing to cut out: the others are read
                eprint("Staff", len(readings), "cannot be cut out of the page:", e)
                readings[id(staff)] = []
"""),
]

MAIN_L23O6 = [
    ('def detect_staffs_in_image(\n', FOOTNOTE + 'def detect_staffs_in_image(\n'),
    ('    debug, staffs = single.debug, single.staffs\n',
     '    debug, staffs = single.debug, without_examples(  # Melodraft L23o6\n        single.staffs, single.predictions.original, single.predictions.preprocessed\n    )\n'),
    ('    return staff_relations.group_staffs(staffs, pairs, probabilities)\n', '''    # Melodraft L23o6: one pair taken for a system, with doubt, on a page of staffs which all stand alone
    joined = [p for p in probabilities if int(p.argmax()) != staff_relations.SEPARATE]
    if len(pairs) > 3 and len(joined) == 1 and joined[0][staff_relations.SEPARATE] > 0.1:  # noqa: PLR2004
        eprint("One pair of staffs only, and with doubt: separate")
        joined[0][:] = [1, 0, 0]
    return staff_relations.group_staffs(staffs, pairs, probabilities)
'''),
]

# Item L32 (docs/LEVE-REGISTRO.md, L32): homr's model says of each two neighbor staffs whether they are of one system, and on a
# hymnal page of three staves without names, with little room between the systems, it joined some systems to the next one:
# their staves were then read one after the other, as one part. But a system of more than one staff begins with a line down
# its left side, and between two systems there is none, or only the hooks of their brackets. Now two staffs taken for one
# system, with no such line between them, are of two, when the whole page agrees: the line is there between all the others
# of a system, and either nearly all the systems then have as many staves, none of them alone, or (staves hidden in some
# systems) the bar lines of these two stand in other places, as those of one system never do. In doubt nothing changes.
MARK_L32 = '# Melodraft L32'

SYSTEMS = '''# Melodraft L32: where a system ends (docs/LEVE-REGISTRO.md, L32)
LINE_SEEN, LINE_MISSING = 0.95, 0.85  # how much of the way between two staffs of a system has ink, and of two systems
BARS_APART = 0.35  # the share of bar lines at the same place, under which two staffs are of two systems


def ink_between(upper: Staff, lower: Staff, gray: NDArray, edge: tuple[float, float]) -> float:
    """How much of the way from a staff to the next has ink, along the straight line down their left ends which has the most:
    1 for the line a system begins with. Looked for where these two begin, where each of them does (a staff may have been
    found to begin too far to the right) and where the page's staffs do (edge: how their left side leans, and where)."""
    unit, rows = float(upper.average_unit_size + lower.average_unit_size) / 2, 80
    (x0, y0), (x1, y1) = ((s.min_x, float(s.grid[0].y[line])) for s, line in ((upper, -1), (lower, 0)))
    down, best, lean = (np.arange(rows)[:, None] + 0.5) / rows, 0.0, edge[0] * (y1 - y0)
    y = np.clip(np.round(y0 + down * (y1 - y0)), 0, gray.shape[0] - 1).astype(int)
    page = edge[0] * y0 + edge[1]
    for start, end in ((x0, x1), (x0, x0 + lean), (x1 - lean, x1), (page, page + lean)):
        x = np.round(start + down * (end - start) + np.arange(-32, 25) / 8 * unit)  # 4 units to the left, 3 to the right
        strip = gray[y, np.clip(x, 0, gray.shape[1] - 1).astype(int)].astype(float)
        ink = np.pad(strip < 0.84 * np.percentile(strip, 75, axis=1)[:, None], ((0, 0), (9, 9)))
        ink |= np.roll(ink, 1, 1) | np.roll(ink, -1, 1)
        for turn in range(-8, 9):
            columns = np.arange(9, 66) + np.round(down * turn).astype(int)
            best = max(best, float(np.take_along_axis(ink, columns, 1).mean(0).max()))
    return best


def bars_apart(upper: Staff, lower: Staff, slope: float) -> bool:
    """Whether the bar lines inside the two staffs, two or more in each, stand in different places (see BARS_APART)."""
    unit = float(upper.average_unit_size + lower.average_unit_size) / 2
    left, right = max(upper.min_x, lower.min_x) + 6 * unit, min(upper.max_x, lower.max_x) - 3 * unit
    lean = slope * float(np.mean(lower.grid[0].y) - np.mean(upper.grid[0].y))
    a, b = (
        np.array(sorted({x for bar in staff.symbols if isinstance(bar, BarLine) and left < (x := round(bar.center[0] + by)) < right}))
        for staff, by in ((upper, lean), (lower, 0.0))
    )
    if min(len(a), len(b)) < 2:  # noqa: PLR2004
        return False
    near = np.abs(a[:, None] - b) < 1.5 * unit
    return bool((near.any(0).sum() + near.any(1).sum()) / (len(a) + len(b)) < BARS_APART)


def left_edge(staffs: list[Staff]) -> tuple[float, float]:
    """How the left side of the staffs of a page leans, and where it is."""
    ends = [(staff.min_x, float(np.mean(staff.grid[0].y))) for staff in staffs]
    slopes = [(a[0] - b[0]) / (a[1] - b[1]) for i, a in enumerate(ends) for b in ends[:i] if abs(a[1] - b[1]) > 1]
    slope = float(np.median(slopes)) if slopes else 0.0
    return slope, float(np.median([x - slope * y for x, y in ends]))


def without_a_line(systems: "list[MultiStaff]", gray: NDArray, doubts: list[float]) -> set[tuple[int, int]]:  # (L32b)
    """The last staff of a system and the first of the next (by id), where the line that begins every system of the page is
    not seen between them: they are not to be made one system because together they have as many staffs as the others.
    doubts: how far down the page the model was not sure that two staffs are of two systems: there, their bar lines have to
    stand in different places too (the left side of a system may be out of the photo), and three pairs to show the line."""
    inside = [pair for row in systems for pair in zip(row.staffs, row.staffs[1:], strict=False)]
    edge = left_edge([staff for row in systems for staff in row.staffs])
    if not inside or any(ink_between(upper, lower, gray, edge) < LINE_SEEN for upper, lower in inside):
        return set()
    ends = [(upper.staffs[-1], lower.staffs[0]) for upper, lower in zip(systems, systems[1:], strict=False)]
    ends = [
        (a, b) for a, b in ends
        if not any(a.grid[0].y[-1] < y < b.grid[0].y[0] for y in doubts) or (len(inside) > 2 and bars_apart(a, b, edge[0]))
    ]
    return {(id(upper), id(lower)) for upper, lower in ends if ink_between(upper, lower, gray, edge) < LINE_MISSING}


def not_joined(  # (L32b)
    staffs: list[Staff], pairs: list[tuple[int, int]], same: list[bool], gray: NDArray, braced: tuple[int, ...] | list[int] = ()
) -> list[int]:
    """The pairs taken for staffs of one system on a page where most staffs stand alone, when the line that begins a system
    does not join them, or, where no staffs are a piano's, one begins further to the right than the other: they would play
    together, as two parts. braced: those of the pairs which are the two staffs of a piano."""
    system = list(range(len(staffs)))
    for k, (i, j) in enumerate(pairs):
        if same[k]:
            system = [system[i] if one == system[j] else one for one in system]
    hands = {pairs[k][1] for k in braced}
    one_each = [one for i, one in enumerate(system) if i not in hands]
    sizes = [one_each.count(one) for one in set(one_each)]
    if 2 * sizes.count(1) <= len(sizes):
        return []
    slope, _ = edge = left_edge(staffs)
    cut = []
    for k, (i, j) in enumerate(pairs):
        if same[k] and k not in braced:
            upper, lower = sorted((staffs[i], staffs[j]), key=lambda staff: float(staff.grid[0].y[0]))
            aside = lower.min_x - upper.min_x - slope * float(lower.grid[0].y[0] - upper.grid[0].y[0])
            if (not braced and abs(aside) > 4 * upper.average_unit_size) or ink_between(upper, lower, gray, edge) < LINE_SEEN:
                cut.append(k)
    # (nor are two of them a piano's, among many which are not)
    joined = {i for k, pair in enumerate(pairs) if same[k] and k not in cut for i in pair}
    if 2 * (len(staffs) - len(joined)) > len(staffs) - len(braced):
        cut += [k for k in braced if ink_between(staffs[pairs[k][0]], staffs[pairs[k][1]], gray, edge) < 0.5]  # noqa: PLR2004
    if cut:
        eprint("Most staffs stand alone, and nothing joins these:", [pairs[k] for k in cut])
    return cut


def between_systems(staffs: list[Staff], pairs: list[tuple[int, int]], same: list[bool], gray: NDArray) -> list[int]:
    """Which of the pairs taken for staffs of one system are the last staff of one and the first of the next."""
    if sum(same) < 2:  # noqa: PLR2004
        return []
    slope, _ = edge = left_edge(staffs)
    seen = {k: ink_between(staffs[i], staffs[j], gray, edge) for k, (i, j) in enumerate(pairs) if same[k]}
    cut = [k for k, ink in seen.items() if ink < LINE_MISSING]
    if not cut or any(LINE_MISSING <= ink < LINE_SEEN for ink in seen.values()):
        return []
    system = list(range(len(staffs)))
    for k, (i, j) in enumerate(pairs):
        if same[k] and k not in cut:
            system = [system[i] if one == system[j] else one for one in system]
    sizes = [system.count(one) for one in set(system)]
    alone = any(system.count(system[i]) < 2 for k in cut for i in pairs[k])  # noqa: PLR2004
    as_many = not alone and 3 * max(sizes.count(size) for size in sizes) > 2 * len(sizes)
    if not as_many and not all(bars_apart(staffs[pairs[k][0]], staffs[pairs[k][1]], slope) for k in cut):
        return []
    eprint("No line joins these staffs, of two systems:", [(*pairs[k], round(seen[k], 2)) for k in cut])
    return cut


'''

MAIN_L32 = [
    ('from homr.model import InputPredictions,', 'from homr.model import BarLine, InputPredictions,'),
    ('def group_staffs(predictions', SYSTEMS + 'def group_staffs(predictions'),
    ('    return staff_relations.group_staffs(staffs, pairs, probabilities)\n', '''    # Melodraft L32
    gray = cv2.cvtColor(predictions.original, cv2.COLOR_BGR2GRAY)
    for k in between_systems(staffs, pairs, [bool(p[staff_relations.SEPARATE] < 0.5) for p in probabilities], gray):  # noqa: PLR2004
        probabilities[k] = [1, 0, 0]
    same = [bool(p[staff_relations.SEPARATE] < 0.5) for p in probabilities]  # noqa: PLR2004
    for k in not_joined(staffs, pairs, same, gray, staff_relations._select_grand_staffs(pairs, probabilities)):
        probabilities[k] = [1, 0, 0]
    return staff_relations.group_staffs(staffs, pairs, probabilities)
'''),
]

# Item L33 (docs/LEVE-REGISTRO.md, L33): the tempo printed over the first staff ("♩ = 66 - 88", "Andante"), which homr does
# not read. RapidOCR, which reads the title, reads the page over the beginning of the first staff, set straight; it does not
# know a note from a letter, so the note before the "=" is told by its own shape: the stem, the head (hollow or filled), the
# flag, the dot. A tempo with any doubt is none: the app then asks for it. A range plays at its middle; words alone, at what
# MuseScore plays them at. The numbers in it were set on painted pages (andamento_make.py) and proved on others.
MARK_L33 = '# Melodraft L33'

TEMPO = r'''

TEMPO_WORDS = {  # Melodraft L33: the words a tempo is told by, and MuseScore's quarter notes a minute for each (its palette)
    "grave": 35, "largo": 50, "lento": 52.5, "larghetto": 63, "adagio": 71, "andante": 92, "andantino": 94, "moderato": 114,
    "allegretto": 116, "allegro": 144, "vivace": 172, "presto": 187, "prestissimo": 200,
}
_TEMPO_SHORT = {"allo": "allegro", "allegto": "allegretto", "alltto": "allegretto", "andte": "andante", "modto": "moderato", "modo": "moderato"}
_TEMPO_BESIDE = set(  # what may be next to them, without accents
    """a ad al alla allo assai molto poco piu meno non troppo tanto ma e ed et con di quasi un in il la sempre ben bene si
    moto brio fuoco spirito anima grazia espressione sentimento dolore gusto energia forza passione tenerezza semplicita
    grazioso giocoso maestoso marcato cantabile dolce espressivo sostenuto mosso agitato animato appassionato tranquillo
    risoluto scherzando scherzoso pesante marziale religioso pastorale semplice affettuoso amabile brillante deciso energico
    feroce funebre giusto gioioso mesto misterioso nobile pathetic patetico rubato sereno serioso spiritoso spirituoso teneroso
    vivo comodo commodo espress express cant sost marcia marziale valse valsa valzer minuetto tempo mm m""".split()
)


def _tempo_words(text: str) -> list[tuple[str, str]]:
    """The words of a line that says a tempo, as [(plain, as it is written)]; none when there is another one among them. A
    space may have been lost ("conmoto"), or one letter of a long one ("Andanle")."""
    words = []
    for word in re.findall(rf"[{_LATIN}]+\.?(?:(?:to|tto|te|o)\b\.?)?|[0-9]+", text):
        plain = "".join(c for c in unicodedata.normalize("NFKD", word.lower()) if c.isalnum())
        plain = _TEMPO_SHORT.get(plain, plain)
        if plain in TEMPO_WORDS or plain in _TEMPO_BESIDE:
            words.append((plain, word))
            continue
        near = [w for w in TEMPO_WORDS if len(w) >= 7 and plain != "moderate" and _one_off(plain, w)]
        if len(near) == 1:
            words.append((near[0], near[0].capitalize() if word[0].isupper() or not words else near[0]))
            continue
        known = sorted((w for w in {*TEMPO_WORDS, *_TEMPO_BESIDE} if len(w) > 1), key=len, reverse=True)
        joined = re.fullmatch("((?:" + "|".join(known) + ")+)", plain)
        parts, at = [], 0
        while joined and at < len(plain):
            part = next((w for w in known if plain.startswith(w, at) and re.fullmatch("(?:" + "|".join(known) + ")*", plain[at + len(w) :])), None)
            if part is None:
                break
            parts.append((part, word[at : at + len(part)]))
            at += len(part)
        if not parts or not any(len(part) >= 4 for part, _ in parts):
            return []
        words += parts
    return words


def _one_off(word: str, other: str) -> bool:
    """Whether one letter apart: another one, one lost or one too many."""
    if abs(len(word) - len(other)) > 1 or word == other:
        return False
    same = next((i for i, (a, b) in enumerate(zip(word, other, strict=False)) if a != b), min(len(word), len(other)))
    return word[same + 1 :] == other[same + 1 :] or word[same:] == other[same + 1 :] or word[same + 1 :] == other[same:]


def tempo_of_words(text: str) -> tuple[str, float]:
    """A line that is only a tempo ("Andante con moto"): how it is written, and its quarter notes a minute; 0 for another
    line. Of two of the words ("Allegro moderato"), what is between them."""
    words = _tempo_words(text)
    plain = [word for word, _ in words]
    written = re.sub(r"\s+([.,])", r"\1", " ".join(word for _, word in words))
    if not words or len(words) > 6 or plain[0] in ("piu", "meno", "quasi", "a", "al", "alla", "tempo"):
        return written, 0.0
    if "non" in plain:  # ("Allegro ma non troppo presto")
        plain = plain[: plain.index("non")]
    speeds = [TEMPO_WORDS[word] for word in plain if word in TEMPO_WORDS][:2]
    return written, sum(speeds) / len(speeds) if speeds else 0.0


def band_above(image: np.ndarray, staff: Staff) -> tuple[np.ndarray, int]:
    """The page over the first staff, 15 staff spaces high, straight along it, from a little before it to past its middle;
    the page's column it begins at."""
    unit = float(staff.average_unit_size)
    xs, ys = np.array([p.x for p in staff.grid], float), np.array([p.y[0] for p in staff.grid], float)
    left, right = max(0, int(staff.min_x - 10 * unit)), int(min(image.shape[1], staff.min_x + max(0.55 * (staff.max_x - staff.min_x), 45 * unit)))
    lean = np.polyfit(xs[: max(2, len(xs) // 4)], ys[: max(2, len(xs) // 4)], 1)[0] if len(xs) > 1 else 0.0
    across = np.arange(left, right, dtype=np.float32)
    line = np.interp(across, xs, ys) + np.minimum(0, across - xs[0]) * lean
    high = int(round(15 * unit))
    down = np.arange(high, dtype=np.float32)[:, None] - high - 0.4 * unit
    return cv2.remap(image, np.repeat(across[None], high, 0), (line[None] + down).astype(np.float32), cv2.INTER_LINEAR,
                     borderMode=cv2.BORDER_REPLICATE), left


def _blobs(dark: np.ndarray, least: float = 0.5) -> list[tuple[int, ...]]:
    """The pieces of ink: left, top, width, height, area."""
    count, _, stats, _ = cv2.connectedComponentsWithStats((dark > least).astype(np.uint8), connectivity=8)
    return [tuple(int(v) for v in stats[i]) for i in range(1, count)]


def _darkness(gray: np.ndarray, about: tuple[slice, slice]) -> np.ndarray:
    """How dark each point is, from 0 (the paper around it) to 1 (the ink of these columns)."""
    paper = cv2.GaussianBlur(cv2.dilate(gray, np.ones((25, 25), np.uint8)), (0, 0), 9).astype(np.float32)
    dark = np.clip(1 - gray.astype(np.float32) / np.maximum(paper, 1), 0, 1)
    return np.clip(dark / max(0.08, float(np.percentile(dark[about], 96))), 0, 1.6)


def _find_equals(dark: np.ndarray, size: float) -> list[tuple[int, ...]]:
    """The "=" signs, two bars one over the other: left, top, right, bottom."""
    found = []
    for least in (0.5, 0.65, 0.8):  # (in a blurred page the bars touch)
        bars = [b for b in _blobs(dark, least) if 0.2 * size <= b[2] <= 1.3 * size and b[3] <= 0.32 * size and b[2] >= 1.8 * b[3]]
        for a in bars:
            for b in bars:
                gap = b[1] - (a[1] + a[3])
                shared = min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0])
                if 0.02 * size <= gap <= 0.6 * size and shared >= 0.75 * max(a[2], b[2]):
                    found.append((min(a[0], b[0]), a[1], max(a[0] + a[2], b[0] + b[2]), b[1] + b[3]))
        if found:
            return sorted(found)
    # (or they are one: the first such piece)
    one = [b for b in _blobs(dark) if 0.3 * size <= b[2] <= 1.1 * size and 0.2 * size <= b[3] <= 0.5 * size and b[2] >= 1.3 * b[3] and b[4] >= 0.7 * b[2] * b[3]]
    return [(b[0], b[1], b[0] + b[2], b[1] + b[3]) for b in sorted(one)[:1]]


TALL = 40  # Melodraft L33: the number's height, in the image the figure is looked at in


def _near_number(gray: np.ndarray, box: tuple[float, ...]) -> tuple | None:
    """The line of the band with the number, from a little before it, as _darkness, and enlarged so that the number is TALL;
    and the place of the text's box in it. `box`: left, top, right, bottom."""
    left, top, right, bottom = box
    high = bottom - top
    x0, y0 = max(0, int(left - 1.5 * high)), max(0, int(top - 0.6 * high))
    part = gray[y0 : int(bottom + 0.4 * high), x0 : int(right + 0.2 * high)]
    scale = TALL / (0.55 * high)
    for _ in range(3):
        seen = cv2.resize(part, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
        rows = slice(max(0, int((top - y0) * scale)), int((bottom - y0) * scale))
        last = slice(int((right - x0 - 0.45 * (right - left)) * scale), None)  # (the number is in the last part of the text)
        dark = _darkness(seen, (rows, slice(max(0, int((left - x0) * scale)), None)))
        signs = [e for e in _find_equals(dark, TALL) if e[1] > rows.start and e[3] < rows.stop]
        if signs:
            last = slice(signs[0][2] + 1, None)
        tall = [b[3] for b in _blobs(dark[rows][:, last]) if b[3] > 6 and b[1] > 0 and b[1] + b[3] < rows.stop - rows.start]
        tall = [high for high in tall if high > 0.6 * max(tall)]
        if not tall:
            return None
        scale *= TALL / float(np.median(tall))
        if scale > 12:
            return None
    return dark, rows, seen


def _runs(line: np.ndarray) -> list[tuple[int, int]]:
    """Where a line of the image has ink: (first, last + 1)."""
    edges = np.flatnonzero(np.diff(np.concatenate([[0], line.astype(np.int8), [0]])))
    return list(zip(edges[::2].tolist(), edges[1::2].tolist(), strict=True))


def figure_before(dark: np.ndarray, equals: tuple[int, ...], size: float, say: dict | None = None, start: int = 0) -> tuple[str, bool] | None:
    """The note printed before the "=", as (its name, dotted), or None in any doubt: a quarter taken for an eighth would
    halve the tempo. `size` is the height of the number; the stem is looked for from the column `start`."""
    say = say if say is not None else {}
    left = max(0, int(equals[0] - 2.4 * size))
    zone = dark[:, left : int(equals[0] - 0.04 * size)]
    ink, middle = zone > 0.5, (equals[1] + equals[3]) / 2
    height, width = ink.shape
    # The stem: the longest straight run down, and the nearest to the "=" (it is thin, and may be paler than the rest)
    best = None
    for least in (0.5, 0.36):
        for x in range(start, width):
            for top, bottom in _runs(zone[:, x] > least):
                if 0.8 * size <= bottom - top <= 2.6 * size and top < middle - 0.2 * size and bottom > middle - 0.1 * size:
                    if best is None or bottom - top >= 0.93 * (best[2] - best[1]):
                        best = (x, top, bottom)
        if best:
            break
    if best is None:
        say["why"] = "no stem"
        return None
    x, top, bottom = best
    high = bottom - top
    # (its sides, row by row: a flag begins at its right, the head is at its left)
    sides = [next(((a, b - 1) for a, b in _runs(zone[y] > least) if a <= x < b), (x, x)) for y in range(int(top + 0.1 * high), int(top + 0.75 * high))]
    first = int(np.percentile([a for a, _ in sides[: len(sides) // 2]], 50))
    last = int(np.percentile([b for _, b in sides], 25))
    if last - first + 1 > 0.32 * size:
        say["why"] = "not a stem"
        return None
    # The head, to the left of the stem's foot; a hollow one is filled first
    y0, y1 = max(0, int(bottom - 0.8 * size)), min(height, int(bottom + 0.3 * size))
    for cut in (0.5, 0.3):  # (a hollow one's line may be thin)
        around = (zone[y0:y1, : last + 1] > cut).astype(np.uint8)
        outlines, _ = cv2.findContours(np.pad(around, 1), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        whole = np.zeros((around.shape[0] + 2, around.shape[1] + 2), np.uint8)
        cv2.drawContours(whole, outlines, -1, 1, cv2.FILLED)
        whole = whole[1:-1, 1:-1].astype(bool)
        reach = np.array([next((first - a for a, b in _runs(row[:first]) if b >= first - 1), 0) for row in whole], float)
        reach = np.minimum(reach, 1.3 * size)
        if reach.max(initial=0) < 0.3 * size:
            continue
        rows = np.flatnonzero(reach >= 0.5 * reach.max())
        center = y0 + float(np.average(rows, weights=reach[rows]))
        wide = float(np.percentile(reach[rows], 70))
        column = whole[:, max(0, int(first - 0.55 * wide)) : int(first - 0.35 * wide) + 1].mean(axis=1) > 0.5
        head = max(_runs(column), key=lambda run: run[1] - run[0], default=(0, 0))
        thick = head[1] - head[0]
        if thick >= 0.26 * size:
            break
    if reach.max(initial=0) < 0.3 * size:
        if not start:  # (it was the "(", taller than the note)
            return figure_before(dark, equals, size, say, last + 1)
        say["why"] = "no head"
        return None
    say.update(wide=round(wide / size, 2), thick=round(thick / size, 2), high=round(high / size, 2))
    if not 0.28 * size <= thick <= 1.1 * size or not 0.33 * size <= wide or center < top + 0.45 * high:
        say["why"] = "not a head"
        return None
    beside = ink[int(top + 0.08 * high) : int(min(center - 0.42 * size, top + 0.6 * high)), max(0, int(first - 0.4 * wide)) : max(0, first - 1)]
    if beside.size and beside.mean() > 0.08:
        say["why"] = "ink beside the stem"
        return None
    # Hollow or filled: how light the head's inside is, between its upper and its lower edge
    dips = []
    for c in range(max(0, int(first - 0.7 * wide)), int(first - 0.25 * wide) + 1):
        line = zone[y0 + head[0] : y0 + head[1], c]
        if len(line) >= 5:
            at = len(line) // 5 + int(np.argmin(line[len(line) // 5 : len(line) - len(line) // 5]))
            dips.append(float(line[at]) / max(0.05, min(float(line[: at + 1].max()), float(line[at:].max()))))
    dip = float(np.percentile(dips, 30)) if dips else 0.7
    core = zone[max(0, int(center - 0.08 * size)) : int(center + 0.08 * size) + 1, max(0, int(first - 0.6 * wide)) : int(first - 0.35 * wide) + 1]
    core = float(core.mean()) if core.size else 0.0
    say["core"] = round(core, 2)
    low = float(np.percentile(dips, 5)) if dips else 0.7
    say["dip"], say["low"] = round(dip, 2), round(low, 2)
    solid = low > 0.82 and core > 0.95 and (low > 0.93 or core > 1.2)  # (a blur may fill a hollow one)
    # The flag, to the right of the stem's upper half
    y2 = int(center - 0.3 * size)
    right = ink[max(0, int(top - 0.15 * size)) : y2, last + 1 :]
    flags = []  # (how much ink each column has, in how many pieces)
    for c in range(int(0.04 * size), min(right.shape[1], int(0.2 * size) + 1)):
        flags.append([b - a for a, b in _runs(right[:, c]) if b - a > 0.08 * size and a < len(right) - 0.15 * size])  # (or it is the head)
    pale = zone[max(0, int(top)) : y2, last + 1 + int(0.08 * size) :]
    pale = float(cv2.blur(pale.astype(np.float32), (4, 4)).max(initial=0)) if pale.size else 0.0
    say["pale"] = round(pale, 2)
    most = max((len(f) for f in flags), default=0)
    light = []  # (two flags that a blur made one are lighter between them)
    for c in range(int(0.1 * size), min(right.shape[1], int(0.24 * size) + 1)):
        for a, b in _runs(right[:, c]):
            line = zone[max(0, int(top - 0.15 * size)) :, last + 1 + c][a:b]
            if len(line) >= 7:
                at = 2 + int(np.argmin(line[2:-2]))
                light.append(float(line[at]) / min(float(line[:at].max()), float(line[at:].max())))
    light = float(np.percentile(light, 25)) if light else 1.0
    say["light"] = round(light, 2)
    long = max((sum(f) for f in flags), default=0)
    out = next((c for c in range(right.shape[1]) if not right[:, c].any()), right.shape[1])
    say.update(flags=most, long=round(long / high, 2), out=round(out / size, 2))
    # The dot, to the right of the head
    y3, y4 = max(0, int(center - 0.34 * size)), min(height, int(center + 0.45 * size))
    past = last + 1 + int(0.06 * size)
    beyond = zone[y3:y4, past:]
    dots, other = [], 0.0
    hanging = np.zeros_like(beyond, bool)
    if most:  # (the flag may come down to where the dot is)
        _, names = cv2.connectedComponents((zone[: int(center + 0.45 * size), last + 1 :] > 0.4).astype(np.uint8), connectivity=8)
        tops = set(np.unique(names[: int(top + 0.4 * high)])) - {0}
        hanging = np.isin(names[y3:y4, past - last - 1 :], list(tops))
    for a, b, w, h, area in _blobs(np.where(hanging, 0, beyond), 0.4):
        round_ = 0.09 * size <= min(w, h) and max(w, h) <= 0.56 * size and max(w, h) <= 1.9 * min(w, h) and area >= 0.55 * w * h
        if round_ and abs(y3 + b + h / 2 - center) <= 0.3 * size:
            dots.append((past + a, w, h))
        elif area > 0.004 * size * size:
            other += area / size**2
    knob = 0.0
    if hanging.any() and not dots:  # (a dot that touches the flag's end, which is thin and ends higher)
        round_ = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(0.17 * size), int(0.17 * size)))
        knob = float(cv2.erode(np.where(hanging, beyond, 0).astype(np.float32), round_)[int(0.18 * size) :].max(initial=0))
    say.update(dots=len(dots), other=round(other, 3), knob=round(knob, 2))
    clear = np.where(hanging, 0, beyond)[:, : max(0, int(beyond.shape[1] - 0.1 * size))]
    faint = float(cv2.blur(clear.astype(np.float32), (4, 4)).max(initial=0)) if clear.size else 0.0
    say["faint"] = round(faint, 2)
    if len(dots) > 1 or other > 0.012 or (not dots and (faint > 0.36 or knob > 0.4)):
        say["why"] = "a dot, or not"
        return None
    if most == 0 and out <= 0.1 * size and pale < 0.36:
        name = "half" if dip < 0.62 else "quarter" if solid else None
    elif most == 1 and light > 0.88 and 0.14 <= long / high <= 0.62 and out >= 0.2 * size and solid:
        name = "eighth"
    else:
        name = None
    if name is None:
        say["why"] = "which note"
        return None
    return name, bool(dots)


_DASH = "\\-\u2010-\u2015\u4e00~.\u00b7"
_NUMBER = rf"[=\uff1d]\s*((?:c|ca|circa)\.?\s*)?(\d{{2,3}})(?:\s*[{_DASH}]\s*(\d{{2,3}}))?(?!\s*[\d{_DASH}]?\d)"


def _speed(name: str, dotted: bool, low: int, high: int) -> float:
    """The quarter notes a minute of the middle of the two numbers, or 0 when no music goes so."""
    if not (20 <= low <= 320 and (not high or low < high <= 2.5 * low)):
        return 0.0
    speed = {"half": 2.0, "quarter": 1.0, "eighth": 0.5}[name] * (1.5 if dotted else 1.0) * (low + (high or low)) / 2
    return speed if 20 <= speed <= 420 else 0.0


def _read_with(image: np.ndarray, **flags: bool) -> object:
    """RapidOCR's reading, without some of its steps; it would keep them so for the next image."""
    try:
        return _reader(image, **flags)
    finally:
        _reader.update_params(use_det=True, use_cls=True, use_rec=True)


def read_tempo(image: np.ndarray, staff: Staff, reader: Callable = _read_with, say: Callable = eprint) -> dict | None:
    """The tempo printed over the beginning of the first staff, or None when there is none or in any doubt."""
    band, left = band_above(image, staff)
    room = band.shape[0] // 2  # (the reader sees a small text better with paper around it)
    padded = cv2.copyMakeBorder(band, room, room, 0, 0, cv2.BORDER_REPLICATE)
    read = reader(padded, use_cls=False)  # (it may take a short line for one upside down)
    if getattr(read, "boxes", None) is None or read.txts is None:
        return None
    texts = [TextBox(text, box) for box, text in zip(read.boxes, read.txts, strict=True)]
    for text, sure in zip(texts, read.scores or (), strict=False):
        text.sure = float(sure)
    single = [copy.copy(text) for text in texts]
    texts = _merge_texts(texts)
    say("Over the first staff:", [(text.text, round(text.sure, 2)) for text in texts])
    wide, start = staff.max_x - staff.min_x, staff.min_x - left
    signs = [text for text in texts if re.search(r"[=\uff1d]", text.text)]
    numbers = [text for text in signs if re.search(_NUMBER, text.text)]
    if numbers:
        if len(signs) > 1 or len(re.findall(r"[=\uff1d]", numbers[0].text)) > 1 or numbers[0].left > start + 0.3 * wide:
            say("More than one =, or not where a tempo is")
            return None
        return _tempo_of_number(cv2.cvtColor(padded, cv2.COLOR_BGR2GRAY), numbers[0], texts, reader, say)
    found = []
    for text in texts + [text for text in single if not any(text.text == other.text for other in texts)]:
        written, speed = tempo_of_words(text.text)
        if speed and text.sure >= 0.85 and text.left <= start + 0.25 * wide:
            beside = [t for t in single if t.text != text.text and t.left > text.left and min(t.bottom, text.bottom) - max(t.top, text.top) > 0.5 * min(t.height, text.height)]
            if any(re.search(r"\d\d|[=\uff1d]", t.text) and t.left - text.right < 4 * text.height for t in beside):
                say("A number next to", written)
                return None
            # (what was not read after it, in the same line, may be the number)
            x, y, high = int(text.right), slice(int(text.top + 0.2 * text.height), int(text.bottom - 0.2 * text.height)), text.height
            strip = _darkness(cv2.cvtColor(padded, cv2.COLOR_BGR2GRAY), (y, slice(int(text.left), x)))[y, x : x + int(2 * high)]
            for t in beside:
                strip[:, max(0, int(t.left) - x) : max(0, int(t.right) - x)] = 0
            if any(b[3] > 0.2 * high for b in _blobs(strip)):
                say("Something next to", written)
                return None
            found.append((written, speed))
    if len({speed for _, speed in found}) != 1:
        return None
    return {"words": found[0][0], "tempo": found[0][1], "per_minute": ""}


def _tempo_of_number(gray: np.ndarray, line: TextBox, texts: list[TextBox], reader: Callable, say: Callable) -> dict | None:
    match = re.search(_NUMBER, line.text)
    near = _near_number(gray, (line.left, line.top, line.right, line.bottom))
    if near is None:
        say("The number is not clear")
        return None
    dark, rows, seen = near
    signs = [e for e in _find_equals(dark, TALL) if e[1] > rows.start - 0.2 * TALL and e[3] < rows.stop + 0.2 * TALL]
    if len(signs) != 1:
        say("The = is not clear", signs, _find_equals(dark, TALL), rows)
        return None
    why = {}
    figure = figure_before(dark, signs[0], TALL, why)
    say("The figure:", figure, why)
    if figure is None:
        return None
    # The number again, by itself, as it is on the page and cleaned: two of the three must say the same
    middle = (signs[0][1] + signs[0][3]) // 2
    lines, begin = slice(max(0, middle - int(0.85 * TALL)), middle + int(0.85 * TALL)), signs[0][2] + int(0.1 * TALL)
    reads = [match.groups()[1:]]
    for image in (seen, 255 - np.clip(255 * dark, 0, 255).astype(np.uint8)):
        again = reader(cv2.cvtColor(image[lines, begin:], cv2.COLOR_GRAY2BGR), use_det=False, use_cls=False)
        twice = re.search(_NUMBER, "=" + (again.txts[0] if again.txts else ""))
        reads.append(twice.groups()[1:] if twice else None)
    say("The number:", line.text, reads)
    number = max(reads, key=reads.count)
    if number is None or reads.count(number) < 2 or any(read and bool(read[1]) != bool(number[1]) for read in reads):
        return None
    low, high = int(number[0]), int(number[1] or 0)
    speed = _speed(*figure, low, high)
    if not speed:
        return None
    # The words before it, in the same line
    before = re.split(r"[=\uff1d]", line.text)[0]
    row = [t for t in texts if t is not line and t.right <= line.left + 0.3 * line.height and line.left - t.right < 4 * line.height
           and min(t.bottom, line.bottom) - max(t.top, line.top) > 0.5 * min(t.height, line.height)]
    if row:
        before = " ".join(t.text for t in sorted(row, key=lambda t: t.left)) + " " + before
    before = re.sub(r"(?<=[a-z]{3})[a-zA-Z]?\.?\s*$", lambda end: end[0] if tempo_of_words(before)[1] else "", before.strip())  # ("Vivaced.")
    if figure[1]:
        before = re.sub(r"\s*\.$", "", before)
    tokens, words = re.split(r"[\s(\[]+", before), ""
    for count in range(len(tokens), 0, -1):
        if len("".join(filter(str.isalnum, "".join(tokens[count:])))) > 3:
            break
        written, known = tempo_of_words(" ".join(tokens[:count]))
        if known:
            words = written
            break
    around = "(" in before or ")" in line.text[match.end() :]
    return {"words": words, "tempo": speed, "beat_unit": figure[0], "dotted": figure[1], "around": around,
            "per_minute": ("c. " if match[1] else "") + (f"{low} - {high}" if high else str(low))}
'''

TITLE_DETECTION_L33 = [
    ('from concurrent.futures import Future, ThreadPoolExecutor\n',
     'import copy  # Melodraft L33\nimport re\nimport unicodedata\nfrom collections.abc import Callable\nfrom concurrent.futures import Future, ThreadPoolExecutor\n'),
    ('import numpy as np\nfrom rapidocr', 'import cv2\nimport numpy as np\nfrom rapidocr'),
    ('\n\ndef _detect_title_and_names(', TEMPO + '\n\ndef _detect_title_and_names('),
    ('    names: tuple = ()  # Melodraft L23x\n', '    names: tuple = ()  # Melodraft L23x\n    tempo: dict | None = None\n'),
    ('        eprint("The names of the parts could not be read:", repr(e))\n',
     '        eprint("The names of the parts could not be read:", repr(e))\n'
     '    try:\n'
     '        title.tempo = read_tempo(debug.original_image, systems[0][0])\n'
     '    except Exception as e:  # noqa: BLE001\n'
     '        eprint("The tempo could not be read:", repr(e))\n'
     '    eprint("Tempo:", title.tempo)\n'),
]

MODEL_L33 = [
    ('    per_minute: int\n    tempo: int\n    time: int = 0\n',
     '    per_minute: int | str  # Melodraft L33: as it is printed ("66 - 88"), "" for words alone\n    tempo: float\n    time: int = 0\n'
     '    beat_unit: str = "quarter"\n    dotted: bool = False\n    words: str = ""\n    around: bool = False  # in parentheses\n'),
]

MUSIC_XML_L33 = [
    ('        metronome = m.Metronome(args.metronome, args.tempo if args.tempo else args.metronome)\n',
     '        metronome = m.Metronome(args.metronome, args.tempo if args.tempo else args.metronome)\n'
     '    elif getattr(title, "tempo", None):  # Melodraft L33\n'
     '        metronome = m.Metronome(**title.tempo)\n'),
]

WRITER_L33 = [
    ('''    direction = _sub(parent, "direction")
    xml = _sub(_sub(direction, "direction-type"), "metronome")
    _sub(xml, "beat-unit", "quarter")
    _sub(xml, "per-minute", metronome.per_minute)
    _sub(direction, "sound", tempo=str(metronome.tempo))
''', '''    direction = _sub(parent, "direction", placement="above")  # Melodraft L33
    if metronome.words:
        _sub(_sub(direction, "direction-type"), "words", metronome.words + (" " if metronome.per_minute else ""))
    if metronome.per_minute:
        around = {"parentheses": "yes"} if metronome.around else {}
        xml = _sub(_sub(direction, "direction-type"), "metronome", **around)
        _sub(xml, "beat-unit", metronome.beat_unit)
        if metronome.dotted:
            _sub(xml, "beat-unit-dot")
        _sub(xml, "per-minute", metronome.per_minute)
    _sub(direction, "sound", tempo=f"{metronome.tempo:g}")
'''),
]

# Item L36 (docs/LEVE-REGISTRO.md, L36): a shadow over the page, or a photo taken in the dark, lost music: homr paints the
# dark corner of the sheet with the color of the paper, notes and all (_remove_surroundings), and reads nothing, or something
# else, in a staff the light does not reach. The light on the paper is now evened out before the sheet is cut: each place is
# made brighter by how dark the paper is there. Only when the staffs show that it is needed (the darkest of them have much less
# light than the brightest, or all have little): any other page stays as it is, bit by bit. And a page 10 degrees off was
# taken for one on its side, as neither its staffs' lines nor its stems run straight across the photo or down it: they are
# now looked for at every angle up to 20 degrees; and a page turned on its side which then has no clefs is looked at as it was.
MARK_L36 = '# Melodraft L36'

LIGHT = """# Melodraft L36: the light on the page (docs/LEVE-REGISTRO.md, L36)
LITTLE_LIGHT = 125  # how bright (0 to 255) the paper is at the best lit staff lines, under which the page is dark
UNEVEN_LIGHT = 0.45  # and at the worst lit ones, of the best lit, under which a shadow loses music
LIFT_TO = 0.6  # of the best lit: how bright a shadow is made
NO_PAPER = 0.2  # of the best lit: darker than that is no shadow, but the table or the black border of a scan
_BRIGHTER = 8  # the most a place is made brighter
PAINTED_LINES = 0.12  # of the staffs' lines (a table's grain, or the rings of a book, are taken for up to 0.06)
LEVEL_FROM = 13  # degrees: less than that homr flattens by itself, and as well or better (L23m3)


def paper_light(img: NDArray) -> NDArray:
    \"\"\"How bright the paper is all over the image, without what is printed on it, in a copy 400 pixels tall or wide.\"\"\"
    height, width = img.shape[:2]
    scale = min(1.0, 400 / max(height, width))
    size = (max(1, round(width * scale)), max(1, round(height * scale)))
    small = cv2.resize(img, size, interpolation=cv2.INTER_AREA).max(axis=2)
    # (closed, not only dilated: the edge of a shadow stays where it is)
    return cv2.GaussianBlur(cv2.morphologyEx(small, cv2.MORPH_CLOSE, np.ones((13, 13), np.uint8)), (0, 0), 1.5)


def _smaller(img: NDArray) -> NDArray:
    \"\"\"The image about 1200 pixels wide, where the lines of a staff are 1 to 3 thick.\"\"\"
    height, width = img.shape[:2]
    scale = min(1.0, 1200 / min(max(height, width), 2 * min(height, width)))
    return cv2.resize(img, (max(1, round(width * scale)), max(1, round(height * scale))), interpolation=cv2.INTER_AREA)


def _thin_ink(img: NDArray) -> NDArray:
    \"\"\"What is thin and darker than the paper beside it, in the image made smaller: 0 or 1.\"\"\"
    gray = cv2.cvtColor(_smaller(img), cv2.COLOR_BGR2GRAY)
    paper = cv2.morphologyEx(gray, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    return (paper.astype(np.float32) - gray > 0.15 * paper + 2).astype(np.uint8)


def light_on_staffs(img: NDArray, light: NDArray) -> tuple[float, float]:
    \"\"\"How bright the paper is at the worst and at the best lit of the long thin lines of ink; 0, 0 without any.\"\"\"
    thin = _thin_ink(img)
    # (60 long: the threads of a cloth under the sheet are shorter. A page on its side has them the other way)
    found = [cv2.morphologyEx(thin, cv2.MORPH_OPEN, np.ones(size, np.uint8)) for size in ((1, 60), (60, 1))]
    lines = max(found, key=np.sum)
    # (on a page held at an angle they are not found, or hardly: then all the thin ink)
    y, x = np.nonzero(lines if lines.sum() > 8000 else thin)  # noqa: PLR2004
    if len(y) < 500:  # noqa: PLR2004
        return 0.0, 0.0
    at = light[y * light.shape[0] // thin.shape[0], x * light.shape[1] // thin.shape[1]]
    best = np.percentile(at, 95)
    return float(np.percentile(at[at >= NO_PAPER * best], 5)), float(best)


def even_light(img: NDArray) -> NDArray:
    \"\"\"The image brighter when it is dark, or where a shadow lies on it, if there are staffs there; else as it is.\"\"\"
    light = paper_light(img)
    worst, best = light_on_staffs(img, light)
    if best == 0 or (best >= LITTLE_LIGHT and worst >= UNEVEN_LIGHT * best):
        return img
    eprint("The light of the page was evened out: from", round(worst), "to", round(best), "on its staffs")
    height, width = img.shape[:2]
    # a dark page gets the same light all over; on the others a shadow is only lifted, and what is lit well stays as it is (all
    # flat, some good photos were read worse)
    aim = 225 if best < LITTLE_LIGHT else LIFT_TO * best
    gain = np.clip(aim / np.maximum(light.astype(np.float32), 1), 1, _BRIGHTER)
    gain = cv2.resize(gain, (width, len(gain)), interpolation=cv2.INTER_LINEAR)
    result = np.empty_like(img)
    for top in range(0, height, 256):  # (a photo of 12 megapixels whole would take 300 MB)
        row = np.clip((np.arange(top, min(height, top + 256)) + 0.5) * len(gain) / height - 0.5, 0, len(gain) - 1)
        above = np.minimum(row.astype(int), max(0, len(gain) - 2))
        part = (row - above).astype(np.float32)[:, None]
        by = gain[above] * (1 - part) + gain[np.minimum(above + 1, len(gain) - 1)] * part
        result[top : top + 256] = np.minimum(img[top : top + 256] * by[:, :, None] + 0.5, 255).astype(np.uint8)
    return result


def staff_lines(img: NDArray) -> tuple[bool, int]:
    \"\"\"Whether the long thin lines of ink (the staffs') go down the image and not across it, and how many degrees the image
    has to turn, counterclockwise and up to about 20, for them to be straight.\"\"\"
    gray = cv2.cvtColor(even_light(img), cv2.COLOR_BGR2GRAY)
    ink = (cv2.blur(gray, (15, 15)).astype(np.int16) - gray > 10).astype(np.uint8)
    height, width = ink.shape

    def look(angle: int) -> tuple[int, int]:
        turn = cv2.getRotationMatrix2D((width / 2, height / 2), angle, 1)
        turned = (cv2.warpAffine(ink * 255, turn, (width, height)) > 100).astype(np.uint8) if angle else ink  # noqa: PLR2004
        return tuple(int(cv2.morphologyEx(turned, cv2.MORPH_OPEN, np.ones(s, np.uint8)).sum()) for s in ((1, 40), (40, 1)))

    across, down = look(0)
    if max(across, down) >= max(0.15 * ink.sum(), 2 * min(across, down)):  # (most pages are straight, and it is plain)
        return down > across, 0
    seen = {angle: look(angle) for angle in range(-20, 21, 4)}
    runs_down = max(down for _, down in seen.values()) > max(across for across, _ in seen.values())
    best = max(seen, key=lambda angle: seen[angle][runs_down])
    # the lines are found as well a few degrees to each side of their own angle: the middle of that
    near = {angle: (seen.get(angle) or look(angle))[runs_down] for angle in range(best - 4, best + 5)}
    return runs_down, round(np.mean([angle for angle, much in near.items() if much >= 0.5 * max(near.values())]))


def level_page(img: NDArray) -> tuple[NDArray, Callable[[tuple[float, float]], tuple[float, float]]]:
    \"\"\"A page held at an angle, whose edges are not in the photo, turned until its staffs are level (or upright, on its
    side), and the mapping of its points back into the photo; the photo as it is when they are not far from it.\"\"\"
    height, width = img.shape[:2]
    angle = staff_lines(_smaller(img))[1]
    if abs(angle) < LEVEL_FROM:
        return img, lambda point: point
    eprint("The page is turned by", angle, "degrees")
    matrix = cv2.getRotationMatrix2D((width / 2, height / 2), angle, 1)
    cos, sin = abs(matrix[0, 0]), abs(matrix[0, 1])
    wide, tall = round(width * cos + height * sin), round(width * sin + height * cos)
    matrix[:, 2] += (wide - width) / 2, (tall - height) / 2
    paper = [float(v) for v in np.median(img[::8, ::8].reshape(-1, 3), axis=0)]
    page = cv2.warpAffine(img, matrix, (wide, tall), flags=cv2.INTER_CUBIC, borderValue=paper)
    back = cv2.invertAffineTransform(matrix)

    def mapping(point: tuple[float, float]) -> tuple[float, float]:
        x, y = back @ np.array([point[0], point[1], 1.0])
        return float(x), float(y)

    return page, mapping


def paints_music(before: NDArray, after: NDArray) -> bool:
    \"\"\"Whether what was painted over as not being the sheet, but the table beside it, has staffs on it.\"\"\"
    painted = (before != after).any(axis=2)
    if not painted.any():
        return False
    lines = cv2.morphologyEx(_thin_ink(before), cv2.MORPH_OPEN, np.ones((1, 25), np.uint8))
    under = cv2.resize(painted.astype(np.uint8), (lines.shape[1], lines.shape[0]), interpolation=cv2.INTER_NEAREST)
    return bool((lines & under).sum() > PAINTED_LINES * lines.sum())


"""

AUTOCROP_L36 = [
    ('# Melodraft L23o3: which way up the page is (docs/LEVE-REGISTRO.md, L23o3)\n',
     LIGHT + '# Melodraft L23o3: which way up the page is (docs/LEVE-REGISTRO.md, L23o3)\n'),
    ('''    quad = find_page(img)
    if quad is None:
        return img, lambda point: point
''', '''    quad = find_page(img)
    if quad is None:
        return level_page(img)  # Melodraft L36
'''),
    ('''    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    ink = (cv2.blur(gray, (15, 15)).astype(np.int16) - gray > 10).astype(np.uint8)
    across = int(cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((1, 40), np.uint8)).sum())
    down = int(cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((40, 1), np.uint8)).sum())
    return down > 1.15 * across
''', '    return staff_lines(small)[0]  # Melodraft L36\n'),
    ('''    Same as autocrop, but also returns the top left corner of the crop in img.
    """
''', '''    Same as autocrop, but also returns the top left corner of the crop in img.
    """
    img = even_light(img)  # Melodraft L36
'''),
    ('    return _remove_surroundings(crop, big_contour - (x, y), paper), (x, y)  # type: ignore\n',
     '    clean = _remove_surroundings(crop, big_contour - (x, y), paper)  # type: ignore\n'
     '    if paints_music(crop, clean):  # Melodraft L36: that is not where the sheet is\n        return img, (0, 0)\n'
     '    return clean, (x, y)\n'),
]

MAIN_L36 = [
    ('''    if found[best] is None and side:  # (not a page on its side after all)
        best = 0
        look(0)
''', '''    if best == side and side and share < 0.5:  # Melodraft L36: perhaps not a page on its side after all
        as_sent = look(0)
        eprint("As it was sent, the share with a clef is", round(as_sent, 2))
        if found[best] is None or as_sent >= max(0.5, share + 0.25):
            best = 0
'''),
]

# On a page at an angle, homr can put a staff's lowest line below the image it cut for that staff: the numbers' reader then
# stopped the whole page (IndexError).
NUMBERS_L36 = [
    ('    rows = [round(lines.top + i * lines.unit) for i in range(5)]\n',
     '    rows = [round(lines.top + i * lines.unit) for i in range(5)]  # Melodraft L36: the ones in the image\n'
     '    rows = [row for row in rows if 0 <= row < len(binary)]\n'),
]

# Item L38b: cv2.imread drops the transparency of an image and keeps what is under it, most often black: a score saved
# as a PNG with no background was read as a black page ("no music found"). Called before homr, on the service
# (homr_run.py) and in the browser (homr-web/melodraft_homr.py).
ON_WHITE = '''def on_white(path: str) -> None:  # Melodraft L38b
    """A see-through PNG over white paper, as a viewer shows it; the file is written over. Others are left as they are."""
    with open(path, "rb") as f:
        data = f.read()
    if data[:8] != b"\\x89PNG\\r\\n\\x1a\\n" or not (data[25:26] in (b"\\x04", b"\\x06") or b"tRNS" in data):
        return
    image = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_UNCHANGED)
    if image is None or image.ndim != 3 or image.shape[2] != 4:
        return
    shift = 8 if image.dtype == np.uint16 else 0
    flat = np.empty(image.shape[:2] + (3,), np.uint8)
    for top in range(0, image.shape[0], 256):  # in strips: a large photo takes little more than itself
        strip = (image[top : top + 256] >> shift).astype(np.uint16)
        alpha = strip[:, :, 3:]
        flat[top : top + 256] = (strip[:, :, :3] * alpha + 255 * (255 - alpha) + 127) // 255
    ok, png = cv2.imencode(".png", flat)
    if ok:
        with open(path, "wb") as f:
            f.write(png.tobytes())


'''

AUTOCROP_L38B = [('def autocrop_with_offset(', ON_WHITE + 'def autocrop_with_offset(')]

# Item L42 (docs/LEVE-REGISTRO.md, L42): eighths read as sixteenths, and a first note lost under a number printed over it, in
# measures which then do not fill their time. homr's decoder writes the likeliest symbol after the ones before it and never
# looks back; how long a measure is, it doesn't know. The change: when the page is read, each measure which doesn't fill the
# time in force (the signature read, or the length of most of the measures where there is none) is read again by the same
# decoder, from its first note on, for the likeliest reading which does fill it. That one is taken only if it is nearly as
# likely as the first (FAR) and ends at the same bar line (NEAR); so a pickup, a measure cut in two by a repeat or a measure
# which is odd on the page stay as they were read, as filling them costs the decoder much more. The search goes on with the
# likeliest unfinished reading at each step (uniform-cost search), so the first which fills the time is the likeliest one.
MARK_L42 = '# Melodraft L42'

MEASURE_READER = r'''# Melodraft L42: the measures which do not fill their time, read once more knowing it (docs/LEVE-REGISTRO.md, L42)
import heapq
import itertools
import re
from collections import Counter
from fractions import Fraction

import numpy as np
import onnxruntime as ort

from homr.music_xml.tokens import group_into_chords, time_signature_length
from homr.simple_logging import eprint
from homr.transformer.vocabulary import EncodedSymbol, is_lower_position, is_upper_or_has_no_position

KINDS = ("rhythm", "pitch", "lift", "position", "articulation", "slur")  # in the order of the decoder's outputs
OUTPUTS = ["out_rhythms", "out_pitchs", "out_lifts", "out_positions", "out_articulations", "out_slurs", "attention"]
FED = ("rhythms", "pitchs", "lifts", "articulations", "slurs")

FAR = 4.5  # how much less likely (natural logarithm) than the first reading the other one may be
NEAR = 5.0  # staff spaces between where the two see the bar line: up to 4 at the same one (it moves a little from one
# processor to another), 6 or more at another
LOST = 1  # notes which the other reading may leave out: more, and it fills the time by throwing music away
STEPS = 100  # of the decoder, for one measure
PAGE_STEPS = 600  # and for a page (half of them take 31 or less; one of 423 would take more)
CHOICES = 6  # of the next symbol
ENOUGH = 0.5  # of the measures have to fill the time read from the page, for the others to be read again
USUAL = 0.6  # of them, the time of most, where the page has none


def is_bar(rhythm):
    return "barline" in rhythm or "repeat" in rhythm


def is_played(rhythm):
    return rhythm.startswith(("note", "rest"))


def ends_of(symbols, time=None):
    """Where the notes of each hand end, in whole notes from the start of the measure. A whole rest alone lasts any time."""
    hands = {}
    for group in group_into_chords(symbols):
        if group.is_notes():
            for symbol in group.timed():
                hand = "lower" if is_lower_position(symbol.position) else "upper"
                hands.setdefault(hand, []).append((symbol.rhythm, group.start + symbol.get_duration().fraction))
    return {
        hand: time if time and [rhythm for rhythm, _ in notes] == ["rest_1"] else max(end for _, end in notes)
        for hand, notes in hands.items()
    }


def fills(symbols, time):
    ends = ends_of(symbols, time)
    return bool(ends) and symbols[-1].rhythm != "chord" and all(end == time for end in ends.values())


def log_odds(output):
    """The natural logarithms of the probabilities, from what the decoder gives."""
    output = output.astype(np.float64)
    output = output - output.max()
    return output - np.log(np.exp(output).sum())


class State:
    """The decoder after some symbols: its own cache and the one of the image, which doesn't change."""

    def __init__(self, own, image, length):
        self.own, self.image, self.length = own, image, length


class StaffReader:
    """The transformer's decoder on one staff image, a symbol at a time, from any place of a reading."""

    def __init__(self, staff2score, context):
        decoder = staff2score.decoder
        self.decoder, self.context = decoder, context
        config = decoder.config
        self.vocab = [getattr(config, kind + "_vocab") for kind in KINDS]
        self.words = [{i: word for word, i in vocab.items()} for vocab in self.vocab]
        rhythms = [self.words[0].get(i, "") for i in range(max(self.words[0]) + 1)]
        self.note = np.array([r.startswith("note") for r in rhythms])
        self.played = np.array([is_played(r) for r in rhythms])
        self.bar = np.array([is_bar(r) for r in rhythms])
        self.bar[config.eos_token] = True
        never = ("PAD", "BOS", "keySignature", "timeSignature")  # (in the middle of a measure)
        self.never = np.array([r == "" or r.startswith(never) or r.endswith("m") for r in rhythms]) | self.bar
        self.sign = np.array([r.startswith(("octaveShift", "volta")) for r in rhythms])
        self.nothing = [vocab.get(".") for vocab in self.vocab]
        self.empty = self.vocab[1]["_"]
        count = config.decoder_depth * 4
        self.own = [i for i in range(count) if i % 4 < 2]
        self.image = [i for i in range(count) if i % 4 >= 2]
        head = config.decoder_dim // config.decoder_heads
        kind = np.float16 if decoder.fp16 else np.float32
        self.none = ort.OrtValue.ortvalue_from_numpy(np.zeros((1, config.decoder_heads, 0, head), dtype=kind), "cpu", 0)
        self.steps = 0

    def start(self):
        return State([self.none] * len(self.own), None, 0), (1, 0, 0, 0, 0, 0)

    def step(self, state, last):
        """The log probabilities of the next symbol after the last one (ids by KINDS), where it looks, and the next state."""
        binding = self.decoder.net.io_binding()
        for name, k in zip(FED, (0, 1, 2, 4, 5)):
            binding.bind_cpu_input(name, np.array([[last[k]]], dtype=np.int64))
        first = state.length == 0
        binding.bind_cpu_input("context", self.context if first else self.context[:, :1])
        binding.bind_cpu_input("cache_len", np.array([state.length], dtype=np.int64))
        for i, value in zip(self.own, state.own):
            binding.bind_ortvalue_input(f"cache_in{i}", value)
        for k, i in enumerate(self.image):
            binding.bind_ortvalue_input(f"cache_in{i}", self.none if first else state.image[k])
        names = OUTPUTS + [f"cache_out{i}" for i in (self.own + self.image if first else self.own)]
        for name in names:
            binding.bind_output(name, "cpu", 0)
        self.decoder.net.run_with_iobinding(binding)
        outputs = binding.get_outputs()
        self.steps += 1
        scores = []
        for output in outputs[:6]:
            scores.append(log_odds(output.numpy()[0, -1]))
        own = outputs[7 : 7 + len(self.own)]
        image = outputs[7 + len(self.own) :] if first else state.image
        return scores, outputs[6].numpy(), State(own, image, state.length + 1)

    def symbol(self, ids, coordinates=None):
        rhythm, pitch, lift, position, articulation, slur = (w[i] for w, i in zip(self.words, ids))
        return EncodedSymbol(rhythm, pitch, lift, articulation, slur, position, coordinates=coordinates)

    def notes(self, read):
        """How many notes with a pitch there are in some symbols (ids)."""
        return sum(bool(self.note[ids[0]]) and ids[1] not in (self.nothing[1], self.empty) for ids in read)

    def choices(self, scores, never):
        """The likeliest next symbols but for those, each rhythm with the likeliest pitch and so on that it can have."""
        result = []
        allowed = np.where(never, -np.inf, scores[0])
        for rhythm in map(int, np.argsort(-allowed)[:CHOICES]):
            ids, score, odds = [rhythm], scores[0][rhythm], [scores[0][rhythm]]
            for k in range(1, 6):
                of_kind = scores[k]
                if self.played[rhythm]:
                    of_kind = of_kind.copy()
                    of_kind[self.nothing[k]] = -np.inf
                    if k == 1:
                        if self.note[rhythm]:
                            of_kind[self.empty] = -np.inf
                        else:
                            of_kind[np.arange(len(of_kind)) != self.empty] = -np.inf
                best = int(of_kind.argmax())
                ids.append(best)
                if k < 4:
                    score += of_kind[best]
                    odds.append(of_kind[best])
            result.append((float(score), tuple(ids), np.exp(odds)))
        return result

    def bar_score(self, scores):
        return float(np.log(np.exp(scores[0][self.bar]).sum() + 1e-300))

    def filling(self, state, last, time, farthest, want, steps, had, signs):
        """
        The likeliest readings of a measure, until its bar line, which fill the time: the most
        likely first (each step goes on with the likeliest of the unfinished ones). No 8va sign
        or ending but those the first reading had (had), as another would take the place of a
        note; and those of them which are printed (signs) have to be there.
        """
        never = self.never | self.sign
        never[had] = False
        order = itertools.count()
        unfinished = [(0.0, next(order), False, state, last, (), None)]
        found, used = [], 0
        while unfinished and len(found) < want and used < steps:
            cost, _, ended, state, last, symbols, where = heapq.heappop(unfinished)
            if cost > farthest:
                break
            if ended:
                found.append((-cost, symbols, where, used))
                continue
            scores, looks, following = self.step(state, last)
            used += 1
            read = [self.symbol(ids) for ids, _, _ in symbols]
            if fills(read, time) and not Counter(signs) - Counter(ids[0] for ids, _, _ in symbols):
                heapq.heappush(unfinished, (cost - self.bar_score(scores), next(order), True, None, None, symbols, looks))
            for score, ids, odds in self.choices(scores, never):
                if cost - score > farthest:
                    continue
                ends = ends_of([*read, self.symbol(ids)], time) if self.played[ids[0]] else {}
                if ends and max(ends.values()) > time:
                    continue
                item = (cost - score, next(order), False, following, ids, (*symbols, (ids, looks, odds)), None)
                heapq.heappush(unfinished, item)
        return found, used


class Reading:
    """
    A staff as it was read: its image, what the encoder made of it and the staff in it; all the symbols of the decoder
    (as numbers), with what it kept of each step and its memory at the end; the symbols which go into the score; and
    where a point of the image is in the photo.
    """

    def __init__(self, context, read, steps, own, image, staff, place):
        self.context, self.steps, self.own, self.image, self.staff = context, steps, own, image, staff
        self.result, self.rhythms = [], [s.rhythm for s in read]
        self.grand, self.unit, self.place = staff.is_grandstaff, float(staff.average_unit_size), place

    def let_go(self):
        self.context = self.steps = self.own = None  # (6 MB)


class Measure:
    def __init__(self, symbols, number):
        self.symbols, self.number, self.time = symbols, number, None

    def length(self):
        ends = ends_of(self.symbols, self.time)
        return max(ends.values(), default=Fraction(0))


def measures_of(voice, inherited):
    """The measures of a voice with something to play, and the time each has to fill, if that is sure."""
    result, symbols, sections = [], [], [(time_signature_length(inherited), [])]
    for symbol in [*voice, None]:
        if symbol is not None:
            symbols.append(symbol)
            signature = re.match(r"timeSignature(\d*)/(\d+)", symbol.rhythm)
            if signature:
                known = Fraction(int(signature[1]), int(signature[2])) if signature[1] else None
                sections.append((known, []))
            if not is_bar(symbol.rhythm):
                continue
        if any(is_played(s.rhythm) or s.rhythm == "measureRest" for s in symbols):
            measure = Measure(symbols, len(result))
            result.append(measure)
            if any(is_played(s.rhythm) and not s.rhythm.endswith("m") for s in symbols):
                sections[-1][1].append(measure)
            symbols = []
    for time, measures in sections:
        if not measures:
            continue
        if time is None:
            time, count = Counter(m.length() for m in measures).most_common(1)[0]
            if count < max(4, USUAL * len(measures)):
                continue
        elif sum(fills(m.symbols, time) for m in measures) < ENOUGH * len(measures):
            continue
        for measure in measures:
            measure.time = time
    return result


def misfits(voices, times):
    """The measures which do not fill their time: (voice, measure), and what the other voices have there."""
    every = [measures_of(voice, times[i] if times and i < len(times) else None) for i, voice in enumerate(voices)]
    for i, measures in enumerate(every):
        for k, measure in enumerate(measures):
            if measure.time is None or fills(measure.symbols, measure.time):
                continue
            if any(s.rhythm.startswith("rest") and s.rhythm.endswith("m") for s in measure.symbols):  # (L44b: many measures)
                continue
            others = [m[k].length() for j, m in enumerate(every) if j != i and len(m) == len(measures)]
            yield i, measure, others


def agreed(measure, others):
    """Whether the page has it so: another part has as much there, and none fills the time."""
    return measure.length() in others and measure.time not in others


def place_in_reading(measure):
    """The reading of the measure, and from where to where it goes in it (without its clef, key, time and bar line)."""
    played = [s for s in measure.symbols if hasattr(s, "melodraft_of") and is_played(s.rhythm)]
    of, steps = {id(s.melodraft_of): s.melodraft_of for s in played}, [s.melodraft_step for s in played]
    if len(of) != 1 or not steps:
        return None
    reading = next(iter(of.values()))
    rhythms = reading.rhythms
    start, end = min(steps), max(steps) + 1
    kept = {getattr(s, "melodraft_step", None) for s in reading.result if is_played(s.rhythm)}
    while start > 0 and not is_bar(rhythms[start - 1]) and not rhythms[start - 1].startswith(("clef", "key", "time")):
        start -= 1
    while end < len(rhythms) and not is_bar(rhythms[end]):
        end += 1
    if rhythms[end - 1] == "chord" or any(is_bar(r) for r in rhythms[start:end]):
        return None
    if any(start <= step < end for step in kept - {None} - set(steps)):  # (a bar line which the decoder didn't read)
        return None
    return reading, start, end


class Again:
    """The decoder on a staff which was read, to read some of its measures again."""

    def __init__(self, reading):
        from homr.staff_parsing_tromr import inference  # noqa: PLC0415 (it is there after the first staff)

        self.reader, self.reading = StaffReader(inference, reading.context), reading
        self.start = self.reader.start()
        self.image = self.reader.step(*self.start)[2].image

    def before(self, start):
        """The decoder as it was before the symbol: what it kept of the ones before, and the last of them."""
        if start == 0:
            return self.start
        own = [ort.OrtValue.ortvalue_from_numpy(np.ascontiguousarray(v[:, :, :start]), "cpu", 0) for v in self.reading.own]
        return State(own, self.image, start), self.reading.steps[start - 1][0]

    def signs(self, start, end):
        """The 8va signs and endings the measure was read with, and those of them which printed_signs.py left."""
        had = [i for i in range(start, end) if self.reader.sign[self.reading.steps[i][0][0]]]
        left = {getattr(s, "melodraft_step", -1) for s in self.reading.result}
        return [self.reading.steps[i][0][0] for i in had], [self.reading.steps[i][0][0] for i in had if i in left]

    def measure(self, start, end, time, far=FAR, want=1, steps=STEPS):
        """How likely the measure is as it was read, where its bar line is, and the likeliest readings which fill the time."""
        read = self.reading.steps
        if end >= len(read):  # (the decoder stopped at its longest reading)
            return 0.0, None, [], 0
        _, _, rhythms, looks = read[end]
        first = sum(step[1] for step in read[start:end]) + self.reader.bar_score([log_odds(rhythms)])
        had, signs = self.signs(start, end)
        found, used = self.reader.filling(*self.before(start), time, far - first, want, steps, had, signs)
        numbers = set(had) - set(signs)
        found = [(odds, [s for s in symbols if s[0][0] not in numbers], *more) for odds, symbols, *more in found]
        return first, looks, found, used


def new_symbols(reader, reading, found):
    """The symbols of a measure read again, as the decoder gives them."""
    result = []
    for ids, looks, odds in found:
        symbol = reader.symbol(ids, looks)
        rhythm = min(1.0, float(odds[0]) / 0.9)
        symbol.melodraft_sure = [rhythm * float(np.prod(odds[1:])), result[-1].melodraft_sure[-1] if result else 1.0, 1.0, rhythm]
        if result:
            result[-1].melodraft_sure[2] = rhythm
        result.append(symbol)
    for symbol in result:
        looks = np.asarray(symbol.coordinates, dtype=np.float64).reshape(-1)
        if symbol.rhythm != "chord" and len(looks) == 2 and not np.isnan(looks).any():  # noqa: PLR2004
            symbol.image_coordinates = reading.place((float(looks[0]), float(looks[1])))
    return [s for s in result if reading.grand or is_upper_or_has_no_position(s.position)]


def is_better(first, looks, found, unit, lost):
    """Whether the reading which fills the time is nearly as likely as the first one, has its notes and ends at the same bar line."""
    if not found or first - found[0][0] > FAR or lost > LOST:
        return False
    return abs(float(np.ravel(looks)[0]) - float(np.ravel(found[0][2])[0])) <= NEAR * unit


def complete_measures(voices, times):
    """
    Reads the measures which do not fill their time once more. The readings the voices were made of
    are changed; True if any was.
    """
    work = {}
    for _, measure, others in misfits(voices, times):
        place = place_in_reading(measure)
        if place is not None and not agreed(measure, others):
            work.setdefault(id(place[0]), (place[0], []))[1].append((place[1], place[2], measure))
    changed, steps = 0, 0
    for reading, parts in work.values():
        again = Again(reading)
        for start, end, measure in sorted(parts, key=lambda part: part[0]):
            if steps + again.reader.steps >= PAGE_STEPS:
                break
            first, looks, found, _ = again.measure(start, end, measure.time)
            notes = [again.reader.notes(ids for ids, *_ in read) for read in (reading.steps[start:end], found[0][1] if found else [])]
            if not is_better(first, looks, found, reading.unit, notes[0] - notes[1]):
                continue
            result = reading.result
            old = [i for i, s in enumerate(result) if start <= getattr(s, "melodraft_step", -1) < end]
            new = new_symbols(again.reader, reading, found[0][1])
            for symbol in new:
                symbol.melodraft_step, symbol.melodraft_of = start, reading
            result[old[0] : old[-1] + 1] = new
            changed += 1
        steps += again.reader.steps
    for symbol in itertools.chain.from_iterable(voices):  # (not until the end of the book)
        if hasattr(symbol, "melodraft_of"):
            symbol.melodraft_of.let_go()
    if work:
        count = sum(len(parts) for _, parts in work.values())
        eprint("Measures which do not fill their time:", count, "- read again to fill it:", changed, "- steps:", steps)
    return changed > 0
'''

# And, on the same pages of exercises: the number over the first note is read as an 8va sign (an "8", a "9" or a "2") or as the
# beginning of an ending, with a bracket and a repeat which skips the measure. Both have a line after them; a number doesn't.
PRINTED_SIGNS = r'''# Melodraft L42: the numbers of a book of exercises, read as 8va signs and as endings (docs/LEVE-REGISTRO.md, L42)
import cv2
import numpy as np

from homr.simple_logging import eprint

REACH = 8  # staff spaces after the sign in which its line is looked for
DASHES = 0.22  # how much of them the dashes of an 8va cover, at the least (0.43 to 0.6, but where the line is shorter)
BRACKET = 0.8  # and the line of an ending


def line_after(image, x, unit, top):
    """
    How much of the staff spaces right after x has a thin line, whole or in dashes, at one height
    above the staff, whose highest line is at top. None at the edge of the image.
    """
    left, right = int(x + unit), int(min(image.shape[1], x + (REACH + 1) * unit))
    low, step = int(top - 0.5 * unit), max(2, round(0.35 * unit))
    if right - left < 2 * unit or low < 3 * step:
        return None
    part = image[: low + step, left:right].astype(np.int16)
    # darker than what is above and below: whatever the light, the paper and the edge of the page are
    thin = np.minimum(part[: -2 * step], part[2 * step :]) - part[step:-step] > 20  # noqa: PLR2004
    thin = (thin[1:] | thin[:-1]).astype(np.uint8)
    grain = np.ones((1, max(2, round(0.3 * unit))), np.uint8)
    return float(cv2.morphologyEx(thin, cv2.MORPH_OPEN, grain).mean(axis=1).max())


def line_of(reading, symbol):
    looks = np.asarray(symbol.coordinates, dtype=np.float64).reshape(-1)
    if len(looks) != 2 or np.isnan(looks).any():  # noqa: PLR2004
        return None
    point = min(reading.staff.grid, key=lambda p: abs(p.x - looks[0]))
    return line_after(reading.image, float(looks[0]), reading.unit, float(min(point.y)))


def without(symbols, starts, prefix):
    """The symbols without these starts of a line, each with the ends after it, up to the next start."""
    result, dropped = [], False
    for symbol in symbols:
        if symbol.rhythm.startswith(prefix):
            if "Sto" not in symbol.rhythm and "Dis" not in symbol.rhythm:
                dropped = any(symbol is start for start in starts)
            if dropped:
                continue
        result.append(symbol)
    return result


def are_endings(endings):
    """
    Whether the endings read on a page are endings. The line of one is seen, at least (it is over the highest
    staff alone, and can be out of the image of a staff); or one begins in the middle of the music, with no
    repeat beginning there; or a third of them come right after another one. The numbers are at new repeats and lines.
    """
    if any((line_of(reading, start) or 0) >= BRACKET for reading, start in endings):
        return True
    after_another = 0
    for reading, start in endings:
        at = next(i for i, s in enumerate(reading.result) if s is start)
        before = [s.rhythm for s in reading.result[max(0, at - 2) : at]]
        if before[-1:] in (["barline"], ["doublebarline"], ["repeatEnd"]) and before[0].startswith(("note", "rest")):
            return True
        after_another += before == ["voltaStop", "barline"]
    return 3 * after_another >= len(endings)


def is_number(reading, sign):
    """Whether what was read as an 8va sign is a number: no line after it. Over one note alone the sign has none either."""
    line = line_of(reading, sign)
    if line is None or line >= DASHES:
        return False
    symbols = reading.result
    after = symbols[next(i for i, s in enumerate(symbols) if s is sign) :]
    stop = next((i for i, s in enumerate(after) if s.rhythm == "octaveShiftStop"), None)
    return stop is None or sum(s.rhythm.startswith("note") for s in after[:stop]) > 1


def drop_numbers(readings, known=()):
    """
    A number printed over the first note of an exercise is read as an 8va sign, which then takes the rest of
    the line an octave up, or as the beginning of an ending, which is then left out of a repeat. Both signs have
    a line after them, and a number has none. True if any sign was dropped; the readings are changed.
    known: the signs which are where a number of an exercise was read (L42c), whatever there is after them.
    """
    of_numbers = {id(sign) for sign in known}
    endings = [(r, s) for r in readings for s in r.result if s.rhythm == "voltaStart"]
    if are_endings(endings):
        endings = [(r, s) for r, s in endings if id(s) in of_numbers and (line_of(r, s) or 0) < BRACKET]
    dropped = len(endings)
    for reading in readings:
        octaves = [s for s in reading.result if s.rhythm == "octaveShift_8va" and (id(s) in of_numbers or is_number(reading, s))]
        of_here = [s for r, s in endings if r is reading]
        if octaves or of_here:
            reading.result[:] = without(without(reading.result, octaves, "octaveShift"), of_here, "volta")
        dropped += len(octaves)
    if dropped:
        eprint("Numbers read as 8va signs or endings:", dropped)
    return dropped > 0
'''

DECODER_L42 = [
    ('''        symbols: list[EncodedSymbol] = []

        for step in range(self.max_seq_len):
''', '''        symbols: list[EncodedSymbol] = []
        self.melodraft_steps = []  # Melodraft L42

        for step in range(self.max_seq_len):
'''),
    ('''            if rhythm_sample[0][0] == self.eos_token:
                break
''', '''            # Melodraft L42: what each step chose (as numbers) and how likely it was, all that the rhythm could have
            # been, and where it looked: homr/measure_reader.py goes on from there
            samples = (rhythm_sample, pitch_sample, lift_sample, position_sample, articulation_sample, slur_sample)
            self.melodraft_steps.append((
                tuple(int(sample[0][0]) for sample in samples),
                sum(float(np.log(_probability(output))) for output in (rhythmsp, pitchsp, liftsp, positionsp)),
                np.array(rhythmsp[0, -1]),
                attention,
            ))

            if rhythm_sample[0][0] == self.eos_token:
                break
'''),
    ('            # Melodraft L23o: how sure the decoder was of the symbol, and of the rhythms around it\n',
     '            symbol.melodraft_step = step  # Melodraft L42\n'
     '            # Melodraft L23o: how sure the decoder was of the symbol, and of the rhythms around it\n'),
    ('''        return symbols

    def init_cache(''', '''        # Melodraft L42: the decoder's memory of the symbols (every other two are of the image)
        self.melodraft_own = [np.array(value.numpy()) for i, value in enumerate(cache) if i % 4 < 2]
        return symbols

    def init_cache('''),
]

STAFF2SCORE_L42 = [
    ('''        eprint(f"Inference Time Tromr: {perf_counter()-t0}")
''', '''        eprint(f"Inference Time Tromr: {perf_counter()-t0}")
        self.melodraft_last = context, out, self.decoder.melodraft_steps, self.decoder.melodraft_own  # Melodraft L42
'''),
]

STAFF_PARSING_L42 = [
    ('from homr.debug import Debug\n',
     'from homr import staff_parsing_tromr  # Melodraft L42\nfrom homr.debug import Debug\n'),
    ('from homr.model import BarLine, MultiStaff, Staff  # Melodraft L23d3: BarLine\n',
     'from homr.measure_reader import Reading, complete_measures  # Melodraft L42\n'
     'from homr.model import BarLine, MultiStaff, Staff  # Melodraft L23d3: BarLine\n'),
    ('from homr.point_mapping import ', 'from homr.printed_signs import drop_numbers  # Melodraft L42\nfrom homr.point_mapping import '),
    ('''    result = parse_staff_tromr(staff_image=staff_image, staff=transformed_staff, config=config)
''', '''    result = parse_staff_tromr(staff_image=staff_image, staff=transformed_staff, config=config)
    reading = Reading(  # Melodraft L42
        *staff_parsing_tromr.inference.melodraft_last,
        staff_image,
        transformed_staff,
        lambda point: page_to_input_image(staff_to_page(point)),
    )
    for symbol in result:
        symbol.melodraft_of = reading
'''),
    ('''        if center is not None:
            symbol.image_coordinates = page_to_input_image(staff_to_page(center))
''', '''        if center is not None:
            symbol.image_coordinates = page_to_input_image(staff_to_page(center))
    reading.result = result  # Melodraft L42
'''),
    ('''    place_on_page: PointMapping | None = None,  # Melodraft L27
''', '''    place_on_page: PointMapping | None = None,  # Melodraft L27
    inherited_times: list[tuple[str, str] | None] | None = None,  # Melodraft L42
'''),
    ('''    voices = []
    for voice in range(number_of_voices):
        result_for_voice = []
''', '''    def put_together() -> list[list[EncodedSymbol]]:  # Melodraft L42: twice, if measures are read again
        return [_clean_up_voice(symbols_of(voice)) for voice in range(number_of_voices)]

    def symbols_of(voice: int) -> list[EncodedSymbol]:
        result_for_voice = []
'''),
    ('''            result_for_voice.append(EncodedSymbol("newline"))

        voices.append(_clean_up_voice(result_for_voice))
    return voices
''', '''            result_for_voice.append(EncodedSymbol("newline"))
        return result_for_voice

    voices = put_together()
    # Melodraft L42: the numbers read as signs first, as the measures read again keep the signs which are left
    read_so = {id(s.melodraft_of): s.melodraft_of for symbols in results.values() for s in symbols if hasattr(s, "melodraft_of")}
    dropped = drop_numbers(list(read_so.values()))
    if complete_measures(voices, inherited_times) or dropped:
        voices = put_together()
    return voices
'''),
]

MAIN_L42 = [
    ('''            place_on_page=None if config.read_staff_positions else place_on_page(image_path),
''', '''            place_on_page=None if config.read_staff_positions else place_on_page(image_path),
            inherited_times=inherited_times,  # Melodraft L42
'''),
]

# Item L43c (docs/LEVE-REGISTRO.md, L43c): a PDF of more pages than one conversion takes goes in several, and the app joins
# their scores (leve/src/convertJoin.ts). A page without a printed time signature continues in the one the page before ends
# in, or homr would guess it by the lengths of its measures (a 6/8 comes out as 3/4): so the first page of the second
# conversion on is told it too, by HOMR_TIMES, "6/8,6/8,-": the one of each part, as last_time_signatures gives them.
MARK_L43C = '# Melodraft L43c'

MAIN_L43C = [
    ('''def run_homr(
''', '''def times_before() -> list[TimeSignature | None] | None:  # Melodraft L43c
    """The time signature of each part at the end of the conversion before this one, of the same score."""
    said = os.environ.get("HOMR_TIMES", "")
    if not said:
        return None
    pairs = [time.partition("/") for time in said.split(",")]
    times = [(beats, beat_type) if beats.isdigit() and beat_type.isdigit() else None for beats, _, beat_type in pairs]
    # (one meter for all: also for the parts that the page before did not have)
    return times * 100 if len(set(times)) == 1 else times


def run_homr(
'''),
    ('    times: list[TimeSignature | None] | None = None\n', '    times = times_before()  # Melodraft L43c\n'),
]

# And in a conversion that goes on, no part is dropped: a page with more parts than the first one of the conversion gives
# the ones too many as parts of their own, which begin there. By the marks of the pages the app then puts each page's parts
# where they belong in the whole score. (In any other conversion they are dropped, as homr does: nothing else would know
# that they do not begin with the first measure.)
RELIEUR_L43C = [
    ('''                ib += 1
            ip += 1
''', '''                ib += 1
            ip += 1
        for part in get_children_of_type(b, "part")[ip:] if os.environ.get("HOMR_TIMES") else []:  # Melodraft L43c
            about = m.find("part-list")
            about.append(b.find(f"part-list/score-part[@id='{part.get('id')}']"))
            m.append(part)
            in_force = {}
            for measure in get_children_of_type(part, "measure"):
                update_attributes_in_force(in_force, measure)
            last_parts_attributes.append(in_force)
'''),
]

# Item L44 (docs/LEVE-REGISTRO.md, L44): the staffs of a system have the same measures, and homr reads each one by itself.
# (1) A measure left blank in one staff, with no rest printed: the reading has two bar lines in a row there, or only one,
# and the staff went on a measure ahead of the others to the end of the score. The bar lines of the system, where they are
# on the page, say how many measures there are; each measure read goes to its place, and one which is left over gets a
# whole-measure rest, only if there is next to nothing on the paper there. (2) The two hands of a piano under voices, when the brace can't be
# seen (there is none, or something is drawn over it): the bar lines go through both, and through no other two staffs.
MARK_L44 = '# Melodraft L44'

STAFFS_TOGETHER = r'''# Melodraft L44: the staffs of a system kept together (docs/LEVE-REGISTRO.md, L44)
"""The staffs of a system kept together: a measure left blank in one of them, and the two hands of a piano without a brace."""

import itertools

import cv2
import numpy as np

from homr.long_rests import long_rest
from homr.model import BarLine, MultiStaff, Staff
from homr.simple_logging import eprint
from homr.staff_relations import _merge_grand_staff
from homr.transformer.vocabulary import EncodedSymbol
from homr.type_definitions import NDArray

THROUGH = 0.85  # how much of the way from one staff to the next a bar line which goes through both has ink
APART = 2.0  # staff spaces within which two bar lines are the same one
BLANK = 1.5  # staff spaces: the marks there may be in a blank measure, all together (a rest that was not read is as wide)
MOST = 4.0  # and the most that they count for, as what is out of its place does
CLEAR = 1.0  # by how much the best way to put the measures in their places has to be better than the next one
SIGNS = 5.0  # staff spaces at the end of a measure where a clef for the next one may be, and the least a measure has


def _bars(staff: Staff) -> list[float]:
    """Where the bar lines of a staff are, from left to right."""
    result: list[float] = []
    for x in sorted(float(s.center[0]) for s in staff.symbols if isinstance(s, BarLine)):
        if not result or x - result[-1] > APART * staff.average_unit_size:
            result.append(x)
    return result


def _ink_down(gray: NDArray, top: tuple[float, float], bottom: tuple[float, float], unit: float) -> float:
    """How much of the way between two points has ink, along the best straight line close to them."""
    rows = np.arange(int(top[1]) + 2, int(bottom[1]) - 1)
    if len(rows) < 2:  # noqa: PLR2004
        return 0.0
    share = (rows - rows[0]) / (rows[-1] - rows[0])
    room = max(2, int(0.35 * unit))
    across = np.arange(-4 * room, 4 * room + 1)
    x = np.clip((top[0] + share * (bottom[0] - top[0])).round().astype(int)[:, None] + across, 0, gray.shape[1] - 1)
    strip = gray[np.clip(rows, 0, gray.shape[0] - 1)[:, None], x].astype(float)
    dark = strip < 0.75 * np.maximum(np.percentile(strip, 80, axis=1, keepdims=True), 1)
    dark[:, 1:-1] = dark[:, 1:-1] | dark[:, :-2] | dark[:, 2:]
    every, best = np.arange(len(rows)), 0.0
    for first in range(-room, room + 1):
        for last in range(-room, room + 1):
            best = max(best, float(dark[every, (4 * room + first + share * (last - first)).round().astype(int)].mean()))
    return best


def _joined(upper: Staff, lower: Staff, gray: NDArray) -> bool | None:
    """Whether the bar lines go on from one staff to the next: all of them, or most do not. None where that isn't clear."""
    unit, below, seen = float(upper.average_unit_size), _bars(lower), []
    for x in _bars(upper):
        other = min(below, key=lambda one: abs(one - x), default=None)
        ends = upper.get_at(x), None if other is None else lower.get_at(other)
        if ends[0] is None or ends[1] is None or abs(other - x) > APART * unit:
            continue
        seen.append(_ink_down(gray, (x, ends[0].y[-1]), (other, ends[1].y[0]), unit) > THROUGH)
    if len(seen) < 2:  # noqa: PLR2004
        return None
    return True if all(seen) else False if sum(seen) <= len(seen) / 2 else None


def _ends_in_a_piano(row: MultiStaff, gray: NDArray) -> bool | None:
    """Whether the bar lines go through the last two staffs of a system, and not through the ones above them."""
    if row.staffs[-1].is_grandstaff:
        return True
    last = _joined(row.staffs[-2], row.staffs[-1], gray)
    above = [_joined(a, b, gray) for a, b in zip(row.staffs[:-2], row.staffs[1:-1])]
    if last is False or True in above:
        return False
    return None if last is None or None in above else True


def join_piano_hands(staffs: list[MultiStaff], image: NDArray) -> list[MultiStaff]:
    """
    The two hands of a piano under one or more voices, when homr's model takes them for two staffs of the system because
    their brace can't be seen: the bar lines go through both, and through no others, in every system of the page where
    that is clear. (In a system of two staffs that says nothing: two instruments may have it so.)
    """
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image  # noqa: PLR2004
    single = [len(row.staffs) > 1 and not any(staff.is_grandstaff for staff in row.staffs) for row in staffs]
    if not any(one and len(row.staffs) > 2 for one, row in zip(single, staffs)):  # noqa: PLR2004
        return staffs
    seen = [_ends_in_a_piano(row, gray) if len(row.staffs) > 1 else None for row in staffs]
    clear = [s for s, row in zip(seen, staffs) if len(row.staffs) > 2]  # noqa: PLR2004
    if True not in clear or False in seen:
        return staffs
    eprint("The bar lines go through the last two staffs of the systems, and no others: the hands of a piano")
    return [
        MultiStaff([*row.staffs[:-2], _merge_grand_staff(*row.staffs[-2:])], row.connections, row.certain) if one else row
        for one, row in zip(single, staffs)
    ]


def _is_bar(rhythm: str) -> bool:
    return "barline" in rhythm or "repeat" in rhythm


def _is_played(rhythm: str) -> bool:
    return rhythm.startswith(("note", "rest", "measureRest"))


class _Measure:
    """The symbols first to last (its bar line, if it has one) of a staff's reading."""

    def __init__(self, first: int, last: int, symbols: list[EncodedSymbol]):
        self.first, self.last = first, last
        self.closed = _is_bar(symbols[last].rhythm)
        played = [s for s in symbols[first : last + 1] if _is_played(s.rhythm)]
        self.count = 1 if played else 0  # (L44b: as it is printed, so a rest of many measures is one)
        self.rest = played[0] if played and all(s.rhythm.startswith(("rest", "measureRest")) for s in played) else None


def _measures(symbols: list[EncodedSymbol]) -> list[_Measure]:
    result, first = [], 0
    for i, symbol in enumerate(symbols):
        if _is_bar(symbol.rhythm) or i == len(symbols) - 1:
            result.append(_Measure(first, i, symbols))
            first = i + 1
    return result


class _Row:
    """A staff of a system, its reading and where that is on the page."""

    def __init__(self, staff: Staff, symbols: list[EncodedSymbol], lean: float):
        self.staff, self.symbols, self.lean = staff, symbols, lean
        self.unit = float(staff.average_unit_size) if not staff.is_grandstaff else float(
            np.median([np.median(np.diff(p.y[:5])) for p in staff.grid])
        )
        self.measures = _measures(symbols)
        self.count = sum(m.count for m in self.measures)

    def level(self, x: float) -> float:
        """x without the lean of the page: the same along a bar line through the whole system."""
        point = min(self.staff.grid, key=lambda p: abs(p.x - x))
        return x + self.lean * (point.y[0] + point.y[-1]) / 2


def _lean(staffs: list[Staff]) -> float:
    """How much the staff lines go down for each step to the right."""
    return float(np.median([(s.grid[-1].y[0] - s.grid[0].y[0]) / max(1.0, s.grid[-1].x - s.grid[0].x) for s in staffs]))


def _bar_lines(rows: list[_Row]) -> list[list[float | None]]:
    """The bar lines of a system, each with where it is on every staff (None: not seen there); no line at its left end."""
    unit, seen = rows[0].unit, sorted((row.level(x), i, x) for i, row in enumerate(rows) for x in _bars(row.staff))
    lines: list[tuple[list[float], list[float | None]]] = []
    for level, i, x in seen:
        if not lines or level - float(np.mean(lines[-1][0])) > APART * unit:
            lines.append(([], [None] * len(rows)))
        lines[-1][0].append(level)
        if lines[-1][1][i] is None:
            lines[-1][1][i] = x
    start = min(row.level(float(row.staff.grid[0].x)) for row in rows)
    return [at for levels, at in lines if 2 * sum(x is not None for x in at) >= len(rows) and np.mean(levels) - start > 2 * APART * unit]


def _ink(staff: Staff, unit: float, left: float, right: float, gray: NDArray) -> float:
    """What there is between the lines of the staff from left to right, but for a clef or a sign at the end: how long it is."""
    right -= max(0.8 * unit, min(SIGNS * unit, 0.35 * (right - left)))
    left += 0.8 * unit
    first, last = max(0, int(left)), min(gray.shape[1], int(right))
    if last - first < 2 * unit:
        return MOST
    points = [p for p in staff.grid if left - 4 * unit <= p.x <= right + 4 * unit] or staff.grid
    x, most, wide = np.arange(first, last), 0.0, int(8 * unit) | 1
    for k in range(0, len(points[0].y), 5):  # (the staffs of a piano, one by one)
        top = np.interp(x, [p.x for p in points], [p.y[k] for p in points]) - 0.5 * unit
        bottom = np.interp(x, [p.x for p in points], [p.y[k + 4] for p in points]) + 0.5 * unit
        start = max(0, int(top.min()))
        strip = gray[start : int(bottom.max()) + 1, first:last]
        if not strip.size:
            return MOST
        light = cv2.blur(np.percentile(strip, 80, axis=0)[None].astype(np.float32), (wide, 1))
        dark = (strip < 0.75 * light).astype(np.uint8)
        # the staff lines are longer than any note is wide
        lines = cv2.morphologyEx(dark, cv2.MORPH_OPEN, np.ones((1, int(2 * unit)), np.uint8))
        dark[cv2.dilate(lines, np.ones((3, 3), np.uint8)) > 0] = 0
        rows = np.arange(start, start + len(strip))[:, None]
        dark[(rows < top) | (rows > bottom)] = 0
        most = max(most, float((dark.sum(0) > 0.3 * unit).sum()) / unit)
    return min(MOST, most)


def _with_rests(row: _Row, blank: set[int], long: dict[int, int]) -> list[EncodedSymbol]:
    """The reading with a rest in each of its blank measures (by their place in the system), as long as the others' (L44b)."""
    result: list[EncodedSymbol] = []
    grand, left, place = row.staff.is_grandstaff, set(blank), 0
    for measure in row.measures:
        symbols = row.symbols[measure.first : measure.last + 1]
        signs = 0
        # (the signs at the beginning stay there, but a clef only at that of the line: in others it is the next measure's)
        begin = ("key", "time", "volta") if result else ("clef", "key", "time", "volta", "chord")
        while signs < len(symbols) and symbols[signs].rhythm.startswith(begin):
            signs += 1
        if measure.count == 0:  # (homr writes nothing for a measure where it read only a bar line)
            if place in left and measure.closed:
                symbols[signs:signs] = long_rest(long.get(place, 1), grand)
                left.remove(place)
                place += 1
            result.extend(symbols)
            continue
        result.extend(symbols[:signs])
        while place in left:
            result.extend([*long_rest(long.get(place, 1), grand), EncodedSymbol("barline")])
            left.remove(place)
            place += 1
        result.extend(symbols[signs:])
        place += measure.count
        if left and not measure.closed:
            result.append(EncodedSymbol("barline"))
    for place in sorted(left):
        result.extend([*long_rest(long.get(place, 1), grand), EncodedSymbol("barline")])
    return result


def _after_signs(row: _Row) -> float:
    """Where the first measure of the line begins, after its clef, key and time."""
    start = result = float(row.staff.grid[0].x)
    for i, symbol in enumerate(row.symbols):
        if _is_played(symbol.rhythm):
            result = min(result, max(start, (_place(row, i) or result) - row.unit))
        if not symbol.rhythm.startswith(("clef", "key", "time", "chord")):
            break
        at = _place(row, i)
        if at is not None and symbol.rhythm != "chord" and at - start < 4 * SIGNS * row.unit:
            many = abs(int(symbol.rhythm.split("_")[1])) if symbol.rhythm.startswith("key") else 1
            result = max(result, at + (many / 2 + 1) * row.unit)
    return result


def _off(row: _Row, measure: _Measure, left: float, right: float) -> float:
    """How far what was read in a measure is from being between two bar lines, in staff spaces."""
    symbols = row.symbols[measure.first : measure.last + 1]
    played = [_place(row, measure.first + i) for i, s in enumerate(symbols) if _is_played(s.rhythm)]
    x = [at for at in played if at is not None]
    if not x:
        return 0.0
    middle = float(np.median(x))
    result = min(MOST, max(left - middle, middle - right, 0.0) / row.unit)
    end = _place(row, measure.last) if measure.closed else None
    if end is not None:  # (homr looks a little to the left of a bar line)
        result += min(MOST, abs(end + 1.5 * row.unit - right) / row.unit) / 2
    return result


def _places(row: _Row, edges: list[float], gray: NDArray) -> set[int] | None:
    """
    Which of the system's measures the row leaves blank: each of its measures goes to one of them, in order, by where it
    was read, and the others are blank in the picture. None if that isn't clear.
    """
    size, played = len(edges) - 1, [m for m in row.measures if m.count]
    if len(played) >= size:
        return None
    ink = [_ink(row.staff, row.unit, edges[k], edges[k + 1], gray) for k in range(size)]
    ways = []
    read = {k for k, m in enumerate(row.measures) if not m.count} if len(row.measures) == size else set()
    for blank in itertools.combinations(range(size), size - len(played)):
        rest = [k for k in range(size) if k not in blank]
        cost = sum(_off(row, m, edges[k], edges[k + 1]) for m, k in zip(played, rest))
        # (homr itself may have read a bar line after nothing there)
        ways.append((cost + 2 * sum(ink[k] for k in blank) + (0 if set(blank) == read else CLEAR), blank))
    ways.sort()
    if max(ink[k] for k in ways[0][1]) > BLANK or (len(ways) > 1 and ways[1][0] - ways[0][0] < CLEAR):
        return None
    return set(ways[0][1])


def _blank_by_the_page(rows: list[_Row], gray: NDArray) -> dict[int, set[int]]:
    """The blank measures of each row, by the bar lines of the system."""
    lines = _bar_lines(rows)
    size = len(lines)
    counts = {row.count for row in rows}
    if min(counts) >= size or (max(counts) > size and size not in counts) or size > 12:  # noqa: PLR2004
        return {}
    found: dict[int, set[int]] = {}
    for i, row in enumerate(rows):
        if row.count < size:
            near = [line[i] if line[i] is not None else next(x for x in line if x is not None) for line in lines]
            places = _places(row, [_after_signs(row), *near], gray)
            if places is not None:
                found[i] = places
    if size not in counts and len(found) < len(rows):
        return {}
    if len(found) == len(rows) and set.intersection(*found.values()):  # (no music at all there: no measure)
        return {}
    return found


def _blank_by_the_reading(rows: list[_Row]) -> dict[int, set[int]]:
    """Those where homr read two bar lines, far apart, and nothing between them, if all the other rows have one more there."""
    result: dict[int, set[int]] = {}
    for i, row in enumerate(rows):
        others = {other.count for other in rows if other is not row}
        if len(others) != 1 or row.count >= max(others):
            continue
        blank, place, before = set(), 0, None
        for measure in row.measures:
            at = _place(row, measure.last) if measure.closed else None
            start = float(row.staff.grid[0].x) if before is None else before
            if measure.count == 0 and at is not None and at - start > SIGNS * row.unit:
                blank.add(place)
                place += 1
            place += measure.count
            before = at if at is not None else before
        if row.count + len(blank) == max(others):
            result[i] = blank
    return result


def _place(row: _Row, index: int) -> float | None:
    """Where a symbol is on the page, from left to right."""
    symbol = row.symbols[index]
    of = next((s.melodraft_of.staff for s in row.symbols if hasattr(s, "melodraft_of")), None)
    looks = None if symbol.coordinates is None else np.asarray(symbol.coordinates, dtype=np.float64).reshape(-1)
    if of is None or looks is None or not len(looks) or np.isnan(looks[0]) or len(of.grid) != len(row.staff.grid):
        return None
    return float(np.interp(looks[0], [p.x for p in of.grid], [p.x for p in row.staff.grid]))


def _lasts(measure: _Measure) -> int:
    """How many measures the rest of a measure lasts; 0, music."""
    rhythm = "" if measure.rest is None else measure.rest.rhythm
    return int(rhythm[5:-1]) if rhythm.startswith("rest_") and rhythm.endswith("m") else int(bool(rhythm))


def _agree_on_rests(rows: list[_Row]) -> None:
    """
    L44b: a rest of many measures is one in every staff of the system, and often only one of them has its number: the
    others take it from there. And it is none where another staff has music (a fingering was read as its number). Only
    if the staffs have as many measures as each other.
    """
    if len({row.count for row in rows}) != 1:
        return
    changes: list[tuple[_Row, _Measure, int]] = []
    for there in zip(*([m for m in row.measures if m.count] for row in rows)):
        counts = [_lasts(m) for m in there]
        long = {count for count in counts if count > 1}
        if len(long) != 1 or min(counts) == max(counts):
            continue
        for row, measure, count in zip(rows, there, counts):
            if 0 in counts:
                if count > 1 and not hasattr(measure.rest, "melodraft_measures"):
                    changes.append((row, measure, 1))
            elif count == 1:
                changes.append((row, measure, max(long)))
    for row, measure, count in sorted(changes, key=lambda change: change[1].first, reverse=True):
        played = [i for i in range(measure.first, measure.last + 1) if _is_played(row.symbols[i].rhythm)]
        eprint("A rest is", count, "measures long, as in the other staffs of the system")
        row.symbols[played[0] : played[-1] + 1] = long_rest(count, row.staff.is_grandstaff)


def fill_blank_measures(systems: list[list[tuple[Staff, list[EncodedSymbol]]]], image: NDArray) -> None:
    """
    A measure left blank, without a rest, is lost in the reading of its staff, and the staff would go on a measure ahead of
    the others: it gets a rest. The readings are changed in place.
    """
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image  # noqa: PLR2004
    for system in systems:
        if len(system) < 2:  # noqa: PLR2004
            continue
        lean = _lean([staff for staff, _ in system])
        rows = [_Row(staff, symbols, lean) for staff, symbols in system]
        blank = _blank_by_the_page(rows, gray) or _blank_by_the_reading(rows)
        long: dict[int, int] = {}
        for row in rows:  # (L44b)
            for k, measure in enumerate([m for m in row.measures if m.count] if row.count == max(r.count for r in rows) else []):
                long[k] = max(long.get(k, 1), _lasts(measure))
        for i, places in blank.items():
            eprint("Staff", i, "of a system has", rows[i].count, "measures, and these are blank:", sorted(places))
            rows[i].symbols[:] = _with_rests(rows[i], places, long)
        _agree_on_rests([_Row(staff, symbols, lean) for staff, symbols in system])
'''

STAFF_PARSING_L44 = [
    ('from homr.system_repair import _layout\n',
     'from homr.staffs_together import fill_blank_measures  # Melodraft L44\nfrom homr.system_repair import _layout\n'),
    ('    def put_together() ->', '''    fill_blank_measures(  # Melodraft L44
        [
            [(row.staffs[k], results[(i, v)]) for k, v in enumerate(parts[i]) if (i, v) in results]
            for i, row in enumerate(staffs)
        ],
        image,
    )

    def put_together() ->'''),
    ('if symbol.rhythm.startswith(("note", "rest")) and not in_measure:',
     'if symbol.rhythm.startswith(("note", "rest", "measureRest")) and not in_measure:  # Melodraft L44'),
]

MAIN_L44 = [
    ('repair_systems(debug, group_staffs(single.predictions, staffs))  # Melodraft L23x: before the title', '''join_piano_hands(  # Melodraft L44
        repair_systems(debug, group_staffs(single.predictions, staffs)),  # Melodraft L23x: before the title
        single.predictions.preprocessed,
    )'''),
    ('from homr.system_repair import repair_systems\n',
     'from homr.staffs_together import join_piano_hands  # Melodraft L44\nfrom homr.system_repair import repair_systems\n'),
]

# Item L44b (docs/LEVE-REGISTRO.md, L44b): the rests of many measures, a thick bar with a number over it. homr's transformer
# says that there is one, and its number reader looks in the middle of the measure, between the bar lines it sees. The rest
# was lost, or lasted one measure, where a bar line was not seen, in a piano (nobody read its numbers: it lasted what the
# transformer guessed) and with the old signs of 2 to 9 measures, where the transformer often reads nothing. Now the thick
# bar itself is found in the picture: it says where the number is and between which notes the rest goes; and an old sign, if
# the number says the same as its little bars, is drawn as a thick bar before the transformer sees it. Where the number
# can't be read, the rest is one measure long and the score says so (<!-- rest: unread -->), for the app to tell.
MARK_L44B = '# Melodraft L44b'

LONG_RESTS = r'''# Melodraft L44b: the multi-measure rests (docs/LEVE-REGISTRO.md, L44b)
"""The rests of many measures: the thick bar found in the picture of a staff, the number over it, and its place in the reading."""

import cv2
import numpy as np

from homr import number_recognition
from homr.model import Staff
from homr.number_recognition import StaffLines
from homr.simple_logging import eprint
from homr.transformer.vocabulary import EncodedSymbol, nonote
from homr.type_definitions import NDArray

SURE = 0.6  # how likely the digits have to be, as for homr
SURER = 0.9  # and for a rest which the reading doesn't have at all
SHORTEST = 3.0  # staff spaces: a bar with the strokes at its ends
PLAIN = 5.0  # and one without them
STROKES = 1.5, 2.9  # how tall the strokes at the ends are: a stem at the end of a beam is taller
CLEAR = 0.4  # how much ink there may be over and under the bar, between the lines of the staff
FAR = 4.0  # staff spaces after which a symbol out of its place is as far as it gets
DOUBTFUL = 0.5  # how sure the notes read in the place of a rest are at most
LOST = 3.0  # what it costs that the reading has no measure for a bar
BARE = 2.0  # staff spaces without music on both sides of an old rest
TALL = 2.0, 1.75  # staff spaces: the digits of the number, as the network knows them
WIDE = 5.0  # and the most that half of the bar drawn over it has


class LongRest:
    """A thick bar along the middle of a staff, from left to right, and how many measures it lasts (None: not read)."""

    def __init__(self, left: float, right: float, strokes: bool = True):
        self.left, self.right, self.strokes = left, right, strokes
        self.count: int | None = None
        self.sure = 0.0

    @property
    def center(self) -> float:
        return (self.left + self.right) / 2


def _gray(image: NDArray) -> NDArray:
    return cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image  # noqa: PLR2004


def _staffs(staff: Staff) -> list[StaffLines]:
    """The lines of the staff, or of both staffs of a piano, in its image."""
    lengths = [len(p.y) for p in staff.grid]
    length = max(set(lengths), key=lengths.count)
    ys = np.median([p.y for p in staff.grid if len(p.y) == length], axis=0)
    return [StaffLines(float(g[0]), float(np.median(np.diff(g)))) for g in (ys[i : i + 5] for i in range(0, length, 5))]


def _dark(gray: NDArray, unit: float) -> NDArray:
    """Where there is ink, by the light around it."""
    near, wide = max(3, int(1.5 * unit)), int(6 * unit) | 1
    return gray < 0.72 * cv2.blur(cv2.dilate(gray, np.ones((near, near), np.uint8)), (wide, wide))


def _runs(on: NDArray) -> list[tuple[int, int]]:
    edges = np.flatnonzero(np.diff(np.concatenate([[0], on.astype(np.int8), [0]])))
    return [(int(a), int(b)) for a, b in zip(edges[::2], edges[1::2])]


def _thick_bars(dark: NDArray, lines: StaffLines) -> list[LongRest]:
    unit, middle = lines.unit, round(lines.middle)
    height, width = dark.shape
    if not 2 * unit < middle < height - 2 * unit:
        return []
    # in each column, how thick the ink at the middle line is, and how far from the line its middle is
    near = max(1, round(0.45 * unit))
    rows = sorted(range(middle - near, middle + near + 1), key=lambda y: abs(y - middle))
    first = np.full(width, -1)
    for y in reversed(rows):
        first[dark[y]] = y
    up = np.cumsum(~dark, axis=0)  # (a run is where this stays the same)
    thick, off = np.zeros(width), np.zeros(width)
    for x in np.flatnonzero(first >= 0):
        run = np.flatnonzero(dark[:, x] & (up[:, x] == up[first[x], x]))
        thick[x], off[x] = run[-1] - run[0] + 1, (run[0] + run[-1]) / 2 - middle
    if not thick.any():
        return []
    line = float(np.percentile(thick[thick > 0], 20))
    bar = (thick > max(0.42 * unit, 1.45 * line)) & (thick < 1.35 * unit) & (np.abs(off) < 0.65 * unit)
    bar = cv2.morphologyEx(bar.astype(np.uint8)[None], cv2.MORPH_CLOSE, np.ones((1, max(3, round(0.35 * unit) | 1)), np.uint8))[0]
    found = []
    for a, b in _runs(bar):
        if b - a < SHORTEST * unit:
            continue
        inside = dark[:, a + int(0.3 * unit) : b - int(0.3 * unit)]
        spaces = [inside[round(lines.top + (k + 0.32) * unit) : round(lines.top + (k + 0.68) * unit) + 1] for k in (0, 3)]
        room = round(0.6 * unit)
        ends = thick[max(0, a - room) : a + 2].max(), thick[b - 2 : b + room].max()
        strokes = min(ends) >= STROKES[0] * unit
        if max(float(s.mean()) for s in spaces) > CLEAR or max(ends) > STROKES[1] * unit or not (strokes or b - a >= PLAIN * unit):
            continue
        found.append(LongRest(a, b, strokes))
    return found


def _moved(gray: NDArray, dark: NDArray, lines: StaffLines, rest: LongRest, above: bool, end: float) -> list[NDArray]:
    """The staff with the number which is far above it, or below it (between the staffs of a piano), put where most are, a little larger and smaller."""
    unit = lines.unit
    top, bottom = (lines.top - 9 * unit, lines.top - 0.15 * unit) if above else (lines.bottom + 0.15 * unit, min(end, lines.bottom + 9 * unit))
    top, bottom = max(0, round(top)), min(len(gray), round(bottom))
    x, room = rest.center, max(2.5 * unit, 0.2 * (rest.right - rest.left))
    if rest.left < unit:  # (the beginning of the staff was cut off)
        room = rest.right
    left, right = max(0, round(x - room - unit)), min(gray.shape[1], round(x + room + unit))
    if bottom - top < unit or right - left < unit:
        return []
    count, _, stats, _ = cv2.connectedComponentsWithStats(dark[top:bottom, left:right].astype(np.uint8), connectivity=8)
    digits = [s for s in stats[1:count] if 1.1 * unit < s[3] < 3.2 * unit and 0.25 * unit < s[2] < 5 * unit]  # noqa: PLR2004
    if not digits:
        return []
    # the ones in a row, at the same height as the closest to the middle of the bar
    middle = min(digits, key=lambda s: abs(left + s[0] + s[2] / 2 - x) + abs(s[1] - (0 if not above else bottom - top)) / 4)
    row = [s for s in digits if abs(s[1] - middle[1]) < 0.5 * unit and abs(s[3] - middle[3]) < 0.6 * unit]
    a, b = left + min(s[0] for s in row), left + max(s[0] + s[2] for s in row)
    c, d = top + min(s[1] for s in row), top + max(s[1] + s[3] for s in row)
    if abs((a + b) / 2 - x) > room:
        return []
    paper, shift = np.percentile(gray[:, left:right], 80), round(6 * unit)
    page = np.full((shift + len(gray), gray.shape[1] + 2 * shift), paper, dtype=np.uint8)
    page[shift:, shift:-shift] = gray
    page[: shift + round(lines.top - 0.15 * unit)] = paper
    result = []
    for tall in TALL:
        size = tall * unit / (d - c)
        patch = cv2.resize(gray[c:d, a:b], None, fx=size, fy=size, interpolation=cv2.INTER_AREA if size < 1 else cv2.INTER_LINEAR)
        y, x = shift + round(lines.top - 0.35 * unit) - len(patch), shift + round((a + b - patch.shape[1]) / 2)
        if y >= 0 and x >= 0 and x + patch.shape[1] <= page.shape[1]:
            one = page.copy()
            one[y : y + len(patch), x : x + patch.shape[1]] = patch
            result.append(number_recognition.crop_at(one, shift + (a + b) / 2, StaffLines(lines.top + shift, unit)))
    return result


def _number(reader: number_recognition.NumberReader, gray: NDArray, dark: NDArray, staffs: list[StaffLines], rest: LongRest) -> tuple[int | None, float]:
    """The number over a rest: right over the staff, or somewhere else near it."""
    ways = [[number_recognition.crop_at(gray, rest.center, staffs[0])]]
    end = staffs[1].top - 0.2 * staffs[1].unit if len(staffs) > 1 else len(gray)
    ways += [_moved(gray, dark, staffs[0], rest, above, end) for above in ((False, True) if len(staffs) > 1 else (True, False))]
    best: tuple[int | None, float] = (None, 0.0)
    for crops in ways:
        for reading in reader.read(crops):
            if reading.count and reading.probability_count > max(best[1], SURE):
                best = reading.count, reading.probability_count
        if best[1] >= SURER:
            break
    return best


def _straight(dark: NDArray, lines: StaffLines) -> tuple[NDArray, NDArray]:
    """The ink with the lines of the staff where they should be, and how many pixels lower than that they are in each column."""
    unit, height = lines.unit, len(dark)
    most = max(1, round(0.4 * unit))
    offsets = sorted(range(-most, most + 1), key=abs)
    rows = [[min(max(round(lines.top + k * unit) + o, 0), height - 1) for k in range(5)] for o in offsets]
    seen = np.stack([dark[at].astype(np.float32).mean(0) for at in rows])
    seen = cv2.blur(seen, (round(8 * unit) | 1, 1))  # (each column, with the ones around it)
    off = np.array(offsets)[np.argmax(seen > seen.max(0) - 0.02, axis=0)]
    return dark[np.clip(np.arange(height)[:, None] + off, 0, height - 1), np.arange(dark.shape[1])], off


def _old_rest(dark: NDArray, lines: StaffLines) -> list[tuple[int, int, int]]:
    """The rests of the old style, little bars of 4, 2 and 1 measures side by side: from where to where, and their sum."""
    unit = lines.unit
    dark, _ = _straight(dark, lines)

    def ink(a: float, b: float) -> NDArray:
        return dark[round(lines.top + a * unit) : max(round(lines.top + a * unit) + 1, round(lines.top + b * unit) + 1)].mean(0)

    if lines.top < unit or lines.bottom + unit > len(dark):
        return []
    second, third = ink(1.15, 1.45) > 0.7, ink(2.3, 2.7) > 0.7  # noqa: PLR2004
    lower = ink(1.65, 1.85) > 0.7  # noqa: PLR2004
    others = (ink(0.3, 0.7) > 0.3) | (ink(3.3, 3.7) > 0.3) | (ink(4.3, 4.6) > 0.3)  # noqa: PLR2004
    signs: list[tuple[int, int, int]] = []
    for a, b in _runs(second):
        wide, below, half = (b - a) / unit, float(third[a:b].mean()), float(lower[a:b].mean())
        value = 0
        if 0.35 <= wide <= 1.05 and half > 0.7:  # noqa: PLR2004
            value = 4 if below > 0.6 else 2 if below < 0.35 else 0  # noqa: PLR2004
        elif 0.85 <= wide <= 1.9 and half < 0.4 and below < 0.3:  # noqa: PLR2004
            value = 1
        signs.append((a, b, value))
    result, i = [], 0
    while i < len(signs):
        j = i
        while j + 1 < len(signs) and signs[j + 1][0] - signs[j][1] < 1.6 * unit:  # noqa: PLR2004
            j += 1
        group, i = signs[i : j + 1], j + 1
        values = [v for _, _, v in group]
        a, b, room = group[0][0], group[-1][1], round(BARE * unit)
        around = [*range(max(0, a - room), a), *range(b, min(len(others), b + room))]
        music = others | second | third
        if 0 in values or sum(values) < 2 or values != sorted(values, reverse=True) or values.count(2) > 1 or values.count(1) > 1:
            continue
        if not others[a:b].any() and not music[around].any():
            result.append((a, b, sum(values)))
    return result


def with_thick_bars(image: NDArray, staff: Staff) -> NDArray:
    """
    The image of a staff for the transformer, which often reads nothing in a rest of the old style: each of them, if the
    number over it says the same, drawn as a thick bar, which it knows. The same image where there is none.
    """
    gray, staffs = _gray(image), _staffs(staff)
    dark = _dark(gray, staffs[0].unit)
    signs = [_old_rest(dark, lines) for lines in staffs]
    if not all(signs):
        return image
    reader, result = number_recognition._get_reader(), None
    for a, b, count in signs[0]:
        both = [next((s for s in those if abs(s[0] - a) < staffs[0].unit and s[2] == count), None) for those in signs]
        if None in both or reader is None or _number(reader, gray, dark, staffs, LongRest(a, b))[0] != count:
            continue
        result = image.copy() if result is None else result
        eprint("A rest of the old style, of", count, "measures, at", round((a + b) / 2))
        for lines, (left, right, _) in zip(staffs, both):
            _draw_bar(result, gray, dark, lines, left, right)
    return image if result is None else result


def _draw_bar(image: NDArray, gray: NDArray, dark: NDArray, lines: StaffLines, left: int, right: int) -> None:
    unit, middle = lines.unit, (left + right) / 2
    dark, off = _straight(dark, lines)
    lines = StaffLines(lines.top + int(off[round(middle)]), unit)
    ink = float(np.percentile(gray[round(lines.top + unit) : round(lines.middle), left:right], 20))
    high, low = max(0, round(lines.top + 0.4 * unit)), round(lines.bottom - 0.4 * unit)
    # how far the staff is empty on both sides
    top = lines.top - int(off[round(middle)])
    spaces = [dark[round(top + (k + 0.45) * unit) : round(top + (k + 0.6) * unit) + 1].any(0) for k in range(4)]
    busy = np.any(spaces, axis=0)
    edge, most = round(0.2 * unit), WIDE * unit
    a, b = left - 1 - edge, right + edge
    while a > 0 and middle - a < most and not busy[a - 1]:
        a -= 1
    while b < len(busy) - 1 and b - middle < most and not busy[b]:
        b += 1
    half = max(right - middle + 0.3 * unit, min(middle - a, b - middle) - 0.8 * unit)
    # the old sign gone: the staff beside it, over it
    clean = round(min(BARE * unit, left - a)) - 1
    if clean > 0:
        for x in range(left - 1, right + 1):
            image[high:low, x] = image[high:low, left - 1 - clean + (x - left) % clean]
    for y0, y1, x0, x1 in (
        (-0.37, 0.37, middle - half, middle + half),
        (-1.0, 1.0, middle - half, middle - half + 0.2 * unit),
        (-1.0, 1.0, middle + half - 0.2 * unit, middle + half),
    ):
        image[round(lines.middle + y0 * unit) : round(lines.middle + y1 * unit) + 1, max(0, round(x0)) : round(x1) + 1] = ink


def _is_bar(rhythm: str) -> bool:
    return "barline" in rhythm or "repeat" in rhythm


def _is_played(rhythm: str) -> bool:
    return rhythm.startswith(("note", "rest", "measureRest"))


def _is_long(rhythm: str) -> bool:
    return rhythm.startswith("rest_") and rhythm.endswith("m")


class _Measure:
    """What was read between two bar lines: the symbols from first to last (without the bar line), and where that is."""

    def __init__(self, symbols: list[EncodedSymbol], first: int, last: int, begin: float | None, end: float | None):
        self.first, self.last = first, last
        played = [s for s in symbols[first:last] if _is_played(s.rhythm)]
        self.long = any(_is_long(s.rhythm) for s in played)
        self.notes = any(s.rhythm.startswith("note") for s in played)
        self.played = bool(played)
        x = [at for s in played if s.rhythm.startswith("note") for at in [_place(s)] if at is not None]
        self.left, self.right = (min(x), max(x)) if x else (-np.inf, np.inf)
        self.end = end
        self.doubtful = all(getattr(s, "melodraft_sure", (1.0,))[0] < DOUBTFUL for s in played)
        self.at = float(np.median(x)) if x else None
        if self.at is None and begin is not None and end is not None:
            self.at = (begin + end) / 2


def _place(symbol: EncodedSymbol) -> float | None:
    return number_recognition._symbol_x(symbol)


def _measures(symbols: list[EncodedSymbol], start: float, unit: float) -> list[_Measure]:
    result, first, begin = [], 0, start
    for i in range(len(symbols) + 1):
        if i < len(symbols) and not _is_bar(symbols[i].rhythm):
            continue
        end = _place(symbols[i]) if i < len(symbols) else None
        # (a double bar line, or the one the staff begins with, may be read as two)
        if i > first or (end is not None and begin is not None and end - begin > 2 * unit):  # noqa: PLR2004
            result.append(_Measure(symbols, first, i, begin, end))
        first, begin = i + 1, end
    return result


def _match(measures: list[_Measure], rests: list[LongRest], unit: float) -> list[int | None]:
    """Which measure of the reading each rest is; None: the reading has none for it."""

    def away(measure: _Measure, rest: LongRest) -> float:
        if measure.at is None:
            return 1.0
        return min(FAR, max(rest.left - measure.at, measure.at - rest.right, 0.0) / unit) / 2

    def out_of_order(measure: _Measure, before: int) -> float:
        """A measure with notes before a rest which is on its left, or after one on its right."""
        if measure.at is None or not measure.notes:
            return 0.0
        cost = 0.0
        if before > 0:
            cost += min(FAR, max(0.0, rests[before - 1].right - measure.at) / unit)
        if before < len(rests):
            cost += min(FAR, max(0.0, measure.at - rests[before].left) / unit)
        return cost

    def in_the_bar(measure: _Measure, rest: LongRest) -> bool:
        """Notes where the thick bar is, and not sure ones: it was read as them. (Where a note is, homr knows only roughly.)"""
        return measure.doubtful and rest.sure >= SURER and rest.left + unit < measure.left and measure.right < rest.right - unit

    best = np.full((len(measures) + 1, len(rests) + 1), np.inf)
    best[0, 0] = 0.0
    came: dict[tuple[int, int], tuple[int, int]] = {}
    for i in range(len(measures) + 1):
        for j in range(len(rests) + 1):
            ways = []
            if i > 0:
                m = measures[i - 1]
                ways.append((best[i - 1, j] + (1.5 if m.long else 0.0) + out_of_order(m, j), (i - 1, j)))
                if j > 0 and (not m.notes or in_the_bar(m, rests[j - 1])):
                    kind = 0.0 if m.long else 0.5 if m.played and not m.notes else 1.0
                    ways.append((best[i - 1, j - 1] + kind + away(m, rests[j - 1]), (i - 1, j - 1)))
            if j > 0:
                ways.append((best[i, j - 1] + LOST, (i, j - 1)))
            if ways:
                cost, came[i, j] = min(ways)
                best[i, j] = min(best[i, j], cost)
    result: list[int | None] = [None] * len(rests)
    i, j = len(measures), len(rests)
    while (i, j) != (0, 0):
        before = came[i, j]
        if before == (i - 1, j - 1):
            result[j - 1] = i - 1
        i, j = before
    return result


def find_long_rests(image: NDArray, staff: Staff) -> list[LongRest]:
    """The thick bars of a staff (of both staffs, for a piano) with the number over each one."""
    gray, staffs = _gray(image), _staffs(staff)
    dark = _dark(gray, staffs[0].unit)
    bars = _thick_bars(dark, staffs[0])
    for lines in staffs[1:]:
        others = _thick_bars(dark, lines) if bars else []
        bars = [r for r in bars if any(abs(o.center - r.center) < 2 * lines.unit for o in others)]  # noqa: PLR2004
    reader = number_recognition._get_reader() if bars else None
    if reader is None:
        return []
    for rest in bars:
        rest.count, rest.sure = _number(reader, gray, dark, staffs, rest)
    # (a bar without a number may be something else)
    return [r for r in bars if r.count or r.strokes]


def long_rest(count: int, grand: bool) -> list[EncodedSymbol]:
    """A rest of that many measures, as the reading has it."""
    if count > 1:
        return [EncodedSymbol(f"rest_{count}m", nonote, nonote, nonote, nonote, "upper")]
    rests = [EncodedSymbol("measureRest", position=position) for position in (("upper", "lower") if grand else ("upper",))]
    return rests if len(rests) == 1 else [rests[0], EncodedSymbol("chord"), rests[1]]


def _split(symbols: list[EncodedSymbol]) -> list[EncodedSymbol]:
    """A rest of many measures read in one measure with music: the bar line between them was lost."""
    result: list[EncodedSymbol] = []
    for i, symbol in enumerate(symbols):
        if _is_long(symbol.rhythm) and result:
            if result[-1].rhythm.startswith("note"):
                result.append(EncodedSymbol("barline"))
        result.append(symbol)
        if _is_long(symbol.rhythm) and i + 1 < len(symbols) and symbols[i + 1].rhythm.startswith("note"):
            result.append(EncodedSymbol("barline"))
    return result


def _signs(inside: list[EncodedSymbol]) -> list[EncodedSymbol]:
    """The clef, key and so on which a measure begins with."""
    end = next((i for i, s in enumerate(inside) if not s.rhythm.startswith(("clef", "key", "time", "volta", "chord"))), len(inside))
    while end and inside[end - 1].rhythm == "chord":
        end -= 1
    return inside[:end]


def count_long_rests(image: NDArray, symbols: list[EncodedSymbol], staff: Staff) -> list[EncodedSymbol]:
    """
    The reading of a staff with each multi-measure rest as many measures long as the number over it says. The thick bar
    says where it is, so a rest which was not read, or a bar line which was not seen beside it, doesn't lose it.
    """
    grand = staff.is_grandstaff
    rests = find_long_rests(image, staff)
    if rests:
        symbols = _put(symbols, rests, _staffs(staff)[0], float(staff.grid[0].x), grand)
    if grand:  # (homr doesn't read the numbers of a piano, and what its transformer says for them is a guess)
        for i in reversed(range(len(symbols))):
            if _is_long(symbols[i].rhythm) and not hasattr(symbols[i], "melodraft_measures"):
                eprint("Multirest without number")
                symbols[i : i + 1] = _unread(long_rest(1, grand), symbols[i])
    return symbols


def _unread(rest: list[EncodedSymbol], old: EncodedSymbol) -> list[EncodedSymbol]:
    """How long it is could not be read: one measure, and the score says so (builder.py)."""
    rest[0].melodraft_unread = True
    rest[0].coordinates = old.coordinates
    return rest


def _put(symbols: list[EncodedSymbol], rests: list[LongRest], lines: StaffLines, start: float, grand: bool) -> list[EncodedSymbol]:
    symbols, unit = _split(symbols), lines.unit
    measures = _measures(symbols, start, unit)
    changes: list[tuple[int, int, list[EncodedSymbol]]] = []
    before = -1  # the measure of the last one
    places = _match(measures, rests, unit)
    for rest, place in zip(rests, places):
        new = long_rest(rest.count or 1, grand)
        for symbol in new:
            if symbol.rhythm != "chord":
                symbol.coordinates = np.array([rest.center, lines.middle])
                symbol.melodraft_measures = rest.count or 1
        if place is None:
            if not rest.strokes or rest.sure < SURER:
                continue
            # after the last measure which is on its left
            before = max([i for i, m in enumerate(measures) if m.at is not None and m.at < rest.center] + [before])
            at = measures[before].last if before >= 0 else 0
            if before >= 0 and at < len(symbols):
                at += 1
            while at < len(symbols) and symbols[at].rhythm.startswith(("clef", "key", "time", "chord")):
                at += 1
            eprint("A rest of", rest.count, "measures which was not read, at", round(rest.center))
            changes.append((at, at, [*new, EncodedSymbol("barline")]))
            continue
        measure = measures[place]
        before = place
        inside = symbols[measure.first : measure.last]
        if rest.count is None:
            if measure.long and not grand:  # (homr's own way of finding the number may have read it)
                continue
            seen = [x for s in inside if _is_played(s.rhythm) for x in [_place(s)] if x is not None]
            there = any(rest.left - unit < x < rest.right + unit for x in seen)
            if not measure.long and not (rest.strokes and there):  # (a beam, not a rest)
                continue
            _unread(new, new[0])
        eprint("Rest of", rest.count, "measures by its bar, at", round(rest.center))
        changes.append((measure.first, measure.last, [*_signs(inside), *new]))
        # a bar line read in the thick bar, with nothing before it
        last = measures[place - 1] if place else None
        if last and not last.played and place - 1 not in places and last.end is not None and rest.left < last.end < rest.right:
            changes.append((last.last, measure.first, []))
        # the old signs of a rest may be read as a thick bar line
        end = symbols[measure.last] if measure.last < len(symbols) else None
        x = None if end is None else _place(end)
        if end is not None and end.rhythm == "bolddoublebarline" and x is not None and x < rest.right - unit:
            end.rhythm = "barline"
    for first, last, new in sorted(changes, key=lambda c: c[:2], reverse=True):
        symbols[first:last] = new
    return symbols
'''

STAFF_PARSING_L44B = [
    ('from homr.measure_reader import Reading, complete_measures  # Melodraft L42\n',
     'from homr.long_rests import count_long_rests, with_thick_bars  # Melodraft L44b\nfrom homr.measure_reader import Reading, complete_measures  # Melodraft L42\n'),
    ('    eprint("Running TrOmr inference on staff image", index)\n',
     '    staff_image = with_thick_bars(staff_image, transformed_staff)  # Melodraft L44b\n    eprint("Running TrOmr inference on staff image", index)\n'),
    ('    result = _add_missed_bar_lines(result, transformed_staff)  # Melodraft L23d3\n',
     '    result = count_long_rests(staff_image, result, transformed_staff)  # Melodraft L44b\n    result = _add_missed_bar_lines(result, transformed_staff)  # Melodraft L23d3\n'),
]

NUMBERS_L44B = [
    ('                eprint("Multirest without number in measure", measure_no)\n                number = 1\n',
     '                eprint("Multirest without number in measure", measure_no)\n                number = 1\n                rest.melodraft_unread = True  # Melodraft L44b\n'),
]

BUILDER_L44B = [
    ('            self.measure.items.append(self.measure_rest(get_staff(rest)))\n', '''            self.measure.items.append(self.measure_rest(get_staff(rest)))
            if getattr(rest, "melodraft_unread", False):  # Melodraft L44b
                self.measure.items[-1].melodraft_unread = True
'''),
]

WRITER_L44B = [
    ('    if getattr(note, "melodraft_sure", None) is not None:  # Melodraft L23o\n', '''    if getattr(note, "melodraft_unread", False):  # Melodraft L44b: how many measures it lasts could not be read
        xml.append(ET.Comment(" rest: unread "))
    if getattr(note, "melodraft_sure", None) is not None:  # Melodraft L23o
'''),
]

# Item L42c (docs/LEVE-REGISTRO.md, L42c): a book of exercises. (1) The number of each exercise was lost. The page over each
# staff, and to its left, is looked through for digits by themselves, which homr's own number reader reads; they are the
# numbers of the exercises if they are as tall as each other, stand where a line or a new exercise begins, and count one by
# one down the page (a fingering, a measure number, a triplet or a rest's number does not). One which can't be read is told by
# the others. The number goes into the score as a text over the first note, and an 8va sign or an ending read in its place is
# none. (2) A time signature printed as a C was written 4/4 in digits (and the one with a stroke 2/2): the C leaves the first
# and the last space of the staff empty.
MARK_L42C = '# Melodraft L42c'

EXERCISES = r'''# Melodraft L42c: a book of exercises (docs/LEVE-REGISTRO.md, L42c)
"""A book of exercises: the number printed at the beginning of each exercise, and the C of a time signature."""

import copy
import math
import re

import cv2
import numpy as np

from homr import number_recognition
from homr.long_rests import _dark, _staffs
from homr.model import Staff
from homr.number_recognition import CROP_ABOVE, CROP_HEIGHT, CROP_PX, CROP_WIDTH
from homr.simple_logging import eprint
from homr.staffs_together import _after_signs, _is_bar, _is_played, _lasts, _lean, _place, _Row
from homr.transformer.vocabulary import EncodedSymbol
from homr.type_definitions import NDArray

UNIT = 16  # pixels in a staff space, in the strip of the page a number is looked for in
ABOVE, BELOW, BEFORE = 9, 6, 13  # staff spaces of it: over the staff's first line, under it, and to the left of the staff
TALL = 1.0, 3.6  # staff spaces: the digits
SAME = 0.24  # how much taller or shorter the numbers of the page may be than each other
NEARLY = 0.12  # and how much more alike they usually are
SURE = 0.6  # how likely the digits have to be, as for homr
BAR = 0.8  # how much of the width of a 7 its bar takes, at the least
ALIKE = "38 68 08 89 17 56 06 35 14 47"
SOME = 0.004  # and at the least, where the number before or after it says which one it is
SURER = 0.9  # and when there are only two numbers on the page
MOST = 0.7  # how many of the numbers have to be alike, and where an exercise begins
AFTER = 2.2  # staff spaces after its first note where the number of a measure may still be
SPECKS = 3  # and how many specks as tall as it there may be on the page for each number, at the most (1 in a real one, 7 in grain)
LEAST = 3.0  # and how far from the bar line that note is, at the least
EMPTY = 0.5  # staff spaces of ink there may be in the first and the last space of the staff at a C (digits have 0.63 or more)
STROKE = 0.6  # and at a C with a stroke through it (digits, 0.8 or more)


class Token:
    """A number of up to three digits, by itself, near a staff: from left to right and from top to bottom, in staff spaces."""

    def __init__(self, box: tuple[float, float, float, float], digits: list[tuple[int, ...]], after: str):
        self.left, self.top, self.right, self.bottom = box
        self.digits, self.after = digits, after
        self.value: int | None = None
        self.sure = 0.0
        self.slots: NDArray | None = None  # how likely each digit is, in each of the three places
        self.sign = False  # it has the dashes of an 8va sign, or the bracket of an ending
        self.system, self.start = 0, -1  # where it is: the measure it begins, or -1

    @property
    def center(self) -> float:
        return (self.left + self.right) / 2

    def chance(self, value: int) -> float:
        """How likely it is that this is the number, by what was read."""
        if self.slots is None:
            return 0.0
        digits = str(value).rjust(len(self.slots))
        return float(np.prod([slot[0 if d == " " else int(d) + 1] for slot, d in zip(self.slots, digits, strict=True)]))

    def reads(self, value: int) -> bool:
        """Whether this is what it reads as, each digit of it."""
        chance = self.chance(value)
        return chance ** (1 / len(str(value))) >= SURE and chance > 0.5 * max(p for _, p in self.values())

    def values(self) -> list[tuple[int, float]]:
        """The numbers it may be, and how likely each one is."""
        if self.slots is None:
            return []
        ways = [("", 1.0)]
        for slot in self.slots:
            ways = [(text + ("" if k == 0 else str(k - 1)), p * float(slot[k])) for text, p in ways for k in range(len(slot)) if (k or not text) and p * slot[k] > SOME]
        return [(int(text), p) for text, p in ways if text and text[0] != "0" and self.fits(int(text))]

    def fits(self, value: int) -> bool:
        """Whether it may be this number, by how many digits there are (two may touch each other)."""
        least = sum(2 if b[2] > 1.05 * b[3] else 1 for b in self.digits)
        most = sum(3 if b[2] > 1.4 * b[3] else 2 if b[2] > 0.8 * b[3] else 1 for b in self.digits)
        return least <= len(str(value)) <= most

    @property
    def height(self) -> float:
        return self.bottom - self.top


class _Start:
    """The beginning of a measure on the page: its bar line, or the staff's, and its first note."""

    def __init__(self, left: float, note: float, index: int, symbol: EncodedSymbol, ends: str, rest: bool):
        self.left, self.note, self.index, self.symbol, self.ends, self.rest = left, note, index, symbol, ends, rest


def _inks(gray: NDArray, x: float, staff: Staff, aside: float) -> tuple[list[float], list[float]]:
    """How wide the ink is in the first or last space of the staff, and in the two in the middle, so many spaces before a place."""
    outer, inner = [], []
    for lines in _staffs(staff):
        unit = lines.unit
        at = x - aside * unit
        dark = _dark(gray, unit)[:, max(0, int(at - unit)) : max(0, int(at + unit))]  # (what stands next to it is not its own)
        wide = []
        for space in range(4):
            top = round(lines.top + (space + 0.25) * unit)
            rows = dark[max(0, top) : max(top + 1, round(lines.top + (space + 0.75) * unit) + 1)]
            wide.append(float((rows.mean(0) > 0.5).sum()) / unit if rows.size else 9.0)
        outer.append(max(wide[0], wide[3]))
        inner.append(max(wide[1], wide[2]))
    return outer, inner


def time_sign(gray: NDArray, x: float, staff: Staff, beats: int | None, beat_type: int | None) -> str:
    """
    "common" for a 4/4 printed as a C and "cut" for a 2/2 printed as a C with a stroke: they leave the first and the last
    space of the staff empty (but for the stroke), where the digits have most of their ink. "" for digits.
    """
    if (beats, beat_type) not in ((4, 4), (2, 2)):
        return ""
    # (homr's place for the sign may be some spaces after it, over nothing)
    for aside in (0.0, 1.0, 1.5, 2.0, 2.5):
        outer, inner = _inks(gray, x, staff, aside)
        if not inner or np.mean(outer) >= EMPTY or np.mean(inner) >= STROKE:
            if aside:  # (and the whole of it, not only its right side)
                outer += _inks(gray, x, staff, aside + 0.5)[0]
                outer = [max(outer)]
            break
    if not outer or np.mean(inner) < STROKE:
        return ""
    if beats == 4:  # noqa: PLR2004
        return "common" if np.mean(outer) < EMPTY else ""
    return "cut" if np.mean(outer) < STROKE else ""


def _strip(gray: NDArray, row: _Row) -> tuple[NDArray, NDArray]:
    """The page over a staff and to its left, straight along the staff and UNIT pixels a space; and where its columns are on the page."""
    grid, unit = row.staff.grid, row.unit
    xs, ys = np.array([p.x for p in grid], float), np.array([p.y[0] for p in grid], float)
    across = np.arange(xs[0] - BEFORE * unit, xs[-1] + 2 * unit, unit / UNIT, dtype=np.float32)
    few = max(2, len(xs) // 4)
    lean = np.polyfit(xs[:few], ys[:few], 1)[0] if len(xs) > 1 else 0.0
    line = np.interp(across, xs, ys) + np.minimum(0, across - xs[0]) * lean
    down = (np.arange((ABOVE + BELOW) * UNIT, dtype=np.float32)[:, None] / UNIT - ABOVE) * unit
    strip = cv2.remap(gray, np.repeat(across[None], len(down), 0), (line[None] + down).astype(np.float32), cv2.INTER_LINEAR,
                      borderMode=cv2.BORDER_REPLICATE)
    return strip, across


def _tokens(strip: NDArray, start: int, room: int) -> list[Token]:
    """The numbers there may be over the staff (which begins at the column start) and to its left, from the row room on."""
    dark = _dark(strip, UNIT)
    dark[:room] = False
    edge = round((ABOVE - 0.12) * UNIT)
    dark[edge:, max(0, start - UNIT // 3) :] = False
    # (a thin stroke may be broken; right over the staff, less is made whole, or the number would be of its first line)
    whole, near = (cv2.morphologyEx(dark.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((n, 1), np.uint8)) for n in (5, 3))
    whole[edge - UNIT // 2 :] = near[edge - UNIT // 2 :]
    count, _, stats, _ = cv2.connectedComponentsWithStats(whole, connectivity=8)
    blobs = [tuple(int(v) for v in s[:5]) for s in stats[1:count] if s[4] > 0.01 * UNIT * UNIT]
    tall = sorted(b for b in blobs if TALL[0] * UNIT <= b[3] <= TALL[1] * UNIT and 0.12 * UNIT <= b[2] <= 2.6 * b[3]
                  and (b[0] + b[2] < start or b[1] + b[3] < edge))  # (what goes on into the staff is of the staff)
    result, used = [], set()
    for first in tall:
        if first in used:
            continue
        group, high = [first], first[3]
        for other in tall:  # the digits after it, as tall as it is and at the same height
            last = group[-1]
            if other[0] > last[0] and other[0] - last[0] - last[2] < 0.45 * high and abs(other[1] + other[3] - first[1] - high) < 0.2 * high and abs(other[3] - high) < 0.16 * high:
                group.append(other)
        left, right = group[0][0], group[-1][0] + group[-1][2]
        top, bottom = min(b[1] for b in group), max(b[1] + b[3] for b in group)
        used.update(group)
        high = bottom - top
        after, alone, sign = "", True, False
        for b in blobs:
            low, end = b[1] + b[3], b[0] + b[2]
            if b in group or (low >= edge and end >= start):  # (or of the staff)
                continue
            if b[0] <= left and end >= right and b[1] < top and low > top and b[2] > 4 * UNIT:
                sign = True  # (the bracket of an ending)
            shared = min(low, bottom) - max(b[1], top)
            to_right, to_left = b[0] - right, left - end
            if shared <= 0 or to_right > 1.6 * high or to_left > 0.6 * high:
                continue
            if -2 < to_right < 0.9 * high and b[3] < 0.3 * high and b[2] > max(1.2 * b[3], 0.3 * UNIT) and b[1] < top + 0.4 * high:
                sign = sign or right > start
            elif -0.3 * high < to_right < 0.5 * high and b[1] > top + 0.6 * high and max(b[2:4]) < 0.42 * high and min(b[2:4]) > 0.07 * high:
                after = "."
            elif -2 < to_right < 0.5 * high and b[3] > 1.1 * high and b[2] < 0.5 * high and b[3] < 1.7 * high:
                after = ")"
            elif to_left > -2 and end < start + 4 * UNIT and b[3] < 0.93 * high:
                pass  # (the number of the line's first measure)
            elif -2 < max(to_right, to_left) < 0.4 * high and shared > 0.4 * min(b[3], high) and b[3] > 0.55 * high:
                alone = False
        if len(group) > 3 or not alone:  # noqa: PLR2004
            continue
        token = Token((left / UNIT, top / UNIT, right / UNIT, bottom / UNIT), group, after)  # type: ignore[arg-type]
        token.sign = sign
        result.append(token)
    return result


def _pictures(strip: NDArray, token: Token) -> list[NDArray]:
    """The digits as the network knows them: right over a staff with a thick bar in it, a little larger and smaller."""
    x0, x1 = round(token.left * UNIT), round(token.right * UNIT)
    y0, y1 = round(token.top * UNIT), round(token.bottom * UNIT)
    patch = strip[max(0, y0 - 1) : y1 + 1, max(0, x0 - 1) : x1 + 1].astype(np.float32)
    paper, ink = float(np.percentile(patch, 92)), float(np.percentile(patch, 4))
    patch = np.clip((patch - ink) / max(1.0, paper - ink), 0, 1) * 255
    result = []
    for tall in (2.0, 1.75):
        size = tall * CROP_PX / len(patch)
        size = min(size, (CROP_WIDTH - 4) / patch.shape[1])
        small = cv2.resize(patch, None, fx=size, fy=size, interpolation=cv2.INTER_AREA if size < 1 else cv2.INTER_LINEAR)
        page = np.full((CROP_HEIGHT, CROP_WIDTH), 255, dtype=np.float32)
        for line in range(5):
            page[(CROP_ABOVE + line) * CROP_PX] = 60
        middle = (CROP_ABOVE + 2) * CROP_PX
        page[middle - 3 : middle + 4, 5:-5] = 0
        for end in (5, CROP_WIDTH - 6):
            page[middle - CROP_PX : middle + CROP_PX + 1, end] = 0
        bottom, left = round((CROP_ABOVE - 0.35) * CROP_PX), (CROP_WIDTH - small.shape[1]) // 2
        if bottom - len(small) < 0:
            continue
        page[bottom - len(small) : bottom, left : left + small.shape[1]] = small
        result.append(page.astype(np.uint8))
    return result


def _ones(token: Token, strip: NDArray) -> None:
    """A 1 of a book's letters is often read as a 7, but only the 7 has a bar all along its top."""
    if token.slots is None or len(token.digits) > len(token.slots):
        return
    for slot, (left, top, wide, high, _) in zip(token.slots[len(token.slots) - len(token.digits) :], token.digits, strict=True):
        part = strip[top : top + high, left : left + wide].astype(np.float32)
        ink = part < (np.percentile(part, 95) + np.percentile(part, 5)) / 2
        if ink[: max(1, round(0.2 * high))].any(0).mean() < BAR:
            slot[2] += slot[8]
            slot[8] = 0


def _read(strip: NDArray, tokens: list[Token], reader: number_recognition.NumberReader) -> None:
    crops = [_pictures(strip, token) for token in tokens]
    if not any(crops):
        return
    batch = np.stack([crop for those in crops for crop in those]).astype(np.float32)[:, None] / 255
    slots, at = number_recognition._softmax(reader.session.run(None, {"crops": batch})[2]), 0
    for token, those in zip(tokens, crops, strict=True):
        if those:
            token.slots = slots[at : at + len(those)].mean(axis=0)
            _ones(token, strip)
            value, sure = number_recognition.decode_digits(token.slots)
            if value and token.fits(value):
                token.value, token.sure = value, sure
        at += len(those)


def _starts(row: _Row) -> list[_Start]:
    """Where the measures of a line begin."""
    result, left, ends, index = [], float(row.staff.grid[0].x), "", 0
    for measure in row.measures:
        played = [i for i in range(measure.first, measure.last + 1) if _is_played(row.symbols[i].rhythm)]
        if played:
            at = _place(row, played[0])
            least = left + LEAST * row.unit if index else max(_after_signs(row), left + 4 * LEAST * row.unit)
            result.append(_Start(left, max(least, left if at is None else at), index, row.symbols[played[0]], ends, measure.rest is not None or _lasts(measure) > 0))
            index += 1
            ends = ""
        if measure.closed:
            at = _place(row, measure.last)
            left = left if at is None else max(at, left)
            ends += " " + row.symbols[measure.last].rhythm
    return result


def _like(token: Token, height: float) -> bool:
    return (1 - SAME) * height <= token.height <= height / (1 - SAME)


def _with(token: Token, value: int) -> Token:
    token = copy.copy(token)
    token.value = value
    return token


def _follow(numbers: list[Token], height: float) -> list[Token]:
    """Which of them count the exercises: the best way through them, where each is one more than the one before (it may be read
    as another number, if this one is likely enough too), and as tall as this."""
    places = sorted({(t.system, t.start) for t in numbers})
    order = {place: i for i, place in enumerate(places)}
    ways: list[tuple[float, Token, int, int]] = []  # how good it is, up to which token, as which number, after which way
    for token in numbers:
        new = []
        for value, sure in token.values():
            least, here = -0.2 * math.log(sure) + 2 * abs(token.height / height - 1), (0.0, -1)
            for j, (worth, other, before, _) in enumerate(ways):
                step = value - before
                if (other.system, other.start) == (token.system, token.start) or not (step in (1, 2, 3) or value == 1):
                    continue
                places_on = order[token.system, token.start] - order[other.system, other.start]
                worth += (1.0 if step == 1 else 0.5 if step == places_on else 0.2 if step in (2, 3) else -1.5) - least
                if worth > here[0]:
                    here = worth, j
            new.append((here[0] if here[1] >= 0 else -least, token, value, here[1]))
        ways += new
    at, chain = max(range(len(ways)), key=lambda i: ways[i][0], default=-1), []
    while at >= 0:
        _, token, value, at = ways[at]
        chain.append(_with(token, value))
    return chain[::-1]


def _begin_exercises(chain: list[Token], starts: dict[tuple[int, int], tuple[int, _Start]], usual: float) -> bool:
    """
    Whether the numbers are of exercises: they are as tall as each other, and stand where one ends, at a double bar or a repeat;
    or, clearer still, each at the beginning of a line, and are not the ones of the measures.
    """
    alike = [abs(t.height - usual) < 1.3 * NEARLY * usual for t in chain]
    if sum(alike) < MOST * len(chain):
        return False
    places = [starts[t.system, t.start] for t in chain]
    begun = [bool(re.search("repeat|double", start.ends)) for number, start in places if number]
    chances = [t.chance(t.value or 0) for t in chain]
    if sum(begun) > MOST * len(begun):
        return len(chain) == 2 or (sum(chances) > 1.8 and sum(chances) > 0.25 * len(chances))  # noqa: PLR2004
    apart = [(t.value or 0) - number for t, (number, _) in zip(chain, places, strict=True)]
    if max(apart.count(a) for a in apart) >= len(apart) / 2:  # (a bar line may have been lost or made up)
        return False
    clear = sum(good and t.reads(t.value or 0) for t, good in zip(chain, alike, strict=True))
    return clear > MOST * len(chain) and sum(start.index == 0 for _, start in places) > MOST * len(chain)


def _alike(read: int, value: int) -> bool:
    """Whether a number may have been read as another one: with one digit for another of nearly the same shape."""
    pairs = [{a, b} for a, b in zip(str(read), str(value), strict=False) if a != b]
    return len(str(read)) == len(str(value)) and len(pairs) == 1 and pairs[0] in [set(pair) for pair in ALIKE.split()]


def _fill(chain: list[Token], every: list[Token]) -> list[Token]:
    """The numbers in between which could not be read, or were read as another one, by the ones before and after them."""
    at = {(token.system, token.start): i for i, token in enumerate(every)}
    first, last = (at[token.system, token.start] for token in (chain[0], chain[-1]))
    result = list(chain)
    for before, after in zip(chain, chain[1:]):
        between, value = every[at[before.system, before.start] + 1 : at[after.system, after.start]], before.value or 0
        if (after.value or 0) - value == len(between) + 1:
            result += [_with(token, value + i) for i, token in enumerate(between, 1) if token.fits(value + i)]
    # (and before the first and after the last one, what is no other number)
    for ends, step in ((every[:first][::-1], -1), (every[last + 1 :], 1)):
        value = (chain[0] if step < 0 else chain[-1]).value or 0
        for i, token in enumerate(ends):
            value += step
            if value < 1 or not token.fits(value) or not (_alike(token.value or 0, value) or (i == 0 and token.sure < SURE)):
                break
            result.append(_with(token, value))
    return result


def _numbers(tokens: list[Token], starts: dict[tuple[int, int], tuple[int, _Start]]) -> list[Token]:
    """The numbers of the exercises, among all there are on the page: they are as tall as each other, and count from one to the next."""
    best: list[Token] = []
    tokens = [t for t in tokens if not t.sign]
    for height in {round(t.height, 1) for t in tokens}:
        same = sorted((t for t in tokens if _like(t, height)), key=lambda t: (t.system, t.start, t.left))
        chain = _follow([t for t in same if t.start >= 0], height)
        order = {place: i for i, place in enumerate(sorted({(t.system, t.start) for t in same if t.start >= 0}))}
        steps = [(b.value or 0) - (a.value or 0) in (1, order[b.system, b.start] - order[a.system, a.start]) for a, b in zip(chain, chain[1:])]
        if len(chain) < 2 or sum(steps) < 0.6 * len(steps):  # noqa: PLR2004
            continue
        if len(chain) == 2 and min(t.chance(t.value or 0) for t in chain) < SURER:  # noqa: PLR2004
            continue
        # (the ones in the same places as other numbers of the page, as its measures', are a little taller or shorter)
        usual = float(np.median([t.height for t in chain]))
        if not _begin_exercises(chain, starts, usual):
            continue
        there = {(t.system, t.start): t for t in same if t.start >= 0 and _like(t, usual)}
        there.update({(t.system, t.start): t for t in chain})
        chain = sorted(_fill(chain, [there[k] for k in sorted(there)]), key=lambda t: (t.system, t.start))
        of = {(t.system, t.start) for t in chain}
        others = [t for t in same if t.value is not None and t.sure >= SURE and abs(t.height - usual) < NEARLY * usual]
        if sum(t.start < 0 or (t.system, t.start) not in of for t in others) > 0.4 * len(chain):
            continue
        # (nor is a grainy page read: among so many specks, some count too)
        specks = sum(t.value is None and _like(t, usual) and (t.system, t.start) not in of for t in tokens)
        if specks > SPECKS * len(chain):
            continue
        if len(chain) > len(best):
            best = chain
    return best


class Number:
    """An exercise's number, as it is printed, and the measure it is over."""

    def __init__(self, text: str, row: _Row, index: int, x: float, near_octave: bool):
        self.text, self.row, self.index, self.x, self.near_octave = text, row, index, x, near_octave


def _other_digits(row: _Row, tokens: list[Token]) -> list[EncodedSymbol]:
    """The 8va signs which are another number: a real one always reads as an 8."""
    result = []
    for i, symbol in enumerate(row.symbols):
        at = _place(row, i) if symbol.rhythm == "octaveShift_8va" else None
        if at is not None:
            near = [t for t in tokens if abs(t.x - at) < row.unit and t.value]  # type: ignore[attr-defined]
            if any(t.sure > SURER for t in near) and not any("8" in str(t.value) for t in near):
                result.append(symbol)
    return result


def find_numbers(systems: list[list[tuple[Staff, list[EncodedSymbol]]]], image: NDArray) -> tuple[list[Number], list[EncodedSymbol]]:
    """The numbers of the exercises of a page, printed over the first note of each one, over the clef or before the staff; and
    the 8va signs of the reading which are another number (that of a second ending, say)."""
    reader = number_recognition._get_reader()
    if reader is None:
        return [], []
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image  # noqa: PLR2004
    tokens: list[Token] = []
    starts: dict[tuple[int, int], tuple[int, _Start]] = {}
    rows, count, ends, above = [], 0, "", None
    for number, system in enumerate(systems):
        if not system:
            rows.append(None)
            continue
        row = _Row(*system[0], _lean([staff for staff, _ in system]))
        rows.append(row)
        here = _starts(row)
        if here and not here[0].ends:
            here[0].ends = ends
        for start in here:
            starts[number, start.index] = count + start.index, start
        count += len(here)
        ends = "".join(" " + s.rhythm for s in row.symbols[-3:] if _is_bar(s.rhythm))
        strip, across = _strip(gray, row)
        room = 0
        if above is not None:  # (nothing of the system above)
            top = float(np.mean([p.y[0] for p in row.staff.grid]))
            room = max(0, round((ABOVE - (top - above) / row.unit + 0.6) * UNIT))
        above = float(np.mean([p.y[-1] for p in system[-1][0].grid]))
        found = _tokens(strip, int(np.searchsorted(across, float(row.staff.grid[0].x))), room)
        _read(strip, found, reader)
        for token in found:
            token.system = number
            x = float(across[min(len(across) - 1, round(token.center * UNIT))])
            for start in here:
                first = start.left - (BEFORE + 2 if start.index == 0 else 2) * row.unit
                if first <= x and x - (token.right - token.left) * row.unit / 2 <= start.note + AFTER * row.unit and not (start.rest and abs(x - start.note) < AFTER * row.unit):
                    token.start = start.index
            token.x = x  # type: ignore[attr-defined]
        tokens += found
    chain = _numbers(tokens, starts)
    if chain:
        eprint("The numbers of the exercises:", [t.value for t in chain])
    after = [t.after for t in chain]
    # (all of them have the dot, or none; and it is easily lost, but nothing else looks like one)
    mark = next((sign for sign in ".)" if 3 * after.count(sign) > len(after)), "")
    signs = {(t.system, t.start) for t in tokens if t.sign}
    numbers = [Number(f"{t.value}{mark}", rows[t.system], t.start, t.x, (t.system, t.start) in signs) for t in chain]  # type: ignore[attr-defined, arg-type]
    return numbers, [s for i, row in enumerate(rows) if row for s in _other_digits(row, [t for t in tokens if t.system == i])]


def signs_of_numbers(numbers: list[Number]) -> list[EncodedSymbol]:
    """What the reading has for a number: an 8va sign or an ending which begins right where it is."""
    result = []
    for number in numbers:
        for i, symbol in enumerate(number.row.symbols):
            rhythm = symbol.rhythm
            if rhythm == "voltaStart" or (rhythm == "octaveShift_8va" and not number.near_octave):
                at = _place(number.row, i)
                if at is not None and abs(at - number.x) < 2.5 * number.row.unit:
                    result.append(symbol)
    return result


def put_numbers(numbers: list[Number]) -> bool:
    """Each number goes to the first note of its measure, for the score to have it there."""
    for number in numbers:
        row = _Row(number.row.staff, number.row.symbols, number.row.lean)
        for start in _starts(row):
            if start.index == number.index:
                start.symbol.melodraft_number = number.text  # type: ignore[attr-defined]
    return bool(numbers)
'''

STAFF_PARSING_L42C = [
    ('from homr.long_rests import count_long_rests, with_thick_bars  # Melodraft L44b\n',
     'from homr.exercises import find_numbers, put_numbers, signs_of_numbers  # Melodraft L42c\nfrom homr.long_rests import count_long_rests, with_thick_bars  # Melodraft L44b\n'),
    ('''    fill_blank_measures(  # Melodraft L44
        [
            [(row.staffs[k], results[(i, v)]) for k, v in enumerate(parts[i]) if (i, v) in results]
            for i, row in enumerate(staffs)
        ],
        image,
    )
''', '''    systems = [  # Melodraft L42c
        [(row.staffs[k], results[(i, v)]) for k, v in enumerate(parts[i]) if (i, v) in results]
        for i, row in enumerate(staffs)
    ]
    fill_blank_measures(systems, image)  # Melodraft L44
    try:
        exercises, others = find_numbers(systems, image)  # Melodraft L42c
    except Exception as e:  # noqa: BLE001 (a score without the numbers, not no score)
        eprint("The numbers of the exercises could not be read:", repr(e))
        exercises, others = [], []
'''),
    ('''    dropped = drop_numbers(list(read_so.values()))
    if complete_measures(voices, inherited_times) or dropped:
''', '''    dropped = drop_numbers(list(read_so.values()), [*signs_of_numbers(exercises), *others])
    completed = complete_measures(voices, inherited_times)
    if put_numbers(exercises) or completed or dropped:  # Melodraft L42c: the numbers last, on the symbols which are left
'''),
]

NUMBERS_L42C = [
    ('    time_signatures = [\n        (symbol, x)\n', '    from homr.exercises import time_sign  # noqa: PLC0415 (Melodraft L42c)\n\n    time_signatures = [\n        (symbol, x)\n'),
    ('    for (symbol, _), reading in zip(time_signatures, readings, strict=True):\n',
     '    for (symbol, at), reading in zip(time_signatures, readings, strict=True):\n'),
    ('            symbol.rhythm = f"timeSignature{reading.numerator}/{reading.denominator}"\n',
     '            symbol.rhythm = f"timeSignature{reading.numerator}/{reading.denominator}"\n'
     '            symbol.melodraft_sign = time_sign(gray, at, staff, reading.numerator, reading.denominator)  # Melodraft L42c\n'),
]

MODEL_L42C = [
    ('''class Time:
    beats: str
    beat_type: str
    time: int = 0
''', '''class Time:
    beats: str
    beat_type: str
    time: int = 0
    symbol: str = ""  # Melodraft L42c: "common" or "cut", when it is printed as a C


@dataclass
class Words:  # Melodraft L42c: the number of an exercise
    text: str
    time: int = 0
'''),
]

BUILDER_L42C = [
    ('            self.handlers[kind_of(group)](group, index)\n', '''            for symbol in group.symbols:  # Melodraft L42c
                if hasattr(symbol, "melodraft_number"):
                    self.measure.items.append(m.Words(symbol.melodraft_number, self.time))
            self.handlers[kind_of(group)](group, index)
'''),
    ('        self.measure.items.append(m.Time(str(self.beats), str(denominator), self.time))\n', '''        sign = getattr(group.symbols[0], "melodraft_sign", "")  # Melodraft L42c
        self.measure.items.append(m.Time(str(self.beats), str(denominator), self.time, sign))
'''),
]

WRITER_L42C = [
    ('        elif isinstance(item, m.Metronome):\n            _metronome(self.xml, item)\n',
     '        elif isinstance(item, m.Metronome):\n            _metronome(self.xml, item)\n'
     '        elif isinstance(item, m.Words):  # Melodraft L42c\n            _words(self.xml, item)\n'),
    ('        elif isinstance(item, m.Attribute | m.Metronome):\n',
     '        elif isinstance(item, m.Attribute | m.Metronome | m.Words):  # Melodraft L42c\n'),
    ('        time_xml = _sub(xml, "time")\n', '        time_xml = _sub(xml, "time", **({"symbol": time.symbol} if time.symbol else {}))  # Melodraft L42c\n'),
    ('def _barline(parent: ET.Element, barline: m.Barline) -> None:\n', '''def _words(parent: ET.Element, words: m.Words) -> None:  # Melodraft L42c
    direction = _sub(parent, "direction", placement="above")
    text = {"font-size": "14", "font-weight": "bold"}
    _sub(_sub(direction, "direction-type"), "words", words.text, **text)


def _barline(parent: ET.Element, barline: m.Barline) -> None:
'''),
]

MUSIC_XML_L42C = [
    ('    shorten_measure_rests_in_pickup(parts)\n', '    shorten_measure_rests_in_pickup(parts)\n    agree_on_signs(parts)  # Melodraft L42c\n'),
    ('def last_time_signatures(root: ET.Element)', '''def agree_on_signs(parts: list[m.Part]) -> None:  # Melodraft L42c
    """A time signature is printed the same way in all the parts: the way most of them were read."""
    for measures in zip(*(part.measures for part in parts), strict=False):
        times = [item for measure in measures for item in measure.items if isinstance(item, m.Time)]
        signs = [time.symbol for time in times]
        if len(set(signs)) > 1 and len({(time.beats, time.beat_type) for time in times}) == 1:
            sign = max(sorted(set(signs), reverse=True), key=signs.count)
            for time in times:
                time.symbol = sign


def last_time_signatures(root: ET.Element)'''),
]

# (a page printed with a C where the one before had digits: the signature stays)
RELIEUR_L42C = [
    ('                                    if in_force.get("Time") == time_attributes(xtime):\n',
     '                                    was = in_force.get("Time")  # Melodraft L42c\n'
     '                                    now = time_attributes(xtime)\n'
     '                                    if was == now or (was is not None and "Sign" not in now and {**was, "Sign": ""} == {**now, "Sign": ""}):\n'),
    ('    for a in get_children_of_type(time, "interchangeable"):\n',
     '    if time.get("symbol"):  # Melodraft L42c\n        attributes["Sign"] = time.get("symbol")\n    for a in get_children_of_type(time, "interchangeable"):\n'),
]

# Item L35b (docs/LEVE-REGISTRO.md, L35b): the words over and under the staffs ("rit.", "pizz.", "dolce") and the
# fingerings were lost. (1) printed_texts.py: every line of text of the page is read by RapidOCR, which reads the title too;
# only a line whose words are all words of music, read with no doubt, near one staff and not in a row of words that are sung, is
# a text of the staff; it goes to the note it is over or under. (2) fingerings.py: the digits from 0 to 5 beside, over and under
# the heads of the notes are read by a small network of ours (tools/leve/conversao/dedos_treino.py; trained on digits drawn with
# fonts and on what is near the notes of pages without fingerings, none of them sent by a person); they are fingerings if
# there are enough of them on the page, as tall as each other, and not all the same; the 3 of a triplet, the number of a measure
# and a piece of a stem are not. What is in doubt is left out. The notes are not changed by any of this.
MARK_L35B = '# Melodraft L35b'

PRINTED_TEXTS = r'''# Melodraft L35b: the texts of the staffs (docs/LEVE-REGISTRO.md, L35b)
"""The words printed over and under the staffs, as "rit.", "pizz." or "dolce": each goes to the note it is over or under."""

import copy
import re
import unicodedata
from concurrent.futures import Future

import cv2
import numpy as np
from rapidocr import RapidOCR

from homr import title_detection
from homr.long_rests import _dark
from homr.model import Staff
from homr.simple_logging import eprint
from homr.staffs_together import _is_played, _lean, _place, _Row
from homr.title_detection import TextBox, _merge_texts
from homr.transformer.vocabulary import EncodedSymbol
from homr.type_definitions import NDArray

SURE = 0.9  # how sure RapidOCR has to be of a line
FAR = 11.0  # staff spaces a text may be from its staff
TALL = 0.9, 4.2  # and how tall its line is
SMALLER = 0.8  # the page on which the lines of text are looked for, of the page
# What may stand by itself, without accents ("piu" is written "più" below). A line with any other word is left out.
WORDS = set(
    """accel lib accelerando affrettando agitato allargando allarg amabile amoroso animando animato animez appassionato appass
    appoggiato arco archi arpeggio arpeggiato arpegg armonico armonici attacca ausdrucksvoll barre bewegt bisbigliando bouche
    bravura breit breiter brillante brio brise calando calma calmato calme calmo cantabile cantando cant capo capriccioso
    cedere cedez cesura chiuso clair coda comodo coperto cresc crescendo cuivre dampfer dampfung deciso decresc decrescendo
    delicato delicatamente delicatissimo delicatement dim diminuendo diminuer distinto div divisi dolce dolcissimo dolciss dolente doloroso
    douce doucement doux doppio drammatico dringend durchaus eco echo eilen einfach elargissez energico energique enchainez espress
    espressivo espressione estinto etwas expressif expressive expressivo express falsetto fermata feroce fine flatterzunge flautando flautato
    fluido flutter frei frisch frullato fuoco gebunden gedampft gestopft gettato giocoso giusto gliss glissando grave gracioso grandioso grazia grazioso
    gradually growl gut hammer harm harmonic harmonics harmon hervortretend immer incalzando innig intimo jete joyeux kraftig laissez langsam
    langsamer largamente larghetto largo lebendig lebhaft legato legatissimo leger legerement leggero leggiero legg leise lent lento licenza liberamente
    libero libre lointain lontano lugubre luminoso lunga lungo lusingando maestoso maggiore marc marcatissimo marcato marcia markiert marque martellato martele marziale
    mesto metalico metallico mezza minore misterioso moderato mosso morendo mormorando murmure mutes muted mute muta nachlassend natural naturale nat niente nobile open
    opt ord ordinario ossia ottava parlando parlato passionato passione pastoso pausa perdendo perdendosi perd pesante piacere piacevole pizz pizzicato
    play plunger ponticello pont portamento portato precipitando precipitato prestissimo presto pressez quieto rall rallentando rallent rallentir
    ralentir rapido rapide rasch rasg rasgueado rasgueo recit recitativo retenez retenu rinf rinforzando risoluto rit ritard ritardando ritardato riten ritenuto roll
    rubato ruhig ruhiger ruvido scherzando scherzoso schnell schneller schwer schwungvoll schwach scorrevole secco segno segue semplice semplicemente sempre senza
    sereno serrez sfumato silenzio simile sim simply singend slargando slower smorz smorzando soave soft softly soli solo sonore sonoro soprasord sordini
    sordino sordina sord sostenuto sost sostenendo sotto sourdine sourdines spiccato spicc spirito spiritoso staccato staccatissimo stacc steady stopped straight
    stretto string stringendo strepitoso stringere strofico subito swing swung tacet tapping tasto tempo teneramente tenero ten tenuto
    tenute tornando tranquillamente tranquillo tranq tratt trattenuto tratenuto trem tremolo tristamente triste trillo tutte tutti unis unisono unison vamp veloce
    velato verklingend vibrato vib vif vigoroso vite vivace vivacissimo vivo voce voila volante volti warmly wuchtig zart zogernd zurtuckhalten zuruckhaltend zurnend
    faster freely broadly gently lightly slowly quickly lively expressively sweetly smoothly boldly brightly tenderly singing marching
    relaxed detached accented sustained hushed distant flowing majestic mysterious mysteriously playful playfully detache staccate louré loure
    allegro allegretto allegrissimo adagio adagietto andante andantino vivamente
    crescente diminuindo apressando apressado cedendo cantado cantando devagar depressa expressivo suave suavemente lentamente ligado destacado
    abafado abafada alegre dolcemente gracioso livremente rapidamente ritmico ritmado ritmicamente saudoso solene choroso chorosa tranquilamente anima espressione sentimento tenerezza
    rallentato animando affretando stentando stentato stent sciolto saltando saltato sautille sulla sultasto sulponticello punta talon talone tallone
    legno mano destra sinistra damped damp choke staccati ondeggiando religioso ringing laisser vibrer""".split()
)
# What may be next to those
BESIDE = set(
    """ad a al alla allo all agli ai and an as assai au avec ben bene c ce chi colla col coll come con d da dal de degli del della delle di
    du e ed en et gli g i ii iii iv v vi il im in ins at l la le les lo ma mais meno mehr mit moderate moins molto m d s mg md moto mp mf more much ne nel nella nicht non
    note o ohne on one op or ou past peu per pesante piu plus pochissimo poco pp prima primo primero punto qualche quasi que
    sans se sehr sfz si so sopra sord sub sul sur te the to troppo tres tout tous toujours tosto tanto tr un una und une uno very viel volta
    volte wie with without wenig x zu bit little time times only both each first second third 1st 2nd 3rd 4th way gradually then until end fill fills
    cue cues cup bucket hat stick sticks brush brushes brushed hand hands left right l r h side rim shot near bridge bow tip frog dal
    anima animo dolore gusto energia forza tenerezza semplicita espressione sentimento calore delicatezza eleganza sentito
    ausdruck empfindung ganz halb viel leicht bogen steg griffbrett holz am tempi istesso stesso l'istesso
    let ring notes repeat optional feel slight laid back half double doppelt voix voce poi piano forte pianissimo fortissimo mezzo
    ped pedal pedale sentido muito pouco mais menos com sem alma calor ao fim e movimento anterior volta voltar surdina arcos arco corda cordas corde string strings
    d'arco dell'arco dell nell sull c. g. b f fis cis es as des ges h position pos bass treble""".split()
)
# ("f" and the others are the dynamics, which homr reads by itself)
LOUD = {"p", "pp", "ppp", "f", "ff", "fff", "mf", "mp", "sf", "sfz", "fp", "fz", "sfp", "rfz", "sffz"}
SHORT = set(  # what is written with a period
    """accel lib allarg appass arpegg cant cresc decresc dim div dolciss espress express harm legg marc nat opt ord ped perd pizz rall rallent
    rasg recit rinf rit ritard riten sim smorz sord sost spicc stacc stent string ten tranq tratt trem unis vib""".split()
)
ACCENTS = {  # how those read without an accent, or with another one, are written
    "piu": "più", "bouche": "bouché", "cuivre": "cuivré", "detache": "détaché", "metalico": "metálico", "tres": "très",
    "legerement": "légèrement", "gedampft": "gedämpft", "dampfer": "Dämpfer", "kraftig": "kräftig", "zogernd": "zögernd",
    "zuruckhaltend": "zurückhaltend", "energique": "énergique", "cedez": "cédez", "elargissez": "élargissez", "louré": "louré", "jete": "jeté",
    "martele": "martelé", "leger": "léger", "marque": "marqué", "sautille": "sautillé", "ritmico": "rítmico", "enchainez": "enchaînez",
}
MISREAD = {"crese": "cresc", "creso": "cresc", "gresc": "cresc", "ril": "rit", "rall1": "rall"}
# Whole lines of digits and letters which are texts too
WHOLE = [
    r"d\.? ?[cs]\.?( ?al (fine|coda|segno))?( e poi( la)? coda)?", r"(to|al|alla) coda", r"tempo ?(i|l|1|1o|1\u00ba|10|1\u00b0|ii)\.?", r"[ao] ?[23]",
    r"(1st|2nd|3rd|1a|2a|1\u00aa|2\u00aa)\.? (time|volta|vez)( only)?", r"capo ?[1-9]", r"(tacet|play|solo) (1st|2nd) (time|x)( only)?", r"(1st|2nd) x( only)?",
    r"(con|senza|sempre|col|with|no|without|sans|avec|ohne|mit) (ped|pedal|pedale)\.?", r"sul [gdaec]", r"div\.? a [2-4]",
]


def _plain(text: str) -> str:
    text = text.replace("\u2019", "'").replace("\u00df", "ss").lower()
    return "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c))


def _letters(word: str) -> str:
    """A word with the letters which are read as digits ("so1o", "F1.")."""
    return word if word.isdigit() else word.replace("1", "l").replace("0", "o")


def _word(text: str) -> list[str] | None:
    """One word as it is to be written, if it is of the music; several, when their spaces were lost ("conmoto"); or None."""
    start, core, end = re.fullmatch(r"(\W*)(.*?)(\W*)", text, re.DOTALL).groups()  # type: ignore[union-attr]
    if not core:
        return []
    core = _letters(core)
    plain = _plain(core)
    known = WORDS | BESIDE
    if plain in MISREAD:
        core = plain = MISREAD[plain]
        end = "." + end
    if plain in known:
        words = [core]
    elif len(plain) >= 7 and len(near := [w for w in WORDS if len(w) == len(plain) and sum(a != b for a, b in zip(w, plain, strict=True)) == 1]) == 1:  # noqa: PLR2004
        words = [near[0].capitalize() if core[0].isupper() else near[0]]  # (one letter of a long word read as another)
    else:
        inside = [w for w in known if len(w) > 2 or w in ("a", "e", "un", "al", "la")]
        ways: list[list[int] | None] = [[]] + [None] * len(plain)  # the best way to cut it: the fewest words
        for at in range(1, len(plain) + 1):
            for word in inside:
                before = ways[at - len(word)] if len(word) <= at else None
                if before is not None and plain.endswith(word, 0, at) and (ways[at] is None or len(before) + 1 < len(ways[at] or [])):
                    ways[at] = [*before, at]
        cuts = ways[-1]
        if cuts is None or len(plain) != len(core) or len(cuts) > 3 or not any(plain[a:b] in WORDS and b - a > 3 for a, b in zip([0, *cuts], cuts)):  # noqa: PLR2004
            return None
        words = [core[a:b] for a, b in zip([0, *cuts], cuts)]
    written = []
    for word in words:
        plain, accented = _plain(word), ACCENTS.get(_plain(word), "")
        right = accented or plain
        if word.lower() not in (plain, right.lower()):  # (an accent where there is none, or another one)
            word = right.capitalize() if word[0].isupper() else right
        written.append(word)
    last = _plain(written[-1])
    period = "." if end.startswith((".", ",")) and (last in SHORT or len(last) == 1 or last in ("op", "mg", "md", "ms")) else ""
    written[-1] += period + "".join(c for c in end if c in ")]\"\u201d")
    written[0] = "".join(c for c in start if c in "([\"\u201c") + written[0]
    return written


def direction(text: str) -> tuple[str, float]:
    """A line of the page as a text of the staff, and how much of its beginning is left out (of 1); "" when it is none."""
    text = re.sub(r"[\s\-_\u2010-\u2015\u2022\u00b7\u2026~]+$|\s*\.(\s*\.)+$", "", re.sub(r"(?<=\d)[\u0105\u0103]", "a", text.strip()))
    text = re.sub(r"(?<=[^\W\d]{2}\.)(?=[^\W\d])", " ", text)  # ("dim.e rit.")
    whole = _plain(text)
    if any(re.fullmatch(one, whole) for one in WHOLE):
        return re.sub(r"(?i)^(tempo) ?(1o|10|1\u00b0|1|l|i)\.?$", "\\1 I", text), 0.0
    cut = re.split(r"[=\uff1d]|\s[(\[]?[\u2669\u266a\u266b]", text)  # (a metronome mark after the words)
    if len(cut) > 1:
        text = re.sub(r"\s*[(\[]?\s*\S{0,2}\s*$", "", cut[0])
    # (the number of a measure, or a finger, next to it)
    number = re.match(r"\d+(\s+(?=[^\W\d])|(?=[^\W\d]{2}))(?!(st|nd|rd|th|volt[ae]|times?|x)\b)", text)
    left = number.end() if number else 0
    text_only = re.sub(r"\s*\d+$", "", text[left:])
    words, result = re.findall(r"\S+", text_only), []
    while words and _plain(words[0]).strip(".,;:<>") in LOUD:
        left += len(words.pop(0)) + 1
    for word in words:
        written = _word(word)
        if written is None:
            return "", 0.0
        result += written
    # (how loud, after the words; and a letter by itself, which is a flat or a speck)
    while len(result) > 1 and (_plain(result[-1]).strip(".,;:<>") in LOUD or re.fullmatch(r"[b-hj-z]", _plain(result[-1]).strip("."))):
        result.pop()
    plain = [_plain(re.sub(r"\W+", "", word)) for word in result]
    if plain[:1] == ["to"] and plain[1:2] != ["coda"]:  # ("Tempo" shortened to a T with an o above it)
        return "", 0.0
    if plain == ["pont", "a"]:
        result = ["".join(result)]
    if plain[-2:] == ["sul", "pont"]:
        result[-1] = "pont."
    half = len(plain) // 2
    if half > 1 and plain[:half] == plain[half:]:  # (the same text twice, one after the other)
        result = result[:half]
    if not any(word in WORDS for word in plain) or sum(len(word) for word in plain) < 3 or not "".join(plain).isalnum():  # noqa: PLR2004
        return "", 0.0
    if any(re.search(r"\d", word) and not re.fullmatch(r"(1st|2nd|3rd|4th|[1-4])", word) for word in plain):
        return "", 0.0
    return " ".join(result), min(0.8, left / max(1, len(text)))


def read_page(image: NDArray, reader: RapidOCR, staffs: list[Staff]) -> list[TextBox]:
    """The lines of text near the staffs. They are looked for on the page made smaller, and read as they are: most of what
    is found on a page of music is no text, and reading it would take longer than all the rest."""
    small = cv2.resize(image, None, fx=SMALLER, fy=SMALLER, interpolation=cv2.INTER_AREA)
    try:
        found = reader(small, use_cls=False, use_rec=False).boxes
    finally:
        reader.update_params(use_det=True, use_cls=True, use_rec=True)
    lines = []
    for corners in [] if found is None else np.asarray(found, dtype=np.float32) / SMALLER:
        one = TextBox("", corners)
        one.tall = float(np.hypot(*(corners[3] - corners[0])))  # type: ignore[attr-defined]  (the line may climb or fall)
        if one.width >= 0.95 * one.tall and _near_a_staff(one, staffs):  # type: ignore[attr-defined]  # noqa: PLR2004
            lines.append((one, corners))
    if not lines:
        return []
    read = reader.recognize_txt(reader.crop_text_regions(image, np.stack([corners for _, corners in lines])))
    for (one, _), text, sure in zip(lines, read.txts or (), read.scores or (), strict=False):
        one.text, one.sure = text, float(sure)  # type: ignore[attr-defined]
    return [one for one, _ in lines if one.text.strip()]


def _near_a_staff(box: TextBox, staffs: list[Staff]) -> bool:
    """Whether it is close enough to a staff to be of it, and not on its lines."""
    x, y, near = float(box.center), float(box.top + box.bottom) / 2, False
    for staff in staffs:
        point, unit = min(staff.grid, key=lambda p: abs(p.x - x)), float(staff.average_unit_size)
        for first in range(0, len(point.y) - 4, 5):
            top, bottom = float(point.y[first]), float(point.y[first + 4])
            if top - 0.2 * unit < y < bottom + 0.2 * unit:
                return False
            near = near or top - (FAR + 2) * unit < y < bottom + (FAR + 2) * unit
    return near


def read_in_background(image: NDArray, staffs: list[Staff]) -> Future:
    """The lines of text of the page, read while the notes are (in the thread that reads the title, one after the other)."""

    def read() -> list[TextBox]:
        if title_detection._reader is None:
            title_detection.download_ocr_weights()
        return read_page(cv2.cvtColor(image, cv2.COLOR_GRAY2BGR) if image.ndim == 2 else image, title_detection._reader, staffs)  # noqa: PLR2004

    return title_detection._executor.submit(read)


class Lane:
    """One staff of five lines (each hand of a piano), and where its notes and rests are."""

    def __init__(self, system: int, row: _Row, hand: int):
        self.system, self.row, self.hand, self.unit = system, row, hand, row.unit
        grid = [p for p in row.staff.grid if len(p.y) == (10 if row.staff.is_grandstaff else 5)]
        first = 5 * (hand - 1)
        self.x = np.array([p.x for p in grid], float)
        self.tops = np.array([p.y[first] for p in grid], float)
        self.bottoms = np.array([p.y[first + 4] for p in grid], float)
        self.played = []  # (where, which symbol), in the order they are played
        for i, symbol in enumerate(row.symbols):
            at = _place(row, i) if _is_played(symbol.rhythm) else None
            if at is not None and (not row.staff.is_grandstaff or ("lower" in symbol.position) == (hand == 2)):  # noqa: PLR2004
                self.played.append((at, i))

    def top(self, x: float) -> float:
        return float(np.interp(x, self.x, self.tops))

    def bottom(self, x: float) -> float:
        return float(np.interp(x, self.x, self.bottoms))


def lanes_of(systems: list[list[tuple[Staff, list[EncodedSymbol]]]]) -> list[Lane]:
    lanes = []
    for number, system in enumerate(systems):
        lean = _lean([staff for staff, _ in system]) if system else 0.0
        for staff, symbols in system:
            row = _Row(staff, symbols, lean)
            lanes += [Lane(number, row, hand) for hand in ((1, 2) if staff.is_grandstaff else (1,))]
    return lanes


def _slant(gray: NDArray, box: TextBox) -> float:
    """How far the letters lean to the right, for each step up: 0 for upright ones."""
    part = gray[max(0, int(box.top)) : int(box.bottom) + 1, max(0, int(box.left)) : int(box.right) + 1]
    if min(part.shape) < 6:  # noqa: PLR2004
        return 0.0
    ink = (part < (np.percentile(part, 97) + np.percentile(part, 3)) / 2).astype(np.float32)
    best, result = 0.0, 0.0
    for lean in np.arange(-0.1, 0.45, 0.05):
        turned = cv2.warpAffine(ink, np.float32([[1, lean, -lean * len(ink) / 2], [0, 1, 0]]), ink.shape[::-1])
        sharp = float((turned.sum(0) ** 2).sum())
        if sharp > best:
            best, result = sharp, float(lean)
    return result


class PageText:
    """A text and the symbol it goes with."""

    def __init__(self, text: str, above: bool, lane: Lane, index: int, italic: bool):
        self.text, self.above, self.lane, self.index, self.italic = text, above, lane, index, italic
        self.symbol = lane.row.symbols[index]


def _its_staff(box: TextBox, lanes: list[Lane]) -> tuple[Lane, bool] | None:
    """The staff a text is over (True) or under."""
    x, y = float(box.center), float(box.top + box.bottom) / 2
    here = [lane for lane in lanes if lane.x[0] - 2 * lane.unit < box.right and box.left < lane.x[-1]]
    if any(lane.top(x) - 0.2 * lane.unit < y < lane.bottom(x) + 0.2 * lane.unit for lane in here):
        return None
    over = max((lane for lane in here if lane.bottom(x) < y), key=lambda lane: lane.bottom(x), default=None)
    under = min((lane for lane in here if lane.top(x) > y), key=lambda lane: lane.top(x), default=None)
    down = (under.top(x) - float(box.bottom)) / under.unit if under else 99.0  # (how far the staff under it is)
    up = (float(box.top) - over.bottom(x)) / over.unit if over else 99.0
    if min(up, down) > FAR:
        return None
    if over and under and over.system == under.system and over.row is under.row:
        return (under, True) if down < 0.35 * up else (over, False)  # (between the hands of a piano)
    if down <= up and under:
        return under, True
    return (over, False) if over else None


def find_texts(lanes: list[Lane], image: NDArray, boxes: list[TextBox], known: str = "") -> list[PageText]:
    """The texts of the staffs, among all the lines of text of the page. known: the tempo which the score has already."""
    if not lanes or not boxes:
        return []
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image  # noqa: PLR2004
    # (what was read in pieces goes together, but for texts which are one each)
    whole = [box for box in boxes if direction(box.text)[0]]
    boxes = whole + _merge_texts([copy.copy(box) for box in boxes if not any(box is one for one in whole)])
    result = []
    said = _plain(known).split()
    for box in boxes:
        text, cut = direction(box.text)
        if not text or getattr(box, "sure", 0.0) < SURE:
            continue
        staff = _its_staff(box, lanes)
        if staff is None:
            continue
        lane, above = staff
        if not lane.played or not TALL[0] * lane.unit <= getattr(box, "tall", box.height) <= TALL[1] * lane.unit:
            continue
        # a line of the words that are sung
        row = [b for b in boxes if b is not box and abs(b.top + b.bottom - box.top - box.bottom) < 1.2 * max(box.height, lane.unit) and re.search(r"[^\W\d]{2}", b.text)
               and not direction(b.text)[0] and _its_staff(b, lanes) == staff]
        if len(row) > 1:
            continue
        first = lane.system == 0 and above
        if first and said and set(said) <= set(_plain(text).split()):
            said = []
            continue
        left = float(box.left) + cut * float(box.width) + 0.6 * lane.unit
        _, index = min((abs(at - left), i) for at, i in lane.played)
        result.append(PageText(text, above, lane, index, _slant(gray, box) > 0.12))  # noqa: PLR2004
    if result:
        eprint("The texts of the staffs:", [text.text for text in result])
    return result


def put_texts(texts: list[PageText]) -> bool:
    """Each text goes with its note, for the score to have it there (the note may have been read again since)."""
    for text in texts:
        symbols = text.lane.row.symbols
        symbol = text.symbol
        if not any(symbol is one for one in symbols):
            row = _Row(text.lane.row.staff, symbols, text.lane.row.lean)
            lane = Lane(text.lane.system, row, text.lane.hand)
            read = getattr(text.lane, "read", None) or {i: x for x, i in text.lane.played}
            at = read.get(text.index)
            if at is None or not lane.played:
                continue
            symbol = symbols[min((abs(x - at), i) for x, i in lane.played)[1]]
        if not hasattr(symbol, "melodraft_texts"):
            symbol.melodraft_texts = []  # type: ignore[attr-defined]
        said = (text.text, text.lane.hand, text.above, text.italic)
        if said not in symbol.melodraft_texts:  # type: ignore[attr-defined]
            symbol.melodraft_texts.append(said)  # type: ignore[attr-defined]
    return bool(texts)


def wordy(boxes: list[TextBox]) -> list[tuple[float, float, float, float]]:
    """Where the page has words, for a letter not to be taken for the digit of a finger."""
    return [(b.left, b.top, b.right, b.bottom) for b in boxes if getattr(b, "sure", 0) > 0.8 and re.search(r"[^\W\d_]{3}", b.text)]  # noqa: PLR2004
'''

FINGERINGS = r'''# Melodraft L35b: the fingerings (docs/LEVE-REGISTRO.md, L35b)
"""The digits printed beside the notes, over them or under them, which say with which finger each one is played."""

import base64
import re
from collections.abc import Sequence

import cv2
import numpy as np

from homr.long_rests import _dark
from homr.printed_texts import Lane
from homr.simple_logging import eprint
from homr.staffs_together import _is_bar, _Row
from homr.type_definitions import NDArray

TALL = 0.5, 1.6  # staff spaces: a digit
SIDE = 24, 20  # pixels of its picture for the network, and how tall the digit is in it
SURE = 0.75  # how likely a digit has to be
SURER = 0.93  # and one which is in pieces
ALIKE = 0.2  # how much taller or shorter than each other they may be
LEAST = 4  # how many of them there are on a page which has any
MOST = 0.75  # and how many of those may be the same digit
GRAIN = 0.05  # and of all that was looked at: in the grain of a photo made too sharp there are digits too
ROUND = 0.85  # how wide a 0 is, of its height, at the most: the circle of a harmonic is wider
LETTERS = "CDEFGAB"
LINES = {"G": 4 * 7 + 4, "F": 3 * 7 + 3, "C": 4 * 7}  # the note on the line of each clef, in steps from C0


class Head:
    """The head of a note which was read, where it is in the picture."""

    def __init__(self, x: float, y: float, index: int, lane: Lane, chord: int):
        self.x, self.y, self.index, self.lane, self.chord = x, y, index, lane, chord


def _likeness(ink: NDArray, unit: float) -> NDArray:
    """How much each place of the picture is like the middle of a head, filled or hollow: 1 at the most."""
    half = int(np.ceil(unit))
    y, x = np.mgrid[-half : half + 1, -half : half + 1] / unit
    turned = x * 0.94 - y * 0.34, x * 0.34 + y * 0.94
    away = np.hypot(turned[0] / 0.66, turned[1] / 0.47)
    inside, around = away <= 1, (away > 1.12) & (away < 1.5) & (np.abs(y) < 0.75)  # noqa: PLR2004
    core = np.hypot(turned[0] / 0.45, turned[1] / 0.2) <= 1
    best = None
    for good, bad in ((inside, around), (inside & (away > 0.75), around | core)):  # noqa: PLR2004
        kernel = good / good.sum() - 0.6 * bad / bad.sum()
        found = cv2.filter2D(ink.astype(np.float32), -1, kernel.astype(np.float32), borderType=cv2.BORDER_CONSTANT)
        best = found if best is None else np.maximum(best, found)
    return best  # type: ignore[return-value]


def heads_of(lane: Lane, ink: NDArray) -> list[Head]:
    """
    The heads of the staff's notes: the note says how high its head is, and the picture where, with the notes one after the
    other from left to right (where homr looked for a note is up to some spaces away from it). ink: without the lines.
    """
    symbols, unit = lane.row.symbols, lane.unit
    at, low = {i: x for x, i in lane.played}, 4 * 7 + 2
    first, left = max(0, int(lane.tops.min() - 8 * unit)), max(0, int(lane.x[0] - 2 * unit))
    like = _likeness(ink[first : int(lane.bottoms.max() + 8 * unit), left : int(lane.x[-1] + 2 * unit)], unit)
    chords: list[list[tuple[int, float, NDArray, NDArray]]] = []  # the notes played together: which symbol, where it was read, its row
    joined = False
    for i, symbol in enumerate(symbols):
        if symbol.rhythm == "chord":
            joined = True
            continue
        if symbol.rhythm.startswith("clef_") and ("lower" in symbol.position) == (lane.hand == 2):  # noqa: PLR2004
            sign, line = symbol.rhythm[5], symbol.rhythm[6:7]
            if sign in LINES and line.isdigit():
                low = LINES[sign] - 2 * (int(line) - 1)
        together, joined = joined, False
        if not together:
            chords.append([])
        if i not in at or symbol.pitch[:1] not in LETTERS or not symbol.pitch[1:].isdigit() or not symbol.rhythm.startswith("note"):
            continue
        steps = 7 * int(symbol.pitch[1:]) + LETTERS.index(symbol.pitch[0]) - low
        x = np.arange(like.shape[1]) + left
        tops, bottoms = np.interp(x, lane.x, lane.tops), np.interp(x, lane.x, lane.bottoms)
        rows = np.round(bottoms - steps * (bottoms - tops) / 8 - first).astype(int)
        near = max(1, round(0.2 * unit))
        if rows.min() < near or rows.max() >= len(like) - near:
            continue
        chords[-1].append((i, at[i], np.max([like[rows + d, x - left] for d in range(-near, near + 1)], axis=0), rows + first))
    chords = [chord for chord in chords if chord]
    # the best way through them: each chord somewhere to the right of the one before, or left out
    reach = round(1.2 * unit)
    ways: list[tuple[float, float, int, int]] = [(0.0, -9.0 * unit, -1, -1)]  # how good, where, which chord, after which way
    for k, chord in enumerate(chords):
        wide = [cv2.dilate(row[None].astype(np.float32), np.ones((1, 2 * reach + 1)))[0] if len(chord) > 1 else row for _, _, row, _ in chord]
        score = np.mean(wide, axis=0)
        score = np.where(np.max([row for _, _, row, _ in chord], axis=0) >= score - 0.1, score, -1)
        middle = float(np.mean([x for _, x, _, _ in chord]))
        around = range(max(1, int(middle - left - 14 * unit)), min(len(score) - 1, int(middle - left + 14 * unit)))
        tops_of = [x for x in around if score[x] > 0.5 and score[x] >= score[max(0, x - reach // 2) : x + reach // 2 + 1].max()]  # noqa: PLR2004
        new = []
        for x in tops_of:
            worth = float(score[x]) - 0.3 - 0.02 * abs(x + left - middle) / unit
            before = max((j for j in range(len(ways)) if ways[j][1] < x + left - 0.8 * unit), key=lambda j: ways[j][0], default=-1)
            if before >= 0:
                new.append((ways[before][0] + worth, float(x + left), k, before))
        ways += new
    end = max(range(len(ways)), key=lambda j: ways[j][0])
    result: list[Head] = []
    while end > 0:
        _, x, k, end = ways[end]
        for i, _, row, high in chords[k]:
            begin = max(0, int(x - left - reach))
            here = row[begin : int(x - left + reach) + 1] - 0.05 * np.abs(np.arange(begin, min(len(row), int(x - left + reach) + 1)) - (x - left)) / unit
            best = int(here.argmax())
            if here[best] > 0.45:  # noqa: PLR2004
                hx = best + begin + left
                result.append(Head(float(hx), float(high[best + begin]), i, lane, k))
    return result[::-1]


def without_lines(dark: NDArray, lane: Lane) -> NDArray:
    """The ink over, in and under a staff without the staff's lines: what stands on one keeps its strokes across it."""
    result = dark.copy()
    height, unit = len(dark), lane.unit
    columns = np.arange(max(0, int(lane.x[0])), min(dark.shape[1], int(lane.x[-1]) + 1))
    tops, bottoms = np.interp(columns, lane.x, lane.tops), np.interp(columns, lane.x, lane.bottoms)
    reach, thick = max(2, round(0.2 * unit)), 0.26 * unit
    for line in range(5):
        ys = np.round(tops + (bottoms - tops) * line / 4).astype(int)
        for x, y in zip(columns, ys, strict=True):
            here = dark[max(0, y - 2 * reach) : min(height, y + 2 * reach + 1), x]
            on = np.flatnonzero(here[reach:-reach]) if len(here) > 2 * reach else []
            if not len(on):
                continue
            middle = reach + int(on[np.abs(on - reach).argmin()])
            first = last = middle
            while first > 0 and here[first - 1]:
                first -= 1
            while last < len(here) - 1 and here[last + 1]:
                last += 1
            if last - first + 1 <= thick + 1:
                result[max(0, y - 2 * reach) + first : max(0, y - 2 * reach) + last + 1, x] = False
    return result


def pieces(lane: Lane, ink: NDArray) -> list[tuple[int, int, int, int]]:
    """The pieces of ink near a staff which may be digits, parts of one or some together: left, top, width and height."""
    unit = lane.unit
    top, bottom = max(0, int(lane.tops.min() - 10 * unit)), int(lane.bottoms.max() + 10 * unit)
    left = max(0, int(lane.x[0]))
    part = ink[top:bottom, left : int(lane.x[-1])].astype(np.uint8)
    whole = cv2.morphologyEx(part, cv2.MORPH_CLOSE, np.ones((3, 1), np.uint8))
    count, _, stats, _ = cv2.connectedComponentsWithStats(whole, connectivity=8)
    result = []
    for x, y, w, h, area in stats[1:count]:
        if 0.25 * unit <= h <= 4.5 * unit and 0.12 * unit <= w <= 1.5 * unit and area > 0.1 * w * h:  # noqa: PLR2004
            result.append((int(x) + left, int(y) + top, int(w), int(h)))
    return result


def picture(gray: NDArray, box: tuple[int, int, int, int]) -> NDArray:
    """A digit as the network knows it: as tall as each other, in the middle, the ink 1 and the paper 0."""
    x, y, w, h = box
    high, wide = SIDE
    tall = high - 4
    size = tall / h
    across = np.arange(wide, dtype=np.float32) - (wide - 1) / 2
    down = np.arange(high, dtype=np.float32) - (high - 1) / 2
    source = cv2.GaussianBlur(gray[max(0, y - h) : y + 2 * h, max(0, x - 2 * h) : x + w + 2 * h], (0, 0), 0.45 / size) if size < 0.8 else gray[max(0, y - h) : y + 2 * h, max(0, x - 2 * h) : x + w + 2 * h]  # noqa: PLR2004
    cx, cy = x + (w - 1) / 2 - max(0, x - 2 * h), y + (h - 1) / 2 - max(0, y - h)
    mapped = cv2.remap(source, np.repeat((across / size + cx).astype(np.float32)[None], high, 0), np.repeat((down / size + cy).astype(np.float32)[:, None], wide, 1),
                       cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    inside = mapped[2:-2]
    paper, ink = float(np.percentile(mapped, 90)), float(np.percentile(inside, 3))
    return np.clip((paper - mapped) / max(12.0, paper - ink), 0, 1)


class Digit:
    """What may be a digit near a note: which head it goes with, and from which side."""

    def __init__(self, box: tuple[int, int, int, int], side: str, heads: list[Head]):
        self.box, self.side, self.heads = box, side, heads
        self.chances: NDArray = np.zeros(7)
        self.far = 0.0  # staff spaces from the note

    @property
    def height(self) -> int:
        return self.box[3]

    @property
    def center(self) -> tuple[float, float]:
        return self.box[0] + (self.box[2] - 1) / 2, self.box[1] + (self.box[3] - 1) / 2

    @property
    def value(self) -> int:
        return int(self.chances.argmax())


def beside_a_note(box: tuple[int, int, int, int], lane: Lane, chords: dict[int, list[Head]], beside: bool) -> Digit | None:
    """The digit with its note, to the left of the head (beside), or over or under the chord."""
    unit, (left, top, wide, high) = lane.unit, box
    x, y = left + (wide - 1) / 2, top + (high - 1) / 2
    if beside:
        near = [h for heads in chords.values() for h in heads if 0.55 * unit < h.x - left - wide < 1.9 * unit and abs(h.y - y) < 0.8 * unit]  # noqa: PLR2004
        return Digit(box, "left", [min(near, key=lambda h: (abs(h.y - y) > 0.4 * unit, h.x - x + abs(h.y - y)))]) if near else None  # noqa: PLR2004
    best: tuple[float, str, list[Head]] | None = None
    for heads in chords.values():
        middle = (min(h.x for h in heads) + max(h.x for h in heads)) / 2
        away = min(abs(x - middle), min(abs(x - h.x) for h in heads))
        if away > 0.9 * unit:  # noqa: PLR2004
            continue
        high_one, low_one = min(h.y for h in heads), max(h.y for h in heads)
        for side, far in (("above", high_one - y), ("below", y - low_one)):
            if 0.9 * unit < far < 9 * unit and (best is None or far + 2 * away < best[0]):  # noqa: PLR2004
                best = far + 2 * away, side, heads
    if best is None:
        return None
    digit = Digit(box, best[1], best[2])
    digit.far = best[0] / unit
    return digit


def _alone(box: tuple[int, int, int, int], others: list[tuple[int, int, int, int]]) -> bool:
    """Whether nothing as tall as it is next to it, as in "12" or "C7", nor a dot after it, as in the "1." of an ending."""
    left, top, wide, high = box
    for x, y, w, h in others:
        gap = max(x - left - wide, left - x - w)
        shared = min(y + h, top + high) - max(y, top)
        if (x, y, w, h) == box or gap < -1:
            continue
        if h > 0.6 * high and shared > 0.6 * min(h, high) and gap < 0.5 * high and h < 1.7 * high:  # noqa: PLR2004
            return False
        if h < 0.35 * high and w < 0.4 * high and x > left and gap < 0.4 * high and abs(y + h - top - high) < 0.15 * high:  # noqa: PLR2004
            return False
    return True


def straighten(lanes: list[Lane], image: NDArray) -> list[Lane]:
    """The notes of each staff put where their heads are, and what is between them as far as they were moved."""
    if not lanes:
        return lanes
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image  # noqa: PLR2004
    dark = _dark(gray, float(np.median([lane.unit for lane in lanes])))
    for lane in lanes:
        ink = without_lines(dark, lane)
        lane.dark, lane.ink, lane.heads = dark, ink, heads_of(lane, ink)  # type: ignore[attr-defined]
        found = {head.index: head.x for head in lane.heads}  # type: ignore[attr-defined]
        moved = [(at, found[i] - at) for at, i in lane.played if i in found]
        if not moved:
            continue
        lane.read = dict((i, at) for at, i in lane.played)  # type: ignore[attr-defined]
        by = np.interp([at for at, _ in lane.played], *np.array(sorted(moved), float).T)
        lane.played = [(found.get(i, at + float(more)), i) for (at, i), more in zip(lane.played, by, strict=True)]
    return lanes


def found_near(lane: Lane, gray: NDArray, dark: NDArray) -> list[Digit]:
    """Everything on a staff which stands where a fingering may be, with its picture read."""
    ink = lane.ink  # type: ignore[attr-defined]
    chords: dict[int, list[Head]] = {}
    for head in lane.heads:  # type: ignore[attr-defined]
        chords.setdefault(head.chord, []).append(head)
    every = pieces(lane, ink)
    lane.chords, lane.pieces = chords, every  # type: ignore[attr-defined]
    boxes = [b for b in every if TALL[0] * lane.unit <= b[3] <= TALL[1] * lane.unit and b[2] <= 1.1 * b[3]]  # noqa: PLR2004
    result = []
    for box in boxes:
        for beside in (True, False):
            digit = beside_a_note(box, lane, chords, beside)
            if digit is not None and (beside or _alone(box, boxes)):
                digit.picture = picture(gray, box)  # type: ignore[attr-defined]
                digit.lane = lane  # type: ignore[attr-defined]
                result.append(digit)
    return result


SHAPES = [
    ((12, 1, 3, 3), 0.0100505),
    ((12,), 0.0062579),
    ((24, 12, 3, 3), 0.0173611),
    ((24,), 0.0024253),
    ((32, 288), 0.0113623),
    ((32,), 0.0077218),
    ((7, 32), 0.0068539),
    ((7,), 0.0034749),
]
WEIGHTS = """
Fy`es7N;yHydeMw+4c_#9Ug%rR+Z~g@&q~@@zM|Xt2iy{EZN#C2mJLQKq?*=7vvcf@aq&ZO3L&?p~(K^<|g$D9`z&n?jtr97AyV=0zVxIQ}4em@}jKC%>ncTG&@6FI1B^(?ajf}7WNcI>ih~Kf$AkI
2>1R0_5cC^1O)Q$1^(_20N&ZV-URLP0PVjF3JC=Z5D5eY4EFO1{q_w2?+5$p2mSC10QU0+_WS-
4^z#t=0RaF70t5f^3H<T|01N~A_x|kg0qy7p1P2@l0{!|36a@eB^#<$p5AOFC`~dU%`1Ae${Q?0F0RI0C2n!n%3jpD>2HM8<=I8<a{rdO&@dO9>`~Maa5&#bm|NZ_41P25I65r+s2n-
7g0~G}Q0SE>I{{9O5`TF_+0|pHU2J`Om@bdfg0Q&+2><0_!0T}BF3-
jsY85sNe2=?#y|MLJ1`33|01OoXR8733`EC1;N4b|)O)7;$L@$?V%2MqHH0O0ck@B0eu2?Fx_5Df435Ag%+`Ud|1`TzX$1PBin3=a$u3<VVP_964+{0spT1p58{>hb9b=K}Ee@Y~-
A^78Zg1?&hD5cvBC0|EC73;@=;^Zm)u8WQCU4i5hV1N;LL`2Ys{1@Z<6`1$t({tWyH5&aJyB?J}_1OWi~0s;yL{SXoO?gI<+00sK~?A_Gk=IzY`69^Xz{s{&N`2hC@2oUn}=-%-
F`vnF6`}p<;3;+Q71_1y83<4bu?)mfi{T1@x>KE+m0RH<40|*2O{{RRI2mlTH3IO{60|fH)-
}U?b3J329`ttz!`}qX;5Dftd{{aR7|Nj>a0`~;e?h*gu4D#p+%I^NQ0rBMR2@KZs{s8~}`T_g>0Qva=`1%F^0|Ed50{Q|3|NQ*^0Qma)|N8v;0Q&g&`1<<%{Q&v<0saB}{`&v@{`~m?0Qda+0Q&&`0
|o#8`2Gj`0si{?{Qv#=00Q{_`vUs^0RZ~;{r>p|0QUd+`~v^}`vv|40tEW||Nj2{1^fU2`}zR;{Qdv{1pEW}`~Cs``~Lz3{R8^~{Qd+3|NZ{~1pfd1{`~^|1pfO0{rds@`}+I>`T+y`0R;v8{s992|
Ni{_0{j95`~Uz2`~3d_{R8^@`}+d~`~ds`2LcKE2KxE*&jSqk`vdy^{0qg@?dtge(%c6A3=04Y3;+cP{0Q#!_uuvP3lRkP{{;I20|f{J_3;V__x=9~2n-Vn2nhxV^Y-
`m^y~!!0Rrgj_38Th?#25A0RaI4{Ra>P0{Z|476=#&0RaR1{QUq00R#T}1p)v80sj5}{rmy@|NZ{`0R9F0{Qmy}009C11pog40RaL0`~m>{{`>v_0sQ{``~d#@`vV00{{I600R9900RI31{{H{|0{r
{^`~d&{{r~;^0Q~{|00I620RjL41P1*I1pEpM0s{j43Ig>80O=Y41Na3O{T%k`_5t$(1M~z41PA*H1Md(B<_ZG<1pWRD0Q%+n8SCs53Hbd81P1^8{{Q;z2n7TO_W1z)?*kVG2MGW40}l=H|N83$(BI
<a{toK(6Y|{;1@_(m0POt+^$q(A2>t~01qXreG^+Ox?+OO`3*q<#^7{Y(5&Q!F1_byA4-
NSZ3jYH81Pbu&4fXc<{s!m+`VRvI0sR95{qhI^{sQ;_`uy<q2>9vv0sjIC@%Z=w`1<_<0rd$D=@9JV@%;b&{0Rc~2nq!R0{#951pWc-
^6&HK(b&%N{ty285C!}X0}1>B{qzn7`U?yI2?PWY2Lk^D{qg(c@%ZQq0tf>G1p^BF1Nrs-^6vWc-39mi`u+a__V)n<2m|~56aD-
I{Pg|>2o(|&`1lYD0}u2D{QCUs1_$^A3<KTpyYKeU1q%oM1rF)=9PsQF0r~9&5B~xO2mbm02?p@_|NPGY7Y_gCAPN5k2<`s>=lufv{{RRQ1nC9{|NZU@0SN}>`tUa&>+$LT+20NS{wC(^<_`GN{RtW
W1_J5&>H!M;{Qvy?{s{aS^xyj9^6vr??+F3-_74gE3JCQC|LN@M`vMOQ1PlE0{R0CK=nDYh4EE{)2>SmA{rU<I{{-~;@#pB-+wcPx|NaE>>*oUg-tPVN6Al&P^9mLT4-
^sy3HJF0{|OEK1rY`N2?hBN1Mt=T1MmU|?eYWt4gUrR1_cQR7zqIf`}`09_Z0j41O5FA0RH#=1n&h2=>HM<0R{R11q1*C0{Hm*0{Qy)?HB3y1o96601Ed10{a02{P_3=?eqBY_~-
5g_x<_}`|=F(`U?pJ2?PiP`~DvA^c?2@4&D9e^a}O;1OxsF0|EX7`~MOD1_lWa3<CfM1P1K(2J!U|?*a%72nG!b2?_rU{_yno=l1&O{1OKB2><E~@ALud1nu$&_x%Lu_Vwid1pNXH0|EX63GxB)-
uL+i`St(&^5zZ^5$y!|=jzl7`|}S0`wt2U`~Up^|M>w9@c8@+`v3p(<mm|v3l0(x4-
*&&2oVDV2L$@~00|ET5CISh+voWP@8anH*~<X;^aA?)3K0bC`Tz9)2MP`)+U@=4{09pB`Tqq7`vD3G_WJ_|3>X3S_1^jf?%(<J2nGHI`UDO1`~3*^_x%VA{Rs&Q{QUUr_woGs;r0jw2@?qc3IhNI{q
+a)_4EMp^YQWi;QI*$0{;CE2Nw0?3H}Nd2LRXg8Riu)<@5&N`3v~?3k3cG0|5mF1q1*41OoR0;QbK)_5A7U`0w@-
{Q(6D1O^8M3I7HJ1^)sJ{{H>x@ALWr{tf{K`~?96|N8_1^!NY(0s#8^|M~_8@%RV`_4No1{ucY~4fyaY6Y&4{^CJ-I_5=d#3kvk}^$!XD{0si|0S4~ltOW<~_XG{-
1TO>k8VdyN5)uOM2oLxC4i*If009E~{s0mK`xXrW015&G1NZ_100aR73is>w{`B?z{{rac*z@h@;pNy1C;IgQ1pDF#>gekI@%0P??EDS(><t*<2L})W`2P#~0Sy5G=KA;s=Kc@z<sSPA1`G%I{1FuJ
{}KQB6ABIh{|E>Q`UC<I2?P)g^$Z3I1^oZ}`2YS000Q>!`~UR+4*2Et{NL&+*6;i50|ol-2mA5m`|joK?gj<s-
wW{A|LV%~^ZN_}{Rs#93HlZZ&lURP1^3?m3kLoD>G}us`UVO13JUW92>AvH^8f_%0tN~R5DNkk5cdNM1M~?81PBB7`T_I(2J-{``1u0r(f#SX>iYTf5C-`W^#&I3-
T(Id2^a$!+y4~d{Qlwh2l@mF_yhv?3;+2F3-
AFF?fm`z`u+X+_4w@h`2!06{R8|40QCb4_5=n4{s;*R2><;04fyK>1_K2C1OWm2^aKb100#jA`}6G%=KuiW@(>I9>l6L;3i<&G>jMV>0Uz}G{Qd>}1^D^+^aKbA0sjaF{sIB-
@dx|><l*r1_y7?B`4b5N4-X6j3k?VS`UnXK0}KoX0R##G{sjgK0|N#G015>H2>b>8{rdIx_W<hj_4@So^7ioX?cVeO4g>-
B3JwYZ`t|Mn4fg~SGh~uG<I>W9`Py%4=08Dp5@IGt<5(pb^&}G$@Dcj)1pMs&;r;^v{P6?_2>1RE3jyi~{q^<y2LlTP5f%y$0}%fG;p`0u_zVvF0}%uG{r>6m0saI9{{#d7{{Z^^1^xj91p5R4{{j5
{1MmF%2H^Sz_x1-10RaO4{r>>}|NH?1+yMgP^#R!D`}*DR5)Bgg{P^<&Ao%eJ4GaAQ`2GC%`~V#Y`5+Jh2L}HQ{o?u<`t-
vA{savY;SC%T68sAQ_yYOz{Nd*Q^ZD@k|NjvH2>%fX?GGyS2L$~H4&BrF+3vy}64xml1{gCS5EBFf2MYlH3IzZJ{2Bi94GsG2<nG+s3K9PQ4JH2V1n|<=0tF5G_6qs({qXbE1n~3t`~dL*1NHXZ{r3
;_1p4{^2KDd~75@bQ0uTNH3HbaE2>1sK2MY=I@CE+}0|Frg{{{r~?ep>l{sa9B+q%^7_UsKG`5zGV3jqlO{r~?G0R#L40|oy6`~L$4{r&v=00aa40RjU8C?op*_x<kx?(FjC`~?C2`~m|3{rm(0_x}
O~{Q?dK2@3lA^9dO8`t$w*`v?OID*Fct2M-
1K2mj&u2J7bg*5&^2`vn3aBmnm3><s7W0Tb)$^#B0<`vMXK1rhiB{`U+N1qde&01*WH;qdg{=J);s`VJKe@cjD=2KyNW(+dCF{{8<53jh=h0{IOY+veNk*4+pG6cH91>F@Cd{qY9;76$|<&jS_n1qB
of00#vZ@CYjX1P}W92LSvJ`Sbbn`3VaI0T~wp*bEZQ2?wXx|Dz5O?dR<F@A?M$75*C`>+9X{_yh3>6#@wT0TLMf^ymG?-
|+Jf+zbED0{YVd0>1+U1p5U0{`&y?{`><30R#L6{s8>}1Oxy3_VWMi0SyKH2olou{{R01{sR5~{R061>jMM~2>z)C0>}9Lv((w~3K#$h`Uw22#q0(H_W=V63&Ri#>H`}d4H^0V{q52P_2<6>7t<O9_
xkAoz4`>~{r|w%0-
W0k@bLi)00;K;3F8F<_v{@9?(hcp;p6Dx5B~`p`uYY58tD%I0T>Aj3jG!d5c==|?g1M7_!9o|?DF&v`vVUS0u22C^zH%&=j{FZ1^n6g_2&5d<ofvf0u}lN1o;5y3J(Vb3<U}U`TGbLF#Q7o3JUNC3G
M9&4;&)_3={DB`~Lg*0tW*E3<3uK2jT()^8x?^5+ni_8Vm{w{rU3y1o!p_`}Fwq|NH>^0{#B}0RjO40s;U2{{RI5`~?8}5DXOu4-
W?o2M7iU`vLy_{{I320ssUB?d$yM?gRJ*2LuEKAqeRT@$B>c{r3VA4F(wK^$6$k3GD9*?d$ad_X!Rb8wC6d{1y}rBOwYK`X3Yx3kLo8_W<$x1rh)O5djAa0RsvB1{C@S0~s9w5*PdY69WGS_WB6?@b
MV@0Q(XX1oZL$2LcKV0u=fA@&ozm^9=d%5&Z-F1@-Ir0Q~#~6#@L`5fT0l0`&j-0r&v;6%zRc1M>p}1p5dG`}hj@01o~I4-
EkN?C=fl_xQZ_@Zt~o{{;a74Gj7P8|wZA3;f_92J{aJ5C{?*3l|jq=Lh=c>m&K~`1R`q_xJY<3Fij}1Ofm90s{s90RsH|{{8;_{Qm*}1ONT~`|AS#01XKICk_7-
`~3j@1pWN}1Ofp65C8QT4fF34`~La{2>JXI4H5wU{{a8_0Rs*d015>E{pj=i@CFI=-|yJ)=I<5!`}h0<{|glI@(AhO2lf070{zzm1rP2C8x8*S6As!24AlY;`Q`8Z;^-
vw0SEx{?)L=x{{;c~{{jF32?PEP{q+t63kL-S1Pl7-
>hkdR;@=(!@%#Aj=<oyV;`|#17zX$p2l)2~{^tVv0rA`t0`?UP{|prP4iN_k^7an!0Qm(H1M3Uc;0Ema0MHp72>{sj?(+2z5*rL21NG_y2pk0e3kwAH67csO@|6bd?&|&_^ZgC!`~3C<^!)Sf1ONmB
{rv#|{Qv+20s8~|009O60Q>>`00a*gB@YDt=+w&c0s{X81^@d1|NQ&{^7jS!0s<ZJ{=44#93CYV6dw5i?gak56YTy80|DR$5A_ci1`Gqxz}CsGjNIf4{{x{78Snl87WEGf`TGmw?)ca6`Of+N3KJ6U
01E8@1r`kl3K+)&`Lyq*>H-@D{siIw2@MGm3=#tF1L*Pm==lW!000pg3nLZ^6Zqx>f&Asj2NWah^!578#^au>><0|<_W$MS?jaZT`4uAk2q5+O3jXro2n^*0`Re}c4iF|7Bqj0m2-
@rZ`1b+%69yCi{{s5&{|oH|3l1Fa?F;b)0ssU38U_6Z6xb02%?Iq|ISu~+`TFwi2KWUd0098~0RjF5{r&y?`~Cj`1^oX60{s2|>hJ6W7Wf7g^!4`s`~d^}{{8~{0Q&#{5&RAN`33Rr3=0hl0sbKS01
^%e4h8%P1q=J~{N?-
e`z;#x4*UiT5dPix@A~>61px2|3CQ~V)cFGmFA)d(`vCO+0}TiU1^fj0{sIXD1{n?c4G;kY1^D6Z1m^rj@%R4m_v;1r{{#K<3I`Df1`Y)S6b}9oAPV*c0`~v&=;_=F8TtVa0RZ&+{pA5XK_~PK2KNL
2{s;RI919Ev2nh)W2m<>63=IeJ3I5~&_Uz{q|IO{@?(6dc|LhC?^9BIx6a5GR<^Bo{009E~`27F_76kzg4FUq<0|oU7^8g6t<^2cQ^9J+!1PK8T{Q~~{1pEF41pWg70sR61`~d?2{Qdv@6ZqZ;^#b`
S0S^=R0R#g31Ofp2|NsB~;RXx(`W5;54EzBP`}ybm1q%WY6#@eX`vnQ~3j_iC|KsrY>gEdl4g=cq^4sUo^Xu&P=j#y;-WC4-#me*B^#S$u1L^h!#`*^L3kC-
V2M7cT@y^il2l)#L)eG+C>JtnB5A_fF3j6^H{ty=b`u+(9`2_dz66@^;3;O%~{p{}i((Co(1PJ8v_Ve`p=lb#n00kBT1^@R2`UBwr1o#L92L=fP1QQ+z5(*Uy_5Aqw-rNcK`3wvX1r8$K|MK@21>Fe
){r&3&{ulxE_v`ZW-R9=+0`vdg#qZkf+VI%F_yQF21OE9600RyU|NjL70RI630{R980RI32{{Q^`{r&>{0T}NC8~o4|{p1J>0|fg4{sR90{r~_3`vwmF0RjC0{{I*O1PK-K_yYa>0r>q2820l7`}PF
`69V@Q<?8X~y5QU2yX*PV5%Qwa>(bfY*aY$r@DB|41OW#L0s{gD6ABO&2?8Sv0U`_l$Kdp<0RsE@{R|Ti`ve^T^zQ@X?EUuqBKray0}&$)149q?z5Dyt?)VYy@(By?$^i=d2?GWO3J47q0sayF_XHC
R2nh-
d6aE4Q{{967{tgQRBM1il2l@vE{}BiUHRkCG@9_}>{Ri~$8Yn6X6Cel!`343B3K9bb5E%yg65{v@6$$qLEhYdc7#k!F68Fdr^XLTn`S<_v0{sC1{s8|2{saUD{rdy|1Oxy81pNI2`Tp?$1PKlK5eV@
6`~L#}{{Z~{`~m(2{N&sV^!f$n|NQ>!9{%|a`vCav3G?j;Ivx!Z1qufJ?-~8?<InI8`3FK4ARHYX>moz@9xo6Z4-
fJQ9RKST_xBP0`xgH876<bR0rmy`_w@Vz(FXGZ0R0dB`t|w^`Stez?d1mZ5cdWP?)nG#_y7M03<mrB`sMfY`3VI34hH=n`Qiln0tfm51^58{FD?NR8TbAG?(gyI3<BB_2k;3B@%;Yo==K)v{R{d64-
5JR`T_vt^$+3a5%K!><m2t=^Y{1v4+QlC@$2RH_Zsv76YTN~5)J$E_vQ!*;0+kp;Q0#W{}JW^9O&*G{{I62{`~+2`~U>`{{s8~1^xd10{!~}2?G-
d2m<@*^zHH%{{;U61qA*70005~>FxdS@e1eL4%_$=@d66;2@vTA`uPMB@#OII<p}HD2=Vdx`2YSD1@ajS?-
Cpi75&Eo4$2Vx#1;eV?eG5U@&@hj{`>3l^#T0(1qk^30s#063Hb*C@z4<e2?_cO2?X*O8vYX)_Zb%X1^)y5{1o#GCIS!)^926?2kj*h^A-
UH00s&I1^@yJ00Iao*YN%A^Zf@0{SyQQ>i!Y+0T%TN3jh-h4+8lR1oI&o`yLkm^bGqD2J{N${08Lw<M{Xh0s;OE0^0Eg_xkt%1oQ(0-
vtZp_y7SW%h&<&<mK$<2NM7Z1^o5`0pA4z0{sH~0{s2_{Q&>`0|EX6`~3m`1O5E~4*muZ>;Mw?2N3WQ0sH&>{rv*|`~Ut0*#iLM`vCF-0_h6}-
sZvh{g?y(wgd&Y?HCFH90v^t1^N#L4gmZm_x<tH$mZDJ=IG_@?AZVA$q(`H>Iwwt0tpBH2hscmp!y5(5)1Pb4BrY03=#wjF#!Vv90m|0`~UC;0{HFx_yz{{7!L^_0t*%h03Hnj`r)|{3ikZ~2-
@@f`TV5{0O$(@5&;JV*#-Io4Fl^80oMi!3J3oT2Jr+5_6!I90qOw`2m%EB75?}U0>1&iya%tv6!-1-*8l_v{1EQ}3GWsW@%Rei1Ongb?e+l&2ju$<+4BPo?(Z1x^!WL_^8>i-
3dH0E00ad4`~Lm~1poa1{{;X9{rvs{{Q&*|1MTn&>Ej3b+4tqw0ssX6{s8>}0RjI4APff0&jHDp|LVi>0SFKA{RGkP_w@o7?c@#N*apww1jq9T_Ui)B=LiK81qKK19~A2r4D<UB{|EO3{OI)M;Pv9!
3GVjz5DEP4{t4p&`vndL6A9W94&w|I2@VqV_X-{X7995n4F2^C0{RvX3=s(q6A2I&_WlU;_5unA5)=Rl{Q(2|_xjuh3i|;71o-
dq`ttJs{2d(n1@;O7{sr;)0}}ZF{`d|A0s;XF0|o&FE%WaU3+@OF^7sw-8YU4D2?+}a2j&X_925u<|K9@t=J*X0^6~iX9VgfV3-
S;k6AA7d2Iv0%@$UQh0|5R41N;U3`v(2~{rdw00RjaD00aX94gvob2k;XB^%f2I{`>y_1qA>61O5K~4+8oG{Q(92{`vv=5%cX0@$vxt^$G>~4i*9o68#VZ{O9-
n`04=T6%gD32;2G#*9Rcn_#yrYCK~P$EhGXD0|NT@0`2|+6$=6k2LS>D1M&z4{}u)R3@i!|`v?x>^aLCE_aXfU4Fm!X`T7h400sa0{{#60{`l|`1_jgz9P;-
G@Z{_Z|Md0)1M~Rq2?_QO4)**80R03K7Xj)I`r`lr?*|3?>-rV_1rPWS4g3BL`2zm{{`~^~|N8*>{QCm^0Rj8{`2ha<`T+d``~Cp?`2ha_`}zL(_xb+<0sH|2`}_d>{`vp~`TY9-
{{#gB0|fj60ssB}{R062{rm*|1^)v9{{Hs;0t5Z|`U3#^{Qdv}009L3`vd;`{`vs@`uq9>|NH|1`2qj~0{Z^`{Qm;}`2qU?0s#H|0R#K}{P_U?{QCO?`~3m`0sR31|Ni{{{R8{~0RQ>;`ThI>0sH*?
{{Z>@0|Na5`vCs`0{Hv>0s8>^`vv&{{r&*~{r>&``~3j>{saC2{{Q{~{Qmv>1^WE|`~Cj<{{Q;`1^NR0{{sg81pxyA`~Uy{1^oL1{Qmj^{{jI4`~3X;1O)^D0RjL30|Wc~0sjF01OEjG2mB2b3=9hS
@$ByT_4o1v{0A2q0POS*5FZ8rAR-<f4iXOi=<n&-=El|a2Jz+x4hZ)N{`Lq4{Qd(21N{U60|Wj4`~3X>0s;jC`vU#~2^A+E6#fV7?(*0K{sR60{{#H}0Q>_3-
Ujyc8VdLb1l0r$7551I{|yN8{t*TK6ao7G6#@DU1k(T%2nGb~_v{Pw@elv@00IRX1MLOn`q}Xb1M~p&?Fjb#4E^%~=;!tJ?EM7(0vi$t0}A~0-1^S9+U@Dv{PhF}`4I&cAOiRU`2-XC01o*5?E?-
483_XC>jM1h?+6eB@$&lZ{t)~S3Hc5T@bB^3?)~)t_z?#P?(*gG0|WE?|NRLP4iEbV1OxBt@C@<M;P3PP@%|7F1o`{|016-
l3K#wZ@&xqo6d4Wl1_kx+1nKMw5fuso4h#?+{Rau|0^{Hb{qx=c|L6hw0R;T~1ONd6`~m#}1pNO5{`&m=`~(026a5GX4h;nn{15o}{`~*}0sa8|{sI5{_4MuT^84EH1M~s~|MBJs{M!cy1^opO4-
gOt1_k!)^$_v>>hkdZ==>S^0RtBZ*bW!$925u{?*Rt<@Z$6m{{agF0~!SX@(2I`2L$^B1_1^I@#NA23d{oi@&Wq*=>iw@`tSPt_Xr0N`|}6`_5K3`2?Y584*<aW2@VVX00ICB{^Yp<1_Sj93iSj47Z
~^%84(K!2=)gC7Xh~o3d#cw^!Ew>_xv6K1s4Ya7ytVS`3?^Y;qE}b_$%=K;Ophz`ugJ&1nUF_1PuZO{Qm#-
`2q6c`}+{=yz%h!`uz754+0AU`2pbS`sfMi0{{H|00R5{0|o&2{ssL1`~Lm_{sI8|3;z87`O)U>)(a^P{saU6|NaB~{Q~;}_6!3B`v&^-
^z0A;2M!SZ4GRbX0}K4`3I_4&_W=Iu`X2rR`VkQO?gIq~`0Nq>>hJyZ_Wt|>9{B|c=nE6@3;rAd^ceQ>(h2<W2>l2J_yqF)3LW|W01pZa8wMT{<NfyY{{0953j+lV{_5%X_XP0y1M>v+7#<%25)<|S
0`3F(3?CTu2Lk{3@BIAW?FSbD1QG!h|Ni*!5(WYX0}KKC0{H{&=jrVF@azo<0{RE|7XtDT2=)a4`1bGs1^?~#|NHX>0PzU(^7;Px1N-
&y1Nr*+0R#L12Lb{U3i9_2`}qX)0QB$r@cjGr1pfd90RH{~0{{a3{{jI70|WyE0Q>+10}THC1_t~2_5u0<00I2|{RIR91^@j2`}y$y_w@tm?)CKQ^Z*X?{`vs*2<!s|82$P8`Sbq&_Wk_$0rvj+`1J
k-`T7F){{Hg^6Z`f5_6z&}0s;ID0`my_@%;q)2><Q}_wxGp_VfJi{`m_10ulQA^Zok-_517e_6zz2`SS$+^7!@m{__3;4+8)J`1}z8?(_Hr_yYj^^!OM6?g|3|`S<|-
_wftz>H7Hq^#1V#@9+ch{Rj8%3H|K-
0s;jH{{aU71PK2T1q2EF>HPEq{R0H_3;g#H5EU62`x5;E?eGHi0R|WR+8q7c8~OMX1MdD35aH(n{QV2?00Z|3?H2~y`vd_20|EQ|1O5R50|EX00R994|NjO3<I?I12LJx~{PO(s1q1s70{{H}1p@p3
0R0T`_W<<={Vf>s^c)ol1oivu<?!|J6aD%3@&Ww{|05U)Bn%7z{{8a?2LBr20QKV(^z6*pEZp%O{Rj;1`vvX(2ni7l1pEg500#yM10)vs3=a+f?-tzwDESo=|MBVT?iK$D4IudcBK-
0I{ul}m0u=rK_67|U`Sj}Z7x(=S5e*Lt`0nlo0s#W}3jPWP0saE?^$Y?Q0UIg%3k(VO?-2U!4G|6j^#tw-Ao2bX`~mm>`}h3<0RR2@0{r|01Oxv80|Ws4`vL&`{{aI30{#O2{rL9!{`md`{rda#{Q3
a{{`~_31OEH^`~?351^)p5`~m_0`v3w1`vUy_`~?O4{P_0&0s#T?{Q>;`{Qd#^`v3w2{sR96`~3R-
00963{sH{``~3U^1OEX21pEL2{{jU20sI340Q>?3|M&d=0r&g*_V@Mu00RB}0R92~{`&p<1pfm5008^|0R#Q}{sRF3|NHs_1OWW|`~dy~`~v#={`><1`uqR<|NR34{rv&|0{s920R#I3`vU<3|Nj61
{R093{Q(32{QUm;_xJhx`2PF={r~_1{rv#`0sQ>?0s#N||NH>|0R8&>{{#E}1pNg20s8;?5#9Co^auF;{uBW53K|gX1N!y(`wkNn^auU$1@rs_{qOAr4C(qJ1s@$58zv_P_9GSh0t5yI|N9dJ`vLs~
{Qv*^{saB{{Q>*}1Ofm4{{jO81rQVh0u%rf1MvI%0|NpA{{#H}0|Eg7_7e&c1OyfV{S6HQ1`6>0{{Z;&3G(v?FAWF}5&;DP{TJ-
)`OLiq^6MlC1PTBM5e*;@1rQJ!8wmXU_yr5=3I6>I{0|TN`VR^5_yYLx{Q~s-
>iGou3km@i3HJvBp3dme*3J0n0qocF4g=*D1nUb9^b!{L(Ax3x^9K3z`rhsT1_T290098~_zx5i?+Ok7`3wX32;1=d_zeL31^@X2{qp|;6Z`%X`~MmB2p9<p*$4&n`T6GH^zY>R_5BM53kCiY7W@t!
^!WP$1_=8F69N<>{2vVS<^li(<?Hg{(CqO50R;B}1>FD-{rms{0{s02`~?610RII1{Qdm|`v3t0@8#eI4*e1s3MvTw|Na631N;F0`~3v}1_A>L|Nq+R`_}#m3l0Pd3kL-K0So!-
`ThI;`vC0&1@Hy`{P_JE_4*U>&FA#p3IpH%?+h6Q=o|Ou?E(b}2?O@|_14$;84dvn0{!mv1l#ir`UK_v7V;t$;|koR0{;Q@`TF?v4DI*&68;Pe{0|8M7zqCT_znmO`2HsU(c|a7`2qj^2mc85;Oy|*
1_=ZY2MiAg0QLd(68+{31^fmD0uK!R6A2#^2niYc0|WQ_wfFyl1_|c(5BKB?84v#m3<VMl0v7-5^aM2d`Rw=f^VsJ0>;?eQ^ZpS26eR-
f>jVPg3H#6f`_BCX1OEN|`~v*^1pEO60{i{@0s;L0{`~s^@+KPN;SKEV^5p;m{s05}{{#O1{Q~_0{rm&M_5`Wo`>^l;;?|k>;;I4$?*R-4;T{R#2npWZ3dsHl%MbqB5C|0+0u})I{uCMT?-
K{>;|UW2r|1UR@eJ_w1Oxy33-<sO2>|{E0|EXC0LA0?0`>m*@&okY8v67Q8u$qR1^)s72n`Mm5eD)C3<drD^zz5{0SpKa0uBN61o5=^2nzoM0q_b40Q&6o`TPS44-
)kS3H}5H0rLO@3H}8d2nqBL4+Rhf=L-bl_#F=G3K9(L4+i-
U+wK6~=jQJB@8SCv`0nxt0T>eh7Z(@|3l|Lp3IzN8@Z;Xy{R0B`3=0Pa5B(4v0{#I4{{s8|0R{T}`~Um=0{Z;}0Q?04At)#q6d?ow{SpP_|Ns5{0t5T~{R966_VoPx1P%lW4*T{F>;@0?{0#~N4+{?
w1Pk~J0sRyJ2QBvj=K=or<NE99^Y-)n75w=a6X@{)-4*-w@(>O80}UJj3<moJ@c0Y-
1Op5b0t5^L6C67a3<e4K=n41o@AU})0{IgL`uz#~3Hta14jcpr4)pi}{Qmyw0Q=zW`uXtw{qq0*3H<#F5C9St{QCR(0R9FF1P2lq`T7L|1_=uY2?GoW0p#)U>h|O91o`d(`TO|q^!(rQ-
L&7P1o{L0{__?F^dblg`QY>I>FEUL-wNyL1O5H#1nt=U>dWWT3h(Xs^#|+(2^9$Z{008}`~m|5{{H~~{QU$3{rvs_{s92|0Tl!7^a0Tn=++MW0R98}{Q>~~`~Cg>4G#MH`vUpx4HFUj_WAws`uF(&0
QLYD6$0@E{reLD`UMB?2Mz@n91jv15eXjm0r>9m3GU|m6zBH*4FUlY1`78D{TB%S3itvN2Lvw-
`8f;!@DCpF>kH`X9q$7X2mBKP1^E*I3MBpd9|{5p2m%2G0T2QN==%T(1P&Gw5dRGg`vd#{0uTZG3<LTP?dtXe0{I*S^9}X)^YHcj`Tz{@01oH*2Mrnb0~G=a2M-
Df8TafC^Wg>i{}A;K1nuSb`UCj+0}2TP`2Pw11Q+fB9ufiv1`YWU^X(G=3lbI-
0}TNK2K)#J`2z;`0s;mA1pNH{{|EQ`0sR8~`~Cp}1pE8`1o_VN?D`4o{`>?21OEL2|NjO5{r~#{`}zwE7!4N%`TX?u`}q>~{Sy29^#J?y_VNA<1rQ7d01_7n1N-e02mLGv{UZt-
5fK~m2qgsw7x@zk9P<Di{s0;V1u6*w6a^0h{RsH_`w0N~4g~8D0Q&v=2>S*P5(yL+9vA2W74h{8<qQx23+npr{O$%56zc*50R{UI1`!4Y76up&0s#yN{R{x`2Lb-
;`S|GY{|EZ=<O&h<1OD;&^Y!xc>-hfy0t^2K2muTb;1T@L@bumO^yUEKBlP+a_Xh_BBo*!o?AZ1Q1sWO+5eoML78MNi8vpd~_zU&-
_~rZg000FD02BH6|Nj90`~3a{1Nr*`0Q?38{{jI50sjI0*XiO33f&Iv@A2*h`~&>`{RIU5`~CX>{pj=i^Y{1u{}KNJ`3f8Y2ov`B`}gz?-
1hSF)&TDG3Hk~C77_*b5(MV?1oG?$2od8J8|eM=2kr^^+W!I;{{8*={xuQzE&KTs1_$g201FcN6d3>q=kg5f=Liq$I0X0*0UQVq9Ty4i3;+xG^9uL~9t-
pN3<n1q5dQuW3hDL@2MiAU`T70<1o#6VGzkI`0sHv_{0#g13ibQ|{{9R6^$PUr4j&W-2le+92j&z9)(rvr3j)sQ4yfS%>hSXL_!0H}1nUL-
{rL_G1_t5*|M~>{`}_YW^xqcg5C{PH^bQFB2map%0MPXY{s0340|Nd2{Q?611O@&A|N8+21p)yB0R8d)_woq+<P#we{Qm?0|Nj5~1pog3?*stm`UKbY3orWy_3!rm|Ns8@>izl!?gRt*`UV2=039Is
>HG}#6bk(j5EA-34))s&4eA{Y;Pe6Q0Pp|*;{oT`1?vO-?(g{C<O0*%|K#fg{sj#R{nG>p3f>Oq1oZ(C1`-
Sq4+aYF?h_XI4h;ef4FLoO1P2WP?EA$17vlab3;g{I|N8L;2j>GU^ZWJu|N6Q12Ep$K{sRvJ1qk>A1@Z<7{}L1r1^pBU2mJm8<?a0e`V9g3^8g0Z7852D2LSrn-RkG`_XQ052Mq@c1n>9#2MG8K0q_
+ezwa2S|NIU82MYrD2l(z3{{H^|1pNF1`~ds}1pfm8`~Uw1{R0IA0P@-
o8tWVo7Tf#{`~&;{0|Ed70|5Q|{O<z&{to{74jdK*@E#=n2?qBF{{0LH{1F5L1NsvC0}&St==1pZ@#+8S+W+*l^yaqh>Z#-6(-
sI101X2D{{#vG2NDef6bu#n`wjyI4Fv@M2?xg$9rFVW2?gv31oq_q_T~Tm|MUz68tVBC0~-nm6d?QW*a`pq{Otw=`w{xr1p5OE|MCA21pojD5h@z}2L$o~2L%8D9}gb}1r7fQ2?hcO4-
5nU1OM<57Xkeh)AIS^^bztP>-
;Y20{{gE2mb;00r~L?78xQF4h9DT_2K>z2nG5K{OJDu_3!x$@C6C_0SOcP0QTth{Q?C1`vLp}0ssL2`~m|20|oy8|NaI40TTuR2kr?P6a@4d0{;H|{Qv#_0R#R00Q3O+?eYN*`~(B{5B3NF_ww!p0p
tJ+5d9Ja1`PTS5a9U)1pM>*=j;8~$N%o`5C{AT0|O5R^bQFA1M~j|@dF0*2m1F00qFD;`UD0F65{&}`2Fnm6a)qW3ltU%6Z!NL1_J{5`U(i%{t6QU1p*Hf0TBlY7W>!(-
`n@Z($VJW2mj>v@dX0!@Du9o0Sf;E1OfQ`1J?Qt1@sC0{R0923H}866B6<c5&{+a_yPV0^WF9Z`|cO@02TZS0sQm>0TKKK0s;u>0QB<$0Qds}{tNr=0`d6P8wv{#8x|k^?(+8h?ClHx{}c)N`}+d~`
~C#{{s;m81pfd40{;8_1^oQ|_6rH|=n4GZ4F~E81pNdA0RR60{R9L9`RMHl_4xt{2HgP&0rvO<{{jyE{s{i-0|o~G_X`345Bv-
n=H&<s=L0Pl7bp_@4jmvGBnAZx0O0)z^XdE&1NR{Y0t5sK8wdUl3jXs12Icw*1^fLN_x1|r=Lz=xClvh^4;lFc1Lyb*^#=#}_WAAm1NH^}`sDTX^8+Ca_AC$i@$UBg@9`M{_ZA823iImt`1St?_aGA
X{p<Vx>-!4z_6_^&`~dFx`~3z8?+Xq60R%D$1s(qzSb;H986x=t2<-
Y7`y&_)Of3sB?k;T#{<Ye*CK!P!LqUwJ8r=~01ri&Z2@<vXBP8)EI79OLh_x;02_X6Zwr~ni_3HEG#{dK``IQJ684Kj9DE%hoK^Hyn*ggmy<`>t(Cjt|$_MiVG7z|DS2gnW*(#ppG^3EwcKDqhd?G!
A>J=PE8&fDS~692#$(YqKK3J|Bx-838xtlb70Dmy9?E9~=J+$jY464=HJ>Ad0#m$@R|7C-9_4hRq&xdy`hCj$T%QUL<m_Zi?hxcA!_057BgArs0P7soin*S-
tqu|D$v88h@7_fa^lARspf0Qe_3bMk@e-G$f
"""


def _network() -> list[NDArray]:
    """The weights of a small network of ours (dedos_treino.py), in 8 bits: two convolutions and two layers."""
    raw, result, at = np.frombuffer(base64.b85decode("".join(WEIGHTS.split())), dtype=np.int8), [], 0
    for shape, scale in SHAPES:
        size = int(np.prod(shape))
        result.append(raw[at : at + size].reshape(shape).astype(np.float32) * scale)
        at += size
    return result


def read_digits(pictures: list[NDArray]) -> NDArray:
    """How likely each picture is each digit from 0 to 5, and none of them."""
    a, a0, b, b0, c, c0, d, d0 = _network()
    x = np.stack(pictures).astype(np.float32)[:, None]
    for kernel, bias in ((a, a0), (b, b0)):
        count, _, high, wide = x.shape
        out = np.zeros((count, len(kernel), high - 2, wide - 2), np.float32) + bias[None, :, None, None]
        for i in range(3):
            for j in range(3):
                out += np.einsum("ncyx,kc->nkyx", x[:, :, i : high - 2 + i, j : wide - 2 + j], kernel[:, :, i, j], optimize=True)
        out = np.maximum(out, 0)[:, :, : (high - 2) // 2 * 2, : (wide - 2) // 2 * 2]
        x = out.reshape(count, len(kernel), out.shape[2] // 2, 2, out.shape[3] // 2, 2).max(axis=(3, 5))
    last = np.maximum(x.reshape(len(x), -1) @ c.T + c0, 0) @ d.T + d0
    last = np.exp(last - last.max(axis=1, keepdims=True))
    return last / last.sum(axis=1, keepdims=True)


class Fingering:
    """A finger, the note it is of and the side of the note it is printed at."""

    def __init__(self, finger: int, side: str, head: Head):
        self.finger, self.side, self.head = finger, side, head
        self.symbol = head.lane.row.symbols[head.index]


def _a_long_line(dark: NDArray, box: tuple[int, int, int, int]) -> bool:
    """Whether what is in the box is a piece of a stem or of a bar line, which go on over or under it."""
    x, y, w, h = box
    more, start, end = round(0.4 * h), max(0, x + round(0.15 * w)), x + round(0.85 * w)
    ends = dark[max(0, y - more) : max(0, y), start:end], dark[y + h : y + h + more, start:end]
    return any(len(part) >= more / 2 and part.shape[1] > 0 and (part > 0).mean(axis=0).max() >= 0.9 for part in ends)  # noqa: PLR2004


def _by_itself(dark: NDArray, box: tuple[int, int, int, int]) -> bool:
    """Whether there is nothing as tall as it on either side, as there is in the number of a measure or in a word."""
    x, y, w, h = box
    wide = round(0.45 * h)
    sides = dark[max(0, y) : y + h, max(0, x - wide) : max(0, x - 1)], dark[max(0, y) : y + h, x + w + 1 : x + w + wide]
    return all((part > 0).any(axis=1).mean() < 0.55 for part in sides if part.size)  # noqa: PLR2004


def _in_pieces(lanes: list[Lane], gray: NDArray, dark: NDArray, kept: list[Digit], taken: list[Digit]) -> list[Digit]:
    """The digits which are in pieces, where a staff line went through them, or joined to each other, as in a chord: looked for
    where such a piece is, as tall as the others of the page."""
    usual = float(np.median([d.height / d.heads[0].lane.unit for d in kept]))
    found: list[Digit] = []
    for beside in sorted({d.side == "left" for d in kept}):
        for lane in lanes:
            tall = max(4, round(usual * lane.unit))
            for x, y, w, h in lane.pieces:  # type: ignore[attr-defined]
                centers = np.arange(y + tall / 2, max(y + h - tall / 2, y + tall / 2) + 1, 0.15 * tall) if h > tall else y + h / 2 + np.array([-0.4, -0.2, 0, 0.2, 0.4]) * tall
                for cy in centers:
                    for cx in x + w / 2 + (np.array([-0.3, -0.15, 0, 0.15, 0.3]) * tall if w < 0.6 * tall else np.array([-0.1, 0.1]) * tall):  # noqa: PLR2004
                        box = (round(cx - 0.3 * tall), round(cy - tall / 2), max(2, round(0.6 * tall)), tall)
                        digit = beside_a_note(box, lane, lane.chords, beside)  # type: ignore[attr-defined]
                        if digit is not None:
                            found.append(digit)
    if not found:
        return []
    for digit, chances in zip(found, read_digits([picture(gray, d.box) for d in found]), strict=True):
        digit.chances = chances
    found = sorted((d for d in found if d.value < 6 and d.chances.max() >= SURER and not _a_long_line(dark, d.box)), key=lambda d: -d.chances.max())  # noqa: PLR2004
    result: list[Digit] = []
    for digit in found:
        (x, y), high = digit.center, digit.height
        if digit.side != "left" and not _by_itself(dark, digit.box):
            continue
        if not any(abs(x - o.center[0]) < 0.7 * high and abs(y - o.center[1]) < 0.75 * high for o in [*taken, *result]):  # noqa: PLR2004
            result.append(digit)
    return [d for d in result if d.side == "left" or d.value != 3 or not _of_a_triplet(d, [*kept, *result])]  # noqa: PLR2004


def _of_a_triplet(digit: Digit, digits: list[Digit]) -> bool:
    """Whether a 3 is the one of a triplet: in the middle of three notes, and not in a row of digits like it."""
    head = digit.heads[0]
    symbols = [s for s in head.lane.row.symbols[: head.index + 1][::-1] if s.rhythm.startswith(("note", "rest"))][:2], [
        s for s in head.lane.row.symbols[head.index + 1 :] if s.rhythm.startswith(("note", "rest"))][:4]
    own = head.lane.row.symbols[head.index]
    length = re.match(r"note_(\d+)", own.rhythm)
    third = bool(length) and int(length[1]) % 3 == 0  # type: ignore[index]
    beamed = "beamContinue" in own.slur or any("beamContinue" in s.slur for s in symbols[0][:1])
    if not third and not beamed:
        return False
    # (a finger 3 may be there too: then there are two of them, and the one nearer to the note is the finger's)
    return not any(d is not digit and d.value == 3 and d.heads[0] is head and d.far > digit.far for d in digits)  # noqa: PLR2004


def _fingers(digits: list[Digit]) -> list[Digit]:
    """Those which are fingerings, of the digits found on the page: as tall as each other, enough of them, and not all the same."""
    # the same one may have been found from two staffs, or be both beside a note and over another one
    aside = sum(d.side == "left" for d in digits) - sum(d.side != "left" for d in digits)
    digits = sorted(digits, key=lambda d: ((d.side == "left") != (aside > 0), d.far))
    kept: list[Digit] = []
    for digit in digits:
        x, y = digit.center
        if not any(abs(x - k.center[0]) < 0.5 * digit.height and abs(y - k.center[1]) < 0.5 * digit.height for k in kept):  # noqa: PLR2004
            kept.append(digit)
    if not kept:
        return []
    tall = [d.height / d.heads[0].lane.unit for d in kept]
    usual = max(sorted(tall), key=lambda t: sum(abs(o / t - 1) < 0.12 for o in tall))  # noqa: PLR2004
    kept = [d for d, t in zip(kept, tall, strict=True) if abs(t / usual - 1) < ALIKE]
    kept = [d for d in kept if d.side == "left" or d.value != 3 or not _of_a_triplet(d, kept)]  # noqa: PLR2004
    values = [d.value for d in kept]
    if len(kept) < LEAST or len(set(values)) < 2 or max(values.count(v) for v in values) > MOST * len(values):  # noqa: PLR2004
        return []
    # (the numbers of the exercises, of the endings and of the measures: few in a line, and each where a measure begins)
    over = [d for d in kept if d.side != "left"]
    if set(d.value for d in over) == {1, 2} or (over and sum(map(_begins_a_measure, over)) > 0.75 * len(over)  # noqa: PLR2004
            and len(over) < 3 * len({id(d.heads[0].lane) for d in over})):  # noqa: PLR2004
        return [d for d in kept if d.side == "left"] if len(kept) - len(over) >= LEAST else []
    return kept


def _begins_a_measure(digit: Digit) -> bool:
    """Whether its note is the first one of a measure."""
    head = digit.heads[0]
    before = next((s.rhythm for s in head.lane.row.symbols[: head.index][::-1] if s.rhythm.startswith(("note", "rest")) or _is_bar(s.rhythm)), "barline")
    return _is_bar(before)


def _in_words(digit: Digit, words: Sequence[tuple[float, float, float, float]]) -> bool:
    """Whether it is a letter or a number of a text of the page (each one's left, top, right and bottom)."""
    x, y = digit.center
    return any(left <= x <= right and top <= y <= bottom for left, top, right, bottom in words)


def find_fingerings(lanes: list[Lane], image: NDArray, words: Sequence[tuple[float, float, float, float]] = ()) -> list[Fingering]:
    """The fingerings of a page, each with its note; none when there is any doubt that they are fingerings."""
    if not lanes:
        return []
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image  # noqa: PLR2004
    dark = lanes[0].dark  # type: ignore[attr-defined]
    digits = [digit for lane in lanes for digit in found_near(lane, gray, dark)]
    if not digits:
        return []
    for digit, chances in zip(digits, read_digits([d.picture for d in digits]), strict=True):  # type: ignore[attr-defined]
        digit.chances = chances
    sure = [d for d in digits if d.value < 6 and d.chances.max() >= SURE and not (d.value == 0 and d.box[2] > ROUND * d.box[3])]  # noqa: PLR2004
    result = []
    groups: dict[tuple[int, int, str], list[Digit]] = {}
    kept = _fingers([d for d in sure if not _in_words(d, words)])
    if len(kept) < GRAIN * len(digits):
        return []
    if kept:
        kept += [d for d in _in_pieces(lanes, gray, dark, kept, sure) if not _in_words(d, words)]
    for digit in kept:
        groups.setdefault((id(digit.heads[0].lane), digit.heads[0].chord, digit.side), []).append(digit)
    for (_, _, side), those in groups.items():
        if side == "left":
            result += [Fingering(d.value, side, d.heads[0]) for d in those]
            continue
        # (the ones of a chord, one over the other: the one on top is of the highest note)
        those.sort(key=lambda d: d.box[1])
        heads = sorted(those[0].heads, key=lambda h: h.y)
        if len(those) > len(heads):
            those = those[-len(heads) :] if side == "above" else those[: len(heads)]
        heads = heads[: len(those)] if side == "above" else heads[-len(those) :]
        result += [Fingering(d.value, side, h) for d, h in zip(those, heads, strict=True)]
    if result:
        eprint("Fingerings:", len(result), "of", len(digits), "places")
    return result


def put_fingerings(fingerings: list[Fingering]) -> bool:
    """Each finger goes to its note, for the score to have it there; one of a note which was read again as another is left out."""
    for one in fingerings:
        if one.side == "above" and getattr(one.symbol, "melodraft_number", "").rstrip(".") == str(one.finger):
            continue  # (the number of an exercise)
        symbols, symbol = one.head.lane.row.symbols, one.symbol
        if not any(symbol is other for other in symbols):
            lane = one.head.lane
            near = [(abs(at - one.head.x), i) for at, i in Lane(lane.system, _Row(lane.row.staff, symbols, lane.row.lean), lane.hand).played if symbols[i].pitch == symbol.pitch]
            if not near or min(near)[0] > 3 * lane.unit:
                continue
            symbol = symbols[min(near)[1]]
        if not hasattr(symbol, "melodraft_fingers"):
            symbol.melodraft_fingers = []  # type: ignore[attr-defined]
        if (one.finger, one.side) not in symbol.melodraft_fingers:  # type: ignore[attr-defined]
            symbol.melodraft_fingers.append((one.finger, one.side))  # type: ignore[attr-defined]
    return bool(fingerings)
'''

STAFF_PARSING_L35B = [
    ('from homr.exercises import find_numbers, put_numbers, signs_of_numbers  # Melodraft L42c\n',
     'from homr.exercises import find_numbers, put_numbers, signs_of_numbers  # Melodraft L42c\n'
     'from homr.fingerings import find_fingerings, put_fingerings, straighten  # Melodraft L35b\n'),
    ('from homr.point_mapping import PointMapping,',
     'from homr.printed_texts import find_texts, lanes_of, put_texts, wordy  # Melodraft L35b\nfrom homr.point_mapping import PointMapping,'),
    ('    inherited_times: list[tuple[str, str] | None] | None = None,  # Melodraft L42\n',
     '    inherited_times: list[tuple[str, str] | None] | None = None,  # Melodraft L42\n'
     '    read_texts: Callable[[], tuple[list, str]] | None = None,  # Melodraft L35b\n'),
    ("""        exercises, others = [], []
""", """        exercises, others = [], []
    boxes, known, texts, fingerings, lanes = [], "", [], [], []  # Melodraft L35b
    try:
        lanes = straighten(lanes_of(systems), image)
        if read_texts is not None:
            boxes, known = read_texts()
        texts = find_texts(lanes, image, boxes, known)
    except Exception as e:  # noqa: BLE001 (a score without its texts, not no score)
        eprint("The texts of the staffs could not be read:", repr(e))
    try:
        fingerings = find_fingerings(lanes, image, wordy(boxes))
    except Exception as e:  # noqa: BLE001
        eprint("The fingerings could not be read:", repr(e))
"""),
    ("""    if put_numbers(exercises) or completed or dropped:  # Melodraft L42c: the numbers last, on the symbols which are left
        voices = put_together()
""", """    changed = put_numbers(exercises) or completed or dropped  # Melodraft L42c: the numbers last, on the symbols which are left
    try:
        changed = put_texts(texts) or changed  # Melodraft L35b
        changed = put_fingerings(fingerings) or changed
    except Exception as e:  # noqa: BLE001
        eprint("The texts and the fingerings could not be put in the score:", repr(e))
    if changed:
        voices = put_together()
"""),
]

MAIN_L35B = [
    ('from homr.title_detection import detect_title, download_ocr_weights\n',
     'from homr.printed_texts import read_in_background  # Melodraft L35b\nfrom homr.title_detection import detect_title, download_ocr_weights\n'),
    ("""        transformer_config = Config()
        transformer_config.use_gpu_inference""", """        words = None if config.read_staff_positions else read_in_background(image, [staff for row in multi_staffs for staff in row.staffs])  # Melodraft L35b

        def read_texts() -> tuple[list, str]:  # Melodraft L35b: and the tempo over the first staff, which is in the score already
            tempo = getattr(title_future.result(60), "tempo", None) or {}
            return words.result(120), tempo.get("words", "")

        transformer_config = Config()
        transformer_config.use_gpu_inference"""),
    ("""            inherited_times=inherited_times,  # Melodraft L42
        )
""", """            inherited_times=inherited_times,  # Melodraft L42
            read_texts=read_texts if words is not None else None,  # Melodraft L35b
        )
"""),
]

MODEL_L35B = [
    ("""    text: str
    time: int = 0
""", """    text: str
    time: int = 0
    staff: int = 0  # Melodraft L35b: a text of a staff, which is not a number of an exercise
    placement: str = "above"
    italic: bool = False
"""),
]

BUILDER_L35B = [
    ("""                    self.measure.items.append(m.Words(symbol.melodraft_number, self.time))
""", """                    self.measure.items.append(m.Words(symbol.melodraft_number, self.time))
                for text, staff, above, italic in getattr(symbol, "melodraft_texts", ()):  # Melodraft L35b
                    self.measure.items.append(m.Words(text, self.time, staff, "above" if above else "below", italic))
"""),
    ("""        slurs, beam = split_slur_and_beam(symbol.slur)
""", """        note.melodraft_fingers = getattr(symbol, "melodraft_fingers", ())  # Melodraft L35b
        slurs, beam = split_slur_and_beam(symbol.slur)
"""),
]

WRITER_L35B = [
    ("""        if isinstance(item, m.Dynamics | m.OctaveShift):
""", """        if isinstance(item, m.Dynamics | m.OctaveShift) or (isinstance(item, m.Words) and item.staff):  # Melodraft L35b
"""),
    ("""    return (item.start, 1) if isinstance(item, m.Note) else (item.time, 0)
""", """    if isinstance(item, m.Words) and item.staff:  # Melodraft L35b: after the attributes, which are one element
        return (item.time, 0.5)
    return (item.start, 1) if isinstance(item, m.Note) else (item.time, 0)
"""),
    ("""    if not any(parts) and not note.has_tremolo:
        return
""", """    fingers = getattr(note, "melodraft_fingers", ()) if note.pitch is not None else ()  # Melodraft L35b
    if not any(parts) and not note.has_tremolo and not fingers:
        return
"""),
    ("""    if note.articulations:
        articulations = _sub(xml, "articulations")
""", """    if fingers:  # Melodraft L35b
        technical = _sub(xml, "technical")
        for finger, side in fingers:
            _sub(technical, "fingering", finger, **({"placement": side} if side != "left" else {}))
    if note.articulations:
        articulations = _sub(xml, "articulations")
"""),
    ("""    direction = _sub(parent, "direction", placement="above")
    text = {"font-size": "14", "font-weight": "bold"}
""", """    direction = _sub(parent, "direction", placement=words.placement)
    if words.staff:  # Melodraft L35b
        _sub(_sub(direction, "direction-type"), "words", words.text, **({"font-style": "italic"} if words.italic else {}))
        _sub(direction, "staff", words.staff)
        return
    text = {"font-size": "14", "font-weight": "bold"}
"""),
]

HIDDEN_STAFFS = r'''# Melodraft L32b: the part of each staff, when a page does not show all of them (docs/LEVE-REGISTRO.md, L32b)
"""
Which part of the score each staff is, on a page which hides the staffs with nothing to play: by the name printed beside it,
by its clef and by the order of the parts, which is always the same. The staffs of a system always play together, also when
nothing tells which of the parts they are. The parts are kept from a page to the next.
"""

import copy
import math
import re
import unicodedata
import xml.etree.ElementTree as ET
from collections import Counter
from collections.abc import Callable
from fractions import Fraction

import numpy as np

from homr.model import MultiStaff, Staff
from homr.simple_logging import eprint
from homr.transformer.vocabulary import EncodedSymbol, octaves_of_clef

SURE = 0.8  # how sure the reader of the texts has to be of a name
SAME, SHORT, NEAR = 10.0, 6.0, 4.0  # the same name; the short form of the long one; one letter apart
OTHER = -8.0  # the names of two parts
UNLIKE = -3.0  # a name which is not like the long one the part began with: its short form may be any ("E.H." of "Cor anglais")
CLEF, OTHER_CLEF = 2.0, -1.5
SMALL = 0.82  # how tall a small staff is at most, of the others on the page
NEW = -4.0  # a part which was not seen before
SIZE = -2.5  # small staffs, as those of the cues, and those of the usual size
HANDS = -3.0  # a piano shown with one of its staffs, or one whose brace was not seen
LONGEST_SLUR = 8  # measures: one still open after these has lost its end
NUMERALS = {"i": 1, "l": 1, "ii": 2, "ll": 2, "il": 2, "li": 2, "iii": 3, "lll": 3, "iv": 4, "lv": 4, "v": 5}
VOICES = {"s", "a", "t", "b"}

Said = tuple[str, str]  # a name to compare with others: its letters, and its number


def _players() -> set[str]:
    from homr.title_detection import _PLAYERS  # noqa: PLC0415

    return _PLAYERS


def said(text: str) -> Said | None:
    """What is printed beside a staff, when it may be a name: "Vlns. II" is ("vlns", "2"). None for a number alone."""
    plain = "".join(c for c in unicodedata.normalize("NFKD", text.lower()) if not unicodedata.combining(c))
    plain = re.sub(r"(\d)(?:st|nd|rd|th)\b", r"\1 ", plain)
    plain = re.sub(r"\bv[1|!](?=\.? ?\d|[a-z])", "vl", plain)  # ("V1.2", which is "Vl. 2")
    letters, number = "", ""
    for word in re.findall(r"[a-z]+|\d+|[|!]+", plain):
        if word.isdigit():
            number += word
        elif letters and (numeral := NUMERALS.get(re.sub(r"[|!]", "l", word))):
            number += str(numeral)
        elif word.isalpha():
            glued = re.fullmatch(r"([a-z]{2,}?)([il]{1,3})", word)  # ("Violinll")
            if glued and word not in _players() and glued[1] in _players() and not letters:
                letters, number = letters + glued[1], number + str(NUMERALS[glued[2]])
            else:
                letters += word
    if len(letters) < 2 and (letters not in VOICES or number):  # noqa: PLR2004
        return None
    return letters, number


def _folded(letters: str) -> str:
    """The letters, with those which are read one for the other made one."""
    return letters.replace("i", "l").replace("j", "l").replace("o", "c").replace("e", "c").replace("rn", "m")


def _apart(a: str, b: str) -> int:
    """How many letters have to be changed, added or left out to go from one word to the other."""
    row = list(range(len(b) + 1))
    for i, x in enumerate(a):
        last, row[0] = row[0], i + 1
        for j, y in enumerate(b):
            last, row[j + 1] = row[j + 1], min(row[j + 1] + 1, row[j] + 1, last + (x != y))
    return row[-1]


def _is_short(short: str, name: str) -> bool:
    """Whether it has letters of the name, in their order and from the first on: "vlns" of "violins"."""
    left = iter(name)
    return short[0] == name[0] and len(short) < len(name) and all(letter in left for letter in short)


def alike(name: Said, other: Said, long: bool) -> float:
    """How much two names are one (0 when it can't be told). long: the other is the one a score begins with, in full."""
    if name[1] and other[1] and name[1] != other[1]:
        return OTHER
    less = 0.0 if name[1] == other[1] else 3.0
    if name[0] == other[0]:
        return SAME - less
    a, b = _folded(name[0]), _folded(other[0])
    known = name[0] in _players() and other[0] in _players()
    if a == b:
        return (SAME if not known else NEAR) - less
    if _is_short(name[0], other[0]) or (not long and _is_short(other[0], name[0])):
        return SHORT - less
    if long:
        return UNLIKE
    if known:
        return OTHER
    apart = _apart(a, b)
    if apart == 1 and min(len(a), len(b)) >= 4:  # noqa: PLR2004
        return NEAR - less
    return OTHER if apart > max(1, 0.3 * max(len(a), len(b))) else 0.0


class Part:
    """A part of the score, as the pages read so far have shown it."""

    def __init__(self, grand: bool):
        self.grand = grand
        self.names: dict[tuple[Said, bool], tuple[str, float]] = {}  # with whether it was in the first system of the score
        self.clefs: set[tuple[str, ...]] = set()
        self.small: bool | None = None
        self.clef: list[EncodedSymbol] = []  # to begin a system where it is hidden with
        self.time: tuple[str, str] | None = None  # in force at the end of the page before

    def written(self, long: bool | None = None) -> tuple[str, float]:
        """Its name as it is printed, and how sure that is."""
        texts = [(sure, len(text), text) for (_, first), (text, sure) in self.names.items() if long is None or first == long]
        sure, _, text = max(texts, default=(0.0, 0, ""))
        return text, sure


class Cast:
    """The parts of a score, in their order, and those which each page read so far has."""

    def __init__(self, goes_on: bool = False, several: bool = False) -> None:
        self.goes_on = goes_on  # from another conversion, of the pages before
        self.several = several or goes_on  # whether there are other pages
        self.parts: list[Part] = []
        self.pages: list[list[Part]] = []
        self.first: list[int] = []  # the parts of the first system of the score

    def times(self, given: list[tuple[str, str] | None] | None = None) -> list[tuple[str, str] | None] | None:
        """The time signature each part of the last page goes on in. given: those of the parts in their order, on the first."""
        if len(self.pages) <= 1:
            return given
        known = {part.time for part in self.parts if part.time}
        return [part.time or (next(iter(known)) if len(known) == 1 else None) for part in self.pages[-1]]

    def needs_names(self, sizes: list[int]) -> bool:
        """Whether the names beside the staffs of a page may say something. sizes: how many staffs each of its systems has."""
        return max([len(self.parts), *sizes]) > 1 and (self.several or len(set(sizes)) > 1)

    def ends_in(self, times: list[tuple[str, str] | None]) -> None:
        for part, time in zip(self.pages[-1], times, strict=False):
            part.time = time or part.time


class _Shown:
    """A staff of a system, with what tells which part it is."""

    def __init__(self, staff: Staff, clef: list[EncodedSymbol], beside: tuple[str, float], small: bool = False):
        self.grand, self.clef, self.small = staff.is_grandstaff, clef, small
        self.clefs = tuple(s.rhythm for s in clef if s.rhythm != "chord")
        self.text, self.sure = beside
        self.said = said(self.text) if self.sure >= SURE else None


def text_beside(staff: Staff, boxes: list) -> tuple[str, float]:
    """The text to the left of a staff, at its height (the lines of text of the page which are beside a staff)."""
    unit, first, last = float(staff.average_unit_size), staff.grid[0].y[0], staff.grid[0].y[-1]
    if staff.is_grandstaff:
        unit = float(staff.grid[0].y[4] - staff.grid[0].y[0]) / 4
    own = [
        box
        for box in boxes
        if getattr(box, "beside", False) and box.right <= staff.min_x + 2 * unit
        and first - unit < (box.top + box.bottom) / 2 < last + unit and re.search(r"[^\W\d_]", box.text)
    ]
    if not own:
        return "", 0.0
    own = [box for box in own if getattr(box, "sure", 0.0) >= SURE] or own  # (not the ends of a brace, taken for a letter)
    own.sort(key=lambda box: (round((box.top + box.bottom) / 2 / (1.2 * unit)), box.left))
    return " ".join(box.text.strip() for box in own), float(min(getattr(box, "sure", 0.0) for box in own))


def _fits(staff: _Shown, part: Part) -> float:
    score = 1.0 if staff.grand == part.grand else HANDS
    if staff.small != (part.small or False):
        score += SIZE
    if staff.said and part.names:
        later = [alike(staff.said, name, False) for name, long in part.names if not long]
        first = [alike(staff.said, name, True) for name, long in part.names if long]
        # (a name as it was printed before says more than the long one)
        score += max(later) if later and max(later) != 0 else max([*later, *first])
    if staff.clefs and part.clefs and staff.grand == part.grand:
        score += CLEF if staff.clefs in part.clefs else OTHER_CLEF
    return score


def _align(system: list[_Shown], parts: list[Part]) -> list[int | None]:
    """The part of each staff, in their order; None for a part which was not there before. Among equals, the upper ones."""
    n, m = len(system), len(parts)
    fits = [[_fits(staff, part) for part in parts] for staff in system]
    best = np.zeros((n + 1, m + 1))
    for i in range(n - 1, -1, -1):
        best[i, m] = NEW + best[i + 1, m]
        for j in range(m - 1, -1, -1):
            best[i, j] = max(best[i, j + 1], best[i + 1, j] + NEW, best[i + 1, j + 1] + fits[i][j])
    result: list[int | None] = []
    i = j = 0
    while i < n:
        if j < m and best[i, j] == best[i + 1, j + 1] + fits[i][j]:
            result.append(j)
            i, j = i + 1, j + 1
        elif j < m and best[i, j] == best[i, j + 1]:
            j += 1
        else:
            result.append(None)
            i += 1
    return result


def _before(new: _Shown, part: Part) -> bool:
    """Whether a new part goes over one which was not beside it: "Vln. 1" over "Vln. 2", and a higher clef over a lower."""
    if new.said and part.names:
        for name, _ in part.names:
            if name[0] == new.said[0] and name[1] and new.said[1]:
                return new.said[1] < name[1]
    order = {"clef_G": 0, "clef_C": 1, "clef_F": 2}
    mine, its = ([order.get(clef[:6], 1) for clef in clefs] for clefs in (new.clefs, next(iter(part.clefs), ())))
    return bool(mine and its and mine[0] < its[0])


def _learn(part: Part, staff: _Shown, long: bool) -> None:
    part.small = staff.small if part.small is None else part.small
    if staff.said:
        key = (staff.said, long)
        if staff.sure > part.names.get(key, ("", 0.0))[1]:
            part.names[key] = (" ".join(staff.text.split()), staff.sure)
    if staff.clefs:
        part.clefs.add(staff.clefs)
        part.clef = part.clef or [EncodedSymbol(s.rhythm, s.pitch, s.lift, s.articulation, s.slur, s.position) for s in staff.clef]


def _cast_system(system: list[_Shown], cast: Cast, long: bool) -> list[Part]:
    """The parts of a system, the new ones put in the cast."""
    places = _align(system, cast.parts)
    parts, result, at = cast.parts, [], 0
    known = list(parts)
    for i, (staff, place) in enumerate(zip(system, places, strict=True)):
        if place is not None:
            part = known[place]
            at = next(k for k, one in enumerate(parts) if one is part) + 1
        else:
            until = next((known[p] for p in places[i + 1 :] if p is not None), None)
            while at < len(parts) and parts[at] is not until and not _before(staff, parts[at]):
                at += 1
            part = Part(staff.grand)
            parts.insert(at, part)
            at += 1
        _learn(part, staff, long)
        result.append(part)
    return result


def _trust(systems: list[list[_Shown]], cast: Cast, first: bool) -> None:
    """Leaves out what is beside a staff and is no name of a part, as the number or the title of an exercise."""
    count = Counter(said for row in systems for said in {staff.said for staff in row if staff.said})
    names = {one for part in cast.parts for one in part.names}
    names |= {(staff.said, True) for staff in systems[0] if first and staff.said}
    for i, row in enumerate(systems):
        letters = {staff.said for staff in row if staff.said and len(staff.said[0]) == 1}
        for staff in row:
            if not staff.said:
                continue
            if len(staff.said[0]) == 1:
                known = len(letters) > 1 or any(alike(staff.said, *name) > 0 for name in names)
            else:
                known = count[staff.said] > 1 or staff.said[0] in _players() or (first and i == 0)
                known = known or any(alike(staff.said, *name) > 0 for name in names)
            if not known:
                staff.said = None


def cast_page(
    staffs: list[MultiStaff], leading_clefs: Callable[[Staff], list[EncodedSymbol]], beside: Callable[[], list], cast: Cast
) -> list[tuple[int, ...]]:
    """
    The parts which the staffs of each system are, as places among the parts of the page: those of the cast which it shows.
    The systems with the most staffs go first, as they say the most about the parts.
    """
    if len(cast.parts) < 2 and all(len(row.staffs) == 1 for row in staffs):  # noqa: PLR2004  (one part alone)
        cast.parts = cast.parts or [Part(staffs[0].staffs[0].is_grandstaff)]
        _learn(cast.parts[0], _Shown(staffs[0].staffs[0], leading_clefs(staffs[0].staffs[0]), ("", 0.0)), False)
        cast.first = [0]
        cast.pages.append(list(cast.parts))
        return [(0,)] * len(staffs)
    clefs = [[leading_clefs(staff) for staff in row.staffs] for row in staffs]
    boxes = beside()  # (after the staffs are read, as it waits for the texts, which are read along with them)
    tall = {id(staff): float(staff.grid[0].y[4] - staff.grid[0].y[0]) for row in staffs for staff in row.staffs}
    usually = float(np.median(list(tall.values())))
    systems = [
        [
            _Shown(staff, its, text_beside(staff, boxes), tall[id(staff)] < SMALL * usually)
            for staff, its in zip(row.staffs, own, strict=True)
        ]
        for row, own in zip(staffs, clefs, strict=True)
    ]
    first = not cast.pages and not cast.goes_on  # (the first system has the names in full)
    _trust(systems, cast, first)
    order = sorted(range(len(systems)), key=lambda i: (-len(systems[i]), i))
    of: dict[int, list[Part]] = {}
    for i in order:
        of[i] = _cast_system(systems[i], cast, first and i == 0)
    shown = [part for part in cast.parts if any(part is one for row in of.values() for one in row)]
    cast.pages.append(shown)
    if first:
        cast.first = [next(k for k, part in enumerate(shown) if part is one) for one in of[0]]
    result = [tuple(next(k for k, part in enumerate(shown) if part is one) for one in of[i]) for i in range(len(systems))]
    if any(len(slots) < len(cast.parts) for slots in result):
        eprint("The parts of the score:", [part.written() for part in cast.parts], "and of the systems of this page:",
               [tuple(next(k for k, part in enumerate(cast.parts) if part is one) for one in of[i]) for i in range(len(systems))])
    return result


def usual(shown: list[list[EncodedSymbol]]) -> list[EncodedSymbol]:
    """The staff of a system whose bar lines most of the others have too, for the rests of those which are hidden."""
    bars = [sum("barline" in s.rhythm or "repeat" in s.rhythm for s in symbols) for symbols in shown]
    return shown[bars.index(max(bars, key=lambda count: (bars.count(count), -bars.index(count))))]


def close_slurs(root: ET.Element) -> bool:
    """
    Drops the slurs which would go on to an end that is not theirs, and says if there were any. One over a measure of
    rest: when it goes on to the next system, and the part is hidden there, it would go over all of its rests to its next
    note (and the end of one which began before them). And one whose end was not read, as when a tie is taken for a slur:
    it would go to the end of the next, 22 measures later in a concerto. An end is the one of the last that began. Two
    that begin in one measure stay, as nothing tells which is wrong, and the last of a part, which can end in the next
    pages of a long PDF.
    """
    dropped = False
    for part in root.findall("part"):
        begun: dict[str, list[tuple[int, ET.Element, ET.Element]]] = {}
        drop: list[tuple[int, ET.Element, ET.Element]] = []
        lost: list[tuple[int, ET.Element, ET.Element]] = []
        latest: dict[str, ET.Element] = {}
        followed: dict[int, int] = {}  # where the next begins, by the id of a slur
        rested: set[str] = set()  # the numbers of the slurs which none has begun with since the rests
        for at, measure in enumerate(part.findall("measure")):
            notes = measure.findall("note")
            silent = bool(notes) and all(note.find("rest[@measure='yes']") is not None for note in notes)
            for open_ones in begun.values():
                while open_ones and (silent or at - open_ones[0][0] > LONGEST_SLUR):
                    lost.append(open_ones.pop(0))
                    if silent:
                        drop.append(lost.pop())
            if silent:
                rested = {"1", "2"}
            for note in notes:
                for notations in note.findall("notations"):
                    for slur in sorted(notations.findall("slur"), key=lambda one: one.get("type") == "start"):
                        number = slur.get("number", "1")
                        if slur.get("type") == "start":
                            if number in latest:
                                followed[id(latest[number])] = at
                            latest[number] = slur
                            begun.setdefault(number, []).append((at, notations, slur))
                            rested.discard(number)
                        elif begun.get(number):
                            begun[number].pop()
                        elif number in rested:
                            drop.append((at, notations, slur))
        lost.extend(one for open_ones in begun.values() for one in open_ones)
        drop.extend(one for one in lost if followed.get(id(one[2]), -1) > one[0])
        dropped = dropped or bool(drop)
        for _, notations, slur in drop:
            notations.remove(slur)
        for note in part.iter("note") if drop else ():
            for notations in note.findall("notations"):
                if not len(notations):
                    note.remove(notations)
    return dropped


def names_of(cast: Cast, names: tuple | list) -> list[tuple[str, str]]:
    """The names of the parts of the first page. names: those read beside its first system, when that has the most staffs."""
    from homr.title_detection import _part_name  # noqa: PLC0415

    page = cast.pages[0]
    result = [("", "")] * len(page)
    if len(names) == len(cast.first):
        for k, name in zip(cast.first, names, strict=True):
            result[k] = name
    for k, part in enumerate(page):
        if not result[k][0] and (k not in cast.first or (not names and len(cast.first) < len(page))):
            result[k] = (_part_name(*part.written(True)) or _part_name(*part.written()), "")
    return result


def _length(measure: ET.Element, divisions: int) -> Fraction:
    at = end = 0
    for item in measure:
        long = int(item.findtext("duration") or 0)
        if item.tag == "backup":
            at -= long
        elif item.tag == "forward" or (item.tag == "note" and item.find("chord") is None):
            at += long
        end = max(end, at)
    return Fraction(end, divisions)


def _silent(page: list[ET.Element], part: Part) -> ET.Element:
    """A part with a rest in each measure of a page which does not show it, along the parts of the page."""
    like = max(page, key=lambda one: len(one.findall("measure")))
    lengths: list[Fraction] = []
    for one in page:
        divisions = 1
        for i, measure in enumerate(one.findall("measure")):
            divisions = int(measure.findtext("attributes/divisions") or divisions)
            long = _length(measure, divisions)
            lengths[i:] = [max(long, lengths[i]), *lengths[i + 1 :]] if i < len(lengths) else [long]
    lengths = [long or Fraction(4) for long in lengths]
    divisions = math.lcm(*(long.denominator for long in lengths))
    result = ET.Element("part")
    for number, (measure, long) in enumerate(zip(like.findall("measure"), lengths, strict=False)):
        new = ET.SubElement(result, "measure", measure.attrib)
        attributes = None
        if number == 0:
            attributes = ET.Element("attributes")
            ET.SubElement(attributes, "divisions").text = str(divisions)
        rested = False

        def rest(into: ET.Element = new, long: Fraction = long) -> None:
            for staff in (1, 2) if part.grand else (1,):
                if staff == 2:  # noqa: PLR2004
                    ET.SubElement(ET.SubElement(into, "backup"), "duration").text = str(int(long * divisions))
                note = ET.SubElement(into, "note")
                ET.SubElement(note, "rest", measure="yes")
                ET.SubElement(note, "duration").text = str(int(long * divisions))
                ET.SubElement(note, "voice").text = str(4 * staff - 3)
                if part.grand:
                    ET.SubElement(note, "staff").text = str(staff)

        for item in measure:
            if item.tag is ET.Comment and str(item.text).strip().startswith("img"):
                new.append(copy.deepcopy(item))
            elif item.tag == "print" or (item.tag == "barline" and item.get("location") == "left"):
                new.append(copy.deepcopy(item))
            elif item.tag == "attributes":
                signs = [copy.deepcopy(sign) for sign in item if sign.tag in ("key", "time")]
                if rested and signs:
                    ET.SubElement(new, "attributes").extend(signs)
                elif not rested:
                    attributes = ET.Element("attributes") if attributes is None and signs else attributes
                    if attributes is not None:
                        attributes.extend(signs)
            elif item.tag in ("note", "backup", "forward") and not rested:
                rested = True
                if attributes is not None:
                    new.append(attributes)
                if number == 0:
                    if part.grand:
                        ET.SubElement(attributes, "staves").text = "2"
                    for k, clef in enumerate([c for c in part.clef if c.rhythm.startswith("clef")]):
                        _clef(attributes, clef.rhythm, k + 1 if part.grand else 0)
                rest()
            elif item.tag == "barline":
                new.append(copy.deepcopy(item))
        if not rested:
            rest()
    return result


def _clef(attributes: ET.Element, rhythm: str, staff: int) -> None:
    clef = ET.SubElement(attributes, "clef", **({"number": str(staff)} if staff else {}))
    ET.SubElement(clef, "sign").text = rhythm.split("_")[1][0]
    ET.SubElement(clef, "line").text = rhythm.split("_")[1][1]
    if octaves_of_clef(rhythm):
        ET.SubElement(clef, "clef-octave-change").text = str(octaves_of_clef(rhythm))


def with_every_part(paths: list[str], cast: Cast, told: bool) -> None:
    """
    Each page's file with all the parts of the score, in the same order: homr joins the pages by the order of their parts
    alone. told: say what is printed beside each part too, for the app, which joins the pieces of a long PDF.
    """
    from homr.music_xml_generator import build_part_list, name_parts  # noqa: PLC0415
    from homr.relieur import parse_with_comments  # noqa: PLC0415
    from homr.title_detection import _part_name  # noqa: PLC0415

    if len(cast.pages) != len(paths):
        return
    for number, (path, page) in enumerate(zip(paths, cast.pages, strict=True)):
        every = len(page) == len(cast.parts)
        if every and not (told and number == 0 and len(cast.parts) > 1):
            continue
        tree = parse_with_comments(path)
        root = tree.getroot()
        old = root.findall("part")
        if len(old) != len(page):
            continue
        listed, about = root.find("part-list"), root.findall("part-list/score-part")
        fresh = build_part_list([part.grand for part in cast.parts])
        names = [_part_name(*part.written(True)) or _part_name(*part.written()) for part in cast.parts]
        name_parts(fresh, [("" if any(part is one for one in page) else name, "") for part, name in zip(cast.parts, names, strict=True)])
        if not every:
            for one in [*old, *about]:
                (root if one.tag == "part" else listed).remove(one)
        for k, (part, new) in enumerate(zip(cast.parts, fresh.findall("score-part"), strict=True)):
            at = next((i for i, one in enumerate(page) if one is part), None)
            if not every:
                body = _silent(old, part) if at is None else old[at]
                if at is not None:
                    new = _renumbered(about[at], f"P{k + 1}", k + 1)  # noqa: PLW2901
                body.set("id", f"P{k + 1}")
                listed.append(new)
                root.append(body)
            else:
                new = about[k]  # noqa: PLW2901
            texts = sorted({text for (_, long), (text, _) in part.names.items() if not long})
            if told and number == 0 and len(cast.parts) > 1 and texts:
                new.insert(0, ET.Comment(" beside: " + " | ".join(re.sub(r"[-|<>&]+", " ", text) for text in texts) + " "))
        tree.write(path, encoding="UTF-8", xml_declaration=True)


def _renumbered(about: ET.Element, name: str, channel: int) -> ET.Element:
    about.set("id", name)
    for one in about.iter():
        if one.tag in ("score-instrument", "midi-instrument"):
            one.set("id", name + "-I1")
        elif one.tag == "midi-channel":
            one.text = str(channel)
    return about
'''

MARK_L32B = '# Melodraft L32b'

STAFF_PARSING_L32B = [
    ('import math\n', 'import math\nimport re  # Melodraft L32b\n'),
    ('from homr.long_rests import count_long_rests, with_thick_bars  # Melodraft L44b\n',
     'from homr.hidden_staffs import Cast, cast_page, usual  # Melodraft L32b\n'
     'from homr.long_rests import count_long_rests, long_rest, with_thick_bars  # Melodraft L44b\n'),
    ("""    read_texts: Callable[[], tuple[list, str]] | None = None,  # Melodraft L35b
) -> list[list[EncodedSymbol]]:
""", """    read_texts: Callable[[], tuple[list, str]] | None = None,  # Melodraft L35b
    cast: Cast | None = None,  # Melodraft L32b: the parts of the pages before
) -> list[list[EncodedSymbol]]:
"""),
    ("""    if len({len(staff.staffs) for staff in staffs}) > 1:
        # The voices are read across systems, a system with fewer staffs hides some
        assigned = _assign_parts(staffs)
        if assigned is None:
            eprint("The layout changes on the page, reading every staff on its own")
            staffs = [single for staff in staffs for single in staff.break_apart()]
            parts = [(0,)] * len(staffs)
        else:
            eprint("Staffs are hidden in some systems, parts of the systems:", assigned)
            parts = assigned
    # For simplicity we call every staff in a multi staff a voice,
    # even if it's part of a grand staff.
    number_of_voices = max(len(staff.staffs) for staff in staffs)
    layout = next(_layout(row) for row in staffs if len(row.staffs) == number_of_voices)
""", """    lines: list[tuple[list, str]] = []  # Melodraft L32b: the lines of text of the page, once they are read

    def texts_beside() -> list:
        if read_texts is not None:
            try:
                lines.append(read_texts())
            except Exception as e:  # noqa: BLE001
                eprint("The names beside the staffs could not be read:", repr(e))
        return lines[0][0] if lines else []

    cast = cast or Cast()
    parts = cast_page(staffs, lambda staff: _leading_signs(read(staff), ("clef",)), texts_beside, cast)
    inherited_times = cast.times(inherited_times)
    # For simplicity we call every staff in a multi staff a voice,
    # even if it's part of a grand staff.
    layout = [part.grand for part in cast.pages[-1]]
    number_of_voices = len(layout)
"""),
    ("""            boxes, known = read_texts()
""", """            boxes, known = lines[0] if lines else read_texts()  # Melodraft L32b
            boxes = [box for box in boxes if not getattr(box, "beside", False)]
"""),
    ("""                symbols = _measure_rests_like(shown[0], layout[voice], clefs)
""", """                symbols = _measure_rests_like(usual(shown), layout[voice], clefs)  # Melodraft L32b
"""),
    ("""            for i, position in enumerate(positions):
                if i > 0:
                    result.append(EncodedSymbol("chord"))
                result.append(EncodedSymbol("measureRest", position=position))
            in_measure = True
""", """            many = re.fullmatch(r"rest_(\\d+)m", symbol.rhythm)  # Melodraft L32b
            result.extend(long_rest(int(many[1]) if many else 1, is_grandstaff))
            in_measure = True
"""),
    ("""    positions = ["upper", "lower"] if is_grandstaff else ["upper"]
    result: list[EncodedSymbol] = list(clefs or [])
""", """    result: list[EncodedSymbol] = list(clefs or [])
"""),
]

PRINTED_TEXTS_L32B = [
    ("""    if not lines:
        return []
    read = reader.recognize_txt(reader.crop_text_regions(image, np.stack([corners for _, corners in lines])))
    for (one, _), text, sure in zip(lines, read.txts or (), read.scores or (), strict=False):
        one.text, one.sure = text, float(sure)  # type: ignore[attr-defined]
    return [one for one, _ in lines if one.text.strip()]
""", """    return _read(lines, image, reader) + (read_names(image, reader, staffs) if names else [])  # Melodraft L32b
"""),
    ("""def read_page(image: NDArray, reader: RapidOCR, staffs: list[Staff]) -> list[TextBox]:
""", """def _is_beside(box: TextBox, staffs: list[Staff]) -> bool:  # Melodraft L32b
    \"\"\"Whether it is to the left of a staff, at its height: the name of a part.\"\"\"
    y = float(box.top + box.bottom) / 2
    for staff in staffs:
        rows = staff.grid[0].y
        unit = float(rows[4] - rows[0]) / 4
        if box.right <= staff.min_x + 2 * unit and rows[0] - unit < y < rows[-1] + unit:
            return True
    return False


def read_names(image: NDArray, reader: RapidOCR, staffs: list[Staff]) -> list[TextBox]:  # Melodraft L32b
    \"\"\"The lines of text to the left of the staffs. On the whole page some of them are not found; on a strip of their own,
    without the music past the beginning of each staff (in a photo they begin one further than the other), they are.\"\"\"
    staffs = sorted(staffs, key=lambda staff: float(staff.grid[0].y[0]))
    edges = [float(staff.min_x) for staff in staffs]
    if not edges or max(edges) < 2 * float(np.median([staff.average_unit_size for staff in staffs])):
        return []
    strip = image[:, : int(max(edges))].copy()
    rows = [float(staff.grid[0].y[0] + staff.grid[0].y[-1]) / 2 for staff in staffs]
    past = np.arange(strip.shape[1])[None, :] > np.interp(np.arange(len(strip)), rows, edges)[:, None]
    paper = np.median(strip.reshape(-1, strip.shape[2]), axis=0)
    strip[past] = paper
    # (a strip narrower than the least the reader takes would be made larger)
    room = max(0, title_detection.OCR_PARAMS["Det.limit_side_len"] - strip.shape[1])
    strip = cv2.copyMakeBorder(strip, 0, 0, 0, room, cv2.BORDER_CONSTANT, value=[float(v) for v in paper])
    try:
        found = reader(strip, use_cls=False, use_rec=False).boxes
    finally:
        reader.update_params(use_det=True, use_cls=True, use_rec=True)
    lines = []
    for corners in [] if found is None else np.asarray(found, dtype=np.float32):
        one = TextBox("", corners)
        one.beside = True  # type: ignore[attr-defined]
        if _is_beside(one, staffs):
            lines.append((one, corners))
    return _read(lines, strip, reader)


def _read(lines: list, image: NDArray, reader: RapidOCR) -> list[TextBox]:  # Melodraft L32b
    if not lines:
        return []
    read = reader.recognize_txt(reader.crop_text_regions(image, np.stack([corners for _, corners in lines])))
    for (one, _), text, sure in zip(lines, read.txts or (), read.scores or (), strict=False):
        one.text, one.sure = text, float(sure)  # type: ignore[attr-defined]
    return [one for one, _ in lines if one.text.strip()]


def read_page(image: NDArray, reader: RapidOCR, staffs: list[Staff], names: bool = False) -> list[TextBox]:
"""),
    ("""def read_in_background(image: NDArray, staffs: list[Staff]) -> Future:
""", """def read_in_background(image: NDArray, staffs: list[Staff], names: bool = False) -> Future:
"""),
    ("title_detection._reader, staffs)  # noqa: PLR2004", "title_detection._reader, staffs, names)  # noqa: PLR2004"),
]

SYSTEM_REPAIR_L32B = [
    ("""def _flatten_staffs(""", """_apart: set[tuple[int, int]] = set()  # Melodraft L32b: the last staff of a system and the first of the next (by id), with no line


def _flatten_staffs("""),
    ("""        group = _flatten_staffs(staffs[start:end])
""", """        if end > start + 1 and (id(staffs[end - 2].staffs[-1]), id(staffs[end - 1].staffs[0])) in _apart:  # Melodraft L32b
            return None
        group = _flatten_staffs(staffs[start:end])
"""),
    ("""def repair_systems(debug: Debug, staffs: list[MultiStaff]) -> list[MultiStaff]:
    \"\"\"Repairs the grouping of staffs into systems, see _ensure_same_number_of_staffs.\"\"\"
""", """def repair_systems(
    debug: Debug, staffs: list[MultiStaff], apart: set[tuple[int, int]] | None = None
) -> list[MultiStaff]:
    \"\"\"Repairs the grouping of staffs into systems, see _ensure_same_number_of_staffs.\"\"\"
    _apart.clear()  # Melodraft L32b
    _apart.update(apart or ())
"""),
]

MAIN_L32B = [
    ("""def group_staffs(predictions: InputPredictions, staffs: list[Staff]) -> list[MultiStaff]:
""", """def group_staffs(  # Melodraft L32b: doubts
    predictions: InputPredictions, staffs: list[Staff], doubts: list[float] | None = None
) -> list[MultiStaff]:
"""),
    ("""    # Melodraft L23o6: one pair taken for a system, with doubt, on a page of staffs which all stand alone
""", """    if doubts is not None:  # Melodraft L32b
        doubts.extend(
            float(staffs[i].grid[0].y[-1] + staffs[j].grid[0].y[0]) / 2
            for (i, j), p in zip(pairs, probabilities, strict=True) if p[staff_relations.SEPARATE] < 0.99  # noqa: PLR2004
        )
    # Melodraft L23o6: one pair taken for a system, with doubt, on a page of staffs which all stand alone
"""),
    ('from homr.relieur import mark_page, process_concat  # Melodraft L23n\n',
     'from homr.relieur import mark_page, parse_with_comments, process_concat  # Melodraft L23n\n'),
    ('from homr.printed_texts import read_in_background  # Melodraft L35b\n',
     'from homr.hidden_staffs import Cast, close_slurs, names_of, with_every_part  # Melodraft L32b\n'
     'from homr.printed_texts import read_in_background  # Melodraft L35b\n'),
    ("""    inherited_times: list[TimeSignature | None] | None = None,
) -> str:
    eprint("Processing " + image_path)
""", """    inherited_times: list[TimeSignature | None] | None = None,
    cast: Cast | None = None,  # Melodraft L32b
) -> str:
    cast = cast or Cast()
    eprint("Processing " + image_path)
"""),
    ("read_in_background(image, [staff for row in multi_staffs for staff in row.staffs])  # Melodraft L35b",
     "read_in_background(  # Melodraft L35b\n"
     "            image, [staff for row in multi_staffs for staff in row.staffs],\n"
     "            names=cast.needs_names([len(row.staffs) for row in multi_staffs]),  # Melodraft L32b\n"
     "        )"),
    ("""            read_texts=read_texts if words is not None else None,  # Melodraft L35b
""", """            read_texts=read_texts if words is not None else None,  # Melodraft L35b
            cast=cast,  # Melodraft L32b
"""),
    ("""        eprint("Found title:", title)
""", """        eprint("Found title:", title)
        inherited_times = cast.times(inherited_times)  # Melodraft L32b
        if len(cast.pages) == 1 and hasattr(title, "names"):
            title.names = names_of(cast, title.names)
"""),
    ("""    multi_staffs = join_piano_hands(  # Melodraft L44
        repair_systems(debug, group_staffs(single.predictions, staffs)),  # Melodraft L23x: before the title
""", """    doubts: list[float] = []  # Melodraft L32b
    systems = group_staffs(single.predictions, staffs, doubts)
    apart = without_a_line(systems, cv2.cvtColor(single.predictions.original, cv2.COLOR_BGR2GRAY), doubts)
    multi_staffs = join_piano_hands(  # Melodraft L44
        repair_systems(debug, systems, apart),  # Melodraft L23x: before the title
"""),
    ("""    times = times_before()  # Melodraft L43c
""", """    times = times_before()  # Melodraft L43c
    cast = Cast(goes_on=times is not None, several=len(images) > 1)  # Melodraft L32b
"""),
    ("process_image(image_file, config, xml_generator_args, times)\n            xml_paths",
     "process_image(image_file, config, xml_generator_args, times, cast)\n            xml_paths"),
    ("""            times = last_time_signatures(ET.parse(xml_path).getroot())  # noqa: S314
""", """            times = last_time_signatures(ET.parse(xml_path).getroot())  # noqa: S314
            cast.ends_in(times)  # Melodraft L32b
"""),
    ("""    output_path = replace_extension(images[0], ".musicxml")
""", """    with_every_part(xml_paths, cast, told=len(xml_paths) > 1 or cast.goes_on)  # Melodraft L32b
    output_path = replace_extension(images[0], ".musicxml")
"""),
    ("""        eprint(f"Saved the generated musicxml at {output_path}")
""", """        eprint(f"Saved the generated musicxml at {output_path}")
    tree = parse_with_comments(output_path)  # Melodraft L32b
    if close_slurs(tree.getroot()):
        tree.write(output_path, encoding="UTF-8", xml_declaration=True)
"""),
]

# L50: what a score of several movements says besides its notes (docs/LEVE-REGISTRO.md, L50): the tempo of each movement, how
# loud with words ("sempre p"), the subtitle, a composer as "Surname, Name", the names with "Solo", a rest that fills the
# measure in any meter, a slur whose beginning was not read, a note read without its pitch; no number of a measure that
# the clef cuts is the number of an exercise; the staffs which the page hides are hidden, as large as they are there, and
# each page begins a line.
MOVEMENTS = r'''# Melodraft L50: a score of several movements (docs/LEVE-REGISTRO.md, L50)
"""What a score of several movements says besides its notes: the tempos after the first, how loud with words, and its slurs."""

import re
import unicodedata
import xml.etree.ElementTree as ET

from homr.music_xml import model as m

LOUD = {"p", "pp", "ppp", "f", "ff", "fff", "mf", "mp", "sf", "sfz", "fp", "fz", "sfp", "rfz", "sffz"}
# The words that say how loud together with one of those: "sempre p" is one mark, and "cresc. f" is two
WITH_LOUD = {"sempre", "subito", "sub", "piu", "meno", "molto", "poco", "un", "quasi", "ma"}


def _plain(word: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", word.lower()) if c.isalnum())


def how_loud(text: str) -> str:
    """The "p" of "sempre p", or "" when the line is not only that."""
    *words, last = [_plain(word) for word in text.split()] or [""]
    return last if last in LOUD and words and all(word in WITH_LOUD for word in words) else ""


def mend_slurs(part: m.Part) -> None:
    """A slur whose end was read and its beginning was not begins at the note before, when that is how the ones around it are:
    two notes as long as these, at most four measures away (a line of music)."""
    before: dict[tuple[int, int], list[m.Note]] = {}
    begun: dict[int, dict[int, list[m.Note]]] = {}  # of each staff, the voices with a slur that did not end yet, and its first note
    pairs, alone = [], []
    for number, measure in enumerate(part.measures):
        for event in sorted(measure.chords(), key=lambda chord: chord[0].start):
            first = event[0]
            if first.is_rest:
                before.pop((first.staff, first.voice), None)
                continue
            last, here = before.get((first.staff, first.voice)), begun.setdefault(first.staff, {})
            stop = next((slur for note in event for slur in note.slurs if slur.type == "stop"), None)
            if stop is not None and last is not None:
                said = number, first.staff, last[0].duration, first.duration
                if here.get(first.voice) is last:
                    pairs.append(said)
                elif not here and not any(note.slurs for note in last):
                    alone.append((said, last[0], stop.number))
            if stop is not None:
                here.pop(first.voice if first.voice in here else next(iter(here), None), None)  # (the end may be read in the other voice)
            if any(slur.type == "start" for note in event for slur in note.slurs):
                here[first.voice] = event
            before[first.staff, first.voice] = event
    for (number, *kind), note, slur in alone:
        if any(kind == its and abs(number - at) <= 4 for at, *its in pairs):
            note.slurs.append(m.Slur("start", slur))


def tie_pages(root: ET.Element) -> bool:
    """A tie from the last note of a page to the first of the next is still two ends of a slur: each page is put together
    by itself."""
    tied = False
    for part in root.findall("part"):
        last: dict[tuple[str, str], list[ET.Element]] = {}
        for measure in part.findall("measure"):
            chords: dict[tuple[str, str], list[list[ET.Element]]] = {}
            for note in measure.findall("note"):
                of = chords.setdefault((note.findtext("staff") or "1", note.findtext("voice") or "1"), [])
                of[-1].append(note) if of and note.find("chord") is not None else of.append([note])
            for key, of in chords.items():
                for note in last.get(key, ()):
                    begin = note.find("notations/slur[@type='start']")
                    held = next((one for one in of[0] if _sounds(one) and _sounds(one) == _sounds(note)), None)
                    end = None if held is None else held.find("notations/slur[@type='stop']")
                    if begin is not None and end is not None:
                        _tie(note, begin, "start")
                        _tie(held, end, "stop")
                        tied = True
            last = {key: of[-1] for key, of in chords.items()}
    return tied


def _sounds(note: ET.Element) -> tuple | None:
    pitch = note.find("pitch")
    return None if pitch is None else tuple(pitch.findtext(tag) or "0" for tag in ("step", "alter", "octave"))


def _tie(note: ET.Element, slur: ET.Element, end: str) -> None:
    notations = note.find("notations")
    notations.remove(slur)
    notations.insert(0, ET.Element("tied", type=end))
    after = next((i for i, one in enumerate(note) if one.tag == "duration"), 0)
    note.insert(after + 1, ET.Element("tie", type=end))


def same_barlines(root: ET.Element) -> bool:
    """A double or a final barline is of all the staffs: what most parts have there, as one staff alone may be read as another."""
    rows = list(zip(*(part.findall("measure") for part in root.findall("part")), strict=False))
    changed = False
    for row in rows if len(root.findall("part")) > 1 else []:
        ends = [next((one for one in measure.findall("barline") if one.get("location", "right") == "right"), None) for measure in row]
        if any(one.tag != "bar-style" for end in ends if end is not None for one in end):
            continue  # (a repeat, or a fermata over it)
        styles = ["" if end is None else end.findtext("bar-style") or "" for end in ends]
        if len(set(styles)) == 1:
            continue
        style = max(sorted(set(styles)), key=lambda one: (styles.count(one), "heavy" in one, one))
        for measure, end in zip(row, ends, strict=True):
            if end is not None:
                measure.remove(end)
            if style:
                measure.append(ET.Element("barline", location="right"))
                ET.SubElement(measure[-1], "bar-style").text = style
        changed = True
    return changed


def break_at_pages(root: ET.Element) -> bool:
    """The first line of a page begins a line of the score too, as its others do: homr says it only inside a page."""
    done = False
    for part in root.findall("part"):
        for measure in part.findall("measure")[1:]:
            begins = any(one.tag is ET.Comment and (one.text or "").strip().startswith("imgpage") for one in measure)
            if begins and measure.find("print") is None:
                at = next((i for i, one in enumerate(measure) if one.tag is not ET.Comment), len(measure))
                measure.insert(at, ET.Element("print", {"new-system": "yes"}))
                done = True
    return done


def hide_as_the_page(root: ET.Element) -> bool:
    """The page hides the staffs that have nothing in a system: the score does it too, as a MusicXML of another program says
    it, with one measure of rest whose staff is not printed (MuseScore's engine then hides them all)."""
    for part in root.findall("part"):
        for measure in part.findall("measure"):
            notes = measure.findall("note")
            if notes and all(note.find("rest[@measure='yes']") is not None for note in notes):
                attributes = ET.Element("attributes")
                for number in sorted({note.findtext("staff") or "1" for note in notes}):
                    ET.SubElement(attributes, "staff-details", {"number": number, "print-object": "no"})
                measure.insert(list(measure).index(notes[0]), attributes)
                return True
    return False


def staff_size(edges: list[tuple[float, float]], unit: float, shape: tuple[int, ...], several: bool = False) -> float | None:
    """
    How tall the staffs of the page are, in mm, on the sheet the score is written for (A4, with MuseScore's margins), so
    that a line of the page fits in one line; None when they are as large as MuseScore's (7 mm) or larger, or on a page
    wider than it is tall. edges: where each staff begins and ends; several: a system has more than one, whose names take
    some of the line.
    """
    high, wide = shape[:2]
    if wide > high or not edges:
        return None
    line = (max(right for _, right in edges) - min(left for left, _ in edges)) / wide * 210
    # (a photo has the table around the page, and a book wide margins: there the line is made longer, and the staffs with it)
    size = 4 * unit / wide * 210 * min(max(line, 165.0), 166.0 if several else 180.0) / max(line, 1.0)
    return None if size > 6.7 else round(max(size, 4.4), 2)


def tempos_on_top(root: ET.Element) -> bool:
    """The tempo at the beginning of a measure goes to the first part, which may be hidden there: it is of all of them."""
    parts, moved = [part.findall("measure") for part in root.findall("part")], False
    for measures in parts[1:]:
        for at, measure in enumerate(measures):
            for direction in measure.findall("direction"):
                before = list(measure)[: list(measure).index(direction)]
                if direction.find("sound[@tempo]") is None or at >= len(parts[0]) or any(one.tag in ("note", "forward") for one in before):
                    continue
                measure.remove(direction)
                moved = True
                top = parts[0][at]
                if not any(one.find("sound[@tempo]") is not None for one in top.findall("direction")):
                    place = next((i for i, one in enumerate(top) if one.tag in ("note", "forward", "backup")), len(top))
                    for staff in direction.findall("staff"):
                        direction.remove(staff)
                    top.insert(place, direction)
    return moved
'''

MARK_L50 = 'Melodraft L50'

LIFT_THERE = """SURE_PITCH, SURE_LIFT = 0.7, 0.1  # Melodraft L50


def _share(odds: dict[str, float], name: str) -> float:  # Melodraft L50
    \"\"\"How much of what the network gives to these names goes to this one.\"\"\"
    values = np.array(list(odds.values()), dtype=np.float64)
    return float(np.exp(odds[name] - values.max()) / np.exp(values - values.max()).sum())


def _lift_there(symbols: list[EncodedSymbol], pitch: str) -> str:  # Melodraft L50
    \"\"\"The accidental of a note whose own was not read: the one its pitch had in this measure, or the key's.\"\"\"
    here = True
    for symbol in reversed(symbols):
        here = here and "barline" not in symbol.rhythm
        if here and symbol.pitch == pitch:
            return symbol.lift
        if symbol.rhythm.startswith("keySignature_"):
            fifths = int(symbol.rhythm.split("_")[1])
            return "#" if pitch[0] in "FCGDAEB"[: max(fifths, 0)] else "b" if pitch[0] in "BEADGCF"[: max(-fifths, 0)] else empty
    return empty


"""

DECODER_L50 = [
    ("""from typing import Any
""", """import re  # Melodraft L50
from typing import Any
"""),
    ("""from homr.transformer.vocabulary import EncodedSymbol
""", """from homr.transformer.vocabulary import EncodedSymbol, empty, nonote  # Melodraft L50
"""),
    ("""            position_token = detokenize(position_sample, self.inv_position_vocab)
""", """            position_token = detokenize(position_sample, self.inv_position_vocab)
            if rhythm_token[:1] and rhythm_token[0].startswith("note") and pitch_token[:1] in ([empty], [nonote]):
                # Melodraft L50: a note with no pitch would be a rest: the pitch it has most of, when no other is near (only
                # as it is written: what the network goes on from stays its own, or the rest of the staff is read another way)
                pitches = {name: pitchsp[0, -1, i] for i, name in self.inv_pitch_vocab.items() if re.fullmatch(r"[A-G]\\d", name)}
                likely = max(pitches, key=pitches.get)
                if _share(pitches, likely) >= SURE_PITCH:
                    pitch_token = [likely]
                    lifts = {name: liftsp[0, -1, i] for i, name in self.inv_lift_vocab.items()}
                    altered = max((name for name in lifts if name not in (empty, nonote)), key=lifts.get)
                    lift_token = [altered if _share(lifts, altered) >= SURE_LIFT else _lift_there(symbols, likely)]
"""),
    ("""class ScoreDecoder:
""", LIFT_THERE + """class ScoreDecoder:
"""),
]

EXERCISES_L50 = [
    ("""        if len(group) > 3 or not alone:  # noqa: PLR2004
            continue
""", """        if len(group) > 3 or not alone or len(group) < 3 and _goes_on(strip, right, top, bottom, start):  # noqa: PLR2004
            continue
"""),
    ("""def _pictures(strip: NDArray, token: Token)""", """def _goes_on(strip: NDArray, right: int, top: int, bottom: int, start: int) -> bool:  # Melodraft L50
    \"\"\"Whether there is a digit more right after a number, which touches the clef under it: the number of a measure, as the
    9 of 109, and not the 10 of an exercise.\"\"\"
    high = bottom - top
    if right > start + 3 * UNIT:
        return False
    beside = _dark(strip, UNIT)[top:bottom, right + 1 : right + round(0.9 * high)]
    columns = beside.any(0)
    first = int(columns.argmax()) if columns.any() else len(columns)
    digit = beside[:, first : first + round(0.45 * high)]
    # (the clef by itself is a thin line there, and leans to one side)
    return first < 0.35 * high and digit.any(1).mean() > 0.85 and digit.any(0).mean() > 0.85  # noqa: PLR2004


def _pictures(strip: NDArray, token: Token)"""),
]

TITLE_DETECTION_L50 = [
    ("""class _Title(str):  # Melodraft L23m: the title, with the composer found with it
    composer = ""
""", """class _Title(str):  # Melodraft L23m: the title, with the composer found with it
    composer = ""
    subtitle = ""  # Melodraft L50
"""),
    ("""    name = re.sub(rf"\\.(?=[{_LATIN}])", ". ", name)  # Melodraft L23o6: "F.Schubert"
""", """    name = re.sub(rf"\\.(?=[{_LATIN}])", ". ", name)  # Melodraft L23o6: "F.Schubert"
    last_first = re.fullmatch(rf"([{_LATIN}' -]{{3,}}), ?([{_LATIN}][{_LATIN}.' -]*)", name)  # Melodraft L50: "Schubert, Franz"
    if last_first:
        first = last_first[2] + ("." if re.search(r"(^|[ .])[A-Z]$", last_first[2]) else "")
        return f"{last_first[1]}, {first}" if _composer_name(f"{first} {last_first[1]}") else ""
"""),
    ("""def _melodraft_title(ranked""", """def _subtitle(ranked: list[TextBox], title: TextBox, width: int) -> str:  # Melodraft L50
    \"\"\"The line under the title, in the middle as it is and smaller; "" when there is none, or it says something else.\"\"\"
    # (the composer, at the right, may be higher)
    under = [text for text in ranked if text is not title and text.top > (title.top + title.bottom) / 2 and abs(text.center - title.center) < 0.2 * width]
    first = min(under, key=lambda text: text.top, default=None)
    if first is None or abs(first.center - title.center) > 0.04 * width or first.top - title.bottom > 1.2 * title.height:
        return ""
    text = first.text.strip()
    latin = re.findall(rf"[{_LATIN}]", text)
    foreign = any(letter.isalpha() and letter not in latin and letter not in "\\u00aa\\u00ba" for letter in text)
    row = [t for t in under if t is not first and min(t.bottom, first.bottom) - max(t.top, first.top) > 0.5 * min(t.height, first.height)]
    if (
        len(latin) < 4 or foreign or len(text) > 70 or getattr(first, "sure", 0.0) < 0.9  # noqa: PLR2004
        or not 0.25 * title.height <= first.height <= 0.95 * title.height
        or _is_instruction(text) or re.search(rf"[{_LATIN}]{{3}}", text) and _only_directions(text) or tempo_of_words(text)[1] or re.search(r"[=\\uff1d]|https?:|www|\\u00a9|\\(c\\)", text.lower())
        or re.match(r"\\W*(by|words|music|lyrics|text|arr|arranged|arrangement|transcribed|edited|compos\\w+|letra|musica|m\\u00fasica|par|von|de|di|por|copyright|page|\\u00a9)\\b", text.lower())
        or re.search(r"\\btune (the )?(uke|ukulele|banjo)\\b|\\bor banjulele\\b", text.lower())  # ("Tune Ukulele / or Banjulele Banjo")
        or any(abs(t.center - title.center) < 0.1 * width for t in row)
    ):
        return ""
    return text


def _melodraft_title(ranked"""),
    ("""    title = _Title(text)
    # Melodraft L23o6: not another heading over or under the title
""", """    title = _Title(text)
    title.subtitle = "" if lesson else _subtitle(ranked, ranked[0], width)  # Melodraft L50
    # Melodraft L23o6: not another heading over or under the title
"""),
    ("""_BESIDE = set("in e et und y and the 1st""", """_ROLES = set("solo soli principal principale concertante concertino ripieno continuo obbligato obligato".split())  # Melodraft L50
_PLAYERS |= {"violone"}  # Melodraft L50
_SHORT = {"vc": "cello", "vcl": "cello", "vlc": "cello", "cb": "bass", "db": "bass", "fg": "bassoon", "hn": "corn", "br": "viola", "pf": "piano"}
_BESIDE = _ROLES | set("in e et und y and the 1st"""),
    ("""    if not letters or letters[0] != whole[0] or not all(letter in left for letter in letters):
        return ""
""", """    if not letters or letters[0] != whole[0] or not all(letter in left for letter in letters):
        # Melodraft L50: "Vc." of "Cello"
        if letters and any(_SHORT.get(_name_words(short)[0], "?") in word for word in _name_words(name)):
            return short
        # or another name of it, whole ("Basso" of "Violoncello e contrabbasso")
        other = [word for word in _name_words(short) if len(word) > 3]  # noqa: PLR2004
        return short if sure >= 0.95 and other and all(word in _PLAYERS for word in other) else ""  # noqa: PLR2004
"""),
    ("""    title.composer = getattr(found, "composer", "")
""", """    title.composer = getattr(found, "composer", "")
    title.subtitle = getattr(found, "subtitle", "")  # Melodraft L50
"""),
]

MAPPING_L50 = [
    ("""BAR_STYLES = {"bolddoublebarline": "heavy-heavy",""", """# Melodraft L50: the one that ends a movement is a thin line and a thick one; two thick ones are hardly ever printed
BAR_STYLES = {"bolddoublebarline": "light-heavy","""),
]

HIDDEN_STAFFS_L50 = [
    ("""        self.first: list[int] = []  # the parts of the first system of the score
""", """        self.first: list[int] = []  # the parts of the first system of the score
        self.hides = False  # Melodraft L50: a system does not show them all
"""),
    ("""    if any(len(slots) < len(cast.parts) for slots in result):
""", """    if any(len(slots) < len(cast.parts) for slots in result):
        cast.hides = True  # Melodraft L50
"""),
]

PRINTED_TEXTS_L50 = [
    ("""    whole = [box for box in boxes if direction(box.text)[0]]
""", """    whole = [box for box in boxes if direction(box.text)[0] or how_loud(box.text)]  # Melodraft L50
"""),
    ("""        text, cut = direction(box.text)
        if not text or""", """        text, cut = direction(box.text)
        if not text and how_loud(box.text):  # Melodraft L50: ("piu f")
            text = " ".join(word for part in box.text.split()[:-1] for word in _word(part) or [part])
        if not text or"""),
    ("""getattr(box, "sure", 0.0) < SURE:
            continue
        staff = _its_staff""", """getattr(box, "sure", 0.0) < (SURE - 0.1 if _plain(box.text).strip(".") in OVER else SURE):  # Melodraft L50: (nothing else is written so)
            continue
        staff = _its_staff"""),
    ("""from homr.long_rests import _dark
""", """from homr.long_rests import _dark
from homr.movements import LOUD as LOUDNESS, how_loud  # Melodraft L50
"""),
    ("""    for word in words:
        written = _word(word)
        if written is None:
            return "", 0.0
        result += written
""", """    while len(words) > 1 and _plain(words[-1]).strip(".,;:<>") in LOUDNESS:  # Melodraft L50: ("dolce p")
        words.pop()
    for word in words:
        written = _word(word)
        if written is None:
            return "", 0.0
        result += written
"""),
    ("""        self.symbol = lane.row.symbols[index]
""", """        self.symbol = lane.row.symbols[index]
        self.loud = ""  # Melodraft L50: the "p" of "sempre p", and where the whole of it is
        self.span = 0.0, 0.0
        self.tempo: dict | None = None  # it is the tempo of the score from here on
"""),
    ("""def find_texts(lanes: list[Lane], image: NDArray, boxes: list[TextBox], known: str = "") -> list[PageText]:
    \"\"\"The texts of the staffs, among all the lines of text of the page. known: the tempo which the score has already.\"\"\"
""", """OVER_LINES, UNDER_LINES = 100, 150  # Melodraft L50: in the picture of a staff which homr reads (256 high, the staff in its middle), what is over it, and under
OVER = set("solo soli tutti pizz pizzicato arco div divisi unis".split())  # Melodraft L50: printed over a staff


def _tempo_here(box: TextBox, boxes: list[TextBox], lane: Lane, lanes: list[Lane], image: NDArray, begins: bool) -> dict | None:  # Melodraft L50
    \"\"\"The tempo that a line over the first staff of a system says, with its number when it has one. begins: it is the page
    where the score begins, whose first tempo was looked for already.\"\"\"
    if any(other.system == lane.system and other.tops[0] < lane.tops[0] for other in lanes):
        return None
    near = float(box.left) < lane.x[0] + 0.25 * (lane.x[-1] - lane.x[0])
    if begins and lane.system == 0 and near:
        return None
    line = re.sub(r"^\\d+\\s*(?=[^\\W\\d_])", "", box.text.strip())  # (the number of the measure may be read with it)
    words = re.sub(r"\\s*\\d+$", "", line)
    beside = [b for b in boxes if b is not box and -box.height < b.left - box.right < 4 * box.height and min(b.bottom, box.bottom) - max(b.top, box.top) > 0.4 * min(b.height, box.height)]
    if words != line or any(re.search(r"[=\\uff1d]", b.text) for b in [box, *beside]):
        if not near:
            return None
        return title_detection.read_tempo(cv2.cvtColor(image, cv2.COLOR_GRAY2BGR) if image.ndim == 2 else image, lane.row.staff)  # noqa: PLR2004
    if re.search(r"\\b(piu|meno|sempre|poco a poco)\\b", _plain(words)):  # (slower or faster than before, or little by little)
        return None
    written, speed = title_detection.tempo_of_words(words)
    return {"words": written, "tempo": speed, "per_minute": ""} if speed else None


def find_texts(lanes: list[Lane], image: NDArray, boxes: list[TextBox], known: str | None = "") -> list[PageText]:
    \"\"\"The texts of the staffs, among all the lines of text of the page. known: the tempo which the score has already; None
    on a page after the first.\"\"\"
"""),
    ("""    said = _plain(known).split()
""", """    said = _plain(known or "").split()
"""),
    ("""        result.append(PageText(text, above, lane, index, _slant(gray, box) > 0.12))  # noqa: PLR2004
""", """        text = PageText(text, above, lane, index, _slant(gray, box) > 0.12)  # noqa: PLR2004
        text.loud, text.span = how_loud(box.text), (float(box.left), float(box.right))  # Melodraft L50
        try:
            text.tempo = _tempo_here(box, boxes, lane, lanes, image, known is not None) if above else None
        except Exception as e:  # noqa: BLE001 (it stays a text)
            eprint("The tempo could not be read:", repr(e))
        if text.tempo:  # (it is over the beginning of a measure)
            text.symbol = lane.row.symbols[_first_of_measure(lane, left, index)]
        result.append(text)
"""),
    ("""        said = (text.text, text.lane.hand, text.above, text.italic)
""", """        if text.tempo:  # Melodraft L50
            symbol.melodraft_tempo = text.tempo  # type: ignore[attr-defined]
            continue
        said = (f"{text.text} {text.loud}" if text.loud else text.text, text.lane.hand, text.above, text.italic, bool(text.loud))
"""),
    ("""def put_texts(texts: list[PageText]) -> bool:
""", """def _first_of_measure(lane: Lane, x: float, index: int) -> int:  # Melodraft L50
    \"\"\"The first note or rest of a measure, when it is the nearest or next to it (a rest is in the middle of its measure).\"\"\"
    first, firsts = True, []
    where = dict((i, at) for at, i in lane.played)
    for i, symbol in enumerate(lane.row.symbols):
        if "barline" in symbol.rhythm or "repeat" in symbol.rhythm:
            first = True
        elif i in where and first:
            firsts.append(i)
            first = False
    near = min(firsts, key=lambda i: abs(where[i] - x), default=index)
    own = max((i for i in firsts if i <= index), default=index)
    return near if abs(where[near] - x) < 6 * lane.unit else own


def _without(symbols: list[EncodedSymbol], gone: list[EncodedSymbol]) -> None:  # Melodraft L50
    \"\"\"Takes signs out of a reading, each with what joins it to the one next to it.\"\"\"
    for symbol in gone:
        i = next(i for i, one in enumerate(symbols) if one is symbol)
        if [one.rhythm for one in symbols[i + 1 : i + 2]] == ["chord"]:
            del symbols[i : i + 2]
        elif i and symbols[i - 1].rhythm == "chord":
            del symbols[i - 1 : i + 1]
        else:
            del symbols[i]


def drop_from_above(lanes: list[Lane]) -> int:  # Melodraft L50
    \"\"\"How loud, under a staff, is often read in the one below too, where it is over its lines: there it goes. And one that was read twice over.\"\"\"
    count = 0
    for symbols in {id(lane.row): lane.row.symbols for lane in lanes}.values():
        twice = [one for one, joint, other in zip(symbols, symbols[1:], symbols[2:]) if one.rhythm.startswith("dynamic")
                 and joint.rhythm == "chord" and (one.rhythm, one.position) == (other.rhythm, other.position)]
        _without(symbols, twice)
        count += len(twice)
    for upper, lower in zip(lanes, lanes[1:]):
        if upper.system != lower.system or upper.row.staff.is_grandstaff or lower.row.staff.is_grandstaff:
            continue
        loud = [[(one, at) for i, one in enumerate(lane.row.symbols) if one.rhythm.startswith("dynamic") and (at := _place(lane.row, i)) is not None] for lane in (upper, lower)]
        gone = [one for one, at in loud[1] if np.asarray(one.coordinates).reshape(-1)[1] < OVER_LINES
                and any(one.rhythm == other.rhythm and abs(at - x) < 4 * lower.unit and np.asarray(other.coordinates).reshape(-1)[1] > UNDER_LINES for other, x in loud[0])]
        _without(lower.row.symbols, gone)
        count += len(gone)
    return count


def drop_loudness(texts: list[PageText]) -> bool:  # Melodraft L50
    \"\"\"The words with how loud ("sempre p") are often read as other marks ("pp", "dolce"): these go.\"\"\"
    dropped = False
    for text in texts:
        if not text.loud:
            continue
        symbols, lane, gone = text.lane.row.symbols, text.lane, []
        first = its = next((i for i, one in enumerate(symbols) if one is text.symbol), 0)  # (and what is right before its note)
        while first and symbols[first - 1].rhythm.startswith(("dynamic", "chord")):
            first -= 1
        for i, symbol in enumerate(symbols):
            if symbol.rhythm.startswith("dynamic") and (not lane.row.staff.is_grandstaff or ("lower" in symbol.position) == (lane.hand == 2)):  # noqa: PLR2004
                at = _place(lane.row, i)
                if first <= i < its or at is not None and text.span[0] - 3 * lane.unit < at < text.span[1] + 3 * lane.unit:
                    gone.append(symbol)
        _without(symbols, gone)
        dropped = dropped or bool(gone)
    return dropped


def put_texts(texts: list[PageText]) -> bool:
"""),
    ("""    if over and under and over.system == under.system and over.row is under.row:
""", """    # Melodraft L50: "Solo" or "Tutti" between two staffs is over the lower one, however near the upper one it is
    if over and under and over.row is not under.row and _plain(box.text).strip(".") in OVER and over.system == under.system and down < FAR:
        return under, True
    # and "sempre p" is under the upper one, but over the staffs of a piano
    if over and under and over.row is not under.row and how_loud(box.text) and over.system == under.system and up < FAR and not under.row.staff.is_grandstaff:
        return over, False
    if over and under and over.system == under.system and over.row is under.row:
"""),
]

STAFF_PARSING_L50 = [
    ('from homr.printed_texts import find_texts, lanes_of, put_texts, wordy  # Melodraft L35b\n',
     'from homr.printed_texts import drop_from_above, drop_loudness, find_texts, lanes_of, put_texts, wordy  # Melodraft L35b, Melodraft L50\n'),
    ("""        eprint("The fingerings could not be read:", repr(e))
""", """        eprint("The fingerings could not be read:", repr(e))
    try:
        drop_loudness(texts)  # Melodraft L50
        eprint("Marks read twice, or of the staff above:", drop_from_above(lanes))
    except Exception as e:  # noqa: BLE001
        eprint("The marks read twice could not be dropped:", repr(e))
"""),
]

BUILDER_L50 = [
    ("""                for text, staff, above, italic in getattr(symbol, "melodraft_texts", ()):  # Melodraft L35b
                    self.measure.items.append(m.Words(text, self.time, staff, "above" if above else "below", italic))
""", """                if hasattr(symbol, "melodraft_tempo"):  # Melodraft L50
                    self.measure.items.append(m.Metronome(**symbol.melodraft_tempo, time=self.time))
                for text, staff, above, italic, loud in getattr(symbol, "melodraft_texts", ()):  # Melodraft L35b
                    if loud:  # ("sempre p")
                        self.measure.items.append(m.Dynamics(staff, [("other-dynamics", text)], self.time))
                        continue
                    self.measure.items.append(m.Words(text, self.time, staff, "above" if above else "below", italic))
"""),
    ("""        \"\"\"A whole rest alone in its staff fills the measure in any meter, e.g. 9/8.\"\"\"
""", """        \"\"\"A whole rest alone in its staff fills the measure in any meter, e.g. 9/8; and so does one as long as the measure
        (Melodraft L50: homr reads the whole rest of a 3/4 as a dotted half).\"\"\"
"""),
    ("""            is_whole_rest = rest.is_rest and rest.type == "whole" and rest.dots == 0
            if is_whole_rest and rest.time_modification is None:
                rest.is_measure_rest = True
""", """            is_whole_rest = rest.is_rest and (rest.type == "whole" and rest.dots == 0 or rest.duration == self.divisions(self.nominator))
            if is_whole_rest and not rest.is_measure_rest and rest.time_modification is None:
                rest.is_measure_rest = True
                if rest.type != "whole":
                    rest.type, rest.dots = None, 0
"""),
]

PASSES_L50 = [
    ("""from homr.music_xml.builder import get_xml_voice
""", """from homr.music_xml.builder import get_xml_voice
from homr.movements import mend_slurs  # Melodraft L50
"""),
    ("PASSES = [rebalance_voices, convert_ties,", "PASSES = [rebalance_voices, mend_slurs, convert_ties,"),
]

MUSIC_XML_L50 = [
    ("""    root.append(build_work(title))
""", """    root.append(build_work(title))
    if getattr(title, "subtitle", ""):  # Melodraft L50: MuseScore's engine writes it under the title
        number = ET.Element("work-number")
        number.text = title.subtitle
        root[-1].insert(0, number)
"""),
    ("""    defaults = ET.Element("defaults")
""", """    defaults = ET.Element("defaults")
    if getattr(args, "staff_size", None):  # Melodraft L50: the staffs as large as on the page
        scaling = ET.SubElement(defaults, "scaling")
        ET.SubElement(scaling, "millimeters").text = f"{args.staff_size:g}"
        ET.SubElement(scaling, "tenths").text = "40"
"""),
    ("""    from homr.title_detection import _name_words  # noqa: PLC0415
""", """    from homr.title_detection import _ROLES, _name_words  # noqa: PLC0415
"""),
    ("""    choir = any(word in (["soprano"], ["tenor"], ["tenore"]) for word in words)
""", """    # Melodraft L50: "Violin Solo" is a violin, and "Violoncello and Organo", a cello
    words = [[word for word in its if word not in _ROLES] for its in words]
    words = [its[: next((i for i, word in enumerate(its) if i and word in ("e", "ed", "et", "und", "y", "and")), len(its))] for its in words]
    choir = any(word in (["soprano"], ["tenor"], ["tenore"]) for word in words)
"""),
]

MAIN_L50 = [
    ('from homr.printed_texts import read_in_background  # Melodraft L35b\n',
     'from homr.movements import break_at_pages, hide_as_the_page, same_barlines, staff_size, tempos_on_top, tie_pages  # Melodraft L50\nfrom homr.printed_texts import read_in_background  # Melodraft L35b\n'),
    ("""            tempo = getattr(title_future.result(60), "tempo", None) or {}
            return words.result(120), tempo.get("words", "")
""", """            first = title_future.result(60)
            tempo = getattr(first, "tempo", None) or {}
            return words.result(120), tempo.get("words", "") if hasattr(first, "tempo") else None  # Melodraft L50
"""),
    ("""    if close_slurs(tree.getroot()):
""", """    changed = tempos_on_top(tree.getroot())  # Melodraft L50
    changed = tie_pages(tree.getroot()) or changed
    changed = break_at_pages(tree.getroot()) or changed
    changed = same_barlines(tree.getroot()) or changed
    changed = cast.hides and hide_as_the_page(tree.getroot()) or changed
    if close_slurs(tree.getroot()) or changed:
"""),
    ("""        eprint("Writing XML", result_staffs)
""", """        every = [staff for row in multi_staffs for staff in row.staffs]  # Melodraft L50
        xml_generator_args.staff_size = staff_size(
            [(float(s.min_x), float(s.max_x)) for s in every], float(np.median([s.average_unit_size for s in every])), image.shape,
            max(len(row.staffs) for row in multi_staffs) > 1,
        )
        eprint("Writing XML", result_staffs)
"""),
]

# L51: a part which takes two staffs in some systems and one in the others, with its name once between the two
# (docs/LEVE-REGISTRO.md, L51)
DIVIDED = r'''# Melodraft L51: a part which takes two staffs in some systems and one in the others (docs/LEVE-REGISTRO.md, L51)
"""
The solo and the others, or "div.": two staffs with one name between them, where the score has one staff in other systems.
They are one part of the score with two staffs, the second of which is hidden where the page does not have it. Until the
pages are put together each of the two is a part of the cast by itself (Part.second), so that all that is done for a staff
of its own is done for them too; merge_divided makes them one at the end.
"""

import copy
import math
import re
import xml.etree.ElementTree as ET
from collections.abc import Callable

import numpy as np

from homr import hidden_staffs as hidden
from homr.model import MultiStaff, Staff
from homr.simple_logging import eprint

# What is written on two staffs by itself, or stands for several parts: a name between its two staffs is no "div."
TWO_HANDS = set(
    """piano pianoforte fortepiano pno pf keyboard keyboards synth synthesizer harpsichord cembalo clavecin cravo clave organ organo orgao
    orgue orgel org continuo harp harpa harpe arpa hrp accordion acordeao akkordeon acc celesta cel marimba mar xylophone xyl vibraphone
    vib glockenspiel glock guitar guitars guitarra gitarre guitare chitarra gtr violao violoes bandoneon choir coro chor choeur voices
    vozes voces voci strings cordas archi streicher reduction reducao""".split()
)
PAIR = -1.0  # a part seen on one staff until now, on two
UNNAMED = -4.0  # a part which was not seen before, without a name, where the others have theirs
NAMELESS = -5.0  # two staffs of one part without its name between them
UNUSED = -3.0  # a name printed in the system which is of none of its staffs
ASIDE = -0.8  # each unit a name is away from the middle of what it names, after the first three
FARTHEST = 9.0  # units
LEVEL = -3.0  # the name of the two at the height of one of them
CLEFS_APART = -4.0  # the two staffs with different clefs
LIKELY = 0.6  # how sure the reader has to be of a name which was there before


class Label:
    """What is printed to the left of a system, between its first staff and its last."""

    def __init__(self, text: str, sure: float, y: float):
        self.text, self.sure, self.y = text, sure, y
        self.number = re.sub(r"[^\dIVl|]", "", text) if re.fullmatch(r"[\dIl|. ]+|I?V\.?", text) else ""
        self.said = hidden.said(text) if sure >= hidden.SURE and not self.number else None


def _ends(staff: Staff) -> tuple[float, float]:
    return float(staff.grid[0].y[0]), float(staff.grid[0].y[-1])


def _unit(row: MultiStaff) -> float:
    return float(np.median([(staff.grid[0].y[4] - staff.grid[0].y[0]) / 4 for staff in row.staffs]))


def labels_of(row: MultiStaff, boxes: list) -> list[Label]:
    unit, first, last = _unit(row), _ends(row.staffs[0])[0], _ends(row.staffs[-1])[1]
    own = [
        box for box in boxes
        if getattr(box, "beside", False) and box.right <= max(s.min_x for s in row.staffs) + 2 * unit
        and first - unit < (box.top + box.bottom) / 2 < last + unit
    ]
    own.sort(key=lambda box: (box.top + box.bottom) / 2)
    groups: list[list] = []
    for box in own:
        if groups and box.top - max(one.bottom for one in groups[-1]) < 0.3 * unit:
            groups[-1].append(box)
        else:
            groups.append([box])
    result = []
    for group in groups:
        words = [box for box in group if re.search(r"[^\W\d_]{2}", box.text)]
        named = [box for box in words if getattr(box, "sure", 0.0) >= hidden.SURE] or words
        if named:  # (with the number beside it, and without the ends of a brace, taken for one)
            named += [b for b in group if b not in words and any(abs(b.top + b.bottom - n.top - n.bottom) < unit and 0 < b.right - n.right < 6 * unit for n in named)]
        its = named or group
        its.sort(key=lambda box: (round((box.top + box.bottom) / 2 / (1.2 * unit)), box.left))
        y = (min(box.top for box in its) + max(box.bottom for box in its)) / 2
        result.append(Label(" ".join(box.text.strip() for box in its), float(min(getattr(box, "sure", 0.0) for box in its)), float(y)))
    return result


def _may_divide(label: Label, cast: "hidden.Cast") -> bool:
    """Whether it is the name of an instrument which is written on one staff."""
    if not label.said or label.said[0] in TWO_HANDS or not re.sub("[ls]+$", "", label.said[0]) or label.said[0].rstrip("s") in TWO_HANDS:
        return False
    if any(word in TWO_HANDS for word in re.findall("[a-z]+", label.text.lower())):
        return False
    return label.said[0] in hidden._players() or label.said[0] in ("vle", "vlo") or any(  # ("Vle.", also what is read of "Vlc.")
        hidden.alike(label.said, *name) >= hidden.NEAR for part in cast.parts if not part.grand for name in part.names
    )


def _numbered(row: MultiStaff, i: int, labels: list[Label]) -> bool:
    """Whether the two staffs have a number each, beside them: "Violin" between I and II are two parts."""
    beside = [{label.number for label in labels if label.number and _ends(s)[0] <= label.y <= _ends(s)[1]} for s in row.staffs[i : i + 2]]
    return all(beside) and beside[0] != beside[1]


def is_divided(rows: list[MultiStaff], labels: list[list[Label]], clefs: list[list[tuple[str, ...]]], cast: "hidden.Cast") -> bool:
    """Whether a part takes two staffs here, or did in a page before."""
    if any(part.second for part in cast.parts):
        return True
    for row, its, own in zip(rows, labels, clefs, strict=True):
        unit = _unit(row)
        for label in its:
            if not _may_divide(label, cast):
                continue
            for i, staff in enumerate(row.staffs):
                top, bottom = _ends(staff)
                if staff.is_grandstaff:
                    if abs(label.y - (top + bottom) / 2) <= 3 * unit and len(set(own[i])) == 1:  # (one clef: the reader saw only one of the two)  # noqa: PLR2004
                        return True
                elif i + 1 < len(row.staffs) and not row.staffs[i + 1].is_grandstaff:
                    below, end = _ends(row.staffs[i + 1])
                    middle = abs(label.y - (top + end) / 2) <= 3 * unit
                    if middle and bottom + unit < label.y < below - unit and own[i] and own[i] == own[i + 1] and not _numbered(row, i, its):
                        return True
    return False


def split_hands(rows: list[MultiStaff], labels: list[list[Label]], clefs: list[list[tuple[str, ...]]], cast: "hidden.Cast") -> bool:
    """The two staffs of a part taken for a piano's are two again, and those of a harp, whose brace was missed, are one."""
    done = False
    pianos = any(part.grand for part in cast.parts)
    for row, its, own in zip(rows, labels, clefs, strict=True):
        staffs = []
        for i, (staff, signs) in enumerate(zip(row.staffs, own, strict=True)):
            pieces = None
            if i and staffs and staffs[-1] is row.staffs[i - 1] and _of_two_hands(row, i - 1, own, its):
                staffs[-1] = staffs[-1].merge(staff)
                done = True
                continue
            if staff.is_grandstaff:
                top, bottom = _ends(staff)
                beside = [label for label in its if label.said and top < label.y < bottom]
                same = len(signs) == 2 and signs[0] == signs[1]  # noqa: PLR2004
                hands = len(signs) == 2 and signs[0].startswith("clef_G") and signs[1].startswith("clef_F")  # noqa: PLR2004
                if any(_may_divide(label, cast) for label in beside) or (not beside and not pianos and (same or not hands)):
                    pieces = staff.split()
            staffs.extend(pieces or [staff])
            done = done or pieces is not None
        row.staffs[:] = staffs
    return done


def without_doubles(rows: list[MultiStaff]) -> bool:
    """A bit of a staff at the height of another one of its system, which was found without it, is no staff."""
    done = False
    for row in rows:
        widest = max(staff.max_x - staff.min_x for staff in row.staffs)
        for one in [staff for staff in row.staffs if not staff.is_grandstaff]:
            top, bottom = _ends(one)
            for other in row.staffs:
                first, last = _ends(other)
                inside = min(bottom, last) - max(top, first) > 0.8 * (bottom - top)
                if other is not one and inside and one.max_x - one.min_x < 0.1 * widest:
                    eprint("A bit of a staff, at", round(top), round(bottom), "in", round(first), round(last))
                    row.staffs.remove(one)
                    done = True
                    break
    return done


def _of_two_hands(row: MultiStaff, i: int, clefs: list[tuple[str, ...]], labels: list[Label]) -> bool:
    upper, lower = row.staffs[i : i + 2]
    if upper.is_grandstaff or lower.is_grandstaff or [one[:6] for one in (*clefs[i], *clefs[i + 1])] != ["clef_G", "clef_F"]:
        return False
    middle, unit = (_ends(upper)[0] + _ends(lower)[1]) / 2, _unit(row)
    return any(label.said and label.said[0] in TWO_HANDS and abs(label.y - middle) < 3 * unit for label in labels)


def split_systems(rows: list[MultiStaff], labels: list[list[Label]], sure: bool = True) -> bool:
    """Two systems taken for one are two again, when the names beside them begin again: the last part and then the first."""
    done = False
    at = 0
    while at < len(rows):
        row, its = rows[at], [label for label in labels[at] if label.said]
        cut = next((k for k in range(3, len(its) - 2) if _begins_again(its, k)), None)
        if cut is None:
            at += 1
            continue
        middles = [sum(_ends(staff)) / 2 for staff in row.staffs]
        near = [i for i in range(1, len(middles)) if middles[i] > its[cut - 1].y and middles[i - 1] < its[cut].y]
        if not near:
            at += 1
            continue
        i = max(near, key=lambda i: _ends(row.staffs[i])[0] - _ends(row.staffs[i - 1])[1])
        eprint("The names beside a system begin again: two systems, of", i, "and", len(row.staffs) - i, "staffs")
        y = (_ends(row.staffs[i])[0] + _ends(row.staffs[i - 1])[1]) / 2
        rows[at : at + 1] = [MultiStaff(row.staffs[:i], []), MultiStaff(row.staffs[i:], [])]
        labels[at : at + 1] = [[one for one in labels[at] if one.y < y], [one for one in labels[at] if one.y >= y]]
        done = True
        at += 1
    return done


def _begins_again(its: list[Label], cut: int) -> bool:
    """Whether the names from this one on are those before it, from the first on (one of them may have been read wrong)."""
    first, second = [one.said for one in its[:cut]], [one.said for one in its[cut:]]
    if len(set(first)) < len(first) - 1 or min(len(first), len(second)) < 3 or first[0] != second[0]:  # noqa: PLR2004
        return False
    same = sum(a == b for a, b in zip(first, second, strict=False))
    return same >= max(3, min(len(first), len(second)) - 1) and first[0] not in first[1:]


class Unit:
    """One staff of a system, or the two of a part, with the name which is theirs and the part they are."""

    def __init__(self, at: int, staffs: int, label: Label | None, part: int | None):
        self.at, self.staffs, self.label, self.part = at, staffs, label, part


def _shown(staff: "hidden._Shown", label: Label | None) -> "hidden._Shown":
    one = copy.copy(staff)
    one.text, one.sure, one.said = (label.text, label.sure, label.said) if label else ("", 0.0, None)
    one.doubt = False
    return one


def align(row: MultiStaff, system: list["hidden._Shown"], labels: list[Label], parts: list["hidden.Part"]) -> list[Unit]:
    """
    Which staffs of a system are of one part, whose name each name is, and which part of the score each is: all at once, as
    each says something about the others. The names and the parts keep their order. parts: without the second staffs.
    """
    unit = _unit(row)
    known = {name[0] for part in parts for name in part.names}
    for label in labels:  # (a name which was seen before needs no more than to be likely)
        if not label.said and label.sure >= LIKELY and hidden.said(label.text) in known:
            label.said, label.sure = hidden.said(label.text), hidden.SURE
    names = [label for label in labels if label.said]
    n, m, q = len(system), len(parts), len(names)
    ends = [_ends(staff) for staff in row.staffs]
    every = [label.said for label in names]
    away: dict[tuple[int, int, int], float | None] = {}
    middle: set[tuple[int, int]] = set()  # the names just between two staffs: they are of the two, also when a clef was read wrong
    for i in range(n):
        for size in (1, 2):
            for k in range(q) if i + size <= n else ():
                far = abs(names[k].y - (ends[i][0] + ends[i + size - 1][1]) / 2) / unit
                between = size == 2 and ends[i][0] < names[k].y < ends[i + 1][1]  # noqa: PLR2004
                if between and far < 2 and ends[i][1] + unit < names[k].y < ends[i + 1][0] - unit:  # noqa: PLR2004
                    middle.add((i, k))
                away[i, size, k] = None if far > FARTHEST and not between else ASIDE * max(0.0, far - 3)
                if size == 2 and away[i, size, k] is not None and any(first <= names[k].y <= last for first, last in ends[i : i + 2]):  # noqa: PLR2004
                    away[i, size, k] += LEVEL
    pairs = [
        not system[i].grand and not system[i + 1].grand and not _numbered(row, i, labels) and system[i].small == system[i + 1].small
        for i in range(n - 1)
    ]
    clefs = [0.0 if not a.clefs or not b.clefs or a.clefs == b.clefs else CLEFS_APART for a, b in zip(system, system[1:], strict=False)]
    fits: dict[tuple[int, int, int], float] = {}
    shown: dict[tuple[int, int], hidden._Shown] = {}

    def fit(i: int, k: int, j: int) -> float:
        if (i, k, j) not in fits:
            if (i, k) not in shown:
                shown[i, k] = _shown(system[i], names[k] if k >= 0 else None)
                shown[i, k].doubt = hidden.doubtful(shown[i, k], every, parts)
            fits[i, k, j] = hidden._fits(shown[i, k], parts[j])
        return fits[i, k, j]

    best: dict[tuple[int, int, int], tuple[float, tuple | None]] = {}
    for i in range(n, -1, -1):
        for j in range(m, -1, -1):
            for k in range(q, -1, -1):
                if i == n:
                    best[i, j, k] = (UNUSED * (q - k), None)
                    continue
                choices = []
                if j < m:
                    choices.append((best[i, j + 1, k][0], ("part", i, j + 1, k)))
                if k < q:
                    choices.append((best[i, j, k + 1][0] + UNUSED, ("name", i, j, k + 1)))
                for size in (2, 1):
                    if i + size > n or (size == 2 and not pairs[i]):  # noqa: PLR2004
                        continue
                    for name in (k, -1) if k < q and away[i, size, k] is not None else (-1,):
                        whole = 0.0 if size == 1 else clefs[i] * (0.2 if (i, name) in middle else 1.0)
                        cost = whole + (away[i, size, name] if name >= 0 else 0.0 if size == 1 else NAMELESS)
                        after = k + 1 if name >= 0 else k
                        if j < m and not (size == 2 and parts[j].grand):  # noqa: PLR2004
                            more = PAIR if size == 2 and not parts[j].second else 0.0  # noqa: PLR2004
                            like = fit(i, name, j) if size == 1 else max(fit(i, name, j), fit(i + 1, name, j))  # (a clef may be read wrong)
                            choices.append((best[i + size, j + 1, after][0] + cost + more + like, ("unit", i + size, j + 1, after, size, name, j)))
                        more = hidden.NEW + (PAIR if size == 2 else 0.0) + (UNNAMED if name < 0 and 3 * q > n else 0.0)  # noqa: PLR2004
                        choices.append((best[i + size, j, after][0] + cost + more, ("unit", i + size, j, after, size, name, None)))
                best[i, j, k] = max(choices, key=lambda choice: choice[0])
    result, state = [], (0, 0, 0)
    while state[0] < n:
        step = best[state][1]
        if step[0] == "unit":
            result.append(Unit(state[0], step[4], names[step[5]] if step[5] >= 0 else None, step[6]))
        state = step[1:4]
    return result


def cast_divided(
    rows: list[MultiStaff], systems: list[list["hidden._Shown"]], labels: list[list[Label]], cast: "hidden.Cast", first: bool
) -> dict[int, list["hidden.Part"]]:
    """The parts of the staffs of each system, the new ones put in the cast."""
    of: dict[int, list[hidden.Part]] = {}
    for at in sorted(range(len(rows)), key=lambda i: (-len(systems[i]), i)):
        parts = [part for part in cast.parts if not part.second_of]
        units = align(rows[at], systems[at], labels[at], parts)
        whole = [_shown(systems[at][one.at], one.label) for one in units]
        for one in whole:
            one.doubt = hidden.doubtful(one, [other.said for other in whole], parts)
        cast.parts = parts
        found = hidden._cast_system(whole, cast, first and at == 0, [one.part for one in units])
        of[at] = []
        for one, part in zip(units, found, strict=True):
            of[at].append(part)
            if one.staffs == 2:  # noqa: PLR2004
                if not part.second:
                    part.second = hidden.Part(False)
                    part.second.second_of = part
                    part.second.small = part.small
                hidden._learn(part.second, _shown(systems[at][one.at + 1], None), False)
                of[at].append(part.second)
        cast.parts = [one for part in cast.parts for one in (part, part.second) if one]
        eprint("A part may take two staffs. System", at, ":", [(one.staffs, one.label.text if one.label else "") for one in units])
    return of


# What the parts of a score say together, once its pages are put together


def _meter(time: ET.Element | None) -> tuple[str, str]:
    return ("", "") if time is None else (time.findtext("beats") or "", time.findtext("beat-type") or "")


def _quarters(meter: tuple[str, str]) -> float:
    return 4 * int(meter[0]) / int(meter[1]) if meter[0].isdigit() and meter[1].isdigit() and int(meter[1]) else 0.0


def same_meters(root: ET.Element) -> bool:
    """
    The meter is of all the parts, and homr reads it in each staff by itself: 2/8 in one and 2/2 in the others. Where one of
    them changes it, all have the one most of them say, and the notes say more than a sign: as long as their measure is. With
    three parts or more.
    """
    parts = [part.findall("measure") for part in root.findall("part")]
    if len(parts) < 3:  # noqa: PLR2004
        return False
    fine, own, now = [_scaled(part) for part in root.findall("part")], [("", "")] * len(parts), ("", "")
    changed = False
    for at in range(min(map(len, parts))):
        row = [measures[at] for measures in parts]
        times = [[time for time in measure.iter("time")] for measure in row]
        own = [_meter(its[-1]) if its else before for its, before in zip(times, own, strict=True)]
        if any(times):
            long = [_cursor(measure)[1] / its[at] for measure, its in zip(row, fine, strict=True)]
            music = [note.find("rest[@measure='yes']") is None for measure in row for note in measure.findall("note")[:1]]
            music = music if len(music) == len(row) else [True] * len(row)
            told = {one for one in own if _quarters(one)}
            if not told:
                continue
            said = max(sorted(told), key=lambda one: (
                own.count(one) + sum(2 for quarters, plays in zip(long, music, strict=True) if plays and abs(quarters - _quarters(one)) < 1e-6), own.count(one)  # noqa: PLR2004
            ))
            signs = [time for its in times for time in its if _meter(time) == said]
            sign = max(signs, key=lambda one: [time.get("symbol") for time in signs].count(one.get("symbol"))) if signs else ET.Element("time")
            if not signs:
                ET.SubElement(sign, "beats").text, ET.SubElement(sign, "beat-type").text = said
            for measure, its in zip(row, times, strict=True):
                if len(its) == 1 and _meter(its[0]) == said:
                    continue
                for block in measure.findall("attributes"):
                    for time in block.findall("time"):
                        block.remove(time)
                    if not len(block):
                        measure.remove(block)
                if said != now or its:
                    block = _attributes(measure)
                    place = next((i for i, one in enumerate(block) if one.tag not in ("divisions", "key")), len(block))
                    block.insert(place, copy.deepcopy(sign))
                changed = True
            now, own = said, [said] * len(parts)
        for measure, its in zip(row, fine, strict=True):
            length = round(_quarters(now) * its[at])
            for note in measure.findall("note") if length and changed else ():
                alone = [one for one in measure.findall("note") if (one.findtext("staff"), one.findtext("voice")) == (note.findtext("staff"), note.findtext("voice"))]
                if note.find("rest[@measure='yes']") is not None and len(alone) == 1 and len(measure.findall("note")) == 1:
                    note.find("duration").text = str(length)
        changed = _rests_whole(row, fine, at, _quarters(now)) or changed
    return changed


def _rests_whole(row: list[ET.Element], fine: list, at: int, quarters: float) -> bool:
    """A lone rest shorter than the measure, which two of the other parts fill, is the rest of the whole measure misread."""
    full = [abs(_cursor(measure)[1] / its[at] - quarters) < 1e-6 for measure, its in zip(row, fine, strict=True)]
    if not quarters or sum(full) < 2:  # noqa: PLR2004
        return False
    changed = False
    for measure, its, fills in zip(row, fine, full, strict=True):
        notes = measure.findall("note")
        rest = notes[0].find("rest") if len(notes) == 1 and not fills else None
        if rest is None or rest.get("measure") == "yes" or _cursor(measure)[1] > quarters * its[at]:
            continue
        rest.set("measure", "yes")
        notes[0].find("duration").text = str(round(quarters * its[at]))
        for one in [one for one in notes[0] if one.tag in ("type", "dot", "time-modification")]:
            notes[0].remove(one)
        changed = True
    return changed


def short_names(root: ET.Element, cast: "hidden.Cast") -> bool:
    """The abbreviation of each part that has a name, when only the pages after the first print it."""
    from homr.title_detection import _SHORT, _short_name  # noqa: PLC0415

    about, changed = root.findall("part-list/score-part"), False
    for one, part in zip(about, cast.parts, strict=False) if len(about) == len(cast.parts) else ():
        name = one.findtext("part-name") or ""
        if part.second_of or one.find("part-abbreviation") is not None or not part.written(True)[0]:
            continue
        texts = [(said[0] in _SHORT or said[0] in hidden._players(), sure, _short_name(text.replace(",", "."), sure, name)) for (said, long), (text, sure) in part.names.items() if not long]
        short = max((text for text in texts if text[2] and text[2] != name), default=None)
        if short:
            written = ET.Element("part-abbreviation")
            written.text = short[2]
            one.insert(list(one).index(one.find("part-name")) + 1, written)
            changed = True
    return changed


# The two parts made one, at the end


def merge_divided(root: ET.Element, cast: "hidden.Cast") -> bool:
    """The second staffs of the parts, which were parts of their own until now, go to the parts they are of."""
    listed, parts = root.find("part-list"), root.findall("part")
    about = root.findall("part-list/score-part")
    if not any(part.second for part in cast.parts) or not len(parts) == len(about) == len(cast.parts):
        return False
    group = 0
    for i, part in enumerate(cast.parts):
        if not part.second:
            continue
        j = next(k for k, one in enumerate(cast.parts) if one is part.second)
        _merge(parts[i], parts[j])
        root.remove(parts[j])
        listed.remove(about[j])
        about[i].insert(0, ET.Comment(" divided "))
        group += 1
        at = list(listed).index(about[i])
        start = ET.Element("part-group", type="start", number=str(group))
        ET.SubElement(start, "group-symbol").text = "square"
        ET.SubElement(start, "group-barline").text = "yes"
        listed.insert(at, start)
        listed.insert(at + 2, ET.Element("part-group", type="stop", number=str(group)))
    for k, (one, its) in enumerate(zip(root.findall("part-list/score-part"), root.findall("part"), strict=True)):
        hidden._renumbered(one, f"P{k + 1}", k % 16 + 1)
        its.set("id", f"P{k + 1}")
    return True


ORDER = ["footnote", "level", "divisions", "key", "time", "staves", "part-symbol", "instruments", "clef", "staff-details", "transpose", "directive", "measure-style"]
AFTER_STAFF = {"beam", "notations", "lyric", "play", "listen", "sound", "listening"}


def _of_staff(item: ET.Element, staff: int) -> None:
    for one in item.findall("staff"):
        item.remove(one)
    new = ET.Element("staff")
    new.text = str(staff)
    item.insert(next((i for i, one in enumerate(item) if one.tag in AFTER_STAFF), len(item)), new)


def _attributes(measure: ET.Element) -> ET.Element:
    """Those the measure begins with."""
    for item in measure:
        if item.tag == "attributes":
            return item
        if item.tag in ("note", "backup", "forward"):
            break
    new = ET.Element("attributes")
    measure.insert(next((i for i, one in enumerate(measure) if one.tag not in (ET.Comment, "print") and not (one.tag == "barline" and one.get("location") == "left")), len(measure)), new)
    return new


def _scaled(part: ET.Element) -> list[int]:
    """The divisions of each measure of a part."""
    result, now = [], 1
    for measure in part.findall("measure"):
        now = int(measure.findtext("attributes/divisions") or now)
        result.append(now)
    return result


def _merge(upper: ET.Element, lower: ET.Element) -> None:
    fine = [_scaled(part) for part in (upper, lower)]
    whole = math.lcm(*fine[0], *fine[1], 1)
    for part, its in zip((upper, lower), fine, strict=True):
        for measure, divisions in zip(part.findall("measure"), its, strict=True):
            for long in [one for name in ("duration", "offset") for one in measure.iter(name)]:
                long.text = str(round(float(long.text or 0) * whole / divisions))
            for block in measure.findall("attributes"):
                for one in block.findall("divisions"):
                    block.remove(one)
                if not len(block):
                    measure.remove(block)
    measures, others = upper.findall("measure"), lower.findall("measure")
    for k in range(len(measures), len(others)):  # (the parts are as long as each other; if not, nothing is lost)
        measures.append(ET.SubElement(upper, "measure", others[k].attrib))
    told = False
    for k, measure in enumerate(measures):
        ends = [one for one in measure if one.tag == "barline" and one.get("location", "right") == "right"]
        for one in ends:
            measure.remove(one)
        for item in list(measure):
            if item.tag in ("note", "direction", "harmony", "forward"):
                _of_staff(item, 1)
        for clef in measure.iter("clef"):
            clef.set("number", "1")
        at, long = _cursor(measure)
        other = others[k] if k < len(others) else ET.Element("measure")
        long = max(long, _cursor(other)[1]) or 4 * whole
        silent = all(note.find("rest[@measure='yes']") is not None for note in other.findall("note"))
        if at:
            ET.SubElement(ET.SubElement(measure, "backup"), "duration").text = str(at)
        begun = False
        for item in other:
            if item.tag == "attributes":
                its = [one for one in item if one.tag in ("clef", "staff-details")]
                for one in its:
                    one.set("number", "2")
                if its and begun:
                    ET.SubElement(measure, "attributes").extend(its)
                elif its:
                    _attributes(measure).extend(its)
            elif item.tag in ("note", "forward", "backup", "direction", "harmony"):
                begun = begun or item.tag != "direction"
                if item.tag != "backup":
                    _of_staff(item, 2)
                for voice in item.findall("voice"):
                    voice.text = str(int(voice.text or 1) + 4)
                for name in ("slur", "wedge", "bracket", "dashes"):
                    for one in item.iter(name):
                        one.set("number", str(int(one.get("number", "1")) + 2))
                measure.append(item)
        if not other.findall("note"):
            note = ET.SubElement(measure, "note")
            ET.SubElement(note, "rest", measure="yes")
            for name, text in (("duration", long), ("voice", 5), ("staff", 2)):
                ET.SubElement(note, name).text = str(text)
        measure.extend(ends)
        if silent and not told:
            # MuseScore's engine then hides this staff where it has nothing. Without the space, or with nothing after it, it
            # would do that to every staff of the score, and here the others are there with their rests
            told = True
            block = _attributes(measure)
            ET.SubElement(block, "staff-details", {"number": "2", "print-object": "no", "print-spacing": "yes"})
            ET.SubElement(block, "staff-details", {"number": "2"})
        if k == 0:
            block = _attributes(measure)
            ET.SubElement(block, "divisions").text = str(whole)
            ET.SubElement(block, "staves").text = "2"
        for block in measure.findall("attributes"):
            if len(block) > 1:
                block[:] = sorted(block, key=lambda one: ORDER.index(one.tag) if one.tag in ORDER else len(ORDER))


def _cursor(measure: ET.Element) -> tuple[int, int]:
    """Where a measure's music ends, and the farthest it goes."""
    at = end = 0
    for item in measure:
        long = int(item.findtext("duration") or 0)
        if item.tag == "backup":
            at -= long
        elif item.tag == "forward" or (item.tag == "note" and item.find("chord") is None):
            at += long
        end = max(end, at)
    return at, end


def in_two(
    rows: list[MultiStaff], clefs: list[list], leading: Callable[[Staff], list], boxes: list, cast: "hidden.Cast", changed: Callable[[], None]
) -> tuple[list[list[Label]], list[list]] | None:
    """The names of each system and the clefs of its staffs, once the staffs are what they are, when a part takes two; else None."""
    def signs() -> list[list[tuple[str, ...]]]:
        return [[tuple(s.rhythm for s in its if s.rhythm != "chord") for its in own] for own in clefs]

    double = without_doubles(rows)
    labels = [labels_of(row, boxes) for row in rows]
    apart = split_systems(rows, labels) or double
    if apart:
        clefs = [[leading(staff) for staff in row.staffs] for row in rows]
    divided = is_divided(rows, labels, signs(), cast)
    if divided and split_hands(rows, labels, signs(), cast):
        apart = True
    if apart:
        changed()
        clefs = [[leading(staff) for staff in row.staffs] for row in rows]
    return (labels if divided else None, clefs) if divided or apart else None
'''

MARK_L51 = 'Melodraft L51'

HIDDEN_STAFFS_L51 = [
    ("""def said(text: str) -> Said | None:
    \"\"\"What is printed beside a staff, when it may be a name: "Vlns. II" is ("vlns", "2"). None for a number alone.\"\"\"
""", """SOFT = -3.0  # Melodraft L51: another name, or another number, when what was read is doubtful


def said(text: str) -> Said | None:
    \"\"\"What is printed beside a staff, when it may be a name: "Vlns. II" is ("vlns", "2"). None for a number alone.\"\"\"
    text = re.sub(r"\\u2161[Il1|\\]]|\\u2160[Il1|\\]]", "II", text)  # Melodraft L51: ("II", as the reader writes it now and then)
    text = re.sub(r"\\bV[1|!](?=\\.? ?I{1,3}\\b)", "Vl", text)  # ("V1.I", which is "Vl. I")
"""),
    ("""    if len(letters) < 2 and (letters not in VOICES or number):  # noqa: PLR2004
""", """    if letters == "vi" and number:  # Melodraft L51: ("VI. I", which is "Vl. I" too: the two letters are drawn the same)
        letters = "vl"
    if len(letters) < 2 and (letters not in VOICES or number):  # noqa: PLR2004
"""),
    ("""class Part:
    \"\"\"A part of the score, as the pages read so far have shown it.\"\"\"

    def __init__(self, grand: bool):
        self.grand = grand
""", """def doubtful(staff: "_Shown", every: list[Said | None], parts: "list[Part]") -> bool:
    \"\"\"
    Melodraft L51: whether the name read beside a staff may be another one, "Vio. I" for "Vio. II" or "Vlc." printed for "Vla.":
    it is there twice in the system, or has a number which no part has. every: the names of the system.
    \"\"\"
    if not staff.said:
        return False
    letters, number = staff.said
    its = [(part, name) for part in parts for name, _ in part.names if name[0] == letters or _is_short(letters, name[0]) or _is_short(name[0], letters)]
    twice = every.count(staff.said) > 1
    numbers = {name[1] for _, name in its if name[1]}
    if number:
        return bool(numbers - {number}) and (twice or (number not in numbers and staff.sure < 0.96))  # noqa: PLR2004
    clefs = {clef for part, _ in its for clef in part.clefs}
    return twice and bool(clefs) and bool(staff.clefs) and staff.clefs not in clefs


class Part:
    \"\"\"A part of the score, as the pages read so far have shown it.\"\"\"

    def __init__(self, grand: bool):
        self.grand = grand
        self.second: Part | None = None  # Melodraft L51: its other staff, in the systems where it has two
        self.second_of: Part | None = None
"""),
    ("""        if len(self.pages) <= 1:
            return given
""", """        if len(self.pages) <= 1:
            page = self.pages[-1] if self.pages else []
            if given and any(part.second_of for part in page):  # Melodraft L51
                parts = [part for part in page if not part.second_of]
                same = len(set(given)) == 1
                times = {id(part): time for part, time in zip(parts, given if len(given) == len(parts) else [given[0] if same else None] * len(parts), strict=True)}
                return [times[id(part.second_of or part)] for part in page]
            return given
"""),
    ("""        return max([len(self.parts), *sizes]) > 1 and (self.several or len(set(sizes)) > 1)
""", """        self.named = max([len(self.parts), *sizes]) > 1 and (self.several or len(set(sizes)) > 1)
        return self.named or max(sizes, default=0) > 1  # Melodraft L51: (for a name between two staffs, on any page)
"""),
    ("""        self.hides = False  # Melodraft L50: a system does not show them all
""", """        self.hides = False  # Melodraft L50: a system does not show them all
        self.named = True  # Melodraft L51: whether the names say which part each staff is
"""),
    ("""        self.said = said(self.text) if self.sure >= SURE else None
""", """        self.said = said(self.text) if self.sure >= SURE else None
        self.doubt = False  # Melodraft L51
"""),
    ("""        score += max(later) if later and max(later) != 0 else max([*later, *first])
""", """        like = max(later) if later and max(later) != 0 else max([*later, *first])
        score += max(like, SOFT) if staff.doubt else like  # Melodraft L51
"""),
    ("""    part.small = staff.small if part.small is None else part.small
    if staff.said:
""", """    part.small = staff.small if part.small is None else part.small
    if staff.said and not (staff.doubt and part.names and max(alike(staff.said, *name) for name in part.names) < 0):  # Melodraft L51
"""),
    ("""def _cast_system(system: list[_Shown], cast: Cast, long: bool) -> list[Part]:
    \"\"\"The parts of a system, the new ones put in the cast.\"\"\"
    places = _align(system, cast.parts)
""", """def _cast_system(system: list[_Shown], cast: Cast, long: bool, places: list[int | None] | None = None) -> list[Part]:
    \"\"\"The parts of a system, the new ones put in the cast.\"\"\"
    if places is None:  # Melodraft L51
        for staff in system:
            staff.doubt = doubtful(staff, [one.said for one in system], cast.parts)
        places = _align(system, cast.parts)
"""),
    ("""    staffs: list[MultiStaff], leading_clefs: Callable[[Staff], list[EncodedSymbol]], beside: Callable[[], list], cast: Cast
) -> list[tuple[int, ...]]:
""", """    staffs: list[MultiStaff], leading_clefs: Callable[[Staff], list[EncodedSymbol]], beside: Callable[[], list], cast: Cast,
    changed: Callable[[], None] = lambda: None,
) -> list[tuple[int, ...]]:
"""),
    ("""    boxes = beside()  # (after the staffs are read, as it waits for the texts, which are read along with them)
""", """    boxes = beside()  # (after the staffs are read, as it waits for the texts, which are read along with them)
    from homr import divided  # noqa: PLC0415

    two = divided.in_two(staffs, clefs, leading_clefs, boxes, cast, changed)  # Melodraft L51
    labels, clefs = two or (None, clefs)
    if not cast.named and labels is None:
        boxes = []
"""),
    ("""    first = not cast.pages and not cast.goes_on  # (the first system has the names in full)
    _trust(systems, cast, first)
    order = sorted(range(len(systems)), key=lambda i: (-len(systems[i]), i))
    of: dict[int, list[Part]] = {}
    for i in order:
""", """    first = not cast.pages and not cast.goes_on  # (the first system has the names in full)
    _trust(systems, cast, first)
    order = sorted(range(len(systems)), key=lambda i: (-len(systems[i]), i))
    of: dict[int, list[Part]] = {}
    if labels is not None:  # Melodraft L51
        of = divided.cast_divided(staffs, systems, labels, cast, first)
        order = []
    for i in order:
"""),
    ("""    if any(len(slots) < len(cast.parts) for slots in result):
        cast.hides = True  # Melodraft L50
""", """    parts = sum(not part.second_of for part in cast.parts)  # Melodraft L51: (the second staff of a part is hidden by itself)
    if any(sum(not shown[k].second_of for k in slots) < parts for slots in result):
        cast.hides = True  # Melodraft L50
    if any(len(slots) < len(cast.parts) for slots in result):
"""),
    ("""        if not result[k][0] and (k not in cast.first or (not names and len(cast.first) < len(page))):
""", """        if part.second_of:  # Melodraft L51
            result[k] = ("", "")
            continue
        divided = any(one.second for one in page)
        if not result[k][0] and (k not in cast.first or divided or (not names and len(cast.first) < len(page))):
"""),
]

STAFFS_TOGETHER_L51 = [
    ("""import itertools

""", """import itertools
import re  # Melodraft L51

"""),
    ("""def fill_blank_measures(systems: list[list[tuple[Staff, list[EncodedSymbol]]]], image: NDArray) -> None:
""", """def _pairs_of_bars(own: list[float], theirs: list[float]) -> tuple[float, set[int], set[int]]:
    \"\"\"Which bar lines of a staff are those of the others, in order, so that they are as near as can be: how far the farthest is,
    and the ones of each side which are left.\"\"\"
    few, many = sorted((own, theirs), key=len)
    ways = min(
        ((sum(abs(a - many[k]) for a, k in zip(few, there, strict=True)), there) for there in itertools.combinations(range(len(many)), len(few))),
        default=(0.0, ()),
    )[1]
    off, left = max((abs(a - many[k]) for a, k in zip(few, ways, strict=True)), default=0.0), set(range(len(many))) - set(ways)
    return (off, left, set()) if many is own else (off, set(), left)


def _first_bars(rows: list[_Row], lean: float, first: bool) -> list[_Row]:
    \"\"\"
    Melodraft L51: a staff read with a bar line before its first note. In the first system of a page homr writes a measure for it,
    and in the others nothing: it is a first measure that was not read, which rests, when the others have one more, and else none.
    \"\"\"
    begins = [bool(row.measures and not row.measures[0].count and "barline" in row.symbols[row.measures[0].last].rhythm) for row in rows]
    if not any(begins) or all(begins):
        return rows
    counts = [row.count for row, one in zip(rows, begins, strict=True) if not one]
    usual = max(counts, key=lambda count: (counts.count(count), count))
    theirs = [next((row.level(x) for m in row.measures if m.count and (x := _place(row, m.last)) is not None), None) for row, one in zip(rows, begins, strict=True) if not one and row.count == usual]
    theirs = [x for x in theirs if x is not None]
    for row, one in zip(rows, begins, strict=True):
        at = row.measures[0].last if one else 0
        if one and row.count == usual and first:
            del row.symbols[at]
        elif one and row.count + 1 == usual:
            x = _place(row, at)
            if first or (x is not None and theirs and abs(row.level(x) - float(np.median(theirs))) <= 4 * row.unit):
                eprint("A staff begins with a bar line, and has a measure less than the others: it rests in the first")
                row.symbols[at:at] = long_rest(1, row.staff.is_grandstaff)
    return [_Row(row.staff, row.symbols, lean) for row in rows]


def _bars_of(row: _Row) -> list[float | None]:
    return [(row.level(x) if (x := _place(row, m.last)) is not None else None) for m in row.measures if m.count and m.closed]


def _written(row: _Row, measure: _Measure) -> float:
    \"\"\"How long what a staff of one voice has in a measure is, in whole notes, as well as it can be told.\"\"\"
    total = 0.0
    for i in range(measure.first, measure.last + 1):
        said = re.fullmatch(r"(?:note|rest)_(\\d+)(\\.*)", row.symbols[i].rhythm)
        if said and int(said[1]) and not (i and row.symbols[i - 1].rhythm == "chord"):
            total += (2 - 0.5 ** len(said[2])) / int(said[1])
    return total


def _without_a_stray_rest(rows: list[_Row], lean: float) -> list[_Row]:
    \"\"\"Melodraft L51: a staff with one measure more than the others, which is only a rest too short for one, where the others have no bar line.\"\"\"
    for row in rows:
        most = max(other.count for other in rows if other is not row)
        played = [m for m in row.measures if m.count]
        if row.count != most + 1 or row.staff.is_grandstaff or most < 2 or not all(m.closed for m in played):  # noqa: PLR2004
            continue
        theirs = [bars for other in rows if other.count == most and len(bars := _bars_of(other)) == most and None not in bars]
        own, long = _bars_of(row), [_written(row, m) for m in played]
        for k, measure in enumerate(played):
            left = own[:k] + own[k + 1 :]
            short = measure.rest is not None and 0 < long[k] <= 0.5 * float(np.median(long[:k] + long[k + 1 :]))
            if short and theirs and None not in own and all(abs(a - b) <= 2 * row.unit for bars in theirs for a, b in zip(left, bars, strict=True)):
                eprint("A staff has a measure more than the others, with only a short rest: it goes")
                row.symbols[measure.first : measure.last + 1] = [s for s in row.symbols[measure.first : measure.last] if not _is_played(s.rhythm)]
                return [_Row(one.staff, one.symbols, lean) for one in rows]
    return rows


def _as_many_as_the_others(rows: list[_Row], lean: float, first: bool = False) -> None:
    \"\"\"
    Melodraft L51: the staffs of a system have as many measures as each other, and one that was read with more or fewer goes on
    beside the others by as much to the end of the piece. When at least two of three agree, their bar lines say which one of
    the others is none, or was not read: what is past the last bar line (a time signature told ahead for the next line) goes,
    and so does a bar line inside a measure; one that is missing is put. What this does not solve gets rests at the end of
    the line, so that the next one begins together.
    \"\"\"
    rows = _without_a_stray_rest(_first_bars(rows, lean, first), lean)
    counts = [row.count for row in rows]
    usual = max(counts, key=lambda count: (counts.count(count), count))
    if len(rows) > 2 and 3 * counts.count(usual) >= 2 * len(rows) and counts.count(usual) < len(rows) and usual < 13:  # noqa: PLR2004
        ends = [_bars_of(row) for row in rows]
        told = [own for own, count in zip(ends, counts, strict=True) if count == usual == len(own) and None not in own]
        lines = [float(np.median(at)) for at in zip(*told, strict=True)] if told else []
        for row, own, count in zip(rows, ends, counts, strict=True):
            if count == usual or not lines or None in own or len(own) != count or abs(count - usual) > 2:  # noqa: PLR2004
                continue
            off, more, fewer = _pairs_of_bars(own, lines)
            if off > 4 * row.unit:
                continue
            played = [m for m in row.measures if m.count]
            past = [k for k in more if own[k] > lines[-1] + row.unit and all(j in more for j in range(k, count))]
            inside = [k for k in more if k not in past and k + 1 < count]
            if len(past) + len(inside) != len(more):
                continue
            drop = {i for k in past for i in range(played[k].first, played[k].last + 1)} | {played[k].last for k in inside}
            put: list[int] = []
            for k in fewer:
                at = next((i for i, s in enumerate(row.symbols) if _is_played(s.rhythm) and (x := _place(row, i)) is not None and row.level(x) > lines[k]), None)
                if at is not None and at > 0 and row.symbols[at - 1].rhythm != "chord" and any(m.first < at <= m.last and any(_is_played(s.rhythm) for s in row.symbols[m.first : at]) for m in played):
                    put.append(at)
            if len(put) != len(fewer):
                continue
            eprint("A staff has", count, "measures and the others", usual, "- dropped past the end:", len(past), "inside:", len(inside), "put:", len(put))
            symbols = []
            for i, symbol in enumerate(row.symbols):
                symbols.extend([EncodedSymbol("barline")] * put.count(i))
                if i not in drop:
                    symbols.append(symbol)
            row.symbols[:] = symbols
    rows = [_Row(row.staff, row.symbols, lean) for row in rows]
    long = [sum(max(1, _lasts(m)) for m in row.measures if m.count) for row in rows]
    for row, count in zip(rows, long, strict=True):
        if 0 < count < max(long) and len(rows) > 1:
            eprint("A staff has", count, "measures and another", max(long), "- it rests in the last")
            if row.symbols and not _is_bar(row.symbols[-1].rhythm):
                row.symbols.append(EncodedSymbol("barline"))
            for _ in range(max(long) - count):
                row.symbols.extend([*long_rest(1, row.staff.is_grandstaff), EncodedSymbol("barline")])


def fill_blank_measures(systems: list[list[tuple[Staff, list[EncodedSymbol]]]], image: NDArray) -> None:
"""),
    ("""        _agree_on_rests([_Row(staff, symbols, lean) for staff, symbols in system])
""", """        _agree_on_rests([_Row(staff, symbols, lean) for staff, symbols in system])
        _as_many_as_the_others([_Row(staff, symbols, lean) for staff, symbols in system], lean, system is systems[0])  # Melodraft L51
"""),
]

MOVEMENTS_L51 = [
    ("""def hide_as_the_page(root: ET.Element) -> bool:
""", """def hide_as_the_page(root: ET.Element, seconds: set[int] | frozenset[int] = frozenset()) -> bool:  # Melodraft L51: seconds
"""),
    ("""it, with one measure of rest whose staff is not printed (MuseScore's engine then hides them all).\"\"\"
    for part in root.findall("part"):
""", """it, with one measure of rest whose staff is not printed (MuseScore's engine then hides them all). seconds: the places of
    the parts which are the second staff of another.\"\"\"
    for place, part in enumerate(root.findall("part")):
        if place in seconds:
            continue
"""),
]

PRINTED_TEXTS_L51 = [
    ("""def _is_beside(box: TextBox, staffs: list[Staff]) -> bool:  # Melodraft L32b
    \"\"\"Whether it is to the left of a staff, at its height: the name of a part.\"\"\"
    y = float(box.top + box.bottom) / 2
""", """def _is_between(box: TextBox, staffs: list[Staff]) -> bool:  # Melodraft L51
    \"\"\"Whether it is to the left of the staffs, between one and the next: the name of a part which has the two.\"\"\"
    y = float(box.top + box.bottom) / 2
    for upper, lower in zip(staffs, staffs[1:], strict=False):
        unit = float(upper.average_unit_size)
        if upper.grid[0].y[-1] < y < lower.grid[0].y[0] < upper.grid[0].y[-1] + 24 * unit:
            return bool(box.right <= max(upper.min_x, lower.min_x) + 2 * unit and box.bottom - box.top < 5 * unit)
    return False


def _is_beside(box: TextBox, staffs: list[Staff]) -> bool:  # Melodraft L32b
    \"\"\"Whether it is to the left of a staff, at its height: the name of a part.\"\"\"
    y = float(box.top + box.bottom) / 2
"""),
    ("""    lines = []
    for corners in [] if found is None else np.asarray(found, dtype=np.float32):
""", """    lines, between = [], []
    for corners in [] if found is None else np.asarray(found, dtype=np.float32):
"""),
    ("""        if _is_beside(one, staffs):
            lines.append((one, corners))
    return _read(lines, strip, reader)
""", """        if _is_beside(one, staffs):
            lines.append((one, corners))
        elif _is_between(one, staffs):  # Melodraft L51
            between.append((one, corners))
    return _read(lines, strip, reader) + _read(between, strip, reader)
"""),
]

TITLE_DETECTION_L51 = [
    ("""_PLAYERS |= {"violone"}  # Melodraft L50
""", """_PLAYERS |= {"violone"}  # Melodraft L50
_PLAYERS |= {"violincello", "violincelli", "violincellos", "vio"}  # Melodraft L51: as many scores have them printed
"""),
    ("""    text = re.sub(r"\\b([ABDEG])b\\b", "\\\\1\u266d", text)  # "Bb Trumpet"
""", """    if text.rstrip(".") != "Db":  # (Melodraft L51: the double bass)
        text = re.sub(r"\\b([ABDEG])b\\b", "\\\\1\u266d", text)  # "Bb Trumpet"
"""),
]

MUSIC_XML_L51 = [
    ('"cello violoncello violoncellos violoncelo violoncelle",\n',
     '"cello violoncello violoncellos violoncelo violoncelle violincello violoncelli violincelli",\n'),
    ("""    choir = any(word in (["soprano"], ["tenor"], ["tenore"]) for word in words)
""", """    choir = any(word in (["soprano"], ["tenor"], ["tenore"]) for word in words)
    # Melodraft L51: the bass of the strings
    strings = not choir and any(its and its[0] in names.split() for its in words for (sound, _), names in _SOUNDS.items() if sound in ("strings.violin", "strings.cello"))
"""),
    ("""        for (its_sound, program), known in _SOUNDS.items():
""", """        low = "contrabass contrabasso contrabassi contrabasses contrabaixo contrabajo contrebasse contrebasses kontrabass kontrabasse"
        if its[0] in low.split() or (strings and its[0] in ("bass", "basso", "basses", "bassi", "baixo", "bajo", "basse")):
            sound.text = "strings.contrabass"
            part.find("midi-instrument/midi-program").text = "44"
            continue
        for (its_sound, program), known in _SOUNDS.items():
"""),
]

STAFF_PARSING_L51 = [
    ("""    parts = cast_page(staffs, lambda staff: _leading_signs(read(staff), ("clef",)), texts_beside, cast)
""", """    def changed() -> None:  # Melodraft L51: two staffs taken for a piano's are two, or two systems taken for one
        regions.__init__(staffs)  # type: ignore[misc]
        tell_staffs(staffs)

    parts = cast_page(staffs, lambda staff: _leading_signs(read(staff), ("clef",)), texts_beside, cast, changed)
"""),
]

MAIN_L51 = [
    ('from homr.hidden_staffs import Cast, close_slurs, names_of, with_every_part  # Melodraft L32b\n',
     'from homr.divided import merge_divided, same_meters, short_names  # Melodraft L51\n'
     'from homr.hidden_staffs import Cast, close_slurs, names_of, with_every_part  # Melodraft L32b\n'),
    ("""    changed = cast.hides and hide_as_the_page(tree.getroot()) or changed
    if close_slurs(tree.getroot()) or changed:
""", """    changed = same_meters(tree.getroot()) or changed  # Melodraft L51
    changed = short_names(tree.getroot(), cast) or changed
    seconds = {i for i, part in enumerate(cast.parts) if part.second_of}
    changed = cast.hides and hide_as_the_page(tree.getroot(), seconds) or changed
    changed = close_slurs(tree.getroot()) or changed
    if merge_divided(tree.getroot(), cast) or changed:
"""),
]

# Item L59 (docs/LEVE-REGISTRO.md, L59): a PDF with the score and, after it, the part of each instrument. homr read it all one
# after the other: 44 measures were 1090. Told by HOMR_SCORE that the app knows of it, homr leaves the pages of the parts out and
# says which they are; without it, everything is as before. "0" on the first pages of a PDF; on the next ones, of a long PDF, what
# the comment "score" said at the end of the ones before: the measures of the score so far, the staffs of its largest system and,
# among the parts, the measures of the one it was in. A "+" at the end says that more pages of the PDF come after these.
MARK_L59 = 'Melodraft L59'

PARTS_AFTER = r'''# Melodraft L59: the parts of the instruments, printed after their score (docs/LEVE-REGISTRO.md, L59)
"""
Which pages, after those of a score, are the parts of its instruments: the staffs stand alone, the name of an instrument is
printed at the top of the page, and the measures begin again from 1, and are as many as the score's. Nothing less will do: a
solo in the middle of a piece goes on counting, the next song of a book has a title and a length of its own, and in a PDF of
parts alone there is no score before them. The pages of the parts are judged together, when the score goes on or the pages end,
and in doubt they all stay. Meanwhile they are read as any other, and what they changed is undone if they are left out.
"""

import copy
import os
import re
import xml.etree.ElementTree as ET

import cv2
import numpy as np

from homr import exercises, number_recognition
from homr.hidden_staffs import Cast, _apart
from homr.model import MultiStaff
from homr.simple_logging import eprint
from homr.staffs_together import _lean, _Row
from homr.transformer.vocabulary import EncodedSymbol
from homr.type_definitions import NDArray

NEAR = 0.06  # how much longer or shorter than the score a part may be, as some measures are read wrong
SHORTEST, LONGEST = 0.5, 1.2  # and one with the name or the numbers of a part: many measures may be drawn as a rest that is not read
FEW = 3  # staffs in a system of a part, at the most: those of an organ, or of divided strings
START = 5.0  # staff spaces from the beginning of the staff on in which the number of its first measure may be
WITH = set("em en in o ou or oder part parte partie stimme and e et und y sib lab reb solb dob sol sax".split())
WHOLE = {"sax", "voz"}  # the names of three letters which are not taken for an initial ("Cor. A. F.")


def instrument(text: str, sure: float) -> str:
    """The text over a page when it is the name of an instrument and nothing else: "Clarinet in Bb 1", "Flute (piccolo)"."""
    from homr.title_detection import _BESIDE, _DRUMS, _PLAYERS, _name_words  # noqa: PLC0415

    words = _name_words(re.sub(r"\([^)]*\)?", " ", text))
    if not words or sure < 0.7 or len(words) > 6 or any(w.isdigit() and int(w) > 8 for w in words):  # noqa: PLR2004
        return ""
    players = _PLAYERS | _DRUMS

    def is_player(word: str) -> bool:
        if word in players:
            return len(word) > 3 or word in WHOLE  # noqa: PLR2004
        return len(word) > 5 and any(abs(len(word) - len(one)) < 2 and _apart(word, one) == 1 for one in players)  # noqa: PLR2004

    known = [is_player(word) for word in words]
    if not any(known) or not all(k or w.isdigit() or w in _BESIDE or w in WITH or w in players for k, w in zip(known, words, strict=True)):
        return ""
    return " ".join(text.split())


def top_name(boxes: list, staffs: list[MultiStaff]) -> str:
    """The instrument printed over the first staff of a page."""
    top = min(float(staff.grid[0].y[0]) for row in staffs for staff in row.staffs)
    names = [(float(box.top), name) for box in boxes if float(box.bottom) < top and (name := instrument(box.text, getattr(box, "sure", 0.0)))]
    return min(names)[1] if names else ""


def count_bars(symbols: list[EncodedSymbol]) -> int:
    """The measures of a line, those of its rests of many measures too."""
    count, played = 0, False
    for symbol in symbols:
        rhythm = symbol.rhythm
        if "barline" in rhythm or "repeat" in rhythm:
            count, played = count + played, False
        elif rhythm.startswith(("note", "rest", "measureRest")):
            many = re.fullmatch(r"rest_(\d+)m", rhythm)
            count, played = count + (int(many[1]) - 1 if many else 0), True
    return count + played


class Page:
    """What a page says of whether it is of a part."""

    def __init__(self, index: int, sizes: list[int], name: str, bars: list[int], numbers: list[list]):
        self.index, self.sizes, self.name, self.each, self.numbers = index, sizes, name, bars, numbers
        self.path = ""

    @property
    def bars(self) -> int:
        return sum(self.each)

    def agrees(self, first: int) -> int:
        """How many of the numbers printed where the lines begin are right, if the page begins with this measure."""
        at, count = first, 0
        for i, (bars, tokens) in enumerate(zip(self.each, self.numbers, strict=True)):
            count += (i > 0 or first > 1) and any(token.reads(at) for token in tokens)
            at += bars
        return count


def first_numbers(systems: list, image: NDArray) -> list[list]:
    """The numbers printed over the beginning of each line."""
    reader = number_recognition._get_reader()
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image  # noqa: PLR2004
    result = []
    for system in systems:
        result.append([])
        if not system or reader is None:
            continue
        row = _Row(*system[0], _lean([staff for staff, _ in system]))
        strip, across = exercises._strip(gray, row)
        begins = int(np.searchsorted(across, float(row.staff.grid[0].x)))
        found = [t for t in exercises._tokens(strip, begins, 0) if t.center * exercises.UNIT < begins + START * exercises.UNIT]
        exercises._read(strip, found, reader)
        result[-1] = [t for t in found if t.slots is not None]
    return result


class PartsAfter:
    """The score being read, and the pages after it which may be its parts."""

    def __init__(self, said: str):
        self.more = said.endswith("+")  # (the last part may go on in them)
        bars, staffs, into = (said.rstrip("+").split(":") + ["", ""])[:3]
        self.bars, self.staffs = int(bars), int(staffs or 0)
        self.into = int(into) if into else None  # the measures of the part it is in
        self.tail: list[Page] = []
        self.left: list[int] = []  # the pages left out
        self.gone: list[str] = []  # and their files
        self.saved: tuple = ()
        self.now: Page | None = None
        self.sizes: list[int] = []
        self.named = ""

    def wants(self, sizes: list[int]) -> bool:
        """Whether what is printed over the page may matter."""
        return self.has_score and (self._alone(sizes) or max(sizes) <= FEW)

    @property
    def has_score(self) -> bool:
        """Whether there is a score of several staffs before the page (the parts alone are no score)."""
        return self.bars > 0 and self.staffs > 1

    def _of_a_part(self, sizes: list[int], name: str) -> bool:
        """Whether the page may be of a part, by its staffs: one to a system, or a few among the pages of the parts."""
        among = bool(self.tail) or self.into is not None
        return self.has_score and (self._alone(sizes) or (among and bool(name) and max(sizes) <= FEW))

    @staticmethod
    def _alone(sizes: list[int]) -> bool:
        return sum(size == 1 for size in sizes) > len(sizes) / 2

    def begins(self, staffs: list[MultiStaff], boxes: list, cast: Cast, times: list | None) -> list | None:
        """Before the notes of a page are read. Gives the time signatures it begins in."""
        self.sizes = [len(row.staffs) for row in staffs]
        self.now, self.named = None, ""
        if self.wants(self.sizes):
            self.named = top_name(boxes, staffs)
        if self._of_a_part(self.sizes, self.named):
            if not self.tail:
                cast.after = None  # type: ignore[attr-defined]
                self.saved = copy.deepcopy(cast), times
                cast.after = self  # type: ignore[attr-defined]
            return times
        times = self.judge(cast, times)
        if self.into is not None:  # (another score, after the parts of the one before)
            self.bars, self.staffs, self.into = 0, 0, None
        return times

    def read(self, systems: list, image: NDArray) -> None:
        """What the notes of the page say, and its numbers."""
        bars = [max((count_bars(symbols) for _, symbols in system), default=0) for system in systems]
        numbers = first_numbers(systems, image) if self._of_a_part(self.sizes, self.named) else [[] for _ in bars]
        self.now = Page(-1, self.sizes, self.named, bars, numbers)

    def ends(self, index: int, path: str) -> None:
        """After a page was written."""
        page = self.now
        if page is None:
            return
        page.index, page.path = index, path
        if self._of_a_part(page.sizes, page.name):
            self.tail.append(page)
        else:
            self._more(page)

    def _more(self, page: Page) -> None:
        self.bars += page.bars
        self.staffs = max(self.staffs, *page.sizes)

    def _near(self, bars: int) -> bool:
        return abs(bars - self.bars) <= max(1, NEAR * self.bars)

    def _are_parts(self) -> tuple[bool, int]:
        """Whether the pages at the end are all of parts, and how many measures the last one has so far."""
        so_far, proven, first = self.into, self.into is not None, self.into is None
        # (each part: its pages' measures, whether it has a name, and whether its numbers begin again)
        found: list[list] = [[so_far, True, True]] if so_far else []
        for page in self.tail:
            again = page.agrees(1)
            goes_on = page.agrees(so_far + 1) if so_far else page.agrees(self.bars + 1) if first and not found else 0
            begins = again > goes_on
            if not found or self._near(so_far or 0) or (so_far or 0) > self.bars or begins or (page.name and not goes_on):
                if goes_on > again or not (page.name or begins or self._near(page.bars)):
                    return False, 0
                found.append([page.bars, bool(page.name), begins])
            else:
                found[-1][0] += page.bars
            so_far = found[-1][0]
        sure = sum(name and self._near(bars) for bars, name, _ in found)
        for i, (bars, name, begins) in enumerate(found):
            goes_on_later = self.more and i == len(found) - 1
            if bars > LONGEST * self.bars + 1:
                return False, 0
            # (among several parts there may be one that rests for almost all of the piece)
            if bars < SHORTEST * self.bars and not goes_on_later and not (name and sure > 1):
                return False, 0
            proven = proven or (name and (self._near(bars) or (begins and goes_on_later)))
        return proven, so_far or 0

    def judge(self, cast: Cast, times: list | None) -> list | None:
        """The pages at the end, if they are of parts, are left out, and what they said of the parts of the score forgotten."""
        if not self.tail:
            return times
        said = [(page.index + 1, page.name, page.bars, page.agrees(1)) for page in self.tail]
        are, so_far = self._are_parts()
        eprint("After the", self.bars, "measures of the score, are these its parts?", said, are)
        if are:
            self.left += [page.index for page in self.tail]
            self.gone += [page.path for page in self.tail]
            self.into = so_far
            saved, times = self.saved
            cast.__dict__.clear()
            cast.__dict__.update(saved.__dict__)
            cast.after = self  # type: ignore[attr-defined]
        else:
            for page in self.tail:
                self._more(page)
            self.into = None
        self.tail = []
        return times

    def without(self, paths: list[str], cast: Cast) -> list[str]:
        """The files of the score, at the end of the pages."""
        self.judge(cast, None)
        for path in self.gone:
            os.remove(path)
        return [path for path in paths if path not in self.gone]

    def tell(self, root: ET.Element) -> None:
        """In the score, for the app: the pages left out, and where the next pages of the PDF go on from."""
        into = "" if self.into is None else f":{self.into}"
        root.insert(0, ET.Comment(f" score: {self.bars}:{self.staffs}{into} "))
        if self.left:
            root.insert(0, ET.Comment(f" parts: {' '.join(map(str, self.left))} "))


def parts_after() -> PartsAfter | None:
    said = os.environ.get("HOMR_SCORE", "")
    return PartsAfter(said) if re.fullmatch(r"\d{1,5}(:\d{1,3}(:\d{1,5})?)?\+?", said) else None
'''

PRINTED_TEXTS_L59 = [
    ("def read_page(image: NDArray, reader: RapidOCR, staffs: list[Staff], names: bool = False) -> list[TextBox]:\n",
     "def read_page(  # Melodraft L59: top\n"
     "    image: NDArray, reader: RapidOCR, staffs: list[Staff], names: bool = False, top: bool = False\n"
     ") -> list[TextBox]:\n"),
    ("""    return _read(lines, image, reader) + (read_names(image, reader, staffs) if names else [])  # Melodraft L32b
""", """    over: list = []  # Melodraft L59: what is printed over the first staff, however far
    if top and staffs:
        first = min(float(staff.grid[0].y[0]) - 1.5 * float(staff.average_unit_size) for staff in staffs)
        for corners in [] if found is None else np.asarray(found, dtype=np.float32) / SMALLER:
            one = TextBox("", corners)
            if float(one.bottom) < first and not any(one.left == box.left and one.top == box.top for box, _ in lines):
                one.beside = True  # type: ignore[attr-defined]  (no text of a staff)
                over.append((one, corners))
    # (Melodraft L32b: and the names)
    return _read(lines, image, reader) + _read(over, image, reader) + (read_names(image, reader, staffs) if names else [])
"""),
    ("def read_in_background(image: NDArray, staffs: list[Staff], names: bool = False) -> Future:\n",
     "def read_in_background(image: NDArray, staffs: list[Staff], names: bool = False, top: bool = False) -> Future:  # Melodraft L59\n"),
    ("title_detection._reader, staffs, names)  # noqa: PLR2004", "title_detection._reader, staffs, names, top)  # noqa: PLR2004"),
]

STAFF_PARSING_L59 = [
    ("""    fill_blank_measures(systems, image)  # Melodraft L44
""", """    fill_blank_measures(systems, image)  # Melodraft L44
    if getattr(cast, "after", None):  # Melodraft L59
        cast.after.read(systems, image)
"""),
]

MAIN_L59 = [
    ('from homr.printed_texts import read_in_background  # Melodraft L35b\n',
     'from homr.parts_after import parts_after  # Melodraft L59\n'
     'from homr.printed_texts import read_in_background  # Melodraft L35b\n'),
    ("""            names=cast.needs_names([len(row.staffs) for row in multi_staffs]),  # Melodraft L32b
        )
""", """            names=cast.needs_names([len(row.staffs) for row in multi_staffs]),  # Melodraft L32b
            top=(after := getattr(cast, "after", None)) is not None and after.wants([len(row.staffs) for row in multi_staffs]),  # Melodraft L59
        )
        if after and words is not None:  # Melodraft L59
            try:
                over = words.result(120) if after.wants([len(row.staffs) for row in multi_staffs]) else []
            except Exception as e:  # noqa: BLE001 (a page without its texts, not no page)
                eprint("What is printed over the page could not be read:", repr(e))
                over = []
            inherited_times = after.begins(multi_staffs, over, cast, inherited_times)
"""),
    ("""    cast = Cast(goes_on=times is not None, several=len(images) > 1)  # Melodraft L32b
""", """    cast = Cast(goes_on=times is not None, several=len(images) > 1)  # Melodraft L32b
    after = cast.after = parts_after()  # Melodraft L59
"""),
    ("""            mark_page(xml_path, page, crop, turn)  # Melodraft L23n
""", """            mark_page(xml_path, page, crop, turn)  # Melodraft L23n
            if after:  # Melodraft L59
                after.ends(page, xml_path)
"""),
    ("""        raise NoStaffDetectedError("No staffs found on any page")
""", """        raise NoStaffDetectedError("No staffs found on any page")
    if after:  # Melodraft L59
        xml_paths = after.without(xml_paths, cast)
        if not xml_paths:  # (the parts alone, of a score in the pages before)
            only = ET.Element("score-partwise", version="4.0")
            after.tell(only)
            ET.SubElement(only, "part-list")
            ET.ElementTree(only).write(replace_extension(images[0], ".musicxml"), encoding="UTF-8", xml_declaration=True)
            return
"""),
    ("""    if merge_divided(tree.getroot(), cast) or changed:
""", """    if after:  # Melodraft L59
        after.tell(tree.getroot())
        changed = True
    if merge_divided(tree.getroot(), cast) or changed:
"""),
]

MARK_L23Y = '# Melodraft L23y'

# Item L23y (docs/LEVE-REGISTRO.md, L23y): homr reads the notes and not the words under them. The lines of text of the page
# were read already (L35b), the words that are sung too, and thrown away. (1) lyrics.py: the lines which go along a staff
# are read once more, whole, with where each letter is; the ink says where each syllable begins and ends; and a line is of
# words that are sung only if its syllables are where the notes are. (2) Each goes to its note, or nowhere.
LYRICS = r'''# Melodraft L23y: the words that are sung (docs/LEVE-REGISTRO.md, L23y)
"""
The lines of words under a staff, each syllable with the note it is sung on. The lines are found among all the texts of the
page (printed_texts.py), read again as one strip each, along the staff, so that the short syllables are read too; where each
letter is comes from the reader, and where a syllable begins and ends, from the ink. When the notes are known, a line is of
the words that are sung only if its syllables are where the notes are, and a syllable which is at no note is left out.
"""

import re
import unicodedata

import cv2
import numpy as np
from rapidocr import RapidOCR

from homr.long_rests import _dark
from homr.model import Staff
from homr.simple_logging import eprint
from homr.staffs_together import _Row
from homr.type_definitions import NDArray

SURE = 0.55  # how sure the reader has to be of the letters of a syllable, one by one
FAR = 15.0  # staff spaces a line may be under its staff
HYPHENS = "-\u2010\u2011\u2012\u2013\u2014\u2212\u4e00\uff0d"
AT, NEAR = 1.3, 2.4  # staff spaces from a note: a syllable of it; one which can be of it, if no other note is as near
SAME, SMALL = set("cosvwxz"), set("acemnorsuvwxz")  # the letters drawn the same large and small; those with nothing over nor under
CHORD = re.compile(r"(\(?[A-H][#b\u266f\u266d]?(m|maj|min|dim|aug|sus|add|M|\u00b0|\u00f8|\+|\d|\(|\)|[#b\u266f\u266d]|/[A-G][#b\u266f\u266d]?|-)*\)?)+")
# how loud, also read as one ("sfppfp>") or not well ("JP"): a syllable has a vowel, or is one of a few letters by itself
LOUD = re.compile(r"[^\w]*[pmfjPMFJ][^\w]*|[^\w]*[pmfszrjPMFSZRJ][^\w]*([pmfszrjPMFSZRJ][^\w]*)+")

PEDAL = re.compile(r"[PLDRFT]?[eao]{1,2}[dc]?s?[.,][\W\d]*")
# two words on one note, with a tie: a vowel at the end of one, and at the beginning of the other
ENDS = re.compile(r"[aeiouyh\u00e0-\u00f6\u00f8-\u00ff][,.;:!?]*$", re.IGNORECASE)
BEGINS = re.compile(r"\W*h?[aeiouy\u00e0-\u00f6\u00f8-\u00ff]", re.IGNORECASE)
RIGHTS = re.compile(r"copyright|rights reserved|\u00a9", re.IGNORECASE)


class Syllable:
    """What is written between two gaps of a line, on the page."""

    def __init__(self, text: str, left: float, right: float, y: float, sure: float):
        self.text, self.left, self.right, self.y, self.sure = text, left, right, y, sure
        self.joined = False  # a hyphen comes after it
        self.line = 0.0  # how far the line after it goes, that says it is held
        self.start = left  # where its own letters begin (after "1.")
        self.tied = False  # it shares its note with the next one
        self.parts: list[Syllable] = []  # it may be these, printed close together
        self.gap = 0.0  # how wide the gap before it is, of those between two letters

    @property
    def center(self) -> float:
        return (self.start + self.right) / 2


class Row:
    """A line of words along a staff."""

    def __init__(self, y: float, tall: float, syllables: list[Syllable]):
        self.y, self.tall, self.syllables = y, tall, syllables
        self.goes_on = False  # a hyphen is before its first syllable
        self.loud = 0  # and how many signs of how loud were among them


class Page(list):
    """The lines of text of the page, and the rows of the words that may be sung."""

    sung: list[Row] = []


def _five_lines(staffs: list[Staff]) -> list[tuple[NDArray, NDArray, NDArray, float]]:
    """Each staff of five lines (two of a piano): where its points are, its top, its bottom and its unit."""
    result = []
    for staff in staffs:
        x = np.array([p.x for p in staff.grid], float)
        y = np.array([p.y for p in staff.grid], float)
        for first in range(0, y.shape[1] - 4, 5):
            top, bottom = y[:, first], y[:, first + 4]
            result.append((x, top, bottom, float(np.median(bottom - top)) / 4))
    return result


def _letters(text: str) -> str:
    return "".join(c for c in text if c.isalpha())


def _recognize(reader: RapidOCR, strips: list[NDArray]) -> list[list[tuple[str, float, float, bool]]]:
    """The letters of each strip: (letter, where from 0 to 1, how sure, whether a space is before it)."""
    was, reader.return_word_box = reader.return_word_box, True
    try:
        read = reader.recognize_txt(strips)
    finally:
        reader.return_word_box = was
    result = []
    for text, words in zip(read.txts or (), read.word_results or (), strict=False):
        letters, space, at = [], True, 0
        places = [] if words is None else [
            (c, (col + 0.5) / max(1.0, words.line_txt_len), sure)
            for word, cols, sures in zip(words.words, words.word_cols, words.char_confs, strict=True)
            for c, col, sure in zip(word, cols, sures, strict=True)
        ]
        for c in text:
            if c.isspace():
                space = True
            elif at < len(places):
                letters.append((*places[at], space))
                space, at = False, at + 1
        result.append(letters)
    return result


def _rows_of(boxes: list, staffs: list[tuple]) -> list[tuple[int, list, float]]:
    """The lines of text which go along a staff, under it (or over it, where there is none above): (which staff, the boxes, how tall)."""
    under: dict[int, list] = {}
    for box in boxes:
        x, y = float(box.center), float(box.top + box.bottom) / 2
        best = None
        for i, (xs, top, bottom, unit) in enumerate(staffs):
            if not xs[0] - 4 * unit < x < xs[-1] + 4 * unit:
                continue
            down, over = y - float(np.interp(x, xs, bottom)), float(np.interp(x, xs, top)) - y
            if 0 < down < FAR * unit and (best is None or down < best[0]):
                best = down, i, down
            elif best is None and 0 < over < 6 * unit:
                best = 1e6 + over, i, -over
        if best:
            under.setdefault(best[1], []).append((best[2], box))
    result = []
    for i, those in under.items():
        rows: list[list] = []
        unit = staffs[i][3]
        for down, box in sorted(those, key=lambda one: one[0]):
            tall = float(getattr(box, "tall", box.height))
            near = min(rows, key=lambda row: abs(np.median([d for d, _ in row]) - down), default=None)
            if near is not None and abs(np.median([d for d, _ in near]) - down) < 0.4 * min(tall, 3.5 * unit):
                near.append((down, box))
            else:
                rows.append([(down, box)])
        result += [(i, row, float(np.median([getattr(b, "tall", b.height) for _, b in row]))) for row in rows]
    return result


def _is_chords(words: list[str]) -> bool:
    """Whether a line is of chord symbols: "A" and "E" are words as well, and some of a line may have been read as others."""
    said = [w.strip(".,;:") for w in words]
    return sum(bool(CHORD.fullmatch(w)) for w in said) > 0.4 * len(said) or sum(bool(re.search(r"[A-G][#b]?(m|maj|sus|dim)?\d", w)) for w in said) >= 2  # noqa: PLR2004


def _is_latin(row: list[Syllable]) -> bool:
    """Whether the words are in the Latin alphabet: the others were not proved with this, and are left out."""
    letters = [c for one in row for c in one.text if c.isalpha()]
    return 2 * sum(c < "\u0250" or "\u1e00" <= c < "\u1f00" for c in letters) > len(letters)


def _is_told(row: list[Syllable], is_direction: "callable") -> bool:  # type: ignore[valid-type]
    """Whether a line is of what a score says to the players: a third of its words, or more, for sure; of signs of the pedal,
    which are read in many ways; or of whose the music is."""
    words = [re.sub(r"^[\W\d_]+", "", one.text) for one in row]
    if sum(bool(PEDAL.fullmatch(word)) for word in words) >= max(2, len(words) / 3) or RIGHTS.search(" ".join(words)):
        return True
    return 3 * sum(bool(is_direction(word)) for word in words) >= len(words)


def _is_plain(row: list[Syllable], tall: float) -> bool:
    """Whether a line is a plain one, with its words one space apart, as at the foot of a page: words that are sung are where the notes are."""
    gaps = [b.left - a.right for a, b in zip(row, row[1:], strict=False)]
    return len(gaps) > 2 and max(gaps) < 0.75 * tall and not any(one.joined or one.line for one in row)  # noqa: PLR2004


def _is_words(boxes: list, is_direction: "callable") -> int:  # type: ignore[valid-type]
    """How many words of a line may be sung: none in a line of chord symbols, or of what a score says to the players."""
    count, every = 0, []
    for box in boxes:
        if getattr(box, "sure", 1.0) < 0.7 or is_direction(box.text):  # noqa: PLR2004
            continue
        words = [w for w in re.split(r"[\s\-]+", box.text) if _letters(w) and not LOUD.fullmatch(w)]
        count += len(words)
        every += words
    return 0 if every and _is_chords(every) else count


def read_rows(image: NDArray, reader: RapidOCR, staffs: list[Staff], boxes: list, is_direction: "callable") -> list[Row]:  # type: ignore[valid-type]
    """The rows of words of the page, read again; none on a page without a line of four words along a staff."""
    fives = _five_lines(staffs)
    rows = [(i, row, tall, _is_words([b for _, b in row], is_direction)) for i, row, tall in _rows_of([b for b in boxes if _letters(b.text)], fives)]
    if not fives or max((words for *_, words in rows), default=0) < 4:  # noqa: PLR2004
        return []
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image  # noqa: PLR2004
    dark = _dark(gray, float(np.median([unit for *_, unit in fives])))
    usual = float(np.median([tall for _, _, tall, words in rows if words >= 4]))  # noqa: PLR2004
    strips, places = [], []
    for i, row, tall, words in rows:
        if not words or not 0.6 * usual < tall < 1.5 * usual:
            continue
        found = _strip(fives[i], row, usual)
        maps = [m.astype(np.float32) for m in found]
        strip, ink = cv2.remap(image, *maps, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE), cv2.remap(dark.astype(np.uint8) * 255, *maps, cv2.INTER_LINEAR) > 127  # noqa: PLR2004
        marks = _Marks(ink, usual)
        # (only the letters are read)
        strip[cv2.dilate(marks.other.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool) & ~cv2.dilate(marks.ink.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)] = np.median(strip.reshape(-1, strip.shape[2]), axis=0)
        for left, right in _pieces(marks.ink, usual):
            strips.append(strip[:, left:right])
            places.append((row, left, right, marks, maps))
    if not strips:
        return []
    result: dict[int, Row] = {}
    strips_of: dict[int, tuple] = {}
    for (row, left, right, marks, maps), letters in zip(places, _recognize(reader, strips), strict=True):
        mine = _syllables(letters, marks, left, right, usual)
        result.setdefault(id(row), Row(0.0, usual, [])).syllables += mine
        strips_of[id(row)] = marks, maps
    for which, one_row in result.items():
        marks, maps = strips_of[which]
        one_row.syllables.sort(key=lambda one: one.left)
        _put_signs(one_row.syllables, marks, usual)
        one_row.loud = marks.loud
        first = one_row.syllables[0].left if one_row.syllables else 0
        one_row.goes_on = any((a + b) / 2 < first for a, b in (*marks.dashes, *marks.read_dashes))
        for one in one_row.syllables:
            middle = int(min(maps[1].shape[1] - 1, max(0, one.center)))
            one.y = float(maps[1][maps[1].shape[0] // 2, middle])
            for every in (one, *one.parts):
                every.left, every.right, every.start, every.line = (float(maps[0][0, 0]) + v if v else 0.0 for v in (every.left, every.right, every.start, every.line))
    rows_read = [row for row in result.values() if row.syllables and not _is_chords([one.text for one in row.syllables]) and not _is_plain(row.syllables, row.tall) and _is_latin(row.syllables) and not _is_told(row.syllables, is_direction) and row.loud < max(2, len(row.syllables))]
    for row in rows_read:
        row.syllables = [one for one in row.syllables if _is_latin([one])]
    _tell_sizes(rows_read)
    for row in rows_read:
        row.y = float(np.median([one.y for one in row.syllables]))
    return rows_read


def _strip(five: tuple, row: list, tall: float) -> tuple[NDArray, NDArray]:
    """Where each point of the strip along a line of text is on the page."""
    xs, _, bottom, unit = five
    at, off = np.array([float(b.center) for _, b in row]), np.array([(float(b.top) + float(b.bottom)) / 2 - float(np.interp(b.center, xs, bottom)) for _, b in row])
    wide = np.array([max(1.0, float(b.width)) for _, b in row])
    x = np.arange(int(xs[0] - 2 * unit), int(xs[-1] + 2 * unit), dtype=float)
    if len(at) > 2 and at.max() - at.min() > 20 * unit:  # noqa: PLR2004  (the line may not go quite as the staff does)
        slope, level = np.polyfit(at, off, 1, w=np.sqrt(wide))
        more = level + slope * x
        more = np.clip(more, off.min(), off.max())
    else:
        more = np.full(len(x), float(np.average(off, weights=wide)))
    high = int(round(1.24 * tall))
    y = np.interp(x, xs, bottom) + more
    return np.repeat(x[None, :], high, 0), y[None, :] + (np.arange(high)[:, None] - (high - 1) / 2)


class _Marks:
    """What is on a strip: the ink of the letters, the hyphens, the lines after a held syllable, and the ties of two words on one note."""

    def __init__(self, ink: NDArray, tall: float):
        high = len(ink)
        count, labels, stats, middles = cv2.connectedComponentsWithStats(ink.astype(np.uint8), connectivity=8)
        self.ink, self.other = np.zeros_like(ink), np.zeros_like(ink)
        self.dashes: list[tuple[int, int]] = []
        self.lines: list[tuple[int, int]] = []
        self.ties: list[tuple[int, int]] = []
        for i in range(1, count):
            x, y, w, h, area = (int(v) for v in stats[i])
            level = middles[i][1] / high
            part = labels[y : y + h, x : x + w] == i
            letters = False
            if h <= max(2, 0.17 * tall) and w > 0.9 * tall and 0.36 < level < 0.95:  # noqa: PLR2004
                self.lines.append((x, x + w))
            elif h <= max(2, 0.24 * tall) and w >= 1.25 * h and 0.14 * tall < w < 0.8 * tall and 0.36 < level < 0.68 and area > 0.6 * w * h:  # noqa: PLR2004
                self.dashes.append((x, x + w))
            elif h <= 0.3 * tall and w >= 1.8 * h and w > 0.25 * tall and level >= 0.68:  # noqa: PLR2004
                if y + h < high - 1 or area < 0.6 * w * h:  # noqa: PLR2004
                    self.ties.append((x, x + w))
            else:
                # (not a bar line which goes through, nor what comes in from the lines above and below)
                letters = not (h >= high - 1 and w < 0.4 * tall) and not (y == 0 and y + h < 0.3 * high) and not (y + h >= high and y > 0.72 * high)  # noqa: PLR2004
            (self.ink if letters else self.other)[y : y + h, x : x + w] |= part
        self.lines = _joined(self.lines, 0.6 * tall)
        self.loud = 0  # how many signs of how loud were read on it, and left out
        self.read_dashes: list[tuple[int, int]] = []  # the hyphens which the reader saw


def _joined(lines: list[tuple[int, int]], gap: float) -> list[tuple[int, int]]:
    result: list[tuple[int, int]] = []
    for a, b in sorted(lines):
        if result and a - result[-1][1] < gap:
            result[-1] = result[-1][0], max(b, result[-1][1])
        else:
            result.append((a, b))
    return result


def _runs(on: NDArray) -> list[tuple[int, int]]:
    edges = np.flatnonzero(np.diff(np.concatenate([[False], on, [False]]).astype(np.int8)))
    return [(int(a), int(b)) for a, b in zip(edges[::2], edges[1::2], strict=True)]


def _pieces(ink: NDArray, tall: float) -> list[tuple[int, int]]:
    """The strip in pieces of a few words each, cut at its wide gaps."""
    runs = _runs(ink.any(0))
    if not runs:
        return []
    pieces, start, end = [], runs[0][0], runs[0][1]
    for a, b in runs[1:]:
        if a - end > 3 * tall or (a - end > 0.45 * tall and b - start > 14 * tall):
            pieces.append((start, end))
            start = a
        end = b
    pieces.append((start, end))
    room = int(0.3 * tall)
    return [(max(0, a - room), min(ink.shape[1], b + room)) for a, b in pieces]


def _syllables(letters: list, marks: _Marks, left: int, right: int, tall: float) -> list[Syllable]:
    """The letters of a piece put into syllables: parted by a space, a hyphen, a tie or a gap."""
    on, ink = marks.ink.any(0), marks.ink
    dashes, read = list(marks.dashes), []
    for c, at, sure, space in letters:
        x = left + at * (right - left)
        if c in HYPHENS:
            dashes.append((int(x), int(x)))
        elif c not in "_~=|\u203f":
            read.append((c, x, sure, space))
    if not read:
        return []
    # what is between a letter and the next: the widest gap, and where it is
    gaps = [(0, 0)]
    for (_, a, *_), (_, b, *_) in zip(read, read[1:], strict=False):
        gaps.append(max(((r - l, int(a) + (l + r) // 2) for l, r in _runs(~on[int(a) : int(b) + 1])), default=(0, 0)))
    usual = float(np.median([g for (g, _), (*_, space) in zip(gaps[1:], read[1:], strict=True) if not space] or [0]))
    cuts, soft = [0], []
    for k in range(1, len(read)):
        (before, a, *_), (after, b, _, space), (gap, _) = read[k - 1], read[k], gaps[k]
        between = any(a < (l + r) / 2 < b for l, r in dashes) or (gap > 0.35 * tall and any(a < (l + r) / 2 < b for l, r in marks.ties))
        if between or gap > 0.3 * tall or (space and gap > max(0.08 * tall, 1.3 * usual)) or (before in ",;:!?" and after.isalpha()) or (before.islower() and after.isupper()):
            cuts.append(k)
        elif space or gap > max(1, 1.2 * usual):
            soft.append(k)
    soft = sorted(sorted(soft, key=lambda k: -gaps[k][0])[:12])

    def part(first: int, end: int) -> Syllable:
        a, b = read[first][1], read[end - 1][1]
        low = gaps[first][1] or (int((read[first - 1][1] + a) / 2) if first else int(a - 0.9 * tall))
        top = (gaps[end][1] or int((b + read[end][1]) / 2)) if end < len(read) else int(b + 0.9 * tall)
        low, top = max(low, int(a - 0.9 * tall), 0), min(top, int(b + 0.9 * tall), len(on))
        runs = _runs(on[low:top])
        # (the ink which goes with these letters: not over a wide gap)
        while len(runs) > 1 and runs[1][0] - runs[0][1] > 0.4 * tall and low + runs[0][1] < a - 0.25 * tall:
            runs.pop(0)
        while len(runs) > 1 and runs[-1][0] - runs[-2][1] > 0.4 * tall and low + runs[-1][0] > b + 0.25 * tall:
            runs.pop()
        start, stop = (low + runs[0][0], low + runs[-1][1]) if runs else (int(a), int(b) + 1)
        highs = []
        for k in range(first, end):
            l = max(start, gaps[k][1] if k > first and gaps[k][0] else int(read[k][1] - 0.15 * tall))
            r = min(stop, gaps[k + 1][1] if k + 1 < end and gaps[k + 1][0] else int(read[k][1] + 0.15 * tall) + 1)
            rows = np.flatnonzero(ink[:, l:r].any(1)) if r > l else []
            highs.append((int(rows[-1]) - int(rows[0]) + 1) / tall if len(rows) else 0.0)
        # (how tall the first letter is by its left side, which nothing beside it reaches)
        side = np.flatnonzero(ink[:, start : start + max(2, int(0.2 * tall))].any(1))
        foot = np.flatnonzero(ink[:, start : start + max(2, int(0.35 * tall))].any(1))
        rise = (int(foot[-1]) - int(side[0]) + 1) / tall if len(side) else 0.0
        # (something thin, taller than a point, before the first letter)
        lead = bool(runs) and len(runs) > 1 and runs[0][1] - runs[0][0] < 0.25 * tall and low + runs[0][1] < a - 0.15 * tall and int(np.ptp(np.flatnonzero(ink[:, low + runs[0][0] : low + runs[0][1]].any(1)))) > 0.4 * tall
        one = Syllable(_as_written("".join(c for c, *_ in read[first:end]), highs), start, stop, 0.0, float(np.mean([v for *_, v, _ in read[first:end]])))
        one.highs, one.lead, one.rise = highs, lead, rise  # type: ignore[attr-defined]
        one.xs = [x for _, x, *_ in read[first:end]]  # type: ignore[attr-defined]
        return one

    result: list[Syllable] = []
    for first, end in zip(cuts, [*cuts[1:], len(read)], strict=True):
        one = part(first, end)
        inside = [k for k in soft if first < k < end]
        if inside:
            inside = sorted(sorted(inside, key=lambda k: -gaps[k][0])[:6])
            one.parts = [part(a, b) for a, b in zip([first, *inside], [*inside, end], strict=True)]
            for k, after in zip(inside, one.parts[1:], strict=True):
                after.gap = gaps[k][0] / max(1.0, usual)
        result.append(one)
    marks.read_dashes += dashes[len(marks.dashes) :]
    return _with_numbers(result, tall, marks)


def _tell_sizes(rows: list[Row]) -> None:
    """A letter by itself which is drawn the same large and small ("O", "o") is told by how tall the small letters of the page are;
    and the Spanish mark before an exclamation, which the reader does not know, by the one after it."""
    ones = [one for row in rows for one in row.syllables]
    # (in a photo the reader takes the wave of a tilde, or two points, for a line)
    said = "".join(one.text for one in ones).lower()
    points, waves = sum(said.count(c) for c in "\u00f6\u00fc\u00df"), sum(said.count(c) for c in "\u00e3\u00f5\u00e7\u00f1\u00e1\u00e9\u00ed\u00f3\u00fa\u00e0\u00ea\u00f4")
    lines = str.maketrans("\u0101\u014d\u016b\u0100\u014c\u01ce\u01d2", "\u00e4\u00f6\u00fc\u00c4\u00d6\u00e4\u00f6" if points > waves else "\u00e3\u00f5\u00fc\u00c3\u00d5\u00e3\u00f5")
    if waves > 2 and not points:  # noqa: PLR2004
        lines |= str.maketrans("\u00e4\u00c4", "\u00e3\u00c3")
    for one in ones:
        for each in (one, *one.parts):
            each.text = each.text.translate(lines)
    small = [high for one in ones for c, high in zip(one.text, one.highs, strict=False) if len(one.text) == len(one.highs) and c in SMALL and high]  # type: ignore[attr-defined]
    if not small:
        return
    usual, cries = float(np.median(small)), any("!" in one.text for one in ones)
    for one in ones:
        if one.text.lower() in SAME and one.highs[0]:  # type: ignore[attr-defined]
            one.text = one.text.upper() if one.highs[0] > 1.25 * usual else one.text.lower()  # type: ignore[attr-defined]
        elif len(one.text) == len(one.highs) > 1 and one.text[0] in "vwxz" and one.text[1].islower() and one.rise > 1.3 * usual:  # type: ignore[attr-defined]
            one.text = one.text[0].upper() + one.text[1:]
        if cries and one.lead and one.text[0].isupper():  # type: ignore[attr-defined]
            one.text = "\u00a1" + one.text
        elif cries and re.match(r"[i!][A-Z\u00c0-\u00de][a-z\u00e0-\u00ff]", one.text):
            one.text = "\u00a1" + one.text[1:]


def _put_signs(row: list[Syllable], marks: _Marks, tall: float) -> None:
    """What comes after each syllable of a whole strip: a hyphen, the line of a held one, or a tie."""
    for k, one in enumerate(row):
        after = row[k + 1].left if k + 1 < len(row) else float(marks.ink.shape[1])
        one.joined = any(one.right - 2 <= (a + b) / 2 <= after + 2 for a, b in (*marks.dashes, *marks.read_dashes))
        one.line = next((float(b) for a, b in marks.lines if one.right - 2 <= a <= min(after, one.right + 1.5 * tall)), 0.0)
        one.tied = k + 1 < len(row) and bool(ENDS.search(one.text) and BEGINS.match(row[k + 1].text)) and not one.joined and after - one.right < 1.3 * tall and any(one.right - 0.4 * tall <= (a + b) / 2 <= after + 0.4 * tall for a, b in marks.ties)
        if one.parts:
            one.parts[-1].joined, one.parts[-1].line, one.parts[-1].tied = one.joined, one.line, one.tied


def _as_written(text: str, highs: list[float]) -> str:
    """The letters which are drawn the same large and small are told by the ones beside them."""
    text = unicodedata.normalize("NFKC", text)
    if re.fullmatch(r"I[Il1|]{1,2}", text):
        return "Il"
    text = re.sub(r"(?<=[^\W\d])0|0(?=[^\W\d])", "o", text)
    letters = [c for c in text if c.isalpha()]
    if len(letters) > 1 and all(c.isupper() for c in letters if c.lower() not in SAME) and any(c.lower() not in SAME for c in letters):
        return text  # (all in capitals)
    result = [c.lower() if k and c.isupper() and c.lower() in SAME and text[k - 1].isalpha() else c for k, c in enumerate(text)]
    if len(letters) > 1 and text[0].isupper() and text[0].lower() in SAME and result[1] in SMALL and highs[1] and highs[0] < 1.12 * highs[1]:
        result[0] = text[0].lower()
    return "".join(result)


def _with_numbers(syllables: list[Syllable], tall: float, marks: _Marks) -> list[Syllable]:
    """The number of a verse goes with the syllable after it ("1. A"); what has no letters is dropped."""
    result: list[Syllable] = []
    number = None
    for one in syllables:
        one.text = re.sub(r"0(?=\.|$|[^\W\d])", "o", one.text) if one.text[:1] == "0" else one.text
        own = re.fullmatch(r"([1-9]\d?)[.,)]?", one.text)
        if own:
            number = one, own[1]
            continue
        glued = re.fullmatch(r"([1-9]\d?)[.,)]?(\D.*)", one.text)
        if glued and _letters(glued[2]):
            n = len(one.text) - len(glued[2])
            one.start = max(one.left, one.xs[n] - 0.3 * tall)  # type: ignore[attr-defined]
            one.text, number = glued[2], (one, glued[1])
        if LOUD.fullmatch(one.text):
            marks.loud += 1
            continue
        if not _letters(one.text):
            continue
        if one.text in ("l", "I"):
            one.text = "Il" if one.right - one.left > 0.4 * tall else "I"  # (two strokes)
        if number:
            one.text = one.text[0].upper() + one.text[1:]
        if number and one.left - number[0].right < 1.5 * tall:
            one.text, one.left = f"{number[1]}. {one.text}", min(one.left, number[0].left)
            one.parts = []
        number = None
        result.append(one)
    return result


class _Note:
    def __init__(self, x: float, symbols: list):
        self.x, self.symbols = x, symbols
        self.guessed = False  # homr did not see where it is, only between which ones


def _notes_of(lane: object) -> list[_Note]:
    """Where a syllable may be: the notes of the staff which begin together are one, and the rests none."""
    symbols, where = lane.row.symbols, {i: x for x, i in lane.played}  # type: ignore[attr-defined]
    groups, together = [], False
    for i, symbol in enumerate(symbols):
        if symbol.rhythm == "chord":
            together = True
            continue
        if not (together and groups):
            groups.append([])
        groups[-1].append(i)
        together = False
    notes = []
    for group in groups:
        those = [i for i in group if i in where and symbols[i].rhythm.startswith("note") and "G" not in symbols[i].rhythm.split("_")[-1] and symbols[i].pitch not in "._"]
        if those:
            notes.append(_Note(float(np.median([where[i] for i in those])), [symbols[i] for i in those]))
    return notes


def _in_order(notes: list[_Note], unit: float, late: bool) -> list[_Note]:
    """The notes as they are read, from left to right. A few are said to be where another one is: those go between the ones beside
    them. late: of two at one place, the second is the one which is there."""
    if not notes:
        return []
    # the most of them which go on to the right
    size, longest, before = len(notes), [1] * len(notes), [-1] * len(notes)
    for j in range(size):
        for i in range(max(0, j - 40), j):
            if notes[j].x - notes[i].x > 0.4 * unit and (longest[i] + 1 > longest[j] or late and longest[i] + 1 == longest[j]):  # noqa: PLR2004
                longest[j], before[j] = longest[i] + 1, i
    top = max(longest)
    ends = [j for j in range(size) if longest[j] == top]
    kept, j = [], ends[-1] if late else ends[0]
    while j >= 0:
        kept.append(j)
        j = before[j]
    kept.reverse()
    result = []
    for i, note in enumerate(notes):
        if i in kept:
            result.append(note)
            continue
        a, b = max((k for k in kept if k < i), default=None), min((k for k in kept if k > i), default=None)
        if a is None or b is None:
            continue
        new = _Note(notes[a].x + (notes[b].x - notes[a].x) * (i - a) / (b - a), note.symbols)
        new.guessed = True
        result.append(new)
    return result


def _fit(row: Row, notes: list[_Note], unit: float) -> tuple[list, float, list[Syllable], list[_Note]]:
    """The syllables of a row put at the notes of a staff (_put), and these notes."""
    ways = []
    for late in (False, True):
        order = _in_order(notes, unit, late)
        put, usual, ones = _put(row, order, unit)
        ways.append((len(put) - 0.4 * sum(d for _, _, d in put), (put, usual, ones, order)))
        if not any(note.guessed for note in order) and len(order) == len(notes):
            break
    return max(ways, key=lambda way: way[0])[1]


def _put(row: Row, notes: list[_Note], unit: float) -> tuple[list[tuple[Syllable, int, float]], float, list[Syllable]]:
    """Each syllable with its note, in order: (the syllable, which note, how far), how far a syllable is from a note, usually, and all of them."""
    ones = row.syllables
    if not notes or not ones:
        return [], 99.0, ones
    xs = np.array([note.x for note in notes])
    known = np.array([0.6 if note.guessed else 1.0 for note in notes])

    def off(one: Syllable) -> NDArray:
        # (a syllable which is held begins at its note)
        away = known * np.abs(xs - one.center) / unit
        return np.minimum(away, known * np.abs(xs - one.start - 0.6 * unit) / unit + 0.25) if one.line or one.joined else away

    ones = _parted(_tied(ones), xs, unit)
    away = [off(one) for one in ones]
    # the way with the least distance: best[j], the last syllable at note j - 1 or before; leaving one out costs SKIP
    skip, again = 3.0, 1.2
    size = len(xs)
    best = np.zeros(size + 1)
    ways: list[NDArray] = []
    for k, one in enumerate(ones):
        way = np.full(size + 1, -1)
        new = best + skip
        close = k > 0 and not ones[k - 1].joined and one.left - ones[k - 1].right < 0.6 * row.tall
        for j in range(1, size + 1):
            if away[k][j - 1] < NEAR:
                here = best[j - 1] + away[k][j - 1]
                if here < new[j]:
                    new[j], way[j] = here, j
                if close and k and ways[k - 1][j] == j and best[j] + away[k][j - 1] * 0.5 + again < new[j]:
                    new[j], way[j] = best[j] + away[k][j - 1] * 0.5 + again, size + 1 + j
        for j in range(1, size + 1):
            if new[j - 1] < new[j]:
                new[j], way[j] = new[j - 1], -2
        ways.append(way)
        best = new
    result, j = [], size
    for k in range(len(ones) - 1, -1, -1):
        while j > 0 and ways[k][j] == -2:  # noqa: PLR2004
            j -= 1
        way = int(ways[k][j])
        if way > size:
            result.append((ones[k], way - size - 2, float(away[k][way - size - 2])))
        elif way > 0:
            result.append((ones[k], way - 1, float(away[k][way - 1])))
            j = way - 1
    result.reverse()
    usual = float(np.median([min(a) for a in away]))
    return result, usual, ones


def _tied(ones: list[Syllable]) -> list[Syllable]:
    """The words that share a note, with a tie between them, are one syllable of it."""
    result: list[Syllable] = []
    for one in ones:
        if result and result[-1].tied:
            last = result.pop()
            both = Syllable(f"{last.text}\u203f{one.text}", last.left, one.right, last.y, min(last.sure, one.sure))
            both.start, both.joined, both.line, both.tied = last.start, one.joined, one.line, one.tied
            one = both
        result.append(one)
    return result


def _parted(ones: list[Syllable], xs: NDArray, unit: float) -> list[Syllable]:
    """Syllables printed so close that they were read as one are two when each is at a note of its own."""
    result = []
    for one in ones:
        inside = int(np.sum((xs > one.start + 0.2 * unit) & (xs < one.right - 0.2 * unit)))
        best: tuple[int, float, list[Syllable]] = (1, 0.0, [one])
        for choice in range(1, 2 ** max(0, len(one.parts) - 1) if inside > 1 else 1):
            some, off = [[one.parts[0]]], 0.0
            for k, part in enumerate(one.parts[1:]):
                if choice >> k & 1:
                    some.append([part])
                    off += 0.6 / max(0.1, part.gap)  # (at the wider gaps)
                else:
                    some[-1].append(part)
            if len(some) > inside or (one.line or one.joined) and len(some) > 1 and off > 0.4 * (len(some) - 1):
                continue
            new = []
            for those in some:
                whole = Syllable("".join(p.text for p in those), those[0].left, those[-1].right, one.y, one.sure)
                whole.start, whole.joined, whole.line, whole.tied = those[0].start, those[-1].joined, those[-1].line, those[-1].tied
                new.append(whole)
            at = [int(np.argmin(np.abs(xs - p.center))) for p in new]
            away = [abs(float(xs[j]) - p.center) / unit for j, p in zip(at, new, strict=True)]
            if len(set(at)) == len(at) and at == sorted(at) and max(away) < 1.0 and (len(new), -off - sum(away)) > (best[0], -best[1]):
                best = len(new), off + sum(away), new
        result += best[2]
    return result


class Sung:
    """A row of words and the staff it is of."""

    def __init__(self, lane: object, row: Row, above: bool, put: list, usual: float, ones: list[Syllable], notes: list[_Note]):
        self.lane, self.row, self.above, self.put, self.usual, self.ones, self.notes = lane, row, above, put, usual, ones, notes
        at = sum(d < AT for _, _, d in put)
        self.count, self.share = at, at / max(1, len(ones))
        self.cover, self.chance = self._looks()
        self.verse = 1
        self.goes_on = row.goes_on  # its first syllable goes on from the system before
        self.symbols = list(lane.row.symbols)  # type: ignore[attr-defined]  (as they were read)


    def _looks(self) -> tuple[float, float]:
        """How many of the notes along the words are sung or held by them, and how far a word is from a note against how far it
        would be by chance: a sentence printed over the notes leaves many out, and its words are anywhere between them."""
        if not self.put:
            return 0.0, 9.0
        xs, unit, ones = np.array([note.x for note in self.notes]), self.lane.unit, self.ones  # type: ignore[attr-defined]
        held: set[int] = set()
        for k, (one, j, _) in enumerate(self.put):
            after = self.put[k + 1][1] if k + 1 < len(self.put) else len(xs)
            held |= {i for i in range(j, max(after, j + 1)) if i == j or one.joined or one.line and xs[i] < one.line + 1.5 * unit}
        along = [i for i, x in enumerate(xs) if ones[0].left - unit < x < ones[-1].right + unit]
        apart = np.unique(xs)
        space = float(np.median(np.diff(apart))) / unit if len(apart) > 2 else 9.0  # noqa: PLR2004
        return sum(i in held for i in along) / max(1, len(along)), self.usual / max(0.2, space / 4)

    @property
    def fits(self) -> bool:
        """Whether it may be a line of words that are sung at all."""
        return self.cover >= 0.4 and (self.chance <= 0.85 or self.cover >= 0.95 and len(self.ones) >= 4)  # noqa: PLR2004


def find_sung(lanes: list, rows: list[Row]) -> list[Sung]:
    """The rows whose syllables are where the notes of a staff are."""
    found = []
    notes = {id(lane): _notes_of(lane) for lane in lanes}
    for row in rows:
        x = float(np.median([one.center for one in row.syllables]))
        here = [lane for lane in lanes if lane.x[0] - 4 * lane.unit < x < lane.x[-1] + 4 * lane.unit]
        over = max((lane for lane in here if lane.bottom(x) < row.y), key=lambda lane: lane.bottom(x), default=None)
        under = min((lane for lane in here if lane.top(x) > row.y), key=lambda lane: lane.top(x), default=None)
        ways = []
        if over is not None and row.y - over.bottom(x) < FAR * over.unit:
            ways.append(Sung(over, row, False, *_fit(row, notes[id(over)], over.unit)))
        if under is not None and under.top(x) - row.y < 6 * under.unit and (over is None or over.system != under.system):
            ways.append(Sung(under, row, True, *_fit(row, notes[id(under)], under.unit)))
        ways = [way for way in ways if way.put]
        if ways:
            # (the words are under their staff, unless they are plainly of the one below)
            best = ways[0] if len(ways) == 1 or ways[0].share > ways[1].share - 0.25 else ways[1]
            found.append(best)
    sure = [one for one in found if one.count >= 4 and one.share >= 0.6 and one.usual < 0.9]  # noqa: PLR2004
    hands = {(_hand(one.lane, lanes), one.above) for one in sure}
    kept = [one for one in found if one in sure or ((_hand(one.lane, lanes), one.above) in hands and one.count and one.share >= 0.5 and (one.count > 1 or not any(two is not one and two.lane is one.lane for two in found)))]  # noqa: PLR2004
    # (all the lines of the page together: a book of exercises has its sentences over the notes too)
    every = max(1, sum(len(one.ones) for one in kept))
    cover, chance = sum(one.cover * len(one.ones) for one in kept) / every, sum(one.chance * len(one.ones) for one in kept) / every
    if cover < 0.65 or chance > 0.8 and cover < 0.85:  # noqa: PLR2004
        return []
    kept = [one for one in kept if one.fits]
    _count_verses(kept)
    _go_on(kept, lanes)
    return kept


def _hand(lane: object, lanes: list) -> int:
    """Which staff of its system it is."""
    return [one for one in lanes if one.system == lane.system].index(lane)  # type: ignore[attr-defined]


def _count_verses(rows: list[Sung]) -> None:
    lanes: dict[tuple[int, bool], list[Sung]] = {}
    for one in rows:
        lanes.setdefault((id(one.lane), one.above), []).append(one)
    for those in lanes.values():
        for i, one in enumerate(sorted(those, key=lambda one: one.row.y), 1):
            one.verse = i


def _go_on(rows: list[Sung], lanes: list) -> None:
    """A word parted at the end of a system goes on in the next one."""
    lines: dict[tuple, list[Sung]] = {}
    for one in rows:
        lines.setdefault((_hand(one.lane, lanes), one.above, one.verse), []).append(one)
    for those in lines.values():
        those.sort(key=lambda one: one.lane.system)  # type: ignore[attr-defined]
        for before, one in zip(those, those[1:], strict=False):
            if one.lane.system == before.lane.system + 1 and before.ones and before.ones[-1].joined:  # type: ignore[attr-defined]
                one.goes_on = True


def not_sung(boxes: list, rows: list[Sung]) -> list:
    """The lines of text of the page without those which are sung."""

    def is_sung(box: object) -> bool:
        y = float(box.top + box.bottom) / 2  # type: ignore[attr-defined]
        return any(
            abs(one.y - y) < 0.5 * row.row.tall and one.right > box.left and one.left < box.right  # type: ignore[attr-defined]
            for row in rows
            for one in row.row.syllables
        )

    return [box for box in boxes if not is_sung(box)]


def _as_it_is_now(one: Sung, image: NDArray) -> None:
    """The notes of a staff some measures of which were read again since."""
    from homr.fingerings import straighten  # noqa: PLC0415
    from homr.printed_texts import Lane  # noqa: PLC0415

    lane = one.lane
    row = _Row(lane.row.staff, lane.row.symbols, lane.row.lean)  # type: ignore[attr-defined]
    one.lane = straighten([Lane(lane.system, row, lane.hand)], image)[0]  # type: ignore[attr-defined]
    one.put, _, one.ones, one.notes = _fit(one.row, _notes_of(one.lane), one.lane.unit)


def put_sung(rows: list[Sung], image: NDArray) -> int:
    """Each syllable goes to the note it is sung on; and those which may be of another one, or could not be read, are left out."""
    count = left_out = 0
    for one in rows:
        if not all(symbol is now for symbol, now in zip(one.symbols, one.lane.row.symbols, strict=False)) or len(one.symbols) != len(one.lane.row.symbols):  # type: ignore[attr-defined]
            _as_it_is_now(one, image)
        notes, unit, order = one.notes, one.lane.unit, one.ones  # type: ignore[attr-defined]
        said: dict[int, list[Syllable]] = {}
        for syllable, j, away in one.put:
            others = [abs(note.x - syllable.center) / unit for k, note in enumerate(notes) if k != j]
            if syllable.sure < SURE or (away > AT and min(others, default=99.0) < away + 1.0):
                continue
            said.setdefault(j, []).append(syllable)
        left_out += len(order) - sum(map(len, said.values()))
        for j, those in said.items():
            first, last = order.index(those[0]), order.index(those[-1])
            goes_on, went_on = order[last].joined, order[first - 1].joined if first else one.goes_on
            syllabic = "middle" if goes_on and went_on else "begin" if goes_on else "end" if went_on else "single"
            extend = ""
            if order[last].line and not goes_on:
                held = [k for k in range(j + 1, len(notes)) if notes[k].x < order[last].line + 1.2 * unit]
                if held:
                    extend = "start"
                    _give(notes[held[-1]], (one.verse, "", "", "stop", one.above, one.lane.hand))  # type: ignore[attr-defined]
            words = "".join(
                s.text if not k else f"\u203f{s.text}" if those[k - 1].tied else s.text if s.left - those[k - 1].right < 0.45 * unit else f" {s.text}" for k, s in enumerate(those)
            )
            _give(notes[j], (one.verse, words, syllabic, extend, one.above, one.lane.hand))  # type: ignore[attr-defined]
            count += len(those)
    if rows:
        eprint("The words that are sung:", count, "syllables, and", left_out, "left out")
    return count


def _give(note: _Note, said: tuple) -> None:
    symbol = note.symbols[0]
    if not hasattr(symbol, "melodraft_sung"):
        symbol.melodraft_sung = []
    symbol.melodraft_sung.append(said)
'''

PRINTED_TEXTS_L23Y = [
    ('from homr.long_rests import _dark\n', 'from homr.long_rests import _dark\nfrom homr.lyrics import Page, read_rows  # Melodraft L23y\n'),
    ("""    # (Melodraft L32b: and the names)
    return _read(lines, image, reader) + _read(over, image, reader) + (read_names(image, reader, staffs) if names else [])
""", """    near = _read(lines, image, reader)
    # (Melodraft L32b: and the names)
    page = Page(near + _read(over, image, reader) + (read_names(image, reader, staffs) if names else []))
    try:  # Melodraft L23y
        page.sung = read_rows(image, reader, staffs, near, lambda text: bool(direction(text)[0] or how_loud(text)))
    except Exception as e:  # noqa: BLE001 (a score without its words, not no score)
        eprint("The words that are sung could not be read:", repr(e))
    return page
"""),
]

STAFF_PARSING_L23Y = [
    ('from homr.point_mapping import PointMapping,', 'from homr.lyrics import find_sung, not_sung, put_sung  # Melodraft L23y\nfrom homr.point_mapping import PointMapping,'),
    ("""    boxes, known, texts, fingerings, lanes = [], "", [], [], []  # Melodraft L35b
""", """    boxes, known, texts, fingerings, lanes = [], "", [], [], []  # Melodraft L35b
    sung: list = []  # Melodraft L23y
"""),
    ("""            boxes = [box for box in boxes if not getattr(box, "beside", False)]
        texts = find_texts(lanes, image, boxes, known)
""", """            try:  # Melodraft L23y
                sung = find_sung(lanes, getattr(boxes, "sung", []))
            except Exception as e:  # noqa: BLE001
                eprint("The words that are sung could not be told:", repr(e))
            boxes = [box for box in boxes if not getattr(box, "beside", False)]
        texts = find_texts(lanes, image, not_sung(boxes, sung), known)  # Melodraft L23y
"""),
    ("""        eprint("The texts and the fingerings could not be put in the score:", repr(e))
""", """        eprint("The texts and the fingerings could not be put in the score:", repr(e))
    try:  # Melodraft L23y
        changed = bool(put_sung(sung, image)) or changed
    except Exception as e:  # noqa: BLE001
        eprint("The words that are sung could not be put in the score:", repr(e))
"""),
]

BUILDER_L23Y = [
    ("""        for chord in group.into_positions():
            self.measure.items.extend(self.note_chord(chord))
""", """        made = [note for chord in group.into_positions() for note in self.note_chord(chord)]
        for said in (said for symbol in group.symbols for said in getattr(symbol, "melodraft_sung", ())):  # Melodraft L23y
            firsts = [note for note in made if note.pitch is not None and not note.is_chord and not note.is_grace and note.staff == said[5]]
            if firsts:
                first = min(firsts, key=lambda note: note.voice)
                first.melodraft_sung = [*getattr(first, "melodraft_sung", ()), said]
        self.measure.items.extend(made)
"""),
]

WRITER_L23Y = [
    ("""    _notations(xml, note)
    if note.image_position is not None:
""", """    _notations(xml, note)
    for verse, text, syllabic, extend, above, _ in sorted(getattr(note, "melodraft_sung", ())):  # Melodraft L23y
        lyric = _sub(xml, "lyric", number=str(verse), **({"placement": "above"} if above else {}))
        for i, part in enumerate(text.split("\u203f") if text else ()):
            _sub(lyric, *(("elision", "\u203f") if i else ("syllabic", syllabic)))
            _sub(lyric, "text", part)
        if extend:
            _sub(lyric, "extend", type=extend)
    if note.image_position is not None:
"""),
]

# Item L23w2: homr took a staff for one found twice when the boxes around two staffs touched. One line that jumps to a stem or
# to the staff beside it is enough for that, and a good staff was gone; or, of a staff found in two pieces, one of them, with
# its measures. Now the lines tell (docs/LEVE-REGISTRO.md, L23w2).
MARK_L23W2 = '# Melodraft L23w2'

SAME_STAFF = '''# Melodraft L23w2: a staff is found twice when its lines are at the same place, not when the boxes around it touch
SAME_ROWS = 5.5  # staff spaces between the middles of two staffs, under which their lines are in each other's way
SAME_LINES = 0.5  # the same, under which they are the same five lines
ROWS_MET = 0.25  # the share of the columns both have, over which two staffs in each other's way can't both be there
ADDED = 4  # the staff spaces that a piece adds to a staff, from which it is joined to it

END = 15  # the staff spaces at the end of a piece which say where it goes on
REACH = 10  # how much shorter than it, in staff spaces, that staff is made as long as the other
SURE_ANCHORS = 3  # a staff in the box of another one stays with this many clefs and bar lines, and half as wide as it


def _middles(staff: RawStaff, columns: NDArray, unit: float) -> NDArray:
    """The height of the middle line at each column, by most of the five lines; NaN where fewer than three are."""
    result = np.full(len(columns), np.nan)
    for i, x in enumerate(columns):
        found = [
            fragment.get_center_extrapolated(x) - (k - 2) * unit
            for k, line in enumerate(staff.lines)
            if (fragment := line.get_at(x)) is not None
        ]
        if len(found) >= 3:  # noqa: PLR2004
            result[i] = np.median(found)
    return result


def _goes_on(middles: NDArray, columns: NDArray, to: float) -> float:
    """The height, at a column, of the straight line through the middles at these columns."""
    if len(columns) < END:
        return float(np.median(middles[columns]))
    return float(np.polyval(np.polyfit(columns, middles[columns], 1), to))


def _alone(one: NDArray, two: NDArray) -> int:
    """In how many columns in a row the first staff is and the second one is not."""
    edges = np.flatnonzero(np.diff(np.concatenate(([0], (one & ~two).astype(int), [0]))))
    return int((edges[1::2] - edges[::2]).max()) if len(edges) else 0


class _Meeting:
    """How a staff lies on another one, when the boxes around the two touch."""

    def __init__(self, staff: RawStaff, other: RawStaff):
        unit = float(np.median([anchor.average_unit_size for anchor in staff.anchors + other.anchors]))
        columns = np.arange(min(staff.min_x, other.min_x), max(staff.max_x, other.max_x), max(4.0, unit))
        one, two = _middles(staff, columns, unit), _middles(other, columns, unit)
        has_one, has_two = np.isfinite(one), np.isfinite(two)
        both = has_one & has_two
        self.adds, self.lacks = _alone(has_one, has_two), _alone(has_two, has_one)
        if both.sum() >= max(ADDED, 0.1 * min(has_one.sum(), has_two.sum())):
            apart = np.abs(one[both] - two[both]) / unit
            self.in_the_way = bool((apart < SAME_ROWS).mean() >= ROWS_MET)
            self.same_lines = bool((apart < SAME_LINES).mean() >= 0.8)  # noqa: PLR2004
        elif has_one.any() and has_two.any():
            # Two pieces side by side, or nearly: where their middles, going on straight, are halfway between them
            first, then = sorted((one, two), key=lambda middles: np.flatnonzero(np.isfinite(middles)).mean())
            end, begin = np.flatnonzero(np.isfinite(first))[-END:], np.flatnonzero(np.isfinite(then))[:END]
            halfway = (end[-1] + begin[0]) / 2
            step = abs(_goes_on(first, end, halfway) - _goes_on(then, begin, halfway))
            self.in_the_way, self.same_lines = bool(step < SAME_ROWS * unit), bool(step < SAME_LINES * unit)
        else:
            self.in_the_way, self.same_lines = True, False


def remove_duplicate_staffs(staffs: list[RawStaff]) -> list[RawStaff]:
    """
    Sometimes we find the same staff twice, but fail to connect them.
    This function removes the duplicates. A staff whose lines are elsewhere stays, and
    the pieces of one staff are joined.
    """
    result: list[RawStaff] = []
    kept, joined = 0, 0
    for staff in staffs:
        touching = [other for other in result if staff.is_overlapping(other)]
        rivals = [(o, m) for o, m in ((o, _Meeting(staff, o)) for o in touching) if m.in_the_way]
        if len(rivals) == 0:
            wide = max((0.5 * (other.max_x - other.min_x) for other in touching), default=0)
            if not touching or (len(staff.anchors) >= SURE_ANCHORS and staff.max_x - staff.min_x >= wide):
                result.append(staff)
                if touching:
                    staff.beside = [float(np.median([getattr(o, side) for o in touching])) for side in ("min_x", "max_x")]
                    kept += 1
            continue
        # The staff with the most anchors is the most reliable one
        same = [(other, m) for other, m in rivals if m.same_lines]
        across = sum(len(other.anchors) for other, m in rivals if not m.same_lines)
        if across >= len(staff.anchors):
            continue
        better = len(same) == 0 or (len(same) == 1 and len(same[0][0].anchors) < len(staff.anchors))
        if any((m.lacks if better else m.adds) >= ADDED for _, m in same):
            joined += 1
            for other, _ in same:
                staff = other.merge(staff)
        elif not better:
            continue
        result = [s for s in result if all(s is not other for other, _ in rivals)]
        result.append(staff)
    if kept or joined:
        eprint("Staffs whose boxes touch another's:", kept, "stay,", joined, "joined to their other piece")
    return result


def as_long_as_beside(staff: Staff, raw: RawStaff) -> Staff:
    """A staff kept beside another, from where the other begins to where it ends, if it lacks little: its clef may be there."""
    if not hasattr(raw, "beside"):
        return staff
    grid, unit = list(staff.grid), float(staff.average_unit_size)
    for side, to in zip((0, -1), raw.beside, strict=True):
        end, way = grid[side], 1 if side else -1
        if not unit < (to - end.x) * way <= REACH * unit:
            continue
        near = [point for point in grid if abs(point.x - end.x) <= END * unit]
        slope = np.polyfit([point.x for point in near], [point.y[2] for point in near], 1)[0] if len(near) > 3 else 0  # noqa: PLR2004
        more = [
            StaffPoint(x, [y + slope * (x - end.x) for y in end.y], end.angle)
            for x in np.arange(end.x + 10 * way, to + 5 * way, 10 * way)
        ]
        grid = grid + more if side else more[::-1] + grid
    return Staff(grid)


# The staffs thrown away on the last page with music that no staff kept has: homr can't tell what they are, and the person is told
GONE: list[Staff] = []


def left_out(found: list[RawStaff], staffs: list[RawStaff]) -> list[RawStaff]:
    """The staffs thrown away whose lines are, for a quarter of their width or more, where no staff is."""
    result = []
    usual = float(np.median([staff.max_x - staff.min_x for staff in staffs])) if staffs else 0
    for staff in found:
        if len(staff.anchors) < SURE_ANCHORS or staff.max_x - staff.min_x < 0.5 * usual:
            continue
        if any(staff is other for other in staffs):
            continue
        unit = float(np.median([anchor.average_unit_size for anchor in staff.anchors]))
        columns = np.arange(staff.min_x, staff.max_x, max(4.0, unit))
        middles = _middles(staff, columns, unit)
        there = np.isfinite(middles)
        free = there.copy()
        for other in staffs:
            if other.min_y - 9 * unit < staff.max_y and other.max_y + 9 * unit > staff.min_y:
                apart = np.abs(_middles(other, columns, unit) - middles)
                free &= ~(apart < SAME_ROWS * unit)
        if free.sum() >= max(10, 0.25 * there.sum()):
            result.append(staff)
    return result
'''

STAFF_DETECTION_L23W2 = [
    ('''def remove_duplicate_staffs(staffs: list[RawStaff]) -> list[RawStaff]:
    """
    Sometimes we find the same staff twice, but fail to connect them.
    This function removes the duplicates.
    """
    result: list[RawStaff] = []
    for staff in staffs:
        overlapping = [other for other in result if staff.is_overlapping(other)]
        if len(overlapping) == 0:
            result.append(staff)
            continue
        staff_duplicates = 2
        if len(overlapping) >= staff_duplicates:
            # Think this through again, for the moment we just take the existing ones
            continue
        if len(overlapping[0].anchors) < len(staff.anchors):
            # The staff with the most anchors is the most reliable one
            result = [s for s in result if s != overlapping[0]]
            result.append(staff)
    return result
''', SAME_STAFF),
    ("""    staffs = resample_staffs(raw_staffs)

    staffs = filter_edge_of_vision(staffs, image.shape)
    staffs = filter_neighbor_page(staffs)
""", """    staffs = [as_long_as_beside(*both) for both in zip(resample_staffs(raw_staffs), raw_staffs, strict=True)]  # Melodraft L23w2
    gone = resample_staffs(left_out(raw_staffs_with_possible_duplicates, raw_staffs))
    seen = filter_neighbor_page(filter_edge_of_vision(staffs + gone, image.shape)) if gone else []
    GONE[:] = [staff for staff in seen if any(staff is one for one in gone)]

    staffs = filter_edge_of_vision(staffs, image.shape)
    staffs = filter_neighbor_page(staffs)
"""),
]

RELIEUR_L23W2 = [
    ("""def mark_page(path: str, page: int, crop: tuple[int, int, int, int], turn: int = 0) -> None:  # Melodraft L23n, L23o3
""", """def mark_page(  # Melodraft L23n, L23o3, L23w2
    path: str, page: int, crop: tuple[int, int, int, int], turn: int = 0, gone: int = 0
) -> None:
"""),
    ("""            if turn:  # Melodraft L23o3
""", """            if gone:  # Melodraft L23w2: staffs thrown away that may have been good ones
                measure.insert(0, ET.Comment(f" staffsgone: {gone} "))
            if turn:  # Melodraft L23o3
"""),
]

MAIN_L23W2 = [
    # A small piece of a staff, found apart, is not one more staff that the flat page would lack
    ("""    if len(again.staffs) < len(single.staffs) and seen[1] < 1.1 * seen[0]:
""", """    whole = [  # Melodraft L23w2
        sum(s.max_x - s.min_x >= 0.5 * np.median([o.max_x - o.min_x for o in found.staffs]) for s in found.staffs)
        for found in (single, again)
    ]
    if len(again.staffs) < len(single.staffs) and seen[1] < 1.1 * seen[0] and whole[1] < whole[0]:
"""),
    ("""    detect_staff,
""", """    GONE,
    detect_staff,
"""),
    ("""    staffs = printed_here(staffs, predictions.original)  # Melodraft L23o5
""", """    gone = list(GONE)  # Melodraft L23w2
    if gone:
        # by its lines alone: one of the other side of the sheet may lie over the notes of this one
        gray = cv2.cvtColor(predictions.original, cv2.COLOR_BGR2GRAY)
        darkest = max(staff_ink(staff, gray)[0] for staff in staffs)
        gone = [staff for staff in gone if staff_ink(staff, gray)[0] >= THROUGH_LINES * darkest]
        eprint("Staffs thrown away with music which no other has:", len(gone))
    staffs = printed_here(staffs, predictions.original)  # Melodraft L23o5
"""),
    ("""    return SingleStaffs(predictions, debug, to_input_image, staffs, notes)
""", """    single = SingleStaffs(predictions, debug, to_input_image, staffs, notes)
    single.gone = len(gone)  # Melodraft L23w2
    return single
"""),
    ("""    single = detect_flat_staffs(image_path, config)  # Melodraft L23m3
""", """    single = detect_flat_staffs(image_path, config)  # Melodraft L23m3
    STAFFS_GONE[image_path] = single.gone  # Melodraft L23w2
"""),
    ("""def share_with_clefs(""", """STAFFS_GONE: dict[str, int] = {}  # Melodraft L23w2: how many staffs of each image may have been lost


def share_with_clefs("""),
    ("""            mark_page(xml_path, page, crop, turn)  # Melodraft L23n
""", """            mark_page(xml_path, page, crop, turn, STAFFS_GONE.get(image_file, 0))  # Melodraft L23n, L23w2
"""),
]

# Item L60: a sheet with two pages side by side (an open book, two pages printed on a sheet, or on a screen) was read as one
# page: the systems of the left page went on in those of the right one, and of 125 measures 68 came out. Now such a sheet is
# cut before anything else, and each page is read as a page of its own, the left one first. For the app both are the same
# page of the original: <!-- imgpage --> has its number twice, each time with the corner of its half
# (docs/LEVE-REGISTRO.md, L60).
MARK_L60 = '# Melodraft L60'

TWO_PAGES = r'''# Melodraft L60: two pages side by side on one sheet (docs/LEVE-REGISTRO.md, L60)
"""
An open book on a scanner, two pages printed on a sheet, or shown side by side on a screen: read as one page, the staffs of
the left one went on in those of the right one, and half of the measures were lost. The staffs say it: near the middle of a
sheet wider than tall, a strip from the top to the bottom crosses no line of a staff and nothing else that is printed, and
there are staffs on both sides. A space between two pages is as wide as their margins, or has the fold in it. One page has
no such strip: its staffs, its title or its texts cross the middle. Doubt means one page.
"""
from collections.abc import Callable
from dataclasses import dataclass

import cv2
import numpy as np

from homr.autocrop import even_light, flatten_quad, lines_run_down, straighten_page, turn_crop, turn_page
from homr.simple_logging import eprint
from homr.type_definitions import NDArray

WIDE = 2000  # how wide the sheet is looked at: the lines of 12 staffs on a page are still apart
SHEET = 1.1  # how much wider than tall a sheet of two pages is, at least
MIDDLE = 0.08  # how far from the middle of the staffs the space may be, in parts of their width
LEANS = np.arange(-0.08, 0.081, 0.01)  # how much the fold may lean, across for each pixel down
FEWEST = 5  # the lines of a staff


@dataclass
class Gap:
    """The strip without staffs: from and to, at half the height, and how it leans, in the image looked at."""

    start: int
    end: int
    lean: float
    unit: int  # the space between two lines of a staff
    clean: tuple[int, int]  # the widest part of it with nothing printed
    fold: tuple[int, int] | None  # the dark band, or the shadow of the fold
    outer: float  # the margins on the other sides of the staffs, together
    off: float  # how far from the middle of the staffs, in parts of their width
    rows: tuple[int, int]  # how many lines there are on each side
    systems: tuple[int, int]  # how many begin on each side


def _runs(on: NDArray) -> list[tuple[int, int]]:
    edges = np.flatnonzero(np.diff(np.concatenate(([0], on.astype(int), [0]))))
    return [(int(a), int(b)) for a, b in zip(edges[::2], edges[1::2], strict=True)]


def _unit(lines: NDArray) -> int:
    """How far apart the lines of a staff are."""
    height, width = lines.shape
    step, much = max(1, width // 40), np.zeros(60)
    for left in range(0, width - step, step):
        row = (lines[:, left : left + step].sum(1) > step // 2).astype(np.float32)
        if row.sum() >= FEWEST:
            for apart in range(3, min(60, height)):
                much[apart] += row[:-apart] @ row[apart:]
    # (the staffs are all as far apart too, and that may be found more often: the first peak)
    peaks = [d for d in range(3, 59) if much[d] >= max(much[d - 1], much[d + 1], 0.4 * much.max())]
    return peaks[0] if peaks else 3


def _systems(ink: NDArray, x: float, unit: int) -> int:
    """How many systems begin here: the lines of a staff, and the staffs joined by a line at their beginning."""
    begins = ink[:, max(0, round(x - unit)) : round(x + 1.5 * unit)].max(1, initial=0)
    joined = cv2.morphologyEx(begins[:, None], cv2.MORPH_CLOSE, np.ones((round(1.4 * unit) | 1, 1), np.uint8))[:, 0]
    return sum(end - start >= 3.5 * unit for start, end in _runs(joined))


def find_gap(gray: NDArray) -> Gap | None:
    """The widest strip near the middle of the sheet (gray, about WIDE across) that no staff crosses."""
    height, width = gray.shape
    near = max(9, round(width / 130)) | 1
    paper = cv2.morphologyEx(gray, cv2.MORPH_CLOSE, np.ones((near, near), np.uint8))
    ink = (paper.astype(np.float32) - gray > 0.12 * paper + 2).astype(np.uint8)
    lines = cv2.morphologyEx(ink, cv2.MORPH_OPEN, np.ones((1, max(12, round(0.015 * width))), np.uint8))
    edge = round(0.03 * height)  # (of the sheet itself, in a photo)
    lines[:edge] = lines[height - edge :] = 0
    y, x = np.nonzero(lines)
    if len(x) < width:
        return None
    left, right = np.percentile(x, (0.5, 99.5))
    across, found = right - left, None
    for lean in LEANS:
        at = np.round(x - lean * (y - height / 2)).astype(int)
        free = np.bincount(np.clip(at, 0, width - 1), minlength=width) <= 2  # noqa: PLR2004 (a stain, a short line of the text)
        for start, end in _runs(free):
            if abs((start + end - left - right) / 2) < 0.2 * across and (found is None or end - start > found[1] - found[0]):
                found = start, end, float(lean)
    if found is None:
        return None
    start, end, lean = found
    at = x - lean * (y - height / 2)
    rows = []
    for side in (at < start, at >= end):
        if not side.any():
            return None
        long = np.bincount(y[side], minlength=height) > 0.25 * np.ptp(at[side])
        rows.append(len(_runs(long)))
    upright = np.float32([[1, lean, -lean * height / 2], [0, 1, 0]])
    how = cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP
    strip = cv2.warpAffine(gray, upright, (width, height), flags=how, borderMode=cv2.BORDER_REPLICATE)
    ink = cv2.warpAffine(ink, upright, (width, height), flags=cv2.INTER_NEAREST | cv2.WARP_INVERSE_MAP)
    marks = ink[edge : height - edge, start:end]
    # how light the paper is down the strip, of the paper beside it, where it is lightest of four parts of the height
    light = np.max([
        np.median(part[:, start:end], axis=0)
        / max(1.0, min(np.percentile(part[:, int(left) : start], 60), np.percentile(part[:, end : int(right) + 1], 60)))
        for part in np.array_split(strip, 4)
    ], axis=0)
    solid = (strip[:, start:end] < 0.7 * np.percentile(strip, 60)).mean(0) >= 0.97  # noqa: PLR2004 (from edge to edge: no bar line)
    clean = max(_runs((marks.sum(0) <= 1) | solid), key=lambda run: run[1] - run[0], default=(0, 0))
    inside = light[clean[0] : clean[1]]
    dark = max(_runs(inside < 0.9), key=lambda run: float(1 - inside[run[0] : run[1]].min()), default=None)  # noqa: PLR2004
    dark = dark and (clean[0] + dark[0], clean[0] + dark[1])
    unit = _unit(lines)
    return Gap(
        start, end, lean, unit, (start + clean[0], start + clean[1]), dark and (start + dark[0], start + dark[1]),
        float(left + width - right), float(((start + end) - (left + right)) / 2 / across), (rows[0], rows[1]),
        (_systems(ink, np.percentile(at, 0.5), unit), _systems(ink, end, unit)),
    )


def are_two(gap: Gap, shape: tuple[int, int]) -> bool:
    """Whether the strip is the space between two pages."""
    height, width = shape
    if width < SHEET * height or abs(gap.off) > MIDDLE or min(gap.rows) < FEWEST:
        return False
    wide, clean = (gap.end - gap.start) / gap.unit, (gap.clean[1] - gap.clean[0]) / gap.unit
    if gap.fold:
        return wide >= 3 and clean >= 1  # noqa: PLR2004
    if wide < 8 or clean < 4 or gap.end - gap.start < 0.5 * gap.outer:  # noqa: PLR2004
        return False
    # one system with a space in it (before a coda) is as wide open: two pages of one system each have the names of the
    # instruments beside the second one too
    several = gap.systems[1] > 1 or (gap.systems[0] > 1 and gap.rows[0] > 1.3 * gap.rows[1])  # noqa: PLR2004
    return several or (gap.end - gap.clean[1]) / gap.unit >= 2  # noqa: PLR2004


# How each image was turned to look at it, for main.py not to look again
SIDES: dict[str, int] = {}
# Of a page cut from a sheet, in its own file as it was sent: its corners on the paper, the top left one first, or None when the
# sheet lies flat. Half of a sheet of paper is not looked for: the shadow of the fold is no edge of it.
CORNERS: dict[str, NDArray | None] = {}


def _turned(corners: NDArray, height: int, width: int, quarters: int) -> NDArray:
    """The corners of the paper, the top left one first, once their image (height, width) is turned by quarters."""
    for _ in range(quarters):
        corners = np.float32([[y, width - 1 - x] for x, y in np.roll(corners, -1, axis=0)])
        height, width = width, height
    return corners


def straighten_half(
    path: str, image: NDArray, quarters: int
) -> tuple[NDArray, Callable[[tuple[float, float]], tuple[float, float]]]:
    """straighten_page of the whole sheet, for one of its pages, turned by quarters."""
    corners = CORNERS[path]
    if corners is None:
        return image, lambda point: point
    height, width = image.shape[:2]
    if quarters % 2:
        height, width = width, height
    return flatten_quad(image, _turned(corners, height, width, quarters))


def split_sheet(path: str, crop: tuple[int, int, int, int]) -> list[tuple[str, tuple[int, int, int, int]]]:
    """The two pages of a sheet, the first one first: their files and where each is on the sheet (as pdf_utils.py's
    PAGE_CROPS); nothing for one page. crop: the image's own, zeros for a photo."""
    sheet = cv2.imread(path)
    if sheet is None or min(sheet.shape[:2]) < 100:  # noqa: PLR2004
        return []
    side = SIDES[path] = int(lines_run_down(sheet))
    seen = turn_page(sheet, side)
    if crop[2] and seen.shape[1] < SHEET * seen.shape[0]:  # (a page of a PDF is its own sheet)
        return []
    flat, back = straighten_page(seen)
    height, width = flat.shape[:2]
    if width < SHEET * height:
        return []
    scale = min(1.0, WIDE / width)
    small = cv2.resize(flat, (round(width * scale), round(height * scale)), interpolation=cv2.INTER_AREA)
    gap = find_gap(cv2.cvtColor(even_light(small), cv2.COLOR_BGR2GRAY))
    if gap is None or not are_two(gap, small.shape[:2]):
        return []
    eprint("Two pages on one sheet:", gap)
    middle = (gap.clean[0] + gap.clean[1]) / 2
    # (what is dark between the pages is of neither)
    edges = gap.fold if gap.fold else (middle, middle)
    result, tall = [], seen.shape[0]
    slant = abs(gap.lean) * small.shape[0] / 2
    for i, edge in enumerate(edges):
        ends = [back(((edge + gap.lean * (y - small.shape[0] / 2)) / scale, y / scale)) for y in (0, small.shape[0])]
        (x0, y0), (x1, y1) = ends
        line = np.clip(np.round(x0 + (np.arange(tall) - y0) * (x1 - x0) / (y1 - y0)), 1, seen.shape[1] - 2).astype(int)
        start, end = (0, int(line.max())) if i == 0 else (int(line.min()), seen.shape[1])
        page = seen[:, start:end].copy()
        for y, x in enumerate(line - start):  # (the corner of the other page, painted as the paper beside it)
            if i == 0:
                page[y, x:] = page[y, max(0, x - 1)]
            else:
                page[y, :x] = page[y, min(page.shape[1] - 1, x)]
        # as the sheet was sent, for the page to be turned and placed as any other
        x, y, *size = turn_crop((start, 0, seen.shape[1], tall), tall, end - start, (4 - side) % 4)
        name = f"{path.rsplit('.', 1)[0]}_{'ab'[i]}.png"
        SIDES[name], CORNERS[name] = side, None
        if flat is not seen:
            left, right = (0, (edge + slant) / scale) if i == 0 else ((edge - slant) / scale, width - 1)
            corners = [back((u, v)) for u, v in ((left, 0), (right, 0), (right, height - 1), (left, height - 1))]
            CORNERS[name] = _turned(np.float32(corners) - np.float32([start, 0]), tall, end - start, (4 - side) % 4)
        cv2.imwrite(name, turn_page(page, (4 - side) % 4))
        result.append((name, (crop[0] + x, crop[1] + y, crop[2] or size[0], crop[3] or size[1])))
    return result
'''

# (a cut page is seen from above as its sheet is)
AUTOCROP_L60 = [
    ("""    top_left, top_right, bottom_right, bottom_left = quad
    width = round(max(""", """    return flatten_quad(img, quad)


def flatten_quad(img: NDArray, quad: NDArray) -> tuple[NDArray, Callable[[tuple[float, float]], tuple[float, float]]]:  # Melodraft L60
    \"\"\"What is between four corners (the top left one first), seen from straight above, and the mapping of its points back.\"\"\"
    top_left, top_right, bottom_right, bottom_left = quad
    width = round(max("""),
]

MAIN_L60 = [
    ("from homr.type_definitions import NDArray\n", "from homr.two_pages import CORNERS, SIDES, split_sheet, straighten_half  # Melodraft L60\nfrom homr.type_definitions import NDArray\n"),
    ("def detect_upright_staffs(image_path: str, config: ProcessingConfig) -> SingleStaffs:  # Melodraft L23o3\n", '''FOUND: dict[str, SingleStaffs] = {}  # Melodraft L60: the staffs of a page looked at already


def pages_of(image_path: str, config: ProcessingConfig) -> list[str]:  # Melodraft L60
    \"\"\"The image, or the images of the two pages on it, in their order.\"\"\"
    try:
        pages = split_sheet(image_path, PAGE_CROPS.get(image_path, (0, 0, 0, 0)))
    except (cv2.error, ValueError, ArithmeticError, IndexError) as e:
        eprint("Not looked at for two pages:", repr(e))
        return [image_path]
    if not pages:
        return [image_path]
    PAGE_CROPS.update(pages)
    names = [name for name, _ in pages]
    try:
        FOUND[names[0]] = detect_upright_staffs(names[0], config)
    except NoStaffDetectedError:
        return names
    # upside down, the page on the right comes first
    return names[::-1] if PAGE_TURNS[names[0]][0] >= 2 else names  # noqa: PLR2004


def detect_upright_staffs(image_path: str, config: ProcessingConfig) -> SingleStaffs:  # Melodraft L23o3
'''),
    ('''    image = cv2.imread(image_path)
    side = int(image is not None and lines_run_down(image))
''', '''    if image_path in FOUND:  # Melodraft L60
        return FOUND.pop(image_path)
    image = cv2.imread(image_path)
    side = SIDES.pop(image_path, None)  # Melodraft L60
    if side is None:
        side = int(image is not None and lines_run_down(image))
'''),
    ('''    for page, image_file in enumerate(images):  # Melodraft L23n
        eprint("=========================================")
        progress(step="page", page=page + 1, pages=len(images))  # Melodraft L27
''', '''    todo = [(page, one, 1, 1) for page, one in enumerate(images)]  # Melodraft L60
    halves: list[str] = []
    looked: set[int] = set()
    while todo:  # Melodraft L23n
        page, image_file, part, parts = todo.pop(0)
        eprint("=========================================")
        progress(step="page", page=page + 1, pages=len(images), part=part, parts=parts)  # Melodraft L27, L60
        if page not in looked:  # Melodraft L60
            looked.add(page)
            both = pages_of(image_file, config)
            if len(both) > 1:
                cast.several = True
                todo[:0] = [(page, one, i + 1, len(both)) for i, one in enumerate(both)]
                halves.extend(both)
                continue
'''),
    ('''    image, undo_straighten = straighten_page(image)  # Melodraft L23m
''', '''    if image_path in CORNERS:  # Melodraft L60
        image, undo_straighten = straighten_half(image_path, image, PAGE_TURNS.get(image_path, (0,))[0])
    else:
        image, undo_straighten = straighten_page(image)  # Melodraft L23m
'''),
    ('''    if not xml_paths:
        raise NoStaffDetectedError("No staffs found on any page")
''', '''    for path in halves:  # Melodraft L60
        if os.path.exists(path):
            os.remove(path)
    if not xml_paths:
        raise NoStaffDetectedError("No staffs found on any page")
'''),
]

# (a sheet with two pages of parts is left out once)
PARTS_AFTER_L60 = [
    ('''{' '.join(map(str, self.left))}''', '''{' '.join(map(str, dict.fromkeys(self.left)))}'''),
]

# Item L62 (docs/LEVE-REGISTRO.md, L62): editions print the number of a tuplet on the first ones only, and homr reads the
# others as plain notes: the measure is then too long. Before the measures which don't fill their time are read again
# (L42), a measure in quarters or halves which fills its time in one way only with some of its groups as tuplets has them so (triplets, sextuplets, quintuplets),
# if the number was read before it, or, by its beams alone, if it was read anywhere on the page or three measures agree.
# And homr took the tuplets out of a measure shorter than most, which on such a page are the ones read right: not where
# the measure, in one voice, is as long as its time with them. Five notes it often reads with the value of a sextuplet's (and six with
# a quintuplet's): they have the one of as many as their beam joins, where the measure then fills its time. 6/8, 9/8 and 12/8 are left as they are.
MARK_L62 = 'Melodraft L62'

TUPLETS_BY_TIME = r'''# Melodraft L62: the tuplets printed without their number (docs/LEVE-REGISTRO.md, L62)
import copy
import re
from collections import Counter
from collections.abc import Iterator
from fractions import Fraction

from homr.music_xml.tokens import SymbolChord, group_into_chords, time_signature_length
from homr.simple_logging import eprint
from homr.transformer.vocabulary import EncodedSymbol, is_lower_position, split_slur_and_beam

Note = list[EncodedSymbol]  # what one hand plays at once
Choice = tuple[int, int, int]  # the notes from one to before another, and the number of their tuplet (0: as written)
SPANS = {Fraction(1, 8), Fraction(1, 4), Fraction(1, 2)}  # what a triplet takes, in whole notes
SURE = 3  # the measures on a page which their beams alone make fit, for a page without any number
MOST = 64  # notes in a measure, and ways to fill it, that are looked at


def _length(note: Note) -> Fraction:
    return note[0].get_duration().fraction


def _written(rhythm: str) -> str:
    """The note without its tuplet, if it has one: a 16th for the ones of a quintuplet and of a sextuplet."""
    match = re.fullmatch(r"(note|rest)_(\d+)(\.?)", rhythm)
    value = int(match[2]) if match else 0
    for actual, normal in ((3, 2), (5, 4)):
        if match and value % actual == 0:
            return f"{match[1]}_{value // actual * normal}{match[3]}"
    return rhythm


def _whole(notes: list[Note]) -> Fraction:
    """What the notes take without their tuplets."""
    return sum((EncodedSymbol(_written(n[0].rhythm)).get_duration().fraction for n in notes), Fraction(0))


def _hands(chords: list[SymbolChord]) -> list[list[Note]]:
    """What each staff plays in a measure, where that is one voice."""
    hands: dict[bool, list[Note] | None] = {}
    for chord in chords:
        timed = chord.timed() if chord.is_notes() else []
        for lower in (False, True):
            note = [s for s in timed if is_lower_position(s.position) == lower]
            if not note:
                continue
            hand = hands.setdefault(lower, [])
            if len({s.get_duration().fraction for s in note}) > 1:
                hands[lower] = None  # two voices
            elif hand is not None:
                hand.append(note)
    return [hand for hand in hands.values() if hand]


def _beam(note: Note) -> str:
    return next((b for b in (split_slur_and_beam(s.slur)[1] for s in note) if b.startswith("beam")), "")


def _beamed(hand: list[Note]) -> dict[int, int]:
    """Where the notes joined by a beam begin, and where they end."""
    result, start = {}, None
    for i, note in enumerate(hand):
        beam = _beam(note)
        if beam == "beamStart":
            start = i
        elif beam == "beamStop" and start is not None:
            result[start] = i + 1
        if beam in ("", "beamStop"):
            start = None
    return result


def _plain(note: Note) -> bool:
    return re.fullmatch(r"(note|rest)_(4|8|16|32)\.?", note[0].rhythm) is not None


def _sounds(notes: list[Note]) -> bool:
    return any(n[0].rhythm.startswith("note") for n in notes)


def _ways(hand: list[Note], start: int, end: int) -> Iterator[list[Choice]]:
    """How the notes joined by a beam may be played: as written, or with tuplets in them."""
    notes = hand[start:end]
    yield [(start, end, 0)]
    if len({n[0].rhythm for n in notes}) == 1 and notes[0][0].is_tuplet():
        # five with the value of six, or six with the value of five: as many as the beam joins
        number = {5: 5, 6: 3}.get(len(notes), 0)
        if number and number not in _numbers(notes) and _whole(notes) * (2 if number == 3 else 4) / number in SPANS:  # noqa: PLR2004
            yield [(start, end, number)]
    if not all(map(_plain, notes)):
        return
    values, length = [_length(n) for n in notes], sum(map(_length, notes), Fraction(0))
    alike = len(set(values)) == 1
    if length * 2 / 3 in SPANS and (len(notes) == 3 or not alike or len(notes) % 3 == 0):  # noqa: PLR2004
        yield [(start, end, 3)]
    if alike and len(notes) == 5 and length * 4 / 5 in SPANS:  # noqa: PLR2004
        yield [(start, end, 5)]
    for here, after in ((start, start + 3), (end - 3, end)):  # an eighth and a triplet of 16ths, or the other way round
        inside = values[here - start : after - start]
        others = values[: here - start] + values[after - start :]
        if others and len(set(inside)) == 1 and inside[0] not in others and sum(others, 2 * inside[0]) in SPANS:
            yield [c for c in ((start, here, 0), (here, after, 3), (after, end, 0)) if c[0] < c[1]]


def _loose(hand: list[Note], start: int, beamed: dict[int, int]) -> Iterator[list[Choice]]:
    """A triplet without a beam over all of it: a quarter and an eighth, or with a rest. Two notes with a beam of
    their own are of a triplet only with a rest beside them. Not with 16ths: a rest as short may be one that isn't there."""
    for end in (start + 2, start + 3):
        notes = hand[start:end]
        if end > len(hand) or not all(map(_plain, notes)) or not _sounds(notes):
            continue
        joined = [(a, b) for a, b in beamed.items() if a < end and b > start]
        alone = [n for i, n in enumerate(notes, start) if not any(a <= i < b for a, b in joined)]
        if joined and (len(joined) > 1 or joined[0][0] < start or joined[0][1] > end or not alone or _sounds(alone)):
            continue
        length, shortest = sum(map(_length, notes), Fraction(0)), min(map(_length, notes))
        if length == 3 * shortest and length >= Fraction(3, 8) and length * 2 / 3 in SPANS:
            yield [(start, end, 3)]


def _fillings(hand: list[Note], time: Fraction, loose: bool) -> list[list[Choice]]:
    """The ways to play the hand which fill the time, each tuplet on its beat; two are enough to know it isn't sure."""
    beamed, found, tried = _beamed(hand), [], 0
    left = [Fraction(0)]
    for note in reversed(hand):
        left.append(left[-1] + _whole([note]))
    left.reverse()

    def go(i: int, at: Fraction, chosen: list[Choice]) -> None:
        nonlocal tried
        tried += 1
        if len(found) > 1 or tried > MOST * MOST or at > time or at + left[i] * 2 / 3 > time or at + left[i] < time:
            return
        if i == len(hand):
            found.append(chosen)
            return
        ways = list(_ways(hand, i, beamed[i])) if i in beamed else [[(i, i + 1, 0)]]
        if loose:
            ways += _loose(hand, i, beamed)
        for way in ways:
            now = at
            for start, end, number in way:
                length = sum(map(_length, hand[start:end]), Fraction(0))
                if number:
                    length = _whole(hand[start:end]) * (2 if number == 3 else 4) / number  # noqa: PLR2004
                    if (now / length).denominator != 1:
                        break
                now += length
            else:
                go(way[-1][1], now, chosen + way)

    go(0, Fraction(0), [])
    return found


def _as_tuplet(symbol: EncodedSymbol, number: int) -> EncodedSymbol:
    match = re.fullmatch(r"(note|rest)_(\d+)(\.?)", _written(symbol.rhythm))
    if match is None:
        return symbol
    result = copy.copy(symbol)
    result.rhythm = f"{match[1]}_{int(match[2]) * number // (2 if number == 3 else 4)}{match[3]}"  # noqa: PLR2004
    result._duration = None
    return result


def _numbers(hand: list[Note]) -> set[int]:
    """The tuplets that were read in it."""
    kinds = [re.match(r"(?:note|rest)_(\d+)", n[0].rhythm) for n in hand if n[0].is_tuplet()]
    return {3 if int(k[1]) % 3 == 0 else 5 for k in kinds if k and (int(k[1]) % 3 == 0 or int(k[1]) % 5 == 0)}


def fill_with_tuplets(voice: list[EncodedSymbol], inherited: tuple[str, str] | None = None) -> list[EncodedSymbol]:
    """
    Editions print the number of a tuplet on the first ones only. In a time of quarters or halves, a measure which is longer
    than its time, and fills it in one way only with its groups of three (or five) notes as tuplets, has them so, if the
    page has shown the number before; or, where its beams alone say so, anywhere, or several measures do.
    """
    time = time_signature_length(inherited)
    by_two = inherited is not None and str(inherited[1]) in ("2", "4")
    seen: set[int] = set()
    sure: list[list[tuple[EncodedSymbol, int]]] = []
    unsure: list[list[tuple[EncodedSymbol, int]]] = []
    measure: list[SymbolChord] = []
    for chord in [*group_into_chords(voice), None]:
        for symbol in chord.symbols if chord else []:
            signature = re.match(r"timeSignature(\d*)/(\d+)", symbol.rhythm)
            if signature:
                time = Fraction(int(signature[1]), int(signature[2])) if signature[1] else None
                by_two = signature[2] in ("2", "4")
        if chord is not None and not chord.is_barline():
            measure.append(chord)
            continue
        hands = _hands(measure)
        alone = not any(is_lower_position(s.position) for chord in measure for s in chord.timed())
        for hand in hands:
            read = _numbers(hand)
            if time and by_two and len(hand) <= MOST and sum(map(_length, hand), Fraction(0)) != time:
                known = seen | read
                for loose in (False, True) if alone else (False,):  # (on a piano's page a rest is often of another voice)
                    found = _fillings(hand, time, loose)
                    if len(found) == 1:
                        chosen = [(s, n) for a, b, n in found[0] if n for note in hand[a:b] for s in note]
                        if all(n in known or s.is_tuplet() for s, n in chosen):
                            sure.append(chosen)
                            read |= {n for _, n in chosen}
                        elif not loose:
                            unsure.append(chosen)
                    if found:
                        break
            seen |= read
        measure = []
    sure += unsure if len(unsure) >= SURE else [chosen for chosen in unsure if {n for _, n in chosen} <= seen]
    if not sure:
        return voice
    eprint("Tuplets without their number, in measures:", len(sure))
    changed = {id(symbol): number for chosen in sure for symbol, number in chosen}
    return [_as_tuplet(s, changed[id(s)]) if id(s) in changed else s for s in voice]
'''

STAFF_PARSING_L62 = [
    ('from homr.triplet_restoration import restore_unmarked_triplets\n',
     'from homr.triplet_restoration import restore_unmarked_triplets\nfrom homr.tuplets_by_time import fill_with_tuplets  # Melodraft L62\n'),
    ('''        return [_clean_up_voice(symbols_of(voice)) for voice in range(number_of_voices)]
''', '''        return [with_tuplets(_clean_up_voice(symbols_of(voice)), voice) for voice in range(number_of_voices)]

    def with_tuplets(symbols: list[EncodedSymbol], voice: int) -> list[EncodedSymbol]:  # Melodraft L62
        times = inherited_times or []
        try:
            return fill_with_tuplets(symbols, times[voice] if voice < len(times) else None)
        except Exception as e:  # noqa: BLE001
            eprint("The tuplets without their number could not be told:", repr(e))
            return symbols
'''),
]

VOCABULARY_L62 = [
    ('def _fix_over_eager_tuplets(', '''def _full_measures(measures: list[list[list[EncodedSymbol]]]) -> list[bool]:  # Melodraft L62
    """Whether each measure is as long as its time signature, or longer: no tuplet of it is one too many. In one voice
    only: with more, triplet_restoration.py puts the tuplets back by how the voices meet."""
    from homr.music_xml.tokens import group_into_chords  # noqa: PLC0415 (it needs this file)

    result, time = [], Fraction(0)
    for measure in measures:
        end, alone = Fraction(0), True
        for group in group_into_chords(_flatten_chords(measure)):
            for symbol in group.symbols:
                signature = re.match(r"timeSignature(\\d+)/(\\d+)", symbol.rhythm)
                if signature:
                    time = Fraction(int(signature[1]), int(signature[2]))
            timed = group.timed() if group.is_notes() else []
            lengths = {symbol.get_duration().fraction for symbol in timed}
            alone = alone and len(lengths) < 2 and not any(is_lower_position(s.position) for s in timed)  # noqa: PLR2004
            end = max([end, *(group.start + length for length in lengths)])
        result.append(alone and 0 < time <= end)
    return result


def _fix_over_eager_tuplets('''),
    ('''    for i, measure in enumerate(measures):
        if _get_duration_of_measure(measure) < mean:
''', '''    full = _full_measures(measures)  # Melodraft L62
    for i, measure in enumerate(measures):
        if _get_duration_of_measure(measure) < mean and not full[i]:
'''),
]

# (file, the text which says the change is there already, its replacements), in this order; a text instead of the
# replacements is a new file
# Item L23m4 (docs/LEVE-REGISTRO.md, L23m4): a title printed in two lines came out with the first alone ("TRY THIS ONE
# OVER"). The line right under or over the one kept joins it only when it is the same heading: letters as large, no room
# between them, the middles one over the other, both in capitals or neither, read with much certainty, and not a word of
# whom the piece is by or for. Three such lines are left as they were. It never makes a title where there was none. One
# space joins them, or the line break when the two are too wide for the page; with a subtitle too, that one is left as it
# was (MuseScore would draw the subtitle over the second line).
MARK_L23M4 = 'def _two_lines('

TITLE_DETECTION_L23M4 = [
    ('''def _melodraft_title(ranked''', '''_NOT_ITS_LINE = set(  # Melodraft L23m4: whom it is by or for, who prints it
    "by words music lyrics lyric arr arranged arrangement arranger transcribed transcription orchestrated edited edition "
    "composed composer adapted dedicated introducing featuring published publication publisher copyright opus series "
    "accompaniment pianoforte orchestra".split()
)
_KIND = set("song ballad waltz waltzes valse march intermezzo fox trot foxtrot one two step polka tango rag serenade overture novelty dance classic for the and".split())


def _may_go_on(text: TextBox) -> bool:  # Melodraft L23m4: a line which may be part of a title
    import re
    import unicodedata

    line = text.text.strip()
    latin = re.findall(rf"[{_LATIN}]", line)
    foreign = any(letter.isalpha() and letter not in latin and letter not in "\\u00aa\\u00ba" for letter in line)
    plain = "".join(c for c in unicodedata.normalize("NFKD", line.lower()) if not unicodedata.combining(c))
    words = re.findall(r"[a-z]+", plain)
    if len(latin) < 2 or foreign or len(line) > 40 or getattr(text, "sure", 0.0) < 0.9:  # noqa: PLR2004
        return False
    if re.search(r'^[(\\[]|[)\\]]$|["\\u201c\\u201d\\u00ab\\u00bb:\\u00a9]|www|\\b[A-Z]\\. |\\d', line):
        return False  # "(Somewhere in France)", 'from "..."', "C. ARTHUR", "Op. 9"
    if any(word in _NOT_ITS_LINE or word in _INSTRUMENTS or word == "piano" for word in words):
        return False
    if all(word in _KIND for word in words) or _is_instruction(line) or tempo_of_words(line)[1]:
        return False
    return not (any(len(word) > 2 for word in words) and _only_directions(line))


def _two_lines(ranked: list[TextBox], width: int) -> tuple:  # Melodraft L23m4
    \"\"\"The title in its one or two lines: what they say, a box around them, and the other texts.\"\"\"
    from types import SimpleNamespace

    head = ranked[0]
    said = head.text.strip().strip('"').strip().lstrip(",.;: ")

    def next_to(line: TextBox, other: TextBox) -> bool:  # as large, no room between, the middles one over the other
        small, large = sorted((line.height, other.height))
        gap = max(other.top - line.bottom, line.top - other.bottom)
        return small >= 0.8 * large and -0.35 * small <= gap <= 0.5 * small and abs(other.center - line.center) <= 0.04 * width

    near = [text for text in ranked[1:] if next_to(head, text) and _may_go_on(text)]
    if len(near) != 1 or abs(head.center - width / 2) > 0.2 * width:
        return said, head, ranked
    other = near[0]
    rest = [text for text in ranked if text is not head and text is not other]
    row = [t for t in rest if min(t.bottom, other.bottom) - max(t.top, other.top) > 0.5 * min(t.height, other.height) and abs(t.center - head.center) < 0.1 * width]
    third = [t for t in rest if next_to(other, t) and _may_go_on(t)]  # ("(Somewhere in France)" is not one)
    capitals = [not any(letter.islower() for letter in line.text) for line in (head, other)]
    if row or third or capitals[0] != capitals[1] or not (_may_go_on(head) and _may_go_on(other)):
        return said, head, ranked
    second = other.text.strip().lstrip(",.;: ")
    first, last = (said, second) if head.top <= other.top else (second, said)
    hyphen = len(first) > 1 and first[-1] == "-" and first[-2].isalpha()  # a word broken at the end of the line
    both = SimpleNamespace(center=head.center, height=max(head.height, other.height), top=min(head.top, other.top), bottom=max(head.bottom, other.bottom))
    said = first + ("" if hyphen else " ") + last
    # MuseScore doesn't wrap a title: one too wide for the page (about 33 capitals) keeps the line break of the print
    if not hyphen and sum(1 if letter.isupper() or letter.isdigit() else 0.7 for letter in said) > 33:  # noqa: PLR2004
        said = first + "\\n" + last
    return said, both, [both, *rest]


def _melodraft_title(ranked'''),
    ('''    title = _Title(text)
    title.subtitle = "" if lesson else _subtitle(ranked, ranked[0], width)  # Melodraft L50
''', '''    said, head, rest = (text, ranked[0], ranked) if lesson else _two_lines(ranked, width)  # Melodraft L23m4
    title = _Title(said)
    title.subtitle = "" if lesson else _subtitle([text for text in rest if text is not head], head, width)  # Melodraft L50
    if title.subtitle and "\\n" in said:  # Melodraft L23m4: the subtitle would be drawn over the second line
        title = _Title(text)
        title.subtitle = _subtitle(ranked, ranked[0], width)
'''),
]

# Item L23x2 (docs/LEVE-REGISTRO.md, L23x2): the names of two kinds that were missed. (1) "B-flat Trumpet": the raised flat
# makes RapidOCR put a leaning box around the line, which is then cut askew and read as "Bbuup pet"; the same line cut
# straight is read well, so a doubtful text beside a staff is read once more so, and counts only when it is a name then.
# And a flat read as ">", "'", "p", "i" or "6" is a flat, only beside an instrument which is made in that key.
# (2) A name in the middle of two staffs: "Horns in F 1-4" takes two staffs of one part, as "Horns" did already (L51);
# "Violins", with I and II at the staffs, names the two parts; and with two clefs, each of the two staffs has the name.
# Never when it may be of other staffs too (one without a text next to the two), and never a piano's or a choir's.
# (3) A part without a name on the first page has the one that a later page of the same PDF prints.
MARK_L23X2 = 'Melodraft L23x2'

TITLE_DETECTION_L23X2 = [
    ('''def _part_name(text: str, sure: float, short: bool = False) -> str:  # Melodraft L23x
''', r'''_KEYED = set(  # Melodraft L23x2: the instruments which are named with their key
    """trumpet trumpets trompete trompeten trompette trompettes trompeta trompetas tromba trombe tpt tpts trp clarinet clarinets clarinetto
    clarinetti clarinete clarinetes clarinette clarinettes klarinette klarinetten cl cls clar kl klar horn horns horner corno corni cor cors
    trompa trompas hn hns hr saxophone saxophones sax saxofone saxofones saxofon saxofono saxophon cornet cornets cornetto corneta kornett
    flugelhorn fliscorne euphonium tuba piccolo""".split()
)
_ODD_FLAT = "[>'\u2019\u00b4\u00b0p6i]"  # what a flat sign is read as


def _with_flats(text: str) -> str:  # Melodraft L23x2
    """The name with the flat of its key, where it was read as another sign or, before a trumpet, not at all."""
    import re

    if _KEYED.isdisjoint(_name_words(text)):
        return text
    text = re.sub(rf"^([ABDE]){_ODD_FLAT} (?=[A-Z])", "\\1\u266d ", text)
    text = re.sub(r"^([BE]) (?=(Alto |Tenor |Bass |Soprano |Baritone )?(Clarinet|Saxophone)s?\b)", "\\1\u266d ", text)
    text = re.sub(r"^B (?=(Trumpet|Cornet)s?\b)", "B\u266d ", text)
    text = re.sub(rf"\b(in|em|en) ([ABDE]|Si|Mi|L[a\u00e1]|R[e\u00e9]){_ODD_FLAT}(?=[ )]|$)", "\\1 \\2\u266d", text)
    text = re.sub(r"\b(in [ABDE])b(?=\d)", "\\1\u266d ", text)
    return re.sub(rf"\(([ABDE]){_ODD_FLAT}\)", "(\\1\u266d)", text)


def _read_again(image: np.ndarray, own: list[TextBox], text: str, sure: float) -> tuple[str, float]:  # Melodraft L23x2
    """A line which was not read well, read once more from an upright cut, when that is a name."""
    left, right = min(one.left for one in own), max(one.right for one in own)
    top, bottom = min(one.top for one in own), max(one.bottom for one in own)
    if sure >= 0.9 or _part_name(text, sure) or right - left < 1.5 * (bottom - top):  # noqa: PLR2004
        return text, sure
    cut = image[max(0, int(top) - 2) : int(bottom) + 3, max(0, int(left) - 2) : int(right) + 3]
    read = _reader.recognize_txt([cut])  # type: ignore[union-attr]
    if read.txts and float(read.scores[0]) >= 0.9 and _part_name(read.txts[0], float(read.scores[0])):  # noqa: PLR2004
        eprint("Read again beside a staff:", text, "is", read.txts[0])
        return read.txts[0], float(read.scores[0])
    return text, sure


def _shared_names(  # Melodraft L23x2
    found: list[tuple[str, float]], texts: list[tuple[str, float, float]], ends: list[tuple[float, float]], hands: list[bool], unit: float
) -> list[tuple[str, float]]:
    """The names printed between two staffs (or in the middle of four), for those which have only a number of their own,
    or nothing. texts: with the height of their middle; ends: the first and the last line of each staff."""
    import re

    from homr.divided import TWO_HANDS  # noqa: PLC0415

    numbers = [re.sub(r"[l|!]", "I", text.strip(" .")) if re.fullmatch(r"[\dIVl|!][\dIVl|!., &+-]*", text) else "" for text, _ in found]
    result = list(found)
    for text, sure, y in texts:
        words = _name_words(text)
        if sure < 0.9 or not TWO_HANDS.isdisjoint(words) or not (_part_name(text, sure) and _PLAYERS & set(words)):  # noqa: PLR2004
            continue
        for size in (4, 2):
            rows = next((
                range(i, i + size) for i in range(len(found) - size + 1)
                if ends[i + size // 2 - 1][1] + unit < y < ends[i + size // 2][0] - unit
                and abs(y - (ends[i][0] + ends[i + size - 1][1]) / 2) <= 2 * unit and not any(hands[i : i + size])
            ), None)
            if rows is None:
                continue
            own = [numbers[k] for k in rows]
            if all(own) and len(set(own)) == size:
                for k in rows:
                    whole = f"{text} {numbers[k]}"
                    result[k] = (whole if _part_name(whole, sure) else text, min(sure, found[k][1]))
                break
            around = [k for k in (rows[0] - 1, rows[-1] + 1) if 0 <= k < len(found)]
            if size == 2 and not any(found[k][0] for k in rows) and all(re.search(r"[^\W\d_]{2}", found[k][0]) for k in around):  # noqa: PLR2004
                for k in rows:
                    result[k] = (text, sure)
    return result


def _part_name(text: str, sure: float, short: bool = False) -> str:  # Melodraft L23x
'''),
    ('''    text = " ".join(text.split()).strip(" ,;:-_|'")
    # "Violin l"''', '''    text = _with_flats(" ".join(text.split())).strip(" ,;:-_|'")  # Melodraft L23x2
    # "Violin l"'''),
    ('''            found.append((" ".join(text.text.strip() for text in own), float(sure)))
''', '''            found.append(_read_again(beside, own, " ".join(text.text.strip() for text in own), float(sure)))  # Melodraft L23x2
'''),
    ('''            found.append(("", 0.0))
    return found
''', '''            found.append(("", 0.0))
    return _shared_names(  # Melodraft L23x2
        found, [(text.text.strip(), float(getattr(text, "sure", 0.0)), float(top + (text.top + text.bottom) / 2)) for text in texts],
        [(float(line[0]), float(line[-1])) for line in lines], [bool(staff.is_grandstaff) for staff in staffs], unit,
    )
'''),
]

DIVIDED_L23X2 = [
    ('''def _may_divide(label: Label, cast: "hidden.Cast") -> bool:
''', r'''def _in_a_key(label: Label) -> bool:  # Melodraft L23x2
    """Whether it is an instrument with its key or its numbers: "Horns in F 1 - 4"."""
    from homr.title_detection import _KEYED, _PLAYERS, _part_name, _name_words  # noqa: PLC0415

    words = [word for word in _name_words(label.text) if word not in ("in", "em", "en") and not re.fullmatch(r"\d+|[a-h]|[a-h]b|si|sib|mi|mib|la|lab|re|reb|fa|do|sol|ut|es|as", word)]
    return bool(words) and label.sure >= 0.9 and bool(_part_name(label.text, label.sure)) and all(word in _PLAYERS or word in _KEYED for word in words)  # noqa: PLR2004


def _without_key(label: Label) -> "hidden.Said | None":  # Melodraft L23x2
    """The name to compare: "F Hn. 1 - 4" is "Hn. 1 - 4", the short form of "Horns in F 1 - 4"."""
    from homr.title_detection import _KEYED  # noqa: PLC0415

    key = re.match(r"[A-H][b\u266d]? ?(?=([A-Z][a-z]+))", label.text)
    return hidden.said(label.text[key.end():]) if label.said and key and key[1].lower() in _KEYED else label.said


def _is_keyed(label: Label) -> bool:  # Melodraft L23x2
    from homr.title_detection import _KEYED, _name_words  # noqa: PLC0415

    return not _KEYED.isdisjoint(_name_words(re.sub(r"^[A-H][b\u266d]? ?(?=[A-Z][a-z])", "", label.text)))


def _of_these_two(row: MultiStaff, i: int, labels: list[Label]) -> bool:  # Melodraft L23x2
    """Whether the staffs next to these two have a name each, and these none: then the one between them is of no other."""
    named = [any(label.said and _ends(s)[0] - _unit(row) < label.y < _ends(s)[1] + _unit(row) for label in labels) for s in row.staffs]
    return not any(named[i : i + 2]) and all(named[max(0, i - 1) : i] + named[i + 2 : i + 3])


def _may_divide(label: Label, cast: "hidden.Cast") -> bool:
'''),
    ('''    return label.said[0] in hidden._players() or label.said[0] in ("vle", "vlo") or any(''',
     '''    return label.said[0] in hidden._players() or _in_a_key(label) or label.said[0] in ("vle", "vlo") or any('''),
    ('''own[i] == own[i + 1] and not _numbered(row, i, its):
''', '''own[i] == own[i + 1] and not _numbered(row, i, its):
                        # Melodraft L23x2: (and in a system without names and with fewer staffs, nothing tells which of them are the two)
                        lost = any(len(other.staffs) != len(row.staffs) and not any(one.said for one in own_) for other, own_ in zip(rows, labels, strict=True))
                        if label.said[0] not in hidden._players() and _in_a_key(label) and (lost or not _of_these_two(row, i, its)):
                            continue
'''),
    ('''    names = [label for label in labels if label.said]
    n, m, q =''', '''        if any(part.second for part in parts):  # Melodraft L23x2
            label.said = _without_key(label)
    keyed = {k for k, label in enumerate(label for label in labels if label.said) if any(part.second for part in parts) and _is_keyed(label)}
    names = [label for label in labels if label.said]
    n, m, q ='''),
    ("""                    away[i, size, k] += LEVEL
    pairs = [""", """                    away[i, size, k] += LEVEL
    for i, k in middle:  # Melodraft L23x2: (just between the two staffs of the horns: not of one of them, with the other the next part's)
        for one in (i, i + 1) if k in keyed and away[i, 2, k] is not None else ():
            away[one, 1, k] = None if away[one, 1, k] is None else away[one, 1, k] + LEVEL
    pairs = ["""),
    ('''        units = align(rows[at], systems[at], labels[at], parts)
''', '''        if any(part.second for part in parts) and not any(label.said for label in labels[at]) and [one.grand for one in systems[at]] == [part.grand for part in cast.parts]:
            for one, part in zip(systems[at], cast.parts, strict=True):  # Melodraft L23x2: no names, and as many staffs as there are: they are the same
                hidden._learn(part, _shown(one, None), False)
            of[at] = list(cast.parts)
            continue
        units = align(rows[at], systems[at], labels[at], parts)
'''),
    ('''        name = one.findtext("part-name") or ""
''', '''        name = one.findtext("part-name") or ""
        late = part.written(False)  # Melodraft L23x2: the name that a page after the first has
        if name == "Voice" and not part.second_of and not part.written(True)[0] and late[1] >= 0.95 and _part_name(*late):  # noqa: PLR2004
            eprint("A part has its name only on a later page:", late)
            name_parts(root.find("part-list"), [(_part_name(*late) if k is one else "", "") for k in about])
            changed = True
            continue
'''),
    ('''    from homr.title_detection import _SHORT, _short_name  # noqa: PLC0415
''', '''    from homr.music_xml_generator import name_parts  # noqa: PLC0415  (Melodraft L23x2)
    from homr.title_detection import _SHORT, _part_name, _short_name  # noqa: PLC0415
'''),
]

# Item L61: the tablature under a staff was read as one more staff now and then: a part which is not there, and clefs and parts
# that changed places. Now what has six lines, or four far apart, is left out before the staffs are grouped into systems, and
# painted over before the notes are read (docs/LEVE-REGISTRO.md, L61).
MARK_L61 = '# Melodraft L61'

TABLATURE = r'''# Melodraft L61: the tablature under a staff (docs/LEVE-REGISTRO.md, L61)
"""
The strings of a guitar or a bass, with the numbers of the frets, were read as a staff now and then: a part which is not there,
and the clefs and the parts changed places from one system to the next. A staff has five lines. What homr took for one is a
tablature when, nearly all along it, there are six lines (or seven), as far from each other, or four, and none where the next one
would be; four as close as the lines of the page's staffs are one only when it is so all along. Doubt means a staff: also five
strings (a banjo, a bass of five). What the tablature has is on the staff over it too; alone on a page, it is not read.
"""
import cv2
import numpy as np

from homr.model import Staff
from homr.simple_logging import eprint
from homr.type_definitions import NDArray

ROWS = 12  # how many rows a staff space is looked at in
PIECES = 16  # a staff is looked at in so many pieces, and most have to say the same (see _told)
NEARLY_ALL = 13
APART = np.arange(8, 26.1, 0.5)[:, None]  # how far apart the lines may be, in rows
TRACE = 0.1  # how much of a line's ink where a fifth would be is a pale line
THICK = 2  # how much more ink a beam has than a line
WIDER, WIDE = 1.1, 1.2  # how much further apart its lines are than those of a staff: where a staff has lost its first or
# last line (a beam over it, a bad copy) four are left, as close as they were


def _lines(dark: NDArray) -> tuple[int, float]:
    """The lines as far from each other in a piece of a staff (how dark each row is): how many (0: can't tell; -4: four in doubt), how far."""
    count = len(dark)
    start = np.arange(count)[None, :]
    around = [dark[np.clip(np.arange(count) + d, 0, count - 1)] for d in (-1, 0, 1)]
    high, low = np.max(around, axis=0), np.min(around, axis=0)

    def rows(of: NDArray, line: float) -> NDArray:
        return of[np.clip(np.round(start + line * APART), 0, count - 1).astype(int)]

    seen = max(0.04, 0.35 * float(np.sort(dark)[-ROWS:].mean()))
    lines, spaces = [rows(high, k) for k in range(-1, 9)], [rows(low, k + 0.5) for k in range(-1, 9)]
    exact, best, most, first = [rows(dark, k) for k in range(-1, 9)], (0, 0.0), 0.0, 0
    trace = False  # whether a fifth line is hardly seen
    for many in (4, 5, 6, 7):
        faintest, between = np.min(lines[1 : many + 1], axis=0), np.max(spaces[1:many], axis=0)
        beyond = np.maximum(lines[0], lines[many + 1])
        good = (faintest > seen) & (between < 0.45 * faintest) & (beyond < 0.5 * faintest)
        good &= start + (many - 1) * APART < count
        if good.any():
            value = np.where(good, np.sum(exact[1 : many + 1], axis=0) - many * between, -1)
            i = np.unravel_index(value.argmax(), value.shape)
            if value[i] > most:
                most, best, first, trace = float(value[i]), (many, float(APART[i[0], 0])), int(i[1]), beyond[i] > TRACE * faintest[i]
    many, apart = best
    # a beam along the staff is as far from it as a line more, and much thicker
    ink = [dark[max(0, round(first + k * apart) - 4) : round(first + k * apart) + 5] for k in range(many)]
    thick = [float((one - one.min()).sum()) for one in ink if len(one)]
    covered = sum(bool(end and end[0] > THICK * np.median(thick)) for end in (thick[:1], thick[-1:]))
    # (four may also be a staff: with a beam on its last line, or a line that is hardly seen)
    if many - covered == 4 and (covered or trace):  # noqa: PLR2004
        return -4, apart / ROWS
    many -= covered
    return many if many >= 4 else 0, apart / ROWS  # noqa: PLR2004


def count_lines(staff: Staff, gray: NDArray) -> tuple[dict[int, int], float]:
    """In how many of the pieces of a staff there are so many lines, and how far apart they are (0: can't tell)."""
    across = np.arange(max(0, int(staff.min_x)), min(gray.shape[1], int(staff.max_x)), 2)
    if len(across) < 4 * PIECES:
        return {}, 0.0
    at = [point.x for point in staff.grid]
    top, bottom = (np.interp(across, at, [point.y[line] for point in staff.grid]) for line in (0, -1))
    down = np.arange(-4, 9, 1 / (3 * ROWS))[:, None]  # (three looks a row: a line may be thinner than one)
    strip = gray[np.clip(np.round(top + down * (bottom - top) / 4), 0, gray.shape[0] - 1).astype(int), across].astype(np.float32)
    strip = strip.reshape(-1, 3, len(across)).mean(axis=1)
    paper = cv2.blur(np.percentile(strip, 75, axis=0)[None].astype(np.float32), (41, 1))
    dark = np.clip(1 - strip / np.maximum(paper, 1), 0, 1)
    found = [_lines(np.median(piece, axis=1)) for piece in np.array_split(dark, PIECES, axis=1)]
    counts = {many: sum(one == many for one, _ in found) for many in (4, 5, 6, 7, -4)}
    if min(top) < 1.5 * (bottom - top).mean() / 4 or max(bottom) + 1.5 * (bottom - top).mean() / 4 > len(gray):  # noqa: PLR2004
        counts[4] = min(counts[4], PIECES - 1)  # the image may end at a line of it
    usual = max(counts, key=lambda many: counts[many])
    apart = [far for many, far in found if many == usual and many]
    return counts, float(np.median(apart) * np.median(bottom - top) / 4) if apart else 0.0


def _told(seen: list[tuple[dict[int, int], float]]) -> list[bool]:
    """Which of the staffs of a page, by their count_lines, are a tablature."""
    five = [apart for counts, apart in seen if counts and counts[5] >= PIECES / 2]
    if not five:  # no staff at all: they are what most of their pieces are
        many = {k: sum(counts.get(k, 0) for counts, _ in seen) for k in (4, 5, 6, 7)}
        six = many[6] + many[7]
        if six >= 1.5 * (many[4] + many[5]) or (len(seen) > 1 and many[4] >= 0.9 * PIECES * len(seen)):
            return [bool(counts) for counts, _ in seen]
        return [False] * len(seen)
    usual, result = float(np.median(five)), []
    for counts, apart in seen:
        if not counts:
            result.append(False)
            continue
        four, five, six, wider = counts[4], counts[5], counts[6] + counts[7], apart / usual
        result.append(
            (five == 0 and wider >= WIDE and four + counts[-4] >= NEARLY_ALL)
            or (five == 0 and wider >= 0.9 and four >= PIECES - (wider >= WIDER))  # noqa: PLR2004
            or (six >= NEARLY_ALL + (wider < WIDER) and five <= 1 and wider >= 0.8)  # noqa: PLR2004
            or (wider >= WIDE and six >= PIECES / 2 and six >= four + five)
        )
    return result


def tablatures(staffs: list[Staff], image: NDArray) -> list[Staff]:
    """Those of the staffs which are a tablature."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    seen = [count_lines(staff, gray) for staff in staffs]
    told = _told(seen)
    # (and a bit of one, too short to tell)
    result = [s for s, one, (counts, _) in zip(staffs, told, seen, strict=True) if one or (any(told) and not counts)]
    if result:
        eprint(len(result), "of", len(staffs), "staffs are a tablature, and are not read:", [counts for counts, _ in seen])
    return result


def paint_over(tabs: list[Staff], staffs: list[Staff], read: NDArray) -> None:
    """The tablature, and its stems under it, out of the image which the notes are read from: it reaches into a staff's piece."""
    for tab in tabs:
        unit, edge = float(tab.average_unit_size), []
        across = np.arange(tab.grid[0].x - 2 * unit, tab.grid[-1].x + 2 * unit, max(4.0, unit))
        for line, beyond, way in ((0, 1.4, -1), (-1, 3.5, 1)):
            at = np.interp(across, [p.x for p in tab.grid], [p.y[line] for p in tab.grid])
            limit = at + way * beyond * unit
            for staff in staffs:  # (never what is near a staff: its own notes may be there)
                other = np.interp(across, [p.x for p in staff.grid], [p.y[0 if way > 0 else -1] for p in staff.grid])
                if way * (float(np.median(other)) - float(np.median(at))) > 0:
                    near = other - way * 4 * float(staff.average_unit_size)
                    limit = np.where(way * (limit - near) > 0, np.where(way * (near - at) > 0, near, at), limit)
            edge.append(list(zip(across, limit, strict=True)))
        shape = cv2.fillPoly(np.zeros(read.shape[:2], np.uint8), [np.array(edge[0] + edge[1][::-1], np.int32)], 1) > 0
        if shape.any():
            read[shape] = np.percentile(read[shape], 70)


# Whether the page being read has a tablature: only there is a clef read again. The reader took the F of a bass which goes far
# over its staff, as one with a tablature does, for a G or a C now and then, and then its notes are others
ON_PAGE: list[bool] = [False]


def printed_clef(image: NDArray, staff: Staff) -> str:
    """The clef at the beginning of a staff by its shape: a G goes over the staff and under it, and an F leaves the last spaces
    empty. Nothing when it is another, or in doubt."""
    gray = image if image.ndim == 2 else cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)  # noqa: PLR2004
    unit = float(staff.average_unit_size)
    across = np.arange(staff.min_x + 0.8 * unit, staff.min_x + 4.2 * unit, unit / 8)
    at = [point.x for point in staff.grid]
    top, bottom = (np.interp(across, at, [point.y[line] for point in staff.grid]) for line in (0, 4))
    inside = np.clip(across.astype(int), 0, gray.shape[1] - 1)

    def space(k: int) -> float:
        """How wide the ink is in the middle of a space (0 to 3, from the top; -1, over the staff; 4, under it)."""
        down = np.arange(k + 0.33, k + 0.7, 0.08)[:, None]
        rows = np.clip(np.round(top + down * (bottom - top) / 4), 0, gray.shape[0] - 1).astype(int)
        return float((gray[rows, inside] < 0.6 * paper).any(axis=0).sum() / 8)

    rows = np.clip(np.round(top + np.arange(-1, 5, 0.1)[:, None] * (bottom - top) / 4), 0, gray.shape[0] - 1).astype(int)
    paper = float(np.percentile(gray[rows, inside], 75))
    over, first, last, under = (space(k) for k in (-1, 0, 3, 4))
    if min(over, under) >= 0.4:  # noqa: PLR2004
        return "clef_G2"
    return "clef_F4" if max(over, under) <= 0.3 and first >= 1.2 and last <= 0.5 * first else ""  # noqa: PLR2004


def with_printed_clef(result: list, image: NDArray, staff: Staff, reader: object, again: "callable") -> list:  # type: ignore[valid-type]
    """The reading of a staff, or another one which begins with the clef that is printed, where the reader saw another."""
    clef = next((symbol.rhythm for symbol in result[:3] if symbol.rhythm.startswith("clef")), "")
    if not ON_PAGE[0] or staff.is_grandstaff or not clef:
        return result
    printed = printed_clef(image, staff)
    if not printed or clef[:6] == printed[:6]:
        return result
    kept, reader.melodraft_clef = reader.melodraft_last, printed
    try:
        other = again()
    finally:
        reader.melodraft_clef = None
    notes = [sum(symbol.rhythm.startswith("note") for symbol in one) for one in (result, other)]
    eprint("The clef printed is", printed, "and not", clef, "- read again:", notes, "notes")
    if notes[1] < 0.8 * notes[0]:  # noqa: PLR2004
        reader.melodraft_last = kept
        return result
    return other
'''

MAIN_L61 = [
    ('''from homr.two_pages import''', '''from homr.tablature import ON_PAGE, paint_over, tablatures  # Melodraft L61
from homr.two_pages import'''),
    ('''    single = SingleStaffs(predictions, debug, to_input_image, staffs, notes)
    single.gone''', '''    tabs = tablatures(staffs + gone, predictions.original)  # Melodraft L61
    gone = [staff for staff in gone if not any(staff is tab for tab in tabs)]
    tabs = [staff for staff in staffs if any(staff is tab for tab in tabs)]
    staffs = [staff for staff in staffs if not any(staff is tab for tab in tabs)]
    if not staffs:
        raise NoStaffDetectedError("Only a tablature on the page")
    single = SingleStaffs(predictions, debug, to_input_image, staffs, notes)
    single.tabs = tabs
    single.gone'''),
    ('''    multi_staffs = join_piano_hands(''', '''    ON_PAGE[0] = len(single.tabs) > 0
    paint_over(single.tabs, staffs, single.predictions.preprocessed)  # Melodraft L61: once they are grouped
    multi_staffs = join_piano_hands('''),
]

STAFF_PARSING_L61 = [
    ('''from homr.transformer.configs import Config, default_config
''', '''from homr.tablature import with_printed_clef  # Melodraft L61
from homr.transformer.configs import Config, default_config
'''),
    ('''    result = parse_staff_tromr(staff_image=staff_image, staff=transformed_staff, config=config)
''', '''    result = parse_staff_tromr(staff_image=staff_image, staff=transformed_staff, config=config)
    result = with_printed_clef(  # Melodraft L61
        result, staff_image, transformed_staff, staff_parsing_tromr.inference,
        lambda: parse_staff_tromr(staff_image=staff_image, staff=transformed_staff, config=config),
    )
'''),
]

STAFF2SCORE_L61 = [
    ('''        # Make a prediction using decoder
''', '''        # Melodraft L61: the clef it has to begin with, when it is known
        self.decoder.melodraft_first = self.config.rhythm_vocab.get(getattr(self, "melodraft_clef", None))
        # Make a prediction using decoder
'''),
]

DECODER_L61 = [
    ('''            rhythm_sample = np.array([[rhythmsp[:, -1, :].argmax()]])
''', '''            rhythm_sample = np.array([[rhythmsp[:, -1, :].argmax()]])
            if step == 0 and getattr(self, "melodraft_first", None) is not None:  # Melodraft L61
                rhythm_sample = np.array([[self.melodraft_first]])
'''),
]

# Item L23n2: the original next to the score marks the measure selected, and its edges were reckoned from the notes, whose places
# are the attention's, and off by a space or two now and then. homr sees the bar lines in the image: each bar of the reading is
# given the line it is, and the measure it ends says <!-- imgbar: x y -->, in the same numbers as imgpos. Only where a line is
# seen that fits the notes around it: a bar without one says nothing, and no line adds or takes a measure.
MARK_L23N2 = '# Melodraft L23n2'

STAFF_PARSING_L23N2 = [
    ('def parse_staff_image(\n', '''def _place_bar_lines(symbols: list[EncodedSymbol], staff: Staff, place: PointMapping) -> None:  # Melodraft L23n2
    """
    Gives each bar of the reading the bar line of the image that it is, in the order of both, and its place in the original.
    What tells is the notes: those of the measure before are left of the line, and those of the measure after, right of it.
    A bar without such a line gets none, and a line without a bar (a stem taken for one) is left out.
    """
    bars = [i for i, symbol in enumerate(symbols) if _is_bar_token(symbol)]
    if not bars or not staff.grid:
        return
    # (the lines of a staff; the gap between the two of a grand staff is wider)
    unit = float(np.median([b - a for p in staff.grid for a, b in itertools.pairwise(p.y)]))
    lines: list[list[tuple[float, float]]] = []
    for center in sorted(symbol.center for symbol in staff.symbols if isinstance(symbol, BarLine)):
        if lines and center[0] - lines[-1][-1][0] < 1.5 * unit:  # (a double bar, a repeat, the two staffs of a piano)
            lines[-1].append(center)
        else:
            lines.append([center])
    at = [tuple(np.mean(line, axis=0)) for line in lines]

    def notes(start: int, end: int) -> list[float]:
        found = [_token_x(s) for s in symbols[start:end] if _is_timed_token(s)]
        return [x for x in found if x is not None]

    def fit(k: int, x: float) -> float | None:
        """How badly the line at x is the bar k: None when it cannot be."""
        before = notes(bars[k - 1] + 1 if k else 0, bars[k])
        after = notes(bars[k] + 1, bars[k + 1] if k + 1 < len(bars) else len(symbols))
        wrong = sum(note > x + 0.5 * unit for note in before) + sum(note < x - 0.5 * unit for note in after)
        if wrong > 0.34 * (len(before) + len(after)):
            return None
        own = _token_x(symbols[bars[k]])
        away = min(3.0, abs(own - x) / unit) if own is not None else 1.5
        # (a stem is at its note, and a bar line is not)
        touches = any(abs(note - x) < 0.8 * unit for note in before + after)
        return 2.0 * wrong + 0.5 * away + (1.5 if touches else 0.0)

    alone = 6.0  # a bar without a line, which is what a bad one is worth
    best = [[0.0] * (len(at) + 1) for _ in range(len(bars) + 1)]
    chosen = [[False] * (len(at) + 1) for _ in range(len(bars) + 1)]
    for k in range(1, len(bars) + 1):
        best[k][0] = k * alone
        for j in range(1, len(at) + 1):
            best[k][j] = min(best[k - 1][j] + alone, best[k][j - 1])
            cost = fit(k - 1, at[j - 1][0])
            if cost is not None and best[k - 1][j - 1] + cost < best[k][j]:
                best[k][j], chosen[k][j] = best[k - 1][j - 1] + cost, True
    k, j = len(bars), len(at)
    while k and j:
        if chosen[k][j]:
            symbols[bars[k - 1]].melodraft_bar = place(at[j - 1])  # type: ignore[attr-defined]
            k, j = k - 1, j - 1
        elif best[k][j] == best[k][j - 1]:
            j -= 1
        else:
            k -= 1


def parse_staff_image(
'''),
    ('''    for symbol in result:
        center = _get_symbol_center(symbol)
        if center is not None:
''', '''    _place_bar_lines(result, transformed_staff, lambda point: page_to_input_image(staff_to_page(point)))  # Melodraft L23n2
    for symbol in result:
        center = _get_symbol_center(symbol)
        if center is not None:
'''),
]

BUILDER_L23N2 = [
    ('''            self.handlers[kind_of(group)](group, index)
''', '''            closed = len(self.part.measures)  # Melodraft L23n2
            self.handlers[kind_of(group)](group, index)
            bar = next((s.melodraft_bar for s in group.symbols if hasattr(s, "melodraft_bar")), None)
            if bar is not None and len(self.part.measures) > closed:  # Melodraft L23n2: the measure which this bar ends
                self.part.measures[-1].melodraft_bar = (round(bar[0]), round(bar[1]))
'''),
]

WRITER_L23N2 = [
    ('''        for barline in right:
            _barline(self.xml, barline)
''', '''        for barline in right:
            _barline(self.xml, barline)
        if hasattr(measure, "melodraft_bar"):  # Melodraft L23n2
            self.xml.append(ET.Comment(" imgbar: {}, {} ".format(*measure.melodraft_bar)))
'''),
]

# Item L35: how loud, the hairpins and the articulations of a clean page, where homr read about half of them and no hairpin: now they are
# looked for in the picture, in a page made by a computer (docs/LEVE-REGISTRO.md, L35). The two small networks: tools/leve/conversao/marcas_treino.py
MARK_L35 = 'Melodraft L35:'  # (and not L35b)

PRINTED_MARKS = r'''# Melodraft L35: how loud, the hairpins and the articulations of a clean page (docs/LEVE-REGISTRO.md, L35)
"""What is printed round the notes of a page which was made by a computer: how loud ("mf"), the hairpins, and the dots,
dashes and accents. homr reads some of them with the notes; here they are looked for in the picture, where they are drawn."""

import base64

import cv2
import numpy as np

from homr.fingerings import Head
from homr.printed_texts import Lane, PageText, _without
from homr.simple_logging import eprint
from homr.staffs_together import _place, _Row
from homr.type_definitions import NDArray

Box = tuple[int, int, int, int]  # left, top, width and height
Read = tuple[str, _Row, float]  # how loud, as homr read it: the word, its staff and where its note is
LOUD = ("", "p", "pp", "ppp", "pppp", "mp", "mf", "f", "ff", "fff", "ffff", "sf", "sfz", "sffz", "fp", "fz", "sfp", "rf", "rfz", "sfpp")
SIGNS = ("", "staccato", "tenuto", "accent", "strong-accent", "strong-accent", "staccatissimo", "fermata", "fermata")
WORD = 24, 64, 7.0  # the picture of a word: how high and wide, and the pixels of a staff space
SIGN = 24, 28, 8.0  # and that of a sign
LEAST = 2.2  # staff spaces: the shortest hairpin
FAR = 11.0  # staff spaces from a staff to what is of it
SURE_WORD, SURE_SIGN = 0.8, 0.8
# (L82) a word smaller than usual: how much closer its letters are, as how large the staff spaces are taken to look at it again, and
# how sure to be of it, when homr read the same word there (in one look) and when it read another one (in every look)
SMALL, CLOSER, SURE_CLOSER, SURE_OTHER = 0.75, (0.8, 0.65), 0.5, 0.95


class Mark:
    """Something found: what it is, where, its staff, and the symbols of the reading it goes with."""

    def __init__(self, what: str, box: Box, sure: float = 1.0):
        self.what, self.box, self.sure = what, box, sure
        self.lane: Lane | None = None
        self.index = -1  # the symbol it is at
        self.last = -1  # and the one it ends after (a hairpin)
        self.last_lane: Lane | None = None
        self.above = False
        self.goes_on = self.comes_from = False  # a hairpin which the end of the line cuts in two

    @property
    def x(self) -> float:
        return self.box[0] + (self.box[2] - 1) / 2

    @property
    def y(self) -> float:
        return self.box[1] + (self.box[3] - 1) / 2


def page_ink(lanes: list[Lane], gray: NDArray) -> tuple[NDArray, NDArray]:
    """The ink of the page without the lines of any staff, and the picture of it."""
    dark = lanes[0].dark  # type: ignore[attr-defined]
    ink = dark.copy()
    for lane in lanes:
        ink &= lane.ink  # type: ignore[attr-defined]
    near = cv2.dilate(ink.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    paper = float(np.percentile(gray[:: 7, :: 7], 80))
    return ink, np.where(near, gray, paper).astype(np.float32)


def picture(clean: NDArray, x: float, y: float, unit: float, shape: tuple[int, int, float]) -> NDArray:
    """What is around a place, every page's staff spaces as large: the ink 1 and the paper 0."""
    high, wide, scale = shape
    size = scale / unit
    across = ((np.arange(wide, dtype=np.float32) - (wide - 1) / 2) / size + x).astype(np.float32)
    down = ((np.arange(high, dtype=np.float32) - (high - 1) / 2) / size + y).astype(np.float32)
    left, top = max(0, int(across[0]) - 3), max(0, int(down[0]) - 3)
    part = clean[top : int(down[-1]) + 4, left : int(across[-1]) + 4]
    if size < 0.9:  # noqa: PLR2004
        part = cv2.GaussianBlur(part, (0, 0), 0.4 / size)
    mapped = cv2.remap(part, np.repeat((across - left)[None], high, 0), np.repeat((down - top)[:, None], wide, 1), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    paper, ink = float(part.max()), float(part.min())
    return np.clip((paper - mapped) / max(40.0, paper - ink), 0, 1)


def pieces_of(ink: NDArray, unit: float) -> list[Box]:
    """Every piece of ink of the page which isn't a speck or as large as the notes with their beams."""
    count, _, stats, _ = cv2.connectedComponentsWithStats(ink.astype(np.uint8), connectivity=8)
    return [(int(x), int(y), int(w), int(h)) for x, y, w, h, area in stats[1:count] if area >= max(3, 0.03 * unit * unit) and h <= 6 * unit and w <= 9 * unit]  # noqa: PLR2004


def _between(box: Box, lanes: list[Lane]) -> bool:
    """Whether its middle is on the lines of a staff."""
    x, y = box[0] + box[2] / 2, box[1] + box[3] / 2
    return any(lane.x[0] <= x <= lane.x[-1] and lane.top(x) - 0.1 * lane.unit < y < lane.bottom(x) + 0.1 * lane.unit for lane in lanes)


def words_of(pieces: list[Box], lanes: list[Lane], unit: float) -> list[Box]:
    """The pieces which are as letters side by side, off the staffs, together: the places of "mf" and of the other words."""
    letters = sorted(p for p in pieces if 0.5 * unit <= p[3] <= 3.6 * unit and p[2] >= 0.35 * unit and not _between(p, lanes))  # noqa: PLR2004
    words: list[list[Box]] = []
    ends: list[list[int]] = []
    for letter in letters:
        x, y, w, h = letter
        for word, end in zip(words[::-1], ends[::-1], strict=True):
            high = min(y + h, end[2]) - max(y, end[1])
            if x - end[0] < 0.42 * unit and high > 0.35 * min(h, end[2] - end[1]):  # noqa: PLR2004
                word.append(letter)
                end[:] = max(end[0], x + w), min(end[1], y), max(end[2], y + h)
                break
        else:
            words.append([letter])
            ends.append([x + w, y, y + h])
    boxes = [_around(word) for word in [*words, *(part for word in words for part in _loud_in(word, unit))]]
    return [b for b in boxes if 0.7 * unit <= b[2] <= 8 * unit and 0.9 * unit <= b[3] <= 3.8 * unit]  # noqa: PLR2004


def _in_a_word(box: Box, pieces: list[Box], unit: float, sides_of_it: int = 2) -> bool:
    """Whether there is a letter close to it at each side (or at one): it is one too, or some of them."""
    x, y, w, h = box
    sides = {ox > x for ox, oy, ow, oh in pieces if (ox, oy, ow, oh) != box and ow <= 4 * unit and 0.5 * unit <= oh <= 5 * unit  # noqa: PLR2004
             and min(y + h, oy + oh) - max(y, oy) > 0.5 * h and (-0.3 * unit <= ox - x - w < 0.3 * unit or -0.3 * unit <= x - ox - ow < 0.3 * unit)}  # noqa: PLR2004
    return len(sides) >= sides_of_it


def _around(boxes: list[Box]) -> Box:
    left, top = min(b[0] for b in boxes), min(b[1] for b in boxes)
    return left, top, max(b[0] + b[2] for b in boxes) - left, max(b[1] + b[3] for b in boxes) - top


def _loud_in(word: list[Box], unit: float) -> list[list[Box]]:
    """What may be the "f" of "f espress." and of "sempre f": the letters before the first wide gap, and after the last."""
    gaps = [b[0] - max(a[0] + a[2] for a in word[: i + 1]) for i, b in enumerate(word[1:])]
    wide = [i + 1 for i, gap in enumerate(gaps) if gap > 0.2 * unit]
    return [part for part in (word[: wide[0]], word[wide[-1] :]) if len(part) < 5 and len(word) - len(part) > 1] if wide else []  # noqa: PLR2004


def _system_of(lanes: list[Lane], number: int) -> list[Lane]:
    return [lane for lane in lanes if lane.system == number]


def _reach(lane: Lane, x: float) -> tuple[float, float]:
    """How high and how low a staff goes at a place, with its notes there."""
    here = [head.y for head in lane.heads if abs(head.x - x) < 1.5 * lane.unit]  # type: ignore[attr-defined]  # noqa: PLR2004
    top, bottom, half = lane.top(x), lane.bottom(x), 0.5 * lane.unit
    return min([top, *(y - half for y in here)]), max([bottom, *(y + half for y in here)])


def its_lanes(x: float, top: float, bottom: float, lanes: list[Lane], habit: int = 0) -> tuple[Lane, bool, float] | None:
    """
    The staff that something between two staffs is of, whether it is over it, and how clear that is: more than 0 under it, less over it.
    habit: 1 when these are under their staffs on this page, and -1 when over them.
    """
    y = (top + bottom) / 2
    here = [lane for lane in lanes if lane.x[0] - 3 * lane.unit < x < lane.x[-1] + 3 * lane.unit]
    over = max((lane for lane in here if (lane.top(x) + lane.bottom(x)) / 2 < y), key=lambda lane: lane.bottom(x), default=None)
    under = min((lane for lane in here if (lane.top(x) + lane.bottom(x)) / 2 >= y), key=lambda lane: lane.top(x), default=None)
    if min((top - over.bottom(x)) / over.unit if over else 99.0, (under.top(x) - bottom) / under.unit if under else 99.0) > FAR:
        return None
    up = max(0.0, top - _reach(over, x)[1]) / over.unit if over else 99.0
    down = max(0.0, _reach(under, x)[0] - bottom) / under.unit if under else 99.0
    if over and under and over.system == under.system:
        if over.row is under.row:
            return over, False, 0.0  # (between the hands of a piano)
        if under.row.staff.is_grandstaff:
            return (under, True, 0.0) if down < up else (over, False, 0.0)
        if habit:
            below = up <= 4 * down + 4.5 if habit > 0 else not down <= 4 * up + 4.5  # noqa: PLR2004
        else:
            below = up <= 1.6 * down + 1
        clear = float(np.log((down + 0.3) / (up + 0.3)))
        return (over, False, clear) if below else (under, True, clear)
    if down < up and under:
        return under, True, 0.0
    return (over, False, 0.0) if over else None


def _as_read(row: list[Mark], lane: Lane, above: bool, lanes: list[Lane], unit: float, read: list[Read]) -> Lane | None:
    """
    L82: what is between a staff and the piano under it, and about as near to one as to the other, is of the one where
    homr read it, when it read it there only: that staff, if it is the other one.
    """
    first = row[0]
    there = [o for o in lanes if o.system == lane.system and o.row is not lane.row and o.x[0] < first.x < o.x[-1] and (o.bottom(first.x) < first.y if above else o.top(first.x) > first.y)]
    if not there:
        return None
    other = max(there, key=lambda o: o.bottom(first.x)) if above else min(there, key=lambda o: o.top(first.x))
    its = [of for m in row for what, of, at in read if what == m.what and abs(at - m.x) < 3 * lane.unit]  # noqa: PLR2004
    if not any(of is other.row for of in its) or any(of is lane.row for of in its):
        return None
    near, far = max(0.0, _gap(first, lane, above, unit)), max(0.0, _gap(first, other, not above, unit))
    return other if far <= 1.6 * near + 2.5 else None  # noqa: PLR2004


def _gap(mark: Mark, lane: Lane, above: bool, unit: float) -> float:
    """How far a mark is over or under a staff with its notes, in staff spaces."""
    top, bottom = _reach(lane, mark.x)
    return ((top - mark.y if above else mark.y - bottom) - unit) / unit


def settle(marks: list[Mark], lanes: list[Lane], unit: float, read: list[Read]) -> list[Mark]:
    """
    Each of them with its staff: on most pages all are under theirs, or over it where there are words; and what is in a
    row, "p", a hairpin and "f", is all of one staff.
    """
    first, last = ({id(_system_of(lanes, number)[k]) for number in {lane.system for lane in lanes}} for k in (0, -1))
    every = [at for m in marks if (at := its_lanes(m.x, m.y - unit, m.y + unit, lanes)) is not None]
    # (over the first staff of a system and under the last one there is no other staff they could be of)
    over, under = sum(id(at[0]) in first and at[1] for at in every), sum(id(at[0]) in last and not at[1] for at in every)
    if max(over, under) < 2 or min(over, under) > 0.25 * max(over, under):  # noqa: PLR2004
        over, under = sum(at[2] < -1 for at in every), sum(at[2] > 1 for at in every)
    habit = 0 if max(over, under) < 2 or min(over, under) > 0.25 * max(over, under) else 1 if under > over else -1  # noqa: PLR2004
    found = [(m, at) for m in sorted(marks, key=lambda m: m.box[0]) if (at := its_lanes(m.x, m.y - unit, m.y + unit, lanes, habit)) is not None]
    rows: list[list] = []
    for m, at in found:
        row = next((row for row in rows if -unit < m.box[0] - row[-1][0].box[0] - row[-1][0].box[2] < 2.5 * unit and abs(m.y - row[-1][0].y) < unit), None)  # noqa: PLR2004
        if row is None:
            rows.append([(m, at)])
        else:
            row.append((m, at))
    for row in rows:
        lane, above, clear = max((at for _, at in row), key=lambda at: abs(at[2]))
        other = None if clear else _as_read([m for m, _ in row], lane, above, lanes, unit, read)
        if other is not None:
            lane, above = other, not above
        for m, _ in row:
            m.lane, m.above = lane, above
    return [m for m, _ in found]


def _steady(lane: Lane) -> list[tuple[float, int]]:
    """Its notes and rests and where they are: the ones homr has somewhere else (left of the one before them) go between their neighbours."""
    if hasattr(lane, "steady"):
        return lane.steady
    where = {i: x for x, i in lane.played}
    marks = [(i, x) for i, s in enumerate(lane.row.symbols) if (x := where.get(i, _place(lane.row, i) if s.rhythm == "barline" or s.rhythm.startswith("dynamic_") else None)) is not None]
    # the most of them that go from left to right
    best: list[tuple[int, int]] = []
    for k, (_, x) in enumerate(marks):
        before = max(((best[j][0], j) for j in range(k) if marks[j][1] <= x + 1.2 * lane.unit), default=(0, -1))  # noqa: PLR2004
        best.append((before[0] + 1, before[1]))
    right, k = [], max(range(len(best)), key=lambda k: best[k][0], default=-1)
    while k >= 0:
        right.append(marks[k])
        k = best[k][1]
    right.reverse()
    if len(right) > 1:
        for i in where.keys() - dict(right).keys():
            before, after = [m for m in right if m[0] < i], [m for m in right if m[0] > i]
            if before and after:
                # (a mark homr read right before it is at it)
                at_it = before[-1][0] == i - 1 and lane.row.symbols[i - 1].rhythm.startswith("dynamic")
                where[i] = before[-1][1] if at_it else (before[-1][1] + after[0][1]) / 2
    lane.steady = sorted((x, i) for i, x in where.items())  # type: ignore[attr-defined]
    return lane.steady  # type: ignore[attr-defined]


def _played(lane: Lane, lanes: list[Lane]) -> list[tuple[float, int, Lane]]:
    """The notes and rests of a staff, and of the other hand of a piano, from left to right."""
    return sorted(((x, i, one) for one in lanes if one.row is lane.row for x, i in _steady(one)), key=lambda p: (p[0], p[2] is not lane, p[1]))


def _nearest(lane: Lane, lanes: list[Lane], x: float) -> tuple[int, Lane] | None:
    near = min(((abs(at - x) + (0 if one is lane else 0.3 * lane.unit), k, i, one) for k, (at, i, one) in enumerate(_played(lane, lanes))), key=lambda p: p[:2], default=None)
    return None if near is None else (near[2], near[3])


def read_there(lanes: list[Lane]) -> list[Read]:
    """L82: how loud as homr read it with the notes. It knows small words too, but not well where they are."""
    result = []
    for row in {id(lane.row): lane.row for lane in lanes}.values():
        where = {i: x for lane in lanes if lane.row is row for x, i in _steady(lane)}
        for i, symbol in enumerate(row.symbols):
            if symbol.rhythm.startswith("dynamic_") and symbol.rhythm != "dynamic_empty":
                at = next((where[j] for j in range(i + 1, i + 6) if j in where), None)  # (it is read before its note)
                if at is not None:
                    result.append((symbol.rhythm.removeprefix("dynamic_"), row, at))
    return result


def _by_row(mark: Mark, row: _Row, lanes: list[Lane]) -> bool:
    """Whether it is between the hands of a staff, or over or under it with no other staff between them."""
    own = [lane for lane in lanes if lane.row is row and lane.x[0] - 3 * lane.unit < mark.x < lane.x[-1] + 3 * lane.unit]
    if not own:
        return False
    top, bottom = min(lane.top(mark.x) for lane in own), max(lane.bottom(mark.x) for lane in own)
    first, last = (bottom, mark.y) if mark.y > bottom else (mark.y, top)
    return last - first < FAR * own[0].unit and not any(first < o.top(mark.x) < last for o in lanes if o.row is not row and o.x[0] < mark.x < o.x[-1])


def _small_ones(pieces: list[Box], clean: NDArray, lanes: list[Lane], unit: float, found: list[Mark], read: list[Read]) -> list[Mark]:
    """
    L82: the network was taught words from 0.8 to 1.2 of the usual size, and takes a smaller one (a small staff, or the style of
    the score) for nothing. There it looks again, closer, and is only believed where homr read one too: the same word, or another when it is very sure.
    """
    words = [w for size in (1, SMALL) for w in words_of(pieces, lanes, size * unit) if not _in_a_word(w, pieces, size * unit)]
    near = [(Mark("", b), b) for b in dict.fromkeys(words) if not any(_inside(b, m.box) or _inside(m.box, b) for m in found)]
    tries = [(mark, box, one) for mark, box in near for one in read if one[0] in LOUD and abs(mark.x - one[2]) < 3 * unit and _by_row(mark, one[1], lanes)]  # noqa: PLR2004
    if not tries:
        return []
    closer = [chances_of([picture(clean, m.x, m.y, unit * size, WORD) for m, _, _ in tries], "word") for size in CLOSER]
    told = []
    for k, (_, box, one) in enumerate(tries):
        told.append((max(float(chances[k][LOUD.index(one[0])]) for chances in closer), one[0], box, SURE_CLOSER))
        best = int(closer[0][k].argmax())
        if best and LOUD[best] != one[0]:
            told.append((min(float(chances[k][best]) for chances in closer), LOUD[best], box, SURE_OTHER))
    result: list[Mark] = []
    for sure, what, box, least in sorted(told, key=lambda t: -t[0]):
        if sure >= least and not any(_inside(box, m.box) or _inside(m.box, box) for m in result):
            result.append(Mark(what, box, sure))
    return result


def find_loud(pieces: list[Box], clean: NDArray, lanes: list[Lane], unit: float, read: list[Read]) -> list[Mark]:
    words = [w for w in words_of(pieces, lanes, unit) if its_lanes(w[0] + w[2] / 2, w[1], w[1] + w[3], lanes)]
    result: list[Mark] = []
    for box, chances in zip(words, chances_of([picture(clean, b[0] + (b[2] - 1) / 2, b[1] + (b[3] - 1) / 2, unit, WORD) for b in words], "word") if words else (), strict=True):
        best = int(chances.argmax())
        if best == 0 or chances[best] < SURE_WORD or any(o.box == box for o in result) or _in_a_word(box, pieces, unit):
            continue
        result.append(Mark(LOUD[best], box, float(chances[best])))
    return [*result, *_small_ones(pieces, clean, lanes, unit, result, read)]


# -------------------------------------------------------------------------------------------------- the articulations


def find_signs(pieces: list[Box], clean: NDArray, lanes: list[Lane], unit: float, taken: list[Box]) -> list[Mark]:
    """The dots, dashes, accents and fermatas: each over or under a chord, in line with its heads."""
    chords: list[tuple[Lane, list[Head]]] = []
    for lane in lanes:
        own: dict[int, list[Head]] = {}
        for head in lane.heads:  # type: ignore[attr-defined]
            own.setdefault(head.chord, []).append(head)
        chords += [(lane, heads) for heads in own.values()]
        # (a rest may have a fermata too; it is somewhere in the staff)
        chords += [(lane, [Head(x, (lane.top(x) + lane.bottom(x)) / 2, i, lane, 0)]) for x, i in _steady(lane) if lane.row.symbols[i].rhythm.startswith("rest")]
    chords.sort(key=lambda c: c[1][0].x)
    at = np.array([np.mean([h.x for h in heads]) for _, heads in chords])
    places: list[tuple[Box, Lane, list[Head], bool, float, bool]] = []
    for box in pieces:
        x, y, w, h = box
        if not (0.18 * unit <= w <= 3.4 * unit and 0.1 * unit <= h <= 2.3 * unit) or any(_inside(box, t) for t in taken) or _of_a_line(box, lanes[0].dark, unit):  # type: ignore[attr-defined]  # noqa: PLR2004
            continue
        cx, cy = x + (w - 1) / 2, y + (h - 1) / 2
        best = None
        for k in range(int(np.searchsorted(at, cx - 1.6 * unit)), int(np.searchsorted(at, cx + 1.6 * unit))):
            lane, heads = chords[k]
            top, bottom = min(h.y for h in heads), max(h.y for h in heads)
            side = min(abs(cx - h.x) for h in heads) / unit
            rest = lane.row.symbols[heads[0].index].rhythm.startswith("rest")
            if side > (1.5 if rest else 0.8) or rest and box[2] < 1.5 * unit or top - 0.6 * unit < cy < bottom + 0.6 * unit:  # noqa: PLR2004
                continue
            above = cy < top
            line = lane.top(cx) if above else lane.bottom(cx)
            # (in the staff there are only dots, right at the head: what is as a dash there is a piece of a slur)
            within = cy > line + 0.45 * unit if above else cy < line - 0.45 * unit  # noqa: PLR2004
            if within and (top - cy if above else cy - bottom) > 2.2 * unit:  # noqa: PLR2004
                continue
            # (a mark over the staff is near the staff or near the head, whichever is further out)
            far = (min(top, line + 0.5 * unit) - cy if above else cy - max(bottom, line - 0.5 * unit)) / unit
            other = [o for o in lanes if o is not lane and o.system == lane.system and o.x[0] < cx < o.x[-1] and o.top(cx) < cy < o.bottom(cx)]
            if far > 5.5 or other:  # noqa: PLR2004
                continue
            value = max(far, 0) + 2 * side
            if best is None or value < best[0]:
                best = value, lane, heads, above, far, within
        if best is not None:
            places.append((box, best[1], best[2], best[3], best[4], best[5]))
    if not places:
        return []
    result: list[Mark] = []
    for (box, lane, heads, above, far, within), chances in zip(places, chances_of([picture(clean, b[0] + (b[2] - 1) / 2, b[1] + (b[3] - 1) / 2, unit, SIGN) for b, *_ in places], "sign"), strict=True):
        best = int(chances.argmax())
        rest = lane.row.symbols[heads[0].index].rhythm.startswith("rest")
        if best == 0 or chances[best] < SURE_SIGN or not _fits(SIGNS[best], box, unit) or rest and SIGNS[best] != "fermata":
            continue
        if within and SIGNS[best] != "staccato":
            continue
        if _in_a_word(box, pieces, unit, 1 if SIGNS[best] == "strong-accent" else 2):  # (the "v" of "vivace")
            continue
        mark = Mark(SIGNS[best], box, float(chances[best]))
        mark.lane, mark.index, mark.above = lane, min(h.index for h in heads), above
        mark.far = far  # type: ignore[attr-defined]
        if not any(o.lane is lane and o.index == mark.index and o.what == mark.what for o in result):
            result.append(mark)
    return result


# (the narrowest and the widest, in staff spaces, and the highest: what is left of a line or of a word is not so)
SIZES = {"staccato": (0.2, 0.8, 0.8), "tenuto": (0.9, 2.1, 0.55), "accent": (0.9, 2.6, 1.6), "strong-accent": (0.5, 2.0, 2.0), "staccatissimo": (0.15, 0.9, 1.7), "fermata": (1.5, 3.4, 2.3)}


def _of_a_line(box: Box, dark: NDArray, unit: float) -> bool:
    """Whether a flat piece goes on at both sides in the page: it is a piece of a staff line, left where the line wasn't found well, and no dash."""
    x, y, w, h = box
    if h > 0.35 * unit:  # noqa: PLR2004
        return False
    wide = max(3, round(0.6 * unit))
    sides = dark[y : y + h, max(0, x - 1 - wide) : max(0, x - 1)], dark[y : y + h, x + w + 1 : x + w + 1 + wide]
    return all(side.size > 0 and side.any(axis=0).mean() > 0.8 for side in sides)  # noqa: PLR2004


def _fits(what: str, box: Box, unit: float) -> bool:
    least, most, high = SIZES[what]
    return least * unit <= box[2] <= most * unit and box[3] <= high * unit


def _inside(box: Box, other: tuple) -> bool:
    x, y = box[0] + box[2] / 2, box[1] + box[3] / 2
    return other[0] <= x <= other[0] + other[2] and other[1] <= y <= other[1] + other[3]


# ------------------------------------------------------------------------------------------------------ the hairpins


class _Line:
    """A thin line which is nearly level: its middle in each column."""

    def __init__(self, x: int, y: float):
        self.xs, self.ys = [x], [y]

    def fitted(self) -> tuple[float, float, float]:
        xs, ys = np.array(self.xs, float), np.array(self.ys, float)
        slope, start = np.polyfit(xs, ys, 1) if len(xs) > 1 else (0.0, ys[0])
        return float(slope), float(start), float(np.abs(ys - slope * xs - start).max())


def _thin_lines(ink: NDArray, unit: float) -> list[_Line]:
    """The lines of the page thinner than a beam, from left to right, straight, and longer than a staff space."""
    most = max(2, round(0.34 * unit))
    gone: list[_Line] = []
    open_ones: list[_Line] = []
    jump = max(2, round(0.55 * unit))
    steps = np.diff(np.vstack([np.zeros((1, ink.shape[1]), np.int8), ink.astype(np.int8), np.zeros((1, ink.shape[1]), np.int8)]), axis=0)
    for x in range(ink.shape[1]):
        starts, stops = np.flatnonzero(steps[:, x] == 1), np.flatnonzero(steps[:, x] == -1)
        middles = [(a + b - 1) / 2 for a, b in zip(starts, stops) if b - a <= most]
        still = []
        for line in open_ones:
            if x - line.xs[-1] > jump:
                gone.append(line)
            else:
                still.append(line)
        open_ones = still
        free = list(middles)
        for line in sorted(open_ones, key=lambda one: one.xs[-1], reverse=True):
            if not free:
                break
            if len(line.xs) >= 0.8 * unit:  # noqa: PLR2004
                back = max(0, len(line.xs) - round(3 * unit))
                slope = (line.ys[-1] - line.ys[back]) / max(1, line.xs[-1] - line.xs[back])
            else:
                slope = 0.0
            wanted = line.ys[-1] + slope * (x - line.xs[-1])
            near = min(free, key=lambda y: abs(y - wanted))
            if abs(near - wanted) <= 1.0 + (0.06 * unit if x - line.xs[-1] > 1 else 0):
                line.xs.append(x)
                line.ys.append(near)
                free.remove(near)
        open_ones += [_Line(x, y) for y in free]
    result = []
    for line in gone + open_ones:
        wide = line.xs[-1] - line.xs[0]
        if wide >= 0.9 * unit and len(line.xs) > 0.75 * wide:  # noqa: PLR2004
            result.append(line)
    return result


def find_hairpins(ink: NDArray, lanes: list[Lane], unit: float) -> list[Mark]:
    """Two thin straight lines which begin or end together and are as far from each other as a hairpin at the other end."""
    off = ink.copy()
    for lane in lanes:  # (nothing on the staffs)
        xs = np.arange(max(0, int(lane.x[0])), min(ink.shape[1], int(lane.x[-1]) + 1))
        tops, bottoms = np.round(np.interp(xs, lane.x, lane.tops) - 0.2 * unit).astype(int), np.round(np.interp(xs, lane.x, lane.bottoms) + 0.2 * unit).astype(int)
        for x, a, b in zip(xs, tops, bottoms, strict=True):
            off[max(0, a) : b + 1, x] = False
    lines = []
    for line in _thin_lines(off, unit):
        slope, start, away = line.fitted()
        if away <= 0.1 * unit + 0.6 and 0.002 < abs(slope) < 0.45:  # noqa: PLR2004
            lines.append((line.xs[0], line.xs[-1], slope, start))
    found: list[tuple[float, Mark]] = []
    for a in lines:  # the upper line
        for b in lines:
            if a is b or (a[2] < 0) == (b[2] < 0):
                continue
            first, last = max(a[0], b[0]), min(a[1], b[1])
            if last - first < 0.7 * (max(a[1], b[1]) - min(a[0], b[0])) or last - first < 1.3 * unit:  # noqa: PLR2004
                continue
            gap = lambda x: (b[2] * x + b[3]) - (a[2] * x + a[3])  # noqa: B023, E731
            left, right = min(a[0], b[0]), max(a[1], b[1])
            g0, g1 = gap(left) / unit, gap(right) / unit
            opens = g1 > g0
            small, large = min(g0, g1), max(g0, g1)
            wide_ends = abs(a[1] - b[1]) if opens else abs(a[0] - b[0])
            # (one line may be a little longer where they meet, not where they are apart)
            if not (-0.35 < small and 0.45 < large < 3 and large - small > 0.3) or wide_ends > max(0.45 * unit, min(1.2 * unit, 0.2 * (right - left))):  # noqa: PLR2004
                continue
            if abs(a[2] + b[2]) > 0.6 * max(abs(a[2]), abs(b[2])):  # noqa: PLR2004
                continue
            top, bottom = min(a[2] * left + a[3], a[2] * right + a[3]), max(b[2] * left + b[3], b[2] * right + b[3])
            mark = Mark("crescendo" if opens else "diminuendo", (int(left), int(top), int(right - left) + 1, max(1, int(bottom - top) + 1)))
            mark.small, mark.lines = small, ((a[2], a[3]), (b[2], b[3]))  # type: ignore[attr-defined]
            found.append((wide_ends / unit + abs(small), mark))
    result: list[Mark] = []
    for _, mark in sorted(found, key=lambda f: f[0]):
        if any(min(mark.box[0] + mark.box[2], o.box[0] + o.box[2]) - max(mark.box[0], o.box[0]) > 0.3 * min(mark.box[2], o.box[2]) and abs(mark.y - o.y) < 1.2 * unit for o in result):  # noqa: PLR2004
            continue
        result.append(mark)
    for mark in result:  # (where the two lines meet they are one thick one)
        _whole(mark, ink, unit)
    for mark in result:
        mark.short = mark.box[2] <= LEAST * unit  # type: ignore[attr-defined]  # (an accent is as a short one)
    return sorted(result, key=lambda m: m.box[0])


def _whole(mark: Mark, ink: NDArray, unit: float) -> None:
    """The hairpin as far as its point, which may be joined to the word next to it."""
    (a, a0), (b, b0) = mark.lines  # type: ignore[attr-defined]
    left, _, wide, _ = mark.box
    opens = mark.what == "crescendo"
    x, step = (left, -1) if opens else (left + wide - 1, 1)
    near = max(1, round(0.1 * unit))
    for _ in range(round(6 * unit) + wide // 3):
        y = round(((a + b) * (x + step) + a0 + b0) / 2)
        half = max(0, ((b - a) * (x + step) + b0 - a0) / 2)
        if not 0 <= x + step < ink.shape[1] or half < 0 and abs(half) > 0.1 * unit:  # noqa: PLR2004
            break
        column = ink[max(0, round(y - half) - 3 * near) : round(y + half) + 3 * near + 1, x + step]
        if not column.any() or column[[0, -1]].any() or (half == 0 and column.sum() < 1):
            break
        x += step
    mark.box = (x, mark.box[1], left + wide - x, mark.box[3]) if opens else (left, mark.box[1], x - left + 1, mark.box[3])


def without_hairpins(ink: NDArray, hairpins: list[Mark], unit: float) -> NDArray:
    """The ink without them, for the words next to them to be read by themselves."""
    result, near = ink.copy(), max(2, round(0.2 * unit))
    for mark in hairpins:
        (a, a0), (b, b0) = mark.lines  # type: ignore[attr-defined]
        for x in range(mark.box[0], min(ink.shape[1], mark.box[0] + mark.box[2] + 1)):
            one, two = a * x + a0, b * x + b0
            if two < one:
                one = two = (one + two) / 2
            for y in (one, two):
                result[max(0, round(y) - near) : round(y) + near + 1, x] = False
    return result


def place_hairpins(hairpins: list[Mark], loud: list[Mark], lanes: list[Lane], unit: float) -> list[Mark]:
    """The note each hairpin begins at, and the last one which is under it."""
    result = []
    for mark in hairpins:
        lane = mark.lane
        played = _played(lane, lanes)  # type: ignore[arg-type]
        if not played:
            continue
        left, right = mark.box[0], mark.box[0] + mark.box[2]
        level = [m for m in loud if m.lane is not None and m.lane.row is lane.row and abs(m.y - mark.y) < 2 * unit]  # type: ignore[union-attr]  # noqa: PLR2004
        before = max((m for m in level if m.x < left and left - m.box[0] - m.box[2] < 2 * unit), key=lambda m: m.x, default=None)  # noqa: PLR2004
        begins = [k for k, (x, _, _) in enumerate(played) if x <= left + 0.9 * unit]  # (a hairpin begins at the left of the head, or after a word)
        k = begins[-1] if begins else 0
        if before is not None:
            own = next((j for j, (_, i, one) in enumerate(played) if i == before.index and one is before.last_lane), k)
            # (next to "f" it begins where that is: the word only takes its place)
            if left - before.box[0] - before.box[2] < 0.8 * unit or played[k][0] <= before.box[0] + before.box[2] + 0.2 * unit:  # noqa: PLR2004
                k = own
        elif begins and left - played[k][0] > 1.5 * unit and k + 1 < len(played) and played[k + 1][0] - left < 1.2 * unit:  # noqa: PLR2004
            k += 1
        after = min((m for m in level if m.x > right and m.box[0] - right < 2 * unit), key=lambda m: m.x, default=None)  # noqa: PLR2004
        limit = right - 0.5 * unit if after is None else min(right, after.x - unit)
        ends = [j for j, (x, _, _) in enumerate(played) if x <= limit and j >= k]
        j = ends[-1] if ends else k
        mark.index, mark.start_lane = played[k][1], played[k][2]  # type: ignore[attr-defined]
        mark.last, mark.last_lane = played[j][1], played[j][2]
        row_end, row_start = lane.x[-1], min(x for x, _, _ in played)  # type: ignore[union-attr]
        mark.goes_on = right > row_end - 2.5 * unit and (mark.what == "crescendo" or mark.small > 0.3)  # type: ignore[attr-defined]  # noqa: PLR2004
        mark.comes_from = left < row_start + unit and (mark.what == "diminuendo" or mark.small > 0.3)  # type: ignore[attr-defined]  # noqa: PLR2004
        mark.joined_before = mark.joined_after = False  # type: ignore[attr-defined]
        mark.begins, mark.ends, mark.at = "", "", (played[k][0], played[j][0])  # type: ignore[attr-defined]
        result.append(mark)
    # two at one note: the first ends where the second begins, which is halfway when it has both
    for mark, other in zip(ordered := sorted(result, key=lambda m: (id(m.lane), m.box[0])), ordered[1:]):  # type: ignore[union-attr]
        if mark.lane is other.lane and mark.at[1] > other.at[0] - 0.8 * unit:  # type: ignore[attr-defined]  # noqa: PLR2004
            if mark.at[0] > other.at[0] - 0.8 * unit:  # type: ignore[attr-defined]  # noqa: PLR2004
                mark.ends = other.begins = "half"  # type: ignore[attr-defined]
            else:
                mark.ends, mark.last, mark.last_lane = "before", other.index, other.start_lane  # type: ignore[attr-defined]
    # a hairpin which goes on in the next line is one
    for mark in result:
        for other in result:
            if (mark.goes_on and other.comes_from and mark.what == other.what and other.lane.system == mark.lane.system + 1  # type: ignore[union-attr]
                    and _part_of(mark.lane, lanes) == _part_of(other.lane, lanes) and not mark.joined_after  # type: ignore[arg-type, attr-defined]
                    and (mark.small > 0.3 or other.small > 0.3)):  # type: ignore[attr-defined]  # noqa: PLR2004
                mark.joined_after = other.joined_before = True  # type: ignore[attr-defined]
    return result


def _part_of(lane: Lane, lanes: list[Lane]) -> tuple[int, int]:
    """Which staff of its system it is, and of how many."""
    own = _system_of(lanes, lane.system)
    return next(i for i, one in enumerate(own) if one is lane), len(own)


# --------------------------------------------------------------------------------------------------------- into the score

NAMES = {"strong-accent": "accentStrong"}  # as homr calls it


def is_clean(image: NDArray, lanes: list[Lane]) -> bool:
    """Whether the page was made by a computer: its paper is all of one colour, and its staff lines are ruled, which a photo or a scan never are."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image  # noqa: PLR2004
    count = np.bincount(gray.reshape(-1), minlength=256)
    paper = int(count.argmax())
    near = count[max(0, paper - 12) : paper + 13].sum()
    if not (paper > 160 and count[max(0, paper - 1) : paper + 2].sum() >= 0.97 * near and near > 0.6 * gray.size):  # noqa: PLR2004
        return False
    # (a scan in black and white has such a paper too, but its lines are never dark in one row of the picture from end to end)
    ruled = []
    for lane in lanes:
        first, last = int(lane.x.min()) + 2, int(lane.x.max()) - 2
        for k in range(5):
            y = lane.tops + (lane.bottoms - lane.tops) * k / 4
            band = gray[max(0, int(y.min() - 0.5 * lane.unit)) : int(y.max() + 0.5 * lane.unit) + 1, first:last]
            if band.size:
                row = np.minimum(np.median(band, axis=1) + 40, paper - 50)[:, None]
                ruled.append(float((band <= row).mean(axis=1).max()))
    return bool(ruled and np.median(ruled) > 0.93)  # noqa: PLR2004


class Marks:
    """All that was found on a page."""

    def __init__(self) -> None:
        self.loud: list[Mark] = []
        self.signs: list[Mark] = []
        self.hairpins: list[Mark] = []
        self.looked = False  # (only a page made by a computer is)


def _only(ink: NDArray, clean: NDArray, left: NDArray) -> tuple[NDArray, NDArray]:
    """The page with only the ink which is left."""
    return left, np.where(cv2.dilate(left.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0, clean, clean.max())


def _next_to(box: Box, other: Box, unit: float) -> bool:
    gap = max(box[0] - other[0] - other[2], other[0] - box[0] - box[2])
    return -0.3 * unit < gap < 1.3 * unit and abs(box[1] + box[3] / 2 - other[1] - other[3] / 2) < unit  # noqa: PLR2004


def _placed(mark: Mark, lanes: list[Lane]) -> bool:
    """The note that a place is at."""
    at = _nearest(mark.lane, lanes, mark.x)  # type: ignore[arg-type]
    if at is not None:
        mark.index, mark.last_lane = at
    return at is not None


def find_marks(lanes: list[Lane], image: NDArray, texts: list[PageText]) -> Marks:
    marks = Marks()
    lanes = [lane for lane in lanes if hasattr(lane, "heads")]
    if not lanes or not is_clean(image, lanes):
        return marks
    marks.looked = True
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image  # noqa: PLR2004
    unit = float(np.median([lane.unit for lane in lanes]))
    ink, clean = page_ink(lanes, gray)
    marks.hairpins = find_hairpins(ink, lanes, unit)
    alone = _only(ink, clean, without_hairpins(ink, marks.hairpins, unit))
    read = read_there(lanes)
    marks.loud = find_loud(pieces_of(alone[0], unit), alone[1], lanes, unit, read)
    # (a short one is a hairpin when it is next to how loud, and an accent when it is over or under a head)
    marks.hairpins = [m for m in marks.hairpins if not m.short or any(_next_to(m.box, o.box, unit) for o in marks.loud)]  # type: ignore[attr-defined]
    settled = settle([*marks.loud, *marks.hairpins], lanes, unit, read)
    marks.hairpins = [m for m in marks.hairpins if m in settled]
    marks.loud = [m for m in marks.loud if m in settled and _placed(m, lanes)]
    ink, clean = _only(ink, clean, without_hairpins(ink, marks.hairpins, unit))
    marks.signs = find_signs(pieces_of(ink, unit), clean, lanes, unit, [m.box for m in [*marks.loud, *marks.hairpins]])
    # ("sempre p" is a text with how loud it is)
    marks.loud = [m for m in marks.loud if not any(t.loud and t.lane.row is m.lane.row and t.span[0] - unit < m.x < t.span[1] + unit for t in texts)]  # type: ignore[union-attr]
    marks.hairpins = place_hairpins(marks.hairpins, marks.loud, lanes, unit)
    for m in marks.loud:
        m.symbol = m.last_lane.row.symbols[m.index]  # type: ignore[attr-defined, union-attr]
    for m in marks.signs:
        m.symbol = m.lane.row.symbols[m.index]  # type: ignore[attr-defined, union-attr]
    for m in marks.hairpins:
        m.symbol, m.end = m.start_lane.row.symbols[m.index], m.last_lane.row.symbols[m.last]  # type: ignore[attr-defined, union-attr]
    eprint("How loud:", [m.what for m in marks.loud], "hairpins:", len(marks.hairpins), "articulations:", len(marks.signs))
    return marks


def drop_read(marks: Marks, lanes: list[Lane]) -> None:
    """What homr read of these goes, as what was found in the picture takes its place."""
    if not marks.looked:
        return
    for row in {id(lane.row): lane.row for lane in lanes}.values():
        gone = [s for s in row.symbols if s.rhythm.startswith("dynamic") and s.rhythm != "dynamic_empty" and not s.articulation.startswith("dynamic")]
        _without(row.symbols, gone)


def _now(lane: Lane, symbol: object, x: float) -> object | None:
    """The symbol, or the one in its place, when its measure was read again."""
    if any(symbol is one for one in lane.row.symbols):
        return symbol
    again = Lane(lane.system, _Row(lane.row.staff, lane.row.symbols, lane.row.lean), lane.hand)
    near = min(((abs(at - x), i) for at, i in again.played), default=None)
    return None if near is None or near[0] > 3 * lane.unit else lane.row.symbols[near[1]]


def put_marks(marks: Marks, lanes: list[Lane]) -> bool:
    """Each goes with its symbol, for the score to have it there."""
    for m in marks.loud:
        symbol = _now(m.last_lane, m.symbol, m.x)  # type: ignore[arg-type, attr-defined]
        if symbol is not None:
            symbol.melodraft_loud = [*getattr(symbol, "melodraft_loud", ()), (m.what, m.lane.hand, m.above)]  # type: ignore[attr-defined, union-attr]
    for m in marks.signs:
        symbol = _now(m.lane, m.symbol, m.x)  # type: ignore[arg-type, attr-defined]
        if symbol is not None:
            symbol.melodraft_signs = [*getattr(symbol, "melodraft_signs", ()), NAMES.get(m.what, m.what)]  # type: ignore[attr-defined]
    for m in marks.hairpins:
        first, last = _now(m.start_lane, m.symbol, m.box[0]), _now(m.last_lane, m.end, m.box[0] + m.box[2])  # type: ignore[arg-type, attr-defined]
        if first is None or last is None:
            continue
        hand = m.lane.hand  # type: ignore[union-attr]
        if not m.joined_before:  # type: ignore[attr-defined]
            first.melodraft_hairpins = [*getattr(first, "melodraft_hairpins", ()), (m.what, hand, m.above, m.begins)]  # type: ignore[attr-defined]
        if not m.joined_after:  # type: ignore[attr-defined]
            last.melodraft_hairpins = [*getattr(last, "melodraft_hairpins", ()), ("stop", hand, m.above, m.ends)]  # type: ignore[attr-defined]
    return bool(marks.loud or marks.signs or marks.hairpins)


# ----------------------------------------------------------------------------- two small networks of ours (marcas_treino.py)

WORD_SHAPES = [
    ((10, 1, 3, 3), 0.0045025),
    ((10,), 0.0019788),
    ((20, 10, 3, 3), 0.0072055),
    ((20,), 0.0012242),
    ((28, 20, 3, 3), 0.0055818),
    ((28,), 0.0007132),
    ((32, 672), 0.0072859),
    ((32,), 0.0005298),
    ((20, 32), 0.0039764),
    ((20,), 0.0018483),
]
WORD_WEIGHTS = """
LETzBO4ZUBmuM~&-
ZwEKWHZiOJI2FI9<UfH`1SP`;45)xf8qFiKLX%dY*$?<PZ3}V2lzlePulHZztsHj;#L<tQ{`9n2Txc~LSX6$_Vwo|GQZXA|Jkj|0Q;Wt0Pu2u_UiEV1@Y_q`uFq$?e+fv>h=Wu0Ph0w@dN_;?DXmF_
WA1u1?d6t=?C!g`TqIy{O|4e`Ty|h^y&Bi_W%O?2Ko8$0R-&`{rBqa?d<LI?)3-%{09yW5&_ZTE*A;*9UcYb^!x%04-FC+@%A1800<WtApHIVARP=I6A<k6{U8Jm7#s`W-w6H=2oet$-
}d_b1mP725#$E!0ulEE1PbZw^bra01QQnv4;cjY3G(j=>JI_n8U^zR{Qme1_Y4C4{`M9bEC3fD4g&5A92X1#1`-
1Z>;Db+1qK5Y>FN#n?++Lc`tj`t4*v=b{R#Z{6bcv_3lakP{R;g74h#|h{P+0w2k`m=6A=~*`|u7D3m63l`3VgF1o#N)Djp~k5)1<J`vV99_zvy|`04}v1Qh`W0|o904-
XIm4*m8D1{E6u0|)yM`41EI2NebT0si<65EBgr3;Y1}3H$H)0RjB`5gY^e%;)Ll_wo1o`Tg+v0{I&#5DWJC7zh07<OTis_$nD02=xK?@Awu11r!JN?(6#l4FoV374!S^?*{P@4e;#r_zM6E5e*Oj^!
EZ11PuWV6#Do6`1uRw4EN;)>)-
bc{r2?q3HSy4B{oMZD<%gv2@(Ac`x^fB1sn<e6$1(n=L8D<2=NW~3;Oi;8x0Q;1M>6%_xbky{Q(2}`uGI@2@4Jk`vVU41N8v>3iJu|0r>9e^XuaO=j;9G0r}+_8v+Lp?fv%d8WH{p3grk3^a~^r1o`
g}{plMY_51be2K(#;59<mG`upM64DQ+i_}~Zs{}m1H2KW8||MdU}1^NL73H=fL6B`lo?fT=}=eX1J{Ra5&7YykM4lyYZIacooMEU3t0^=A91rPNU5B}#Q2=?>$1qS-
_81M83`3@lF5FzRMD*g=p==2rw?GFkN0SNOB^7Rx70QCb71pNs5`uYa>4gK^6`tk?%^YQlu^8yL?1r84N`vV63|NQm%2=@dG_5cG8^Y#D(_6YLw^79M~_5$_<{Phd`1_S*0`t}L;_VNP*2mT8B_x}P
1{Pgzu4Gj1I1`G=X3I6Ht;s5UT1rqH20`~9o2^|m!2@MGc2JZz1`v(yF2>$2=0_E-l;r##o5d-
@S3hD3)7$Y1B4Gi)R4HX3j3j6x&`tSZ14+anV_WuSK2oMAN77hsu0{i*>`t}3#|M&a(0R0W|_4@$`0R;v53;+NB0RRH@_5}d;`t$n#1Ni>@_5S<x^au;}{QCy`{`&~{0{{L4`uhC(2ln&$_5c6<`}_
6t0Qmv;{Q><41q1l;6yXOK0uK-
b1N!&;4GR163MwEC6!Q`N<L?a%1rz!k`rPOE2=My~0sZv+{tfX2`124B@eKg#4e|dH3HJj33>*Cv{P6no3=Ini`ULp<^ZO444+8i52_6m;`1juA>jnrG_4Enj<lqzv81x1e_a74l?-
23v1<}&a1rQ7L`T66`>Kq>#0sIr~=<Ns{4ip;^02LYz8w~Rc1lQs14;lgf{|Wi{^b7O~{0RUN3HtU7`_}~W@(b?;`Uv#?0`d#}EEf|f0UH(>7v}K<0UQMz|M}(l@9OpY@C)<y0Sog5_3#1r7Zn=;3I
P-L^#A<%2@m=J{q_R~1P25C`TPPA4ipgo7X}d&{_X0~`vmsx2Lbc_@&)Vm3jq!qe^47xE@s&y1_JdD^#}t8Bmmn8CHDah5(NYI{O|Jz2J`~r78M8s_bufH>Glft00sj43-
AW^`27n80{Z>*{RapH`vCp?0rvs=2?hoG`UCR-
{P*(p^Z5M)3IPE5{09pK008#@0s8#&`vL_E`1cM9`up?r3kVDS1q1*C@dp9<@dW`3{rm$A`2F$!@A3lq_W$w)?)Clf^7#b<9@RC`)cWrnBj)E4;tm@32@nnX4$AisEd~VC^#KbT85j-s;^6-
O_5<`87y9i1@9z}>5e6Xz8RY5s5)K>G=ojn$82}g^_W1q%^AH3C5B>!P0{H{@_Wc|a7wqBe0^;iV`4I*40T1>H7858B{TmSk6#Vx05&H=u5)%RQ0`>Li`~dX>5E1|P?f(Aw87vL|0s;Tu`2Ph6`0w-
n0T2cV0QvCv2KW3E1O5F83Jwef{K)3-5$yN&#|`}i0u&ec0~+k;>op=HBp_iRDkBpPB>4Lj4h91X9WDG6HT2`&1QZDc1qABZ-x~}O1RON=0_PMP5fJGF2Kwt2`ws&S2LA^Y_4EY-{{7+j>-
_)u*!TAA1OEsJ>k$9_{45IV`sW)89uExu5d{Jt8y4y3^#A$r6C3F8_Uick`uz#^_YL(3>F^ro0S5f|3l#_h3kCxE^ArO1{{r?F84Usk4H5(bu({3#9aKQrtlB|3=YK-
d{%gl(>FNFG>HO~c?(zrg{`c(#4hHo2@C5??_Yd~+@&)ku@%#}30}J^V5d<3w_xJ?-_y`jN008v||Nav82NDVT_6P_AFb)A6{{I62|NZ^}{O}F?^cff#6$J|e0SXKH3-
}KJ{s#v22Ko8_0rBwl2md1&`3eO92@Mwp3<mTC{tWvF1rrwk4EF#D4FmuP;ravd^#Jwj@D%y{5(^a?4g~J>@(T?I0TKBG{sZ<6{|_A${rvm|{too`016Qf@#y~+?hOC!|Mc+#83YX(_6GX~`Tz_8)8
peB^xxOl>ihoz2nG5L7!V94^%)8@`QP~i@is3c{R9vj1PTfT3jzrL^!NfB?c2rh`}q70{|EX42o3@Y^#k$v2oL=V^4`<Qx61eN-vR;|3;hJ~_3;V^?hF9+1Qi$p1^fc~0t@~9_VOU>>i*-
y@A>Hi3H<`#+vExJ00<QJ7zh#c8S)SnCk_`G1p4|20|xi{5c>=K>hcfx{q*kb3kdrR8Vddc?egyn`UDXP>iOvd;Oyhu@(lz4{0a*S{s99V_5m3y+w=JV7Ca{#2=)O82K)8*^Z@t&4EY2U`|kJ-_yGm
@`2P6@4)+H00Q~m+1{MPk>)FiM(bf6?;qnm>3I`Da2=NR1`49&Y_z(~c3<wDT^!5e$;^h<S@$%xo`{(!i|MB$J<m(ds`Vbca6#o7W67?D+Eer?>^bGy<82bqT_yYt63JdG>!^-
dtBNP?=`Stkg6$||p5exI~_53gY0yOC4{Qd+6{{Zp(4g>Sz0@%~;3=jAG7Ygdh^AZ0c{0sgA|Ni*=1@Yqi<oFE;1RwqQ`u76||Nj6IB`Oa85(Dt?&cX2o{sr3T{wO08{t6o&NI&-
u1MB<n0ORZg^8@|;4h;VI93m$lOaTJ#_U;uE@$4%k{|xQ`3lIeB`RMcf<KOMl3MwiU1^o&N6c+*e0Q3O{9Vi6c)9B_9Blz_I2?p`=@e}^?0|E^65ef7Q03hi4`3v|0`~mv@4Ezu4;s_QC{`mIsFckI
Q?EMk}_YD2}0r>I>0Qesk=<x>;9{~yk{QL+02Mq%U4Id2p2>}lM`3oD`*CG`Q2o?hm5Azfb5)StD0R0K+>HY5c1qAvB2mu5G`ye78Bnk2Q2=x*5|NANr_Y(8!2@v=2`|kJ`0N@rC6%O+X1P1y52KN5
>0Qv*_`wapX3H$y91M&$D7848!5)1PR5*8B)-uC(0;@0Q|C<_J%5dH)V2@Ur9_xbPo@dN@7A_N;0?+pm|1NR2>0S5F7{NUyD<N5vU=H3DO{|5;B1PAy10SN^X3KbO;)adil(A3=E;NI@({Q~a!-
r)uo77`x?1_=WO0R{O50{Hs&;0gi&4g(zxEA95}?cdqv2n+c82lo2&4f*);`U?2;<?-
*=4+{0|_x<wm1MmUu5DXLh?EwMv00a#782k_i2kiL%^9%O?3J?1K2Ji?C{0;r{{|XWR2><m7{reCm==kLe=LZZ93*HnS3jg~91_Jo@^b!O3`w#I88Y2Jv_W%kH`TO_u`~(X101gNY1MlqOBkl?v-
~0>v_6+_0{R{^L^z{x3@b3W&_5=P42LuNC-RJT9;pPYH{}KiK2^jnS1PJj7{rnpf1Lg<s@c#)KC;$2e3j+@Q`3C<12N((v|L@-o0^<k}9R3Le83+Un7a9c^4HXIw{Q?=z-
0K$y2?PZi1ri7l4Fc@u)9u~S0`=<t0Qmm}@CNwm^aT9@4gB^54Damp?eOpQ==1pj{`va`0{;pF{}=-
S4IKsz@(LN#=j7Vb=k(*?^4;U&>gW_42NDSc77Yjp2>1#5`vVFC2>kv11^5yv9_;uB@$d8h^$80G5Bv7z@b2I7@96N~$l~3^{txc`0sRmI^!W-
33+Dng=HU|{=GO1|C;{sj9`@$$1|<gY_aWpp_WRHdB^&Pw5YP@K>JskOB2d`))Em;_(){C{`69tI0R{{B0`md<0Pi@)^z-^e&?)-
;{q_U=2ln{=9scCr^EB=X3sTbV5F0VHG|&;%+S=APCmaI)2lET+&j!>1_yz?33kd!E)dm9v(CS;~J^2LS1s=%EIRX#*4*2N@I`rov?L8gV5VsNf?EePz`U3a(_z(OK_Xhg<>fP!1{Ppnz4fz56`U(F
74+97B3IF!+;raOZ1^Wg45E2Xy1Q84f_9Gk#%MvdG7cm<R6YLB50s#j6{{R5=_Af046a5tG4)OZ?_6rIB{RjR3^b7R+1PTlG>DKDd#^C1r(;5T^3jYM{1p5F11Oycz2nYrI`~nUC_X`2^<?kEN(Z|Q
nz6KEq@%ZuK_5lqB919;G<@Ed$5(Oh64eS#&?hym<1@rq7<ml)0;1m-
a0_YqW@Zt^s6Ated7XAGY|NavI@B0M(5ftYZDE9pn1orv^@c{eSHxTFT2|WS_^&tMZ1S#PG{|*2C`V9O1{ooM;!sPM&I1B^#1^@Q`{|)^P0`2Sj2?7KEx)l<p2{a87C-
4Lc?f3Kb5%vTP5CjSi?hp0{{rmj~0RQ#&=;qhW?E72v0|o>d?+x?(6D9)y2-*)14Hxqx?JV`-
{PGnb1OoaG=lSyP8W9}`?b`14@k0yr?f>lu75WGH0{RaI0RH+B9SG|L00{~K00Q#{2?PcN1q&hc2^s7W=Dp+P#N+z-
1JBj%|Mma~{rU$3`}+g}@#pCK8UgwJ4G9AP2><;9|LXbw_5%hI4jcE}<nJ6NAOZ#d_zV6B4fOT-@c!@s1`HGk`}YL)0{{yRA`0Tj(dzWW8vpeJ5exVS=>!N73Ih4~0t!9`02CGh6#?-
57WD@Z@BtF}{RI&s3HlJ)+VuSV`WONg5Bvu8@azu|6ZH=c84Lj1@cIA-
{`Uv_@(BC={P`_H8_E6b7zOnE?gG=*#O?GA_zCq32>=B32K^89+1}b5C=~br_y7y{0s;5~0Qm;_`UeU7%*)lW{`MqAH3tIt=H>Se5e^0g`vdIm_2vQo3JVPi2?7N92LclY_Xhz3_X!c{?d<*!{rLR~
0{r~>;M@`wFCG8>`2-
I25fuOI7VrfC4D;I6@%kJmCkhA<*5lV6|0NqC3*FYy@b3N@vD*|HN)OrZ85aZZ?Df_K{r1}!4IB60Dk}L>_wn}p$n+A`2nPWQ0r?3H1`P`oGy}dU<@){q{r&m+`u_bgCItrrCg~{`1`iY#AN&FABM}
=KG7|pi@Am*E<oE082<Pbt_5uF{{S5p79o6p90U8+*_Q~!GA}-
?6{_hj?)6MGxDhm+ZAo~^k@H`v<@%|6_2MYNW4Eh57Aq)Ee)c_MK|M>Ut3GM<48vg?P`V9;F>iHG>ASe9(1qt{G`}6$y`U=#({}%-
?8R*L*{N>il3iKH)`~m>@00{g42jvCY><I}4A0hk>`uYU=_WJ(_9{lzS0r~R;3kMSB2?g2~8~y(P?Ewb)2m=7~0P6Pe^YrKb1NH**3IzZ71{VTEBpVnEE(Hek@DCRd68iNA3JLS>2<Qjr)eP|L842R
@2m9^|^X>`j{QB$g1OoN`@BHrq{S5X8{qgti{0Iv4^Zoe)3<>x6`T+qW7zPOv{{{Q?{Rt5T=lm1~>>nKk00#jZ6Zh>83-
ksE4gUP~{|Nd4`vMCk1|<Xs_zVmM3kCcJ@%<4H{15K&0_)`l8WJ4|CjAQp69Wnd1`P}M{r>?C0SycP3;Oo^4E6>I0M+>n<KySk=noeH>H`4*4khmA5Euv&|L^)03-
SdX3imiY_xl9?1_=8T1_$;B`3dp!Dc<%3BL@KV|Ni^;=m!k`@b&)i6!-
(?5cCZT2=NR7_YwZ;4hH}3^a$}1ArcPd{`=!A>ERj+2?F~C{RaH^2Mh5G{UjmX8x{=+`uqs}`3wI2_ZAiT{RtEH>IVS+LKO5R1q%BQ{1gca1RwMN4f*H#5eEPT0RR070RZ^@4igCfD)9tF*$nvh_yP
j_5)9=20`3Fw2@U%A_w^I}76uqC4jKIW4FC`U01oW&0TB)92Kev${}BEI|NQ6(0{{pL_zVg1{`u?^4ht3#4EO*7^!oMf{RSQc{Qo2L05Jvk0sRFE>Gk;q^$Yg}1Na9E0sIaK6a4!IEg1s?2=@RE2nz
KD^926=3J&!3(ee=a?*|+=AOHyr{`m+72Lc8E1N8#=@bmiy`}_9$`1uC+1o`zB9tbBF`~3y&1`zfO2oCo3`S<_{>I4c7>*@pi=MN7J6#nWF7WNko{QLgr@$CcX=-
3Me`tAks<?spm00R8*@a^{h4F(Yp0SE;85eohL4EXyA{re6Z3hEps^Ct%#3hf>f1OfOK0{Qy~{sja52^bUwAP)lyBQ5s+3j_oX0sIF55C#bL0|5*A2n`J!2<`+AI0X;|AS4?aB_;;?^#}j;0Q3I?3i
}874FdrK`~(j80{ZXj<{KCR6$bwm2M+i3`3MIN?&1IN{QC1EA{;>&{s;N^{Rr|51?>w1!xH})HX;o95ZnF{@E!*X{1fK^3*-0(1pfmE1Pbca?E(-1^!g0=`TOkr(i92{`Q7>C9U1=(F9-
ba0R;K`_y7g}{17t;7c3;<%)0vj`Ud?D3=RDH`WEC0{`dj^BpBu$0_NGFy6X%49TpG#<KF%G{^#}U|MK_*01Nm4^!o?*{W~rHA}}aFN(t)*7y1p@+T{E60?_2)1pnmb3)<)Q@8{vq=nWD276}0o^8g
4U>mBzF9^C=@0|*KU2_yFU^a=b76Z#zs_5tMMs>ICQ3;h!Q2p;<f83zz8_~;1M+w$uF01*@bzYP1?1oiv)`wjW@{oL3L?(pjZ3d#rw`UwT~4e|&7@c91+01YYh%=-W6=<*W#*y-
Bu{ny|D+ST?12=W6Q?hyh44fg-|^9J(s<MJ-`>b)v8;Pw9S<iG0Q<@OUB1Nsu?`UTSnK?3Im-?P%?5D)<h=l1ON`2O$p=mq~b7!UFK4Fmk@5djAF2ov}Q2MGTQ0s{5{3>ftd00092_X7&{_zw&X-
4+2K@%Q=(3nuvw!om;n00Hy@`u76+4GJ9%@%<0?CL9O%0R;yB2>1&L2oMeZ01@{E!`<KB3k4QC8wLy#2=)jH0TcZH3H}2K1@!+6`V0#F2L22K;OF}K{pA_>3;Fu|6&4Qx8VL3N|L6hXDFO)*{qyqj6
$1|w{rmv+9PtzS1O@@}@eKqK==Kl%;{*o$8u#@N`tS(@0s9O6{0#E{1n~|J0r~$4{`30^2oMMx3I`Y=A^imb=N$6*`snNb{|N*M0{rv<1Mmw65&HoJ90U9J`~v?13k3fU?ez!%3;Xs0)7aSp75oq>6
bT3y2l4p(|NRR3?*9Q20tf^D2KoH?`1<zw3-JdC5&HhS+Wi3v`3w6A9PkYA;Q$K>67~588~*_iB`X&P=nnt;5BCA{`1bniAM4mE>enhU{uKKA582)j9{B_e0UPr3?D7X15e*Im3=a7W3-k023hczN-
x0mBKpgP~@#D{d-$C5w1Pb#2`1=9;`nt;RHx2`9^85+={s;Z`0SfjL4H5YL`U?34sq6t5S1KOF_WSDv{rmY1{{#*M0rLv$_w?`l0`>>~0Q~g&4j<-B^44ki>G2T^2o?_p1P~hX>+tF2AL-
`i;rZIU=@A9~2Ke;%_73sx`}6?v`VtxH)A9QW2mSK?{|*BT`Ske(^#TC|008w01MvR&^bPp>1_2NM01NpF^#d9P@9)G6>HQh*{_6<-
^aS|%2KfZ}`u`pU9Rc4H9tjHw`uGd}{r&>_@B0Gw`w00801fyH+`$zu1PA>P7X1ef3j_fO{RasR0S6BK^#}j}_y7s><pBBI^!M4!#0>-
Y2oU`D1Lz480s|Em{sRpG{_+kJ4;Tmg4Ezr5{Q?*B8vE_=?E3ri&hr2O>Hqor{`UR`@AL%*`tl6>4G8uH5)b$g^a}L!4)hE12@4q%1@%J$>=NV)1oAEb5eNP$_4oGm1NsR8`1u(F68r@m5;6t*2>Ap
E2nhfH`1Jn+_z4UL_woh#?d=mQHv$y{6$bkj7X=XY?*RJn@9O;t0t*WZ{|g8M{@L{o5d;0m7YGy#{QLX-7Z3vO{{Ia6_V@b&4+-=h0S*5F0TBN45C7-
z>JJzt%kt6d6A0@6`Rft?^$_g+{r&L`3kMGK=K1Ub{{I008TbbL3=s(P2oC%t6aXCr+7TrD?bs0x3)A=x{{;Q{1P1{J{{sE-
2Nw6~9~cA)_zDRL0|*TL`|Sk%_y`IM%g^!4*b4kK_5||l1`F}|{s!{_0sH^?2m%)L_4y43{0Z{>+x!Zw!L#n*;RD;;3;qND1_2u@AMyC}_8J%n86Xe=^8OJc2k8X^{|D{$@dya}<o5p`>jd@Y?F9k?
2>%Q9?Dhx_2n7ld_VV`p?c)mx?F9D>0}c@Y2@DA%1o;U8-3a{@_82z;7|`|h`3?2`2?_T4^b-pV|M&s~0tF5F_X_>@2lxv1>GS;w2m}lc%i-
em=FJKb<_Qr40uB2K3JCxE2n_xG2Kx#L`uzb7`~(L9<?smd*8Tq1_Xqd>4*BQr@%j%65B>=K0tW91B^CS_`wR~bKK~ehe6S<J^Krv}8rnu(=Mp0aw-
89%BXkj20tN>Q1qk~J8w~&d0s{d0`0C^u82keJ0SXZb8xs2f4ipm<4g>xD_w?ch4HF3h{{{&L85jNm5Df|o5)lav3Hj;?5Df<Y_3q~4>-
!e$&hPB=00<8f7Y6nS|N8s>|M>mx^AQvB4iW(b3IPQN2lwgx3I_=O1_TNY{{8&({Q?XM1p5X400H|5`}_h82@DSn1p@a43<U!R1O)~P3<>%E4+#YW{|E~X5)2Fq1q1^H`2hq66buXq1O5R4`2ha;{0
02|`1}O|1O^NZ4+{eq2MPxV{R0RL3j+K54HE_Z2@Vw{8SC=?0tNp1{t5j90{;350`&m={{smH5(WDf1`-GW^#TS14g>`U1`P-a{PXtv_!12L1qlZN`1bz?|M&U+0{aLK|MvqB3jqBB4-
o|e0tEs9DB}D7?cneL`}+nNIQQxC^ArOM00;Z`<mn6y000371Of*M1PlEH3j+oN0ssI4?$ZAI3k?SZ0R0ID@b&Tw0RjL61^)v5^#}Fl02B=a3<LxQ{p<k$3i|v50{{R71^D>{3<&}N1_cQT1NH$62n
7HK0{;I9{{|2I{Qm_51pW>Z`uhq5`1%0-2l)8k-
t+D576btV{_XAP;O6xV1oY|*1_}fZ4h{DB{{jO6{QL$B3I_%T2m<{B0|y59_zC{}4hIbV2?zuS0r2Ds8xRTq{{a2__5b=04FLZG009B*^y%{k1`7rM{|5*T3JeYa?(Ome2NMMR0|od03Iz!N0tE*a3
jFf{3kCrL|Ns9B76bPC1rGxH2?z=g3;XyB7W@MN0RIaU`vnOT0|xs31O^Bk7!CIG2Nezp1O)yQ6#@SU5(xwL{sIO93<2`<3JVJh00j#d3H<p11`z=T`u6|?1_%5F1_1*B`uP9?{QmPD{saH}1qA;B4
Fv!72mAs94E_2J^Yjq_5D5JD`vU|A5DxS70sI35`~Cd?@%so63;_WE1q$)=^$zq877q*u2KxgH4Gi@K|N00B{{jaE4HN<e{`~>~1pfsA3;P851^)yE4+8-
F_yGF$0t^8P1_uWF{_pev2M7NR`}Y3{4FduE2>k{70{H*~1N{aF{{RF1`2hL(_Wktm@&g3*^Y;4s1^e&!`vV391Ofx+2@??O67~534HORZ1sU=O7XA4L0|yNd3>5VF00IC3{q_3%1m*q$2Lk^I2nX{
83<L7?00H;`2@MAl4G-`R{R038|M&$65d9AL`UU|10RsjL`U4m52m|{0`~D0R5(4}D`3nXB2Lcif4-p6R2Lb#2>;VJ@8Z`di=JN>{3-
Q(G0vGY$3H0{_1qcQG_x}$A`}PO+2LlBM3ls?i|NZ>=`~ngS5&8!5|NQ|A1N{sB^7H}j3j_iV`~3R(1{&fH1@{2|`TPG12N41u`u_y|{r3Y77ZUsg1pfsE3I7HN1quoK2Lk^A|Mw6I`SuD0@dE(|{Q
Cm|_x%m-?gak@2mc200s8*;3i#>!3kVMp0R-S082#?<5dZ@T3kv221P1s13H$>F4*B~E0s{jB0SN;C2?zW02ml5C1px{W2m$#01OfI31p)&RD-
!kX5C;eU4h9DR0~O}~4*>rE{_yDZ`v3*)68;7M1pD#$0tf#27Wn-
6{Q3h377X(2`}hL`2LSo|`w<2L1qb~C{Q3eB75@VU1pNj7|NI072?Y!d_6Yt61p^Tm4G;1E@%{k+0sIO71pWO4_zU>|2?qfS6$ShF1px~J2><#81O5R3`Uv~~1pf#91@`s;2>bp50|^ED`|aib<>>b
S`tb7r?)eB14h#PR0R8Ua?(YBb<>v7Q0{s34_VfuB4FUiF1OfT=>-7Zl@$CE!0s##lEer9*%kc661qTNL00RN>0RsU3|NZ_B4fy)`7X<qS`vL_1^Y-
}v@cae>`S<nt0R;&P1q=@r_wM!b0tE^S2?_}f1posC1pfLA4h;kS{Qdy>0{#dG`2G9{90mjg01yfZ4Gazx4*vW00|NsH4haVY{QnCD8}|s<2nPNA2LAd0@BI+}1MBYs0sQ>@{sRjQ8V>yd2?hS?)BF
YV>-
qx*0RRO72KyBK{QLn30SE&1?E@DP1pxi``vCv@{qX}03j_l94GIeg4+ISH_4@q?1^NB?1_uKL1pEc{2@MMU1_u)m0{#dK`s(oV^)T_@@)7>^@&@YSslnzEAlwE4{Qd?J8w>pJ?EU%z{r&<33;hN3{Q
m(02?_-
2_U!iv5C#7I0s{c^{Nx7R|N8<0`ThV14EW9d1QP@d{{saA1R3u2>GAsu009C8`t<z;0R9670R;s60TLSh0{;I20|5p51J~da`TPX_1_Jx^0P*zZ=KTZx_5S$<4+{YY_Y4^)`U3_J76;?^2@@G11o-
~^^$i3K4h#hX|NH&*_Y?&c1_1;I0sH+71N-m+2Lt^E`UL~?^b!>e3IF>93JCxE0r3n0`UM691PA^I>;nJ!4Fd!N77q&#1`Yz;=KTN%4h|0v_W}<H5d;PS`T+a?^zs503Ih891`Pu3>-
Pu#^zr})009gB4fzBa0{R6B0|^B95B?1G_3;b`^78lQ@&gDK77YRU1_}T5`3D0H@$dWw0rLF*{PP464GRbW{Rjg82>cHO0RaXB`uqR<1N!{;`Tzm|{{a011Nr*+{{aC10{8g-1pom0{rUO-
`TY6$`T_m~1N{2_`1}L{00IE`{s8~_{{8y{_yPI%`1||%`vCm;{Q3U{1N!;<{r>v<0RQ^>0R;H|{Q3O+{R9I7{R930`~ms={R95|`~m;|1pEO30RRB_`S|?*|M>a=_y7g|{QCg-
`uz9+`u+X?`T6+(0Q~*|`ThL-`~Lv`0Qdd-`1t|-
{{a2^0{Hy=00IB`0Qma*`~U>~`2YR?0{i&*0Qm+1_y_^~2>tm0{Q>;^{00B}0s{f}0{;R5{Q&#~`U3<3`1b<*{QLX;0{i^?{rdX<_yYR<`1$$$0RQ{|1Ni>^`~v;}{r&s`0ss60{sR920s{H`0{8g-
0{Z^@1pfp50sQ&;`T_j`0R#O5`~d?6|NjI200jI5{RIU91qA>71pfE=008|0{`&*__xk(${sI5^0{;B|`vU&``u_d@{Q(30{QCa=0Qmj(0sH*}{r&;|1pxc@`u+g`00sa60|EW~`ULm;`1=9+|NZy=
0{Z#*_yYR(0Qmj-1Ni><0{;5|`S|zz0sa2}0sH#__x<|%{r?2~`u_U+_Xzs_{sI2^{Q>#<00a5=_W}R>`vLv>00ag9`T+I-
_x$+${`&j@{P_d=0s8s)`~Uv>`}+F#`1=6({rva&`uz9&2>$~A3Hkv20Q>v{{`>p``uX|(0QUv|0sjE{{`mO)0sHy`|Nj31_xJz*1^4~^`~dv`{`&g?`u_X>0R;jD{{Q>|0{{L40|Nd1`Th6({`&X-
|NZ;@{`>p?{QCg|`1}F@|N8^{{r>s*`~(8}{s08~009L1{QLd<0s8>@{{8?00Q>{~`u+a>`}_d^00RO10s{j9{{;N|{Q>>^1N{C30|5a5`~Uy}0|5j60sj92{{s8{00aI0`u_X-
0{Z;|0Q&?10|fs90{j911pfj1{{H;@{r>y?{R991{Qmy>{{#d6_5b|+`u+C%{r&s|0Q&<1{sQ~`{Q&y`0|Wd4{QCg?|NZ|1{`&y~{{9930R{X4{Qv_1{{Z{@009301O@&2{Q&?1{sj8~1pEX00{{a2
{{sF30s;jA{QLd?{{s8}1OWj6{r>y{{Qdm>`u_U)|NQ+0{`~+1_5uC({Q3R<|Nj5}|N8+1{`~&`{rms|0R#a9`~m>{0RR91|NQ#|1pfmB{Q~^|{RRC60|Ws6|Nr^}0t5d8`vL+3{saU2|NH|51Oo&6
{`&v}{{Q>_1Oog5`UCs|0Q~|1`vd<10{;610{aF2{00B}`~w67{{02}`~3t2{Qdp^{Qv;``~Cz2{rv*}{Q?63|NR5{{Q>~}`u+X<0{;5^`}_g_1N{L1{{sR1{saI6{rm+200RH~`~3n0{s98~{saC3
0sj2^|Ni>_`T_p{0s#B}1OWX50R#a80Q>^}{sR621poj40sZ^@0tEX4{r~{`008?01poa4`~v|50r~^`0{;H}`v3&|0Q>>`0s;X40|Ns5`~&{{0sZ^|0RsC1{Qm$1`UL+00s;a30sQ^_`~Cg}{`>j^
0|Nd3{s8|0`v3v_{saI10|Wc}`~3g^0s#U0`T+n00{Z;@`vC*{`}_X-
{r~&_`~U;}{s005{Qd&}{r>*|{Q&y{00a6300RL7|NZ>{0s;g81pNE_{sQ{|0sR5|`u_m}1pE5^{RH~}1^)y5{sjI50{#2}|NaF3{r>s^1O)p7{Q>^_1pfd00{{X4{r&_F4hjPQ6b%s#1OoyI5)%FS
BNh)53K0ng|MLM21_1Q-2mJl*-Tey)4iX0j0tpfe0`UD35d-=81qb)w?E?+^8U*?M`}zg}^CJTZ7X$<U2?z%Q?g$k4^6U8h00jgS4EpK_3keDY4g~`O`UVLK3;_rXEfoa%{{jO0=j-?VA{Pw>1^xZ-
{16lp2?_`S4Eh5F0t*TV3J3@V|L*}68x#r$H4^si`u+Co<mT`JF((iV2?F-
&`ve683<&iC`xOZT0{HFp76}mO>Ie(;5GofO2nGZF1NHw34+#nc2><!_=l=i)2KoX469o<v{{#{O`~&~|2L=BR{{0L95fKOq1{4+q`~Lb4{0$BV1qBlS|MdnN3<v`R3LFgo{`>j{0Sy)t0|W&C@azf
?3;*))^zi!~!X8fa+VTYX^y=#!_zeEZ?E3ok2mt~D2NC=N5(W7Q4-
^mr{s0gY3IzrR0|E30AOHIe2@MGd0|E8v2K*fg2?z)V{s90A5d8_}5dH@S2mk~M`v(&fFccLK0R9XP1_c8P1q}@Y1OEUB{rCP769NYN1O@%{2?*%`1Ni{_1Oov2^7|t&6#W1H_W2794+RbJ>+Aaa`u
qX@4i^sX2oM+=9TW=k0rmF)`vv~|4+;tV_Xp_p4FLoO{{;LE75WDL00ssR2n7QI`ve{V5EBaz1^WIJ2J9mT00;#I2mR;i|Nj^A0S*uf4*?AZ0|*NA_VoY(1^NFD_Xqjz{}2fa0|*EG00IgI4G07O|N
8Ls|Mv_h8UgwA{t5vA{O<e%5CQ-
G{R{~D_wWThEB^xk3JDDT`{)M(77HC3{sRd5@bU#48~yn62oVMZ0RR033knAY1qTTH{rd(D5DEhX{Qdm;_xt?${r>&>`U3g+`u_d|`}6_(`~Uj|0tEg80|5dB0|op3{P_U;0Qvp<`vL_200I8|`~w9
70Q>#}1Oov80{sC1{`&j)^!x+_0s8&>^!oVt`~m#|`}p+r0Rj601pEL0|Nr{`{rmg`0|5I40s{X11N#H~0Q~&?{r&#`1pNF1`vCd=1pfm8`~Lp~`~w980{jF0|NH;?|NjI8`vd#`0|5X51OWZ}|NH&
~{r&s_0s903`vm;`0R{g8{QUw0`1Jw&`~Uj>`}_R?{qzI>{{H_21pWm5`~m&|0t5g61ONL300Ra50|Np70t5p9{saF4{RIC70Q>|4{{aF0{saU9008^{0|NU5{{8^`0{sB|`vCv~{RI94{{Z^?{sIC
7`vL$2`~Ly^`vC#|{s8|1`vU#^0|fg3{rm<0{Qw2~{saX5{sa8{0s#F3{{sK}{{H*|0sH#_|NH&@0sH?1{`&*_{rmg?1N#I20R#N~`T+j_1N!^`|NjC50s{X3`vL(1{rmg*0RaK~0R061{{H&?`~d{
~`T+a`0ssF2`vC(00tEg4{P_a^|N8p;0sRC50R#gC0sj8`_WAnw`TYI${P_3v0{Z*+{Qms=`Stkz{Q?66`UC&}1^)m1`~m_30Q~&={sRI00t5v7`}_g@{{sB~{Qv(21p)yB0|fp2`uqa{{R0I3{r~_
2{Qm*_0{s2^0R;Z~0s{T~`u+m}{r~;?{Qv^~{sIF10R8~{`vm*}`~3a=0{;H{{{H{``T+g@1pxp7`vU&|{{#U000jO60sQ^^`~m^{`~ds^1pWW}0RjUB1N{F3`vL*{{`~p_0{#I5{r>&`00aU41pfU
1{RIRB0sR2`0Rsd40s#RB3j*Qp_yz?7{rUzD7y#z^`vM3J2n+o50|x^C`vw9E_5J+*3i;pX-thzv3j_D@{|5m2`Tzq4|NHq49QWem-
2V|00Q~;u?DGEi`2+m_1qSco^8y4G4G01Y0tgE8_y_|C3J3oI{rva+3kBo*^ZNq{=H&4B{}BxR_~YsA*3#+y4ig3O)!^Ig2mSf~|NICD1_}NG2MGuW|N8Ii{{a61=jGt*{09>V3;*f&<>cw=4-
XFf^5^I7_x9lI1|b3(4h#h71MTzyBpB@-?c((E4igdu{{{&K4+#DO1O)~G0SO7@>j4G_{r&&l(*g+-3h(p;0rU|1@AnZM_3rfr1P22V2JGt#90vjY2m}TY`|a)h1q1>A7!UyV@9Pd16aWhk4-
EeH?C}Z$4h8}P4hQ(#y3Z*%2kZa%{~Q$Afq~x<>iY#7{P^zz{RIdH3IzfM2LJW*`Uv|67X1ba0RI9b_sYZk4GISL{{agU?cV7K4Fm)L{Qmg<4-EO+>H-A*{rvCq4h0g&^!xw|1OxW?-
{1NT2mt#30t^iP?)4822>t^D2?Yfk^Srj!2nY-Z2m=TI<G{)34GabY_x}F`1rqxM?F<A5=kW0Y6Au2%?+p0_{_N}c2n!1a0qOSm_U-un1OE>E?CazD1Oox-
0}KKA0rL6&`vdp=1_=KP{__S50Q(6Pz}5B*1OfH;000pa>E!_u3;*r#{sH;<>jnZ30R`sg00#x_`u__W1^43e2o41S@$(D^1P=WL3<nMy?%L|~{tpNX1qJ>O1LENL1_%ZR1^@>V1lQ`{2M-
4W3=0(o`3U&>5DO6j2o4VT>kR+?_x}V22L}E94+jAF0s;I10ss6H2n724`vU+3{QdR(`3w6J2@eAQ`TP0_0}TNK3IzE11NiXk`|bA!3j_xY_~`NO?fw276bS|T0rvOt{`B(*4hjeX_~_y2_W%JK7Ze
8r4ICv07Z(W${`U3!|Ns324h8uB`uqa{4+94S1q%K00R;m91^odE{Qw391_uTF^YZoi_V)4s0tyZV?d$RL_xb(|6A}~;0Q>v^1^)>L|NaF7_w@Gs0R#UE2?GTE;OzbT0{HRl`vm#;?fdxj^X&5e2n-
Ae^zro;03q)c`}_L}{r33_5C-
W6{|gQX2LlZQ0QBzv0tpEQ`}Oqg@bd@~2L%BH^Yj1+{}S;3{Qms<1N;L83i$E_1qc8I0{r$13={wU`u+s~0}Tut1OosA1P1;72L}fk68in<^Zo?=5(^9g^7i=$2MGTF0|EZq-
46})_VD%=4Fd!11M<}N4GkI!0Q&+B1`h@K@dEw$`u_b30SEa8`2PU`0tNvX4g(ta0|5jI2?+)R3K{$i0{j321qb~E3;6^7`v(RB_5lI}75W$f`T7I-
0{8R;7!vmT0RjC03<LuF1OWvD{Qv>}0RR0L`uz#~2nYlL1O^29?+_0H0t5sI3=<g%00;d2^!@hh{|Fc+Boq`72KV*s_4)((67=){`w0dN0RsE?_~{7^2oeql1^oH>5A*#50ty5K0|5vH3;O#50s{g5
2?-4#3>p0a0sa982m%ii7ZUsk{{;I3>;4P=2o(hZ_Vx1p{{ILD3=#AG{`~$02mb&64+Qr80{;aD1N#F1`3nL71_lKH1^)IF1NaR22Lc8K3<CcH@edOP0|Wa9|NjFH2JG|#3knSh3<U-
F_VES#2@3i21_k^80sH>{0|f~J{{Qv=@&^0_0|fv4{Qdj{_5J-36b}CQ0R96B`~La*-0S%K`}zL*4gvuf6BGva3=a_;4*?4O2KxjG`}g<v2@C-
fBNhks00Ryh1_Kff3I7HJ3<wqy0Q&0K%H8%1_5lG178wBq69@tS0R{~I_yq#`5eNSV`T_n52LBQc2nzuR`2hd`1qT2F3l<Lz2Lbj1`}_q985tN5`~Cj-
0rmw93km@D0R9FD{sRN}_WS$(?(+Wh^!M}T@%{n}0Q>Lj?dI_I0|o>M0t5#F1?}(h<`)wR3J(JP6Akwj{?pv_{rdX*0Sf~I7Z?f$1PBHX1_T5E`~Lg(`2GC`1^@&G{Qmg}0s{gD{|5&K3HtN*0tN&A
{Qw3A1N{N}{{;aL`~3my{Qv&>{Qmaz_VxDc_WT0!`1t_*0S5>R4hH}H{`~O*^zj7T?g$m_2n+ZDD;5MTX9@TI0R;#L`27C)?D6~n_XGm|1q1u`0|@>1{{aF00SOWj77qso0tg5U3=sY2_Xi3B1qufL
1L^Pn79kr91^xjB1qTiX?D`4<2L=7~_yGwD3;_WI`vC_D`UD69`UnLI0|x-
`01pue3k(ee1ONmB1P=!C><<G33J4Al1^4Oh@(K<Y5ds7Q0ssE?^#B0}_Wbkx1ON5?4iyp>0sZ_4{P_VA2?q`Y_yq^_{{8m{5)%vo{Q&_71o{U41qA^I2Lb~85D*6n1q1#E2niPl{|f*C3j+ZN4*LJ
{_5=O*<K+1R0sIUB4+ZrJ2mAd41_l51@&ot~4GRAF{{#sH{s#*G`ve2~{{#B?`wIvW7ZD5o00IIG`war|?*#(>{`&Iw{`~?55)}sj0RRR800a2;@cjJt0s;E~1pxmN5)cLd{r?9B2l)U300jU31ONg
63J@Ok0SW*91P1-
~`U42|76}Cg_x$?t_5Ahz`vv~}`tRM|yv^(T3IhN7|NjaG1pE8?1N!y){rl_LzuNZq0}BEK00sFA@&ykI3<nMd0}c`s_x=q53G)O60Qvm`5EKUU@&Wz%0uT)b4*vfP{sQ>{_WAei?)3Tk`Tzp-
@Av%a>-75l^Z5Pq{tFBW2onYV_xcF~0|N2<`3&~=0R9000{H6g?)Uuu{r>~}_V@1d`ThX*`11h!3K0?z4IKvw4j1(H4FeJI1s@j$^7j4<{{RI3{`dR!{Q(F8|M~#+-Ph{=2MY-P_5}O|69onP`}+a{
3jYKA0{{T~{rd<40R#p8{{aLB_y7d{1_1Z?5c&BG{|5Z~0umAe4-WzO_y7F?1_J~R{PpYp`uq9;*4yhO8Qu*5{0#!@-
R#=${pQ`*+VKhm1`P%S7!L;m`~v*|5e^d)6$=Xr1O5a62L}D)7y!=p{s;X30{`~$)&2GT{00CD_WAw-1`Qtm1_J{51`-
Pd{tXBE1PKTL{P+e26&V8h00RF31O)&A1O@>E`2_v?0{#E@2H@fX2?PHG2m}ZY{Mq0B0s{gE2@3`L^5_2v4FvV`5grW%2M!(j`vnaP1rH7O@%{|?`uzd|{{Q{y^#}s?`u_<8_WAe(1PTKD`2+y=2?z
cG{{i{-
{RRRA2>t;79r*YK0{ip>1^xBw{`w2|`vd^~75?)5_5v3R0|)~P1q1p8^9&CI_4xG${r&+3{`>;>{Qvp`1^@En;nef>1q1{K00jvG92MmC4F3QC2?_xM{_pGo1_Js31qcZM3<C%1@%;t?1^)>L{N(WY
0R0602Mr7e`v?R5`~L$30|Nf}`1t<-0RRF500IO95C0bZ{rd+1{QUj=2Knv$1oZ&}{RajR1rG@V1_c8J2MGrP_4o@11_}BB`UM0M3Jnhf1p)>41q%-
W@B#(~3;+E3{|5p3`R@D?4+R4L3JMDx4G|X$2L}oJ1_uQM2LJ&J00;;I0tW;M3=j+m3jGHG7zYLZ0RaR5{r&<72L}xQ{RavH1^xj20RsXF1PKNB_4oe*2>k*G4EhlK1pojH5&!!C`Stey`u+y=1^WU
8^#l6@00R8>2n+`O`1T735BB;31`ZY-5F#oAAqo5J1Ofp92>%NL{r(XJ4-
p9!2LSX1`~3m;00;T*0r?970RaB=1pWE_3>6Fk1rQ7L1ONR5_z4RB3=ISR{O|Mj_Ur)*1q1*7`1|?v@c8cm@%8@*@%8Zp^Ys7+`~Lg)_yh$l5bO023iA6I1rGxZI5SBq5FQx_2mu8E`~vq15(WwX1p
5C01^g2P1p@*K0|Nm00|NC101O2P2LA*G-
~R{)1MvX|1pxf|1qBra`~C<E00I8~0t*Tg2mt~E1_c8B`~eXF_yqm<|NQ#}`}_k50RaI42LuKJ0SyZi2oVqt0s;*e{rL_P3;G8L`~m*~`Q+{J0r&a^>htmR{RayB>g4kH0Q&*~{RaaE{rK_o0R;vO0
t^BY4G8!71_A&6_5Th1`T7e30Q>j?{QLy{0s{yK|NjR2`SlY92?7271N{Q%`1BP53JLlD`~Cm(_3H-
|AOG_5{`mm?`U3|C5D5VH3jzT9@%a$^2n+`Q0Qvjz{__V21o`>?00syJ`2q*`0uBcT1Oo>S`t=401p4{`00Rd55&;wh{rL_C`1$$#4dek20rmy@0RsUC`~nOD{sjL50s{mB0QCO@{{I35`U3p@^Z5G
t`1$ww0Qvm(1^WE`1p@l@{QLa#`~Cg)_4fDn{r~*-`SbVu_WAw$`2hCy|M~y{`u+U-0Q>&=`~Lj;`~CX-
`UCm^1_J{C0sR34`uzk33IP570Qvm_{{aI000R90{{;R5{{R5|1Oxy30{#I00si~__x}3+`ThI@|Nr~?`2P9$_y73?`}_a@0sZ{@0Q&&_{Q3U>`1$+){r>v@2?zZD{{932^a2A100aH{0RH;?`Tha{
0RjR3{`~>{0QL6?0tEp71Nrp?`tk(+`}+X>0sH{~{{j00{RIB{{r~>_0|NvE_yPm``uz3){rCF=1P1;70ss8{{r3F>{R8^?1pWX70Q>s<0RH;_|NR8~0{i>^{rLO?1N#2=`2hR(|Ns62{`>s?|Ni;=
0sjI30RRC6{QLs_0R;L10tNm0`~Cm{{`&p?00aO4{sH>^1N;F00r~*|1N{H|1N!;``TPR<`u+d<{{R2}`vCv}`}zR>0{Hy;0RZ^@{s95~0RH#(0Q>;>{Q&{<0Rs900RRI30Q~v){`v#?`}zX_0si~@
{{a92`~Lz0{{j5@`Tzg^`~>^|`uq3-0{#2^0sQ^>1p@;E`u+X-3;O!{_yq#`{{8*?`2qj?`~d(02>ky4`}qI?^8f+-
0Q>v?0R#I1`vCy_008>={R062{r&_20{H#|`uqU@0QmR*`TPX^0RI62`~Uj;`3C&{0R;W}|MmL*{{I5@`UC{{_V)V)0s{a51O)m4`2+a^`UCv|`~w660RsX20s8&=0si~>`2GO{{QCL=`vm;{|N8m*
00RO6{r>#_`Tza>0t5Q}`~CX;{{s8^1OWm70{Z*|`~Up{0RaE|1N`~}|Ni{{`~3L)|NZ>^`2YO@`uqa_{Q&^@0R#a40sH~}{{I9200sO3`~d&`{QCd``27C<`~Uj`0|fm1`TGL}{sQ>=0RQ^?0{#8`
0R0300|fs0`uqa?{QUs^0|Na3`v3v}0tEj9|Ns611Oxl|0{Z?00ss5^{Qm*{_y7U<{`>#=`u+a@0{#I3{r~~}{QUj}|N8p>`uzd`{{a2{0Q~{@1N{B`0{{T~`~Cd>`}+6+`~Lj<{rvy_1N!><0s;U1
00IE{|NH+10098}|NH^`0RH*>0{{B_{Q>&?{{jR8{{#L0{r&^||NQ{{00094008~@1^NB>{sH;>`TYR<`S=0-
{{j610Qv#{`TG3+0{i{~{r>*`0sj920Q>v=|N8&_`2zp_`}zU?`~vy`0r~>}`2Pa<0{a34{r~_40{;a51N{U80R;d60|fm9`~3m}{rvj?1N`~>`~3m@`2zg<0sQ~}_y7O|{rUp<{Qdj*`TGO-
{r~>}1N;5|{rUm_0R8#;`}hI+_yGC){{j60`uha`{QLj=`ThX`{QCj|_yYg{0Rs8>{rLO<{{aC40|EU0`~&;^`1t?*`1u9?0RjK~`~m#=0s{Q~0|EX0{`vm@0Qvs_{QUp|0|Ea1{rLd+|N8m+1^oj3
_yqp=0Qvd@{r&j+0s;d3{r&*{`1<|+0s;K`0Q>#}`vCs_`~Lw10Q>s@`uhL^|N8+01N{K}_y7R?{rdX;0Q~{}{r&g@0sa5~_yPd@|Na91`uh6$00I5^`~v{_{{Q>>0s#E@_yPL_{Q&#^{QCm{`2Ya{
0Q>&}{{sK``T+d`{QUs@{Q(300si{|0sj2`0Q?000s;R2{R8^?`TGF@`TGI<1OEX30{;B_{`~y?`2YC(`u+a<0Qmm_`}qR^0{r~@`~3U=`T6|(0|fc{`u_I-`}q3={rvj;{rdX=`~m+00R#W}{`vU-
`~Ls{{{#C0{Q?C92>}2A0s8~{1o;2`00H^?{`>*`0{#E~|NH;~0RR2_0s;I30|Wv41OWU5{rUU+0s8{^{`&d+`vLy{0sI2`1OEQ{|NQ*`0s{a8{{sR3`~Cj@{{#E`0t5d60RI2@`T_s{`T+R>0s;X2
{rdy{0rvy_`vC#`0Q&&^0sH*_`2YF)`2PO*0RIB}1Oxj31N;F50RaO21O5X8{{H>^{Q>>~{Qdg;_x$?(0Q>y@{QUp;|NH^|0r~*^{QLa@0|5a1`U3+31NsB~1pE8`|Nr~@0R8y*1N{L5`~3j}{Q3a@
|NZ?0`uqL^{{sC1008~}{{#C00{i|0|NZ{^1ONU10sQ&`0sjH}`}_d_{{s911N;F3|Nr{^`v3y`{rvp^0Q><1`}_I>|Ni>``~>_00s8s?1N{E}0Rs91{Q~{@|NZ*=1NZ_2`~d^{`u_U-
{Qd(1`~m>^000930RaR3`ThL@2LAm0`Thd@`uq6)0{sK}{Qm*~`}_R*0R;Z{{Q3O?`2GC>1_=NE`T79<`~m#``vC&^0R;N@0Q>^_008>^`2_m-
`2qv``~m&|{`>s_`~m*^{{jF100RC10005~`vL&~`v3a@0RsU5`vdv?0|EU4`1=I@{rmp^{{a2|`u_g<_xb?+|Nr>_0{#L4{QLd^{Qm*}00jE~`~w631pfa51OEU00Rsd21Nr_0`}_d@`2hX^{R065
1N#I00sa8`1N;5@0{#K{`UC<2{QLj^1O)#40RR8|`T+s}`~&^{{{RC2`~3X?@$>xz2MO>5^X~xv`1kw<^zzRR^!xY#`1}Y46cZ2w1^)p6_VEMq0tp%n`sU;K_x=F`5El;r`1|(#^Ys4m_7D~O^W5$H
1^)!@+urRN83Y*<2>${P00|Ta`vnOL{0RvH<^l;8`uZ0Q1_lHO<{1_K_wf1xB@h1t1q=lN`vU_N3<L@c6$c6V{|fvO0|*KR4E6i=0R#vI1PA~O8tVlF^6~ixH532(1_uEJ{sRXL69D!83JC-
E{|fyB4iW|T_V(`q2mS;567>uS{2KZ12MPQG0RRIH3=SF!0{;XD@A2{d3MLWn?d<yj9Sj2w|Nra<`2+_41p)*L`wR^I_xS+-
{09jN{tOHL1N{gG1pWm5`2rIN0rUR?5d{Vl4h9Ma8VUvf3I72F5c(7U`t14#^77OeF2~aSAR-6f`TV}q;uhB37!UOQ7!C{w-
{=Jo4E_Tb777Rn`tSt*`2PqD{r&Oi?gRPW?(Y8l`tSJ!`O*^4`Skqu0s;&I_1zW-0PzC`00#*U5Z~|z5fK3g{`&qE{`Bbr`T_g?`UV6E4G8u6{O$e!`vLdooVxbb^X>Nm0{ij-
1Jw2d>+b#q5DN<g2KxmH@b3yA2?YWO_RH?==?4cA69oYL1q1{5{Q&<0{Qdd;1PuH83Ih8I`~n3B0samJ0ssXD00jdL5danc00jU3{QU9^7y$nE2mk-
`0sZsq@a_u)`}F|z1pD{y`{>vL5()<X3jzN401Eo_0s;j2^ZEM<6buIm2K@f=^8oMf7!LXe?dI|S{saF6_}~Wn^8ft;`TzO_1MB(k>f{0i{`K|;7!e}~`}6+x^7irv3K0((0`LM2{sjdI4Gswh0Q>(
1_W%O~2?zWK_VfV-{rmd(`vemE_yY<4{rd6o_y!K@_x=6?0|yTe{s|Kj1`G-X1qcBO3;_uO1PcBL0R#yU1qTrh02B=Y1_1^90tX8O{|5pB2nZ4h1>EHT_uuUN1_=xS2LcKV4-
WtR{{sUE2=V~_00RR71ONX32LcKL{Q?9691sNm{`~y}3l0zs4+H%A`TO_;0{;g8{r~&~{0avC0|yEL{s#T~{RadF1p@yC7Yzsd?&b9c1^)yE4+;P5>Ff6Y`uG6?2@nMb|Md9!=>QT63>W<Z0t*xi0s
RF4{tE;F1ql-
j1qTZX2L}WD_x=9}2L1g31qllK0s;E+_zndC2@wJV5)uji2?Y!W0R;a2{sR374FdZ7`uY9^5e5JS0R{^L{Qmp*0tW{H2Lbi@{0IgQ6%hsr2n_}L^z9f7`Sj}r>;LQm^#2hB{ORKQ_7fQd0to*93;pK
m`T+(21Ox#D0tW;I2?GBI{QdOn2@&}L_yY_6_yYU&0t@{N^#1_({Qv;-`tb`3`TYk60{Q>=1O^QK2MGfL_x%6%{SFWP2MPTE{{8?22?_%R1qKWQ|Ni{@|LgAp3;q23{{H>}2l?j-
2m15#2Lk^J1oh<V@(cY0`SkYq3H<Tw<L&hQ4i5(a@cIk{{Q?383JM7S_yZCN0S5#90R000{`&<7`~eCF|NZ~`01*lc{{sdG{QCL;6BY{p0|){A0R8;_3<nDR{rv_30sR2=^W*aa{Qms&1p);B`2GhC
`vV060sZ{^_5=<F2nYiH`uY6@0RaU9{|E#B0R8>^{SW*4{0IE?{Q&#{5DNMA{s8;<0R{y62MZPw0RQ>}0Rs&L3kd`W3JC}P{{;aB`3e^X0tW{H{{jO50tW^G0|f;G0Q>;{`}+X<0Ri~^{s95~0`~s}
_W%9(0RjE|{QLX=0sZ;{0s;E^`ThL-
0RH*?`vCv@{QU$01p@;A|Na2`{`&y|{`~*^1Nr^?{{Z>_|Ns2_`u_p_`~dy;00aU7{sR60|NI2}{`>?30Q>*|0sH{~0|5j6`~Lm@{QUm@{{a5`|NZ;<{Qd#^|NH&@`~v_1`~w96{rvy_0sZ^|0{s90
1O)o~{Q>>`|NHp={{Q>>{r&;|0Q~s-
`~Ca({r>y+{{8{~`~dy}`uzU<_xktv0R8;@{sI96{QUv_`~w2~1pxc|{{I2~{{;X2{rvs?0R8#>`~Uj_{QLa?{Qm&^`~v#_1N{O5|NQ^}{{jO6`}_X>{r&;`1^xa01OWX000aK|`T_v`{{H_1`uqd?
0t5W}0|f*90t5y81poX1`vC(0{QL#`0s#aC`Tzj_`~La>0|Ed20sR8{0Q>(0{Qv(000RO00Q&v|`vU^|{{Z{{1^WR4`Tzg|0sa2~{{sU5{Q>>|`T_#|1OEQ|0{#2@|M~&~1Oxm200I2{00aI3{{jN~
{QUs|0RaI7{{;jA0s;U100aH~1p5U0|NQ~}`2PF*`26|<`}q0*0Q~^{|M~p>`v3p{_X7g{1O5U0{{#U1`T+m@{Q&m;|Ni#<0s{K{1o{I30sZ{{0{s93{{H*@{`>;~{rdd?1OWg800RO1{r&m;{rm$0
1N#62{P_U`0{{B|`2PC>_W1z;0{s8`|NZ{{`vL&|1poj0{sRB|`Tzz0`vL>~{QLp_|NR5|0|NpB{saU40s{R1`vLs}0ssB~{saR200aU6{{j5{`~(9700aU1{sRO81p)p7{{8v^{QU#~1p@v600IO8
`~m?0{r&p>`t<nq0Rj2{`1t+y{r>p;{Q3U+`U3m<1pW5-
{`UL%0Q>y<^#b+x`2qj_`~(02|Na2}{QLs_{{sU1{`&v{1pfs6`S<+%{r&&{_xSkt`2PI&|NHv?{Qmj&0{{I3{{;R41N;E}{s8<0{Q?C3{r~+0`vv^_`2YR-
`vU_6{Qmy_{{jF1{rvs?{s902{r&>|{Q~>|0|Ep51O5a00R#jA1N;62{`&R%`TzR^{Q&#?{{Z{?{Qd+1_x1bz{QLp^_V)by{q_0<`t||(|Ni;;0sjI70R#gC0RjX5{s9340s;aA|N8#|{Q3I={QUp?
`vL#}|Na30{`>#_{Q&#_0RsN~{r>y}0|Nd41pWd0`vLw0|NQ>`0Ra31{{H>|{Q&+1`~d+00{#2@0s903`~v&{1pWL40Q>;_1N{O5{{R97{sjO9|Nr~`{Q&{`{r><3{Qm?10{s2|{s064`}+R={{R32
00RX4`~&;}1Ni;_{Q&#~0s;K}{rv#}`T+g;0{#O30Qvg*0sZ{?{{8|0{rvv`{Qd&``~v~|`~U(3{Q>&|{rUg^1pE8?1pWd60Q~|1{r3R=0s#L3`T6zt0RjF61q1o~_5Aky{{j920sQ*@{Q>{|{rmj;
`Tzm@`~d;|0{a2_`TYU~`v3m>{QLj?1ONd60sH*{`U3*}`~3m@00R91`vLy{{QLg={r&s^`uYR_`~&^`{QLd_{{I2|`T+y~`v3v_{Qd#`0Ra2^`uhR^`T+t20{;2~`~L#{0tEg30{#L7{QLj|{Q?64
1pNU6{QUy`1N{B{`UCp}0|5d8{rUj`0|Em4{QCj}{{#K{0{jI30{{g30RsL5{r>#{{rdj={{aL400RH|0{jE}{rdCw0sjO3{{#N{{|^ZS92W-
w4hIPT2K)v4`}y_x0|WaA82|qj4+sGO0R0922MG=T|Nr>>{Q~#>6aWAT0|NQ^6BHIE2>t2P1Oy2I1Oov74Hgd*5e5eR2nYiL1pxa9{{aL40sR2`3kmxP1qulK2LJN-
`vm*{00RU22KoO3{QK?s|Mm3n{`v#^_y!040sI01{sjC2{saUA2LS&D1n%DJ`}qO@_4V}r{PW}N@9XQ|<MQ|U0S5{E{{;K`@BQ!o|NaF34iyFb`xF-q1q22N2oo6+{{R91{rvd;2?zc7_x%6-
0s#X91q=E50tEgC2n7NF5)=pq{sRUI0{{j5009I70s#C22M7oO3IPWa^#20{0{8;<3JVAd3IGE84FUW72M-Di1o-
;@00aH`=nx+N@Ad}_>+%cm3l2ap87cn!4hIGU`ve8|2mS>A3Iqc80|x&O5C8}S0{RC73IqNW0sj2^1O5gO6BPIg1pxH-
1`Guc`w8+A0tx^9{{sC71OOBW4i*di{Q>>>`w0#W2>}8B1O4^<3jzra3<m%L`~dy@|NH<I4g&xK1pxm90}K8U3;_823K9tm5(DuL5)BFi3=b9$0R!m-@$~@v{{a2={ssZ^`2YU=00i{(|Ml|d`v3d-
0t)^L{09B=^Z^0=00R2;4-*s=5)K3V{rm?C5E={o1q1y91O@{W5Cj1U0RsL70Q>s%_4o4h`3C_C2L1j62n6^3`w0sR{QLg`1`-
Yi00a8_2LJW_0Spcd1q%NC0Qdj={{sFF2MhxJ00I934FUcY6a@DC0S5p702vJ#3jhB90QdC$0}%%a3IF;10saI42LufT2LJ*70sH~^1pNgB2?F~8{R0a91_Trj1_uHL2n7oL1Pv7e{Q&|11qTKO|Mm
j}0|yZW0}Bxi0{{jP1pE2|`~m_01^ER501F2Q0165R{QwFH0|Ep61pxjA0T2Qu6#NDU00$5T3j_A<`V$2B{sRR63j_QL`27I?0s{dB3=Ibi0RH|04F2}~`TF+q1PKQf00Q#<`Sb$-
3>p;|1^@g41^fv7000C71pxp22muEJ_yG9=4FBfk=jZ0!==}-
^1O55=^yu&L`xO`m`vLy^0RjL1^8Xb61pNg568i)E{tW&30RamE0tEd00tgEQ1_ufV{|gHS84Csk|Na33`TPp)^8yR}0|yBP3IzV`^Zx$;1_B5M{rd$7|NjI10sjX33IF^100IsO4h;(Z{QmX&`2GR
{^#K3>2L%B40tEyF4FdoO`qS<nI2jQG`uq6??-(5%0|ox;0sQy-
1PuT9^7;7v1qKHK5c>M`^!)(<{{8;{4;2y+`}+a=1qA{C2N4YU{Qd+72LAvC{sI^Y4*vuL2?+!U_X_?3|Nr>{1PBBG{|5yE_4W1t1Oo*K1`Pf5`S}9_0|x{H0|5pS7z6<V1q%%a5CQ%G{rLq8{s0CG
0|N;0`U(I0{`L0)_y7e03<&-
G1^@u|@AUij0v8Yq00sN_@A?G%85|Z3`}h0&{{jd81^xm41_=lS0tf^4_5b<?{`mz15CjnZ|Na2`{{Z&<3kU@K`2YI*1^)i}_Vo%42LJ&2`1}761Oom3=k)#e1qcKG|N99C0SE*E1q2KV1pWK~`~L+
A0s{p60|N{X^#K0@00##L69NPD{Q3n32?_xL^#>LF1NsRB{RIRE{Ra5<3K0qh1_cQL{r>_70S5^N{s0IA1O@yI0R{*F{sRmO4*2~A6Z!%G3I_`h6aW46{QnF500;#S2lM?A1p)#91_cTc9T^M(2@4J
U`uzR|1^E0B4*m!Q{{RdV5)lIa2M7Q91q1Q@1r`w!3K0PT2L1;F0uccG{Py<v3I7HD2>tN|4*~xF2>}BC{s;#M3Hk*70s#gD1O)^6{rLa>{{R930Rj8>2o?_&0R;sC`}6|@1^)p73kC}d0`UF=1pfs
E`1JSw`1I}Q=kWde{rCF={rB$h_6-sY{_O7g5A+NA8u;z-
`}_I=0{iv!0T2=a0s#gC{Pp+)3I7NP1_1>W2nh!M1p@m1`S$|{1O5{F1NZ;?`uPU`{`dm@{{;p4009XP1^WU10|*KM0SXE8_4E1!2>}EJ{Rt8Q`0wla@A?J;1OfZ;?ez!;0RjN|2nzh*zWoX4@%jo3
3Jdr266f{w2M-
kq{rLd?{S6BT{Q&&?3jziJ{P_y~1NQ*|{sj&L0|N^Z1p@g11q%uW2@wSV1^@v41_%QK2L<;F00R621qlcX`vC|S{Q?3C{RIvW`2GP7_xkz)1_k~H{{Q>{1pNE_0{;vL{tgEV3kC!H1_A^70S*lh5(f
ST1^fN~5e*IQ1`hY~_x=P2`~v;^68Q!E0s09D{`l+u2LSy5_W%k6`u6qy3lt3o0RRF51pE912>$;B1OEpI0QLO<{r&$0`vL*?_V*D71_K5F{Q3I_3<L%I0|xv8`vL$7{rnF30s#2~|MdP42?P262L1
x|00;#L1o8m|0s#gD1O*8T2L1yO1pop62?YxR@B9iE0{I652LTQK{Qd(D4g>=K2?P)e{Ok4o4*~`d0s#K~_WS<>00;U70s#dB{rUa~4gUfM{R9I3`1=F|2><;72L%8P3jhib0R#R81O*5e5)S_+7#j
%(|N8O&{0tKR0P^(m{|pfh3ib#2^7ai0_xbSp{R|fR`u6+!^86DJ76btN@A(J{3H<r*@A32)Kr|^K^6%~e{s|cx5d;DU2LS>I`ttJ{^Zow*`1%410SpZN2l)5~_WA({3kL)J00a2(5fTjy3<UV>_5J
hm0r>y~1N{gE3jO%_{rdn36zT{01_1)~@%s7w`S|zt_xcG22n6~E0S5T=_4xn-
^#%bC1O5C578DHw_4@k|68#A3`vnLO1pD>x0|FBK^Y#A!_w)D*5+4Kw_yQFO0tx;80SpNI0tg5Z_W%S5{tgB9_5A__1qBBT^YHo!0RI310}Bof?c)Cb1qTTR1q}uK>+=B}5CQ-
N^Zxe!2l)yC0|W~L2l>{%`0C2}3g+eZ2>0o{uIL^J#LfXE_5J=6^Zp484gd`R_4NA*{`V395eowZ0|^8Z_5b`5@%;e;`UC_B1nnH}91aEr0ssaS5(Wwg5%28(|M>#_4EppD84Lsi1_b^8_Wb-
21qS~A`}+C)2MF>82?729`~(OI%l8Zi`~3m~1N{E@_~HNd4Hy6k2Mih|82a}4`u+b49vv4J6Y2Bv1|Js+1O*2D{0jN~0SE>U1_T2I3J2}>_x$|-
0|f^O0ssvI2LSm1`~Cz62J;5*1N!;}0SX5b`1}I)2L=QN0}vJs1@r{~0{;mN4ip3Y0sry>ARihe`UC#_1P}=U6#)$v2LAT-
`34^i{Ph9(^#Km~{QLR>4G9Yw{RI06@9PQ>{{#5@{{8+8{oo4o2n_}Q3jFr-
{Q?gH_3rrk|NQ;$0sQ#~_X!IM{{jC32mlcS|N8d$00RFD5B>oJ{{8>|2L}87`Sb?<|NQ#^0s{L25eW$F_w@Y&0Sx}+<?jmw_5J?;3IPZQ7V7i#>H7o%1qJ--
<m?Uv_6!3A2m<*53GfK+@B0G=_yq_d0SW*61Nrj__V?xC_9Gq_4+sYW3J3`f`S}J71Nr|4`S<Sr4gUia`~Cm}>h99h{0ImR5B>)4^6%5+{toij@%ZZB3IFoz{sRsO0SEpG0RH{*`~d{~^8EY(<l))c
@CykK4hQM$;p^bx{s92=?gHoC?eOLf5B@D05BCA}==Agi{vsat=l1pJ1OEmH^8En&_yYq23Ig`+^9uk7`2Pm~@$mWe)%+&~|Nja8`ugzk^9Bv)@BsJ(0Rr~$1OEsI1pWp41OEXK6yom$3I6p2_ygPO
{{8_1^#lV30t5Z(`0Wr90|y8N5CiiAz0C3-`s)e`4<QLK-o5bg-TWjH0r%|w8xIx;5&!@C_3h;K{s0sO2KV^@2>b;T7wGN`1pEd90Rs391Nt8d0sI600tEN@4-
*3r{`mR+{rB(Y3l{(W^7;A#{RH^q<oXl}`}_a|2L}E7^Y{)F2>JpA0{s336YJ9h2?YoQ0sQ|3^xNYO3<CoE@&f=H6A}Rx4i@$D_4Mr%8WsKA|MTna^X>e{_6!dH1pWT$^aAtd{0#r(`ug|n1_A;3^#
}z5`1tz*{Q3F&{tx^2>HY-={sIpW@%SGL{`~g){sa;m`~f8k{r39<?Ct~u>I)MR4g%`!>hl8i>l_yh1o-s;1pWNs>kShR{tE;E2>$~F-
`4#W0|Np90sZa!3jy*A0|)&F2Lkm34CeUs5eNbP|M&Ut?Fat!000I62@wh9<^Jda^Y{V&{{{B={r&+0{Rad81p)c_1M~s|`T+w3{Qm*~{{jE}00I5|{r~&{`~m#@{{sL4{r&~{`uqR*`~Up^0{{L3|
NQ;<`uqF={{#K~`TP3-`UC>|`uhO={Qv>}`~Ls|0Q&s-
0{j94{Q>{`{`~y=0s#F2{QCa+{r>*@{Qvp`|NZ~{{{j8^`vCv?`}+L<0R994{Qms@`TYR`{QUm@0Q&y?|NQ&?{sH^^`}zX@`}_L>`}+a=0|5a21N!;`|NR93{Q3g^{{#X31p@v7{{8#;`~d;~0s{R7
0Q~v=|N8;^|Ns331pNU5{r>;_`~dm-
{s8^?`u+R+`2hj=0{!>^0RH;^{`mm=`T+g_`}_L;`TP6<1pol}`v3s^{`>#_0|Ed0{{Q;={Qv_0{QLd@{rvs{{`>;``2Yg>0RZ~>{`&j+0sj2`|Nj300RI351O5d71p)v81N;5^{Qm+10{;X50RjE_
0ssH}0RsF0|NHs=0{{C0`2PR@`T_v@{Q3d@{{Q;?0Qm#^{`~*^{`~^@`vC&~{{Q#_0{sB|0sI600s#B}{{s5|{`~s;{{8y_`2hL>`ULv?{rmj=0R8;@`uqU?0RH^?{QUd){r>s_{{jE}`}_I=|NHs-
`UCs{0{jC00RaE~{Q&^`0s#O61pxv5{r~y={`>?21Ofg3{P+U@`~dz10Q>#<`~Cv`0r~;_|NQ#^|Na610sH#{{Qm#^0|NQ~`u+g<{QCg=0002_0RI8~0{#U01^EH~`~3O-
{{Q>`00I8{0Q&*^{Qds{`vCj`0{Q*^|M~v`0s{Q~0ssB|{rUU){Qv;}0tNa4|M~<000R2_0s;B^{r~;|{`vd;|N8;`0RH^}`TF_&_yPd@`vLm_|Na2``TG3%`T6_+`2GR-
`~Lp=`2Yg|_WAhx`Thg={`dL&`u+g=_x}O@_yGj{`}z3+{{;R0`vL&`{Q?36`UC(0|Na5|1N!>|`T+m@`~m*^1N{L1{Qdm``~mt4_xS<y_4xk!^Y91s{_y(y^zHff|NR910RaO80|5N}0RjH}{Qv_0
1O5L4{Qd;{1N`{_`}_R<1p)v3{`>*_0RI3000902{Qv<3`uzg_|Nr{|`~U>|{Q3g@0R#U41qA>6{saU4{rvp<`~ds}|NjF0{P+O(`T6+!^zr%i`TzX@`1bw(@b>fY`vU~~1pNd1{{s91`vLm_{saL4
`vUv}{rLd<{Q&*;{r&+3`UCs{0sH_1{Qms_{R9C51pfU3|N8*~`~w92{{#O31O5H}0sj61{QLX;0{#I4{saO30R#gA`v3d>^#1$x0`dO*_4fh${`&Uw`~3g|00Q~@0RR630saC10R#O1{{#U20{{R1
1N{O81OEN~`~v^|`TGR^{sa8~{P_9%`vL^~{r>;|0s#H~0Q~*|0sjB~{R02|{saC1|NH^~`vV001pER0`vCd@1OWv90|Nd4{Qmm+0{{B~{`>m<`~ms`|Na2{{{8?2_Wk?=_xAe#{P_U&{rCm-_yhX{
{r&s+0RRL9{{02}{{Z|1`~d?3`ve021N{K|{{#d9`~&|10s;XA1pEI4|NHv`1O5R500sU6{Qv>_{Q3d=0Q&*}|NQ~|1NsC60Q~*|`~my^1pWT{`vU<4{`~v__x%6>{Q>_2{r~(0{r>_3{Q&{~0RZ{~
1Ofj7`u+X=0|5N`00aF2|Na03{{H?11Ofm4|N8y?0|Nv60Q&m+0RsO7`vLs~1q1s40sI2{`vC*}{{aB~`vLy~`U3s`{{jB{1OEU20v7rA{0syH{{i;+;syQr0S*KZ3kCoT3I+lI008^|2m}H776u9G
`U4#s0sr{|4G;kR{{#O32nr1V1P>1I00|Qn0`&(C6CLRH3I_!R0tyiv4gL-
X2K)N{00RR301*2B00099{{RIE_5=h2{R8>~3lIeM`S}P4|Nrsj6$ShA_V)bo_W}On2>Sa33jPB90|WT}00jQ@3Gf02015*G{tpTD`~ds<00j8y1p@f=`uq9r`1bJV2mc27{RR^S7X%3b0R{Q{-
uWK*1^x~Y1N;9F1q%ZD0RaU81q=}q_znN}`1S|?0RaC8`UMCA4GI1S0R;gH=?DP;1q22M0s8?64h8!J2mAyC`2+L%2m1r{2n7NK{sICJ5(NSG0Q&a%^Z5k=3-$*82ml5H3-
9(94f^8=*Uae!`w0mh?gRV$`TzVK2?YfO`VkKR5(5VQ0ssX62l*5S3JCiE`~(F5@C5Jy1po#F{tOKo70wmp{t5;J{RR30`28IJ2KoE?2LlKE0|f#T2@41T1qcKS2><^E2@41N0Rs*B`2F<(6ATRj0|
W;N790Bg^8N<}0R;sKE%@^S@DKz4`talB@&5}I{RjO3`||qq=<x~m`2+a$2?q@Y`uzO^0QvO%1qA-|1q<``0R8;>{R;#D2mS^F0|WsB1OEs3^XvQo{|^!n0tENw2J-
#@1qJ^M`U(Z}<M#sv3<(DX1pfg74gB)^1_S;7{`vg^`TGX|69fPR1OWjL5)ShK`2ha}1PlW7{s!*}_X-UP0RaF57Y6YV2NC}S`~&;|4EOZ@6bTCj{s#mU1_t^2_5uh4{`&p;2oCf0_X7zG0{{X91p@
p4|NQ|3{s9H{1^@s1`2q+A00I623J)In_Wl0{1Oxs54FM1P3=Ito`T6|(1sDJU{rLX>0S62c4I2><3;PBI{P_p_1{4SO^ZfM#{{;m810Ns^{{jE~4gCZW0pJrhAQ=n-
2?qoV4g~i85)1kT2LJ*G0t*lB_yGX_0|@{O3jzuS1ONj51_=WA`T+j`{{s8`009C0`~?F5{Q&y?1_S~A1P=cB_4@$-2>$>73=sqS0R{g9_yq;_=j!|W_x1Mn2Lk-
|?)m%z^7jAz7!VQv{qGnM3=IYZ4+jPN{p$t<0`dX=2?G8C2l@f}_5J??0tEvM3=9Pg2Lu8K0ty5E2lod20|osC1O@*83IP4~`1t_&1N#LB0u2EI`vL?51qcBL`3Cv@009I72LcNV5C!`H{sQ>(00sa
8`~LLv_Wc0@{r>^{EcoUhD+TK60R0CoI0W(Q1OWv21qJ>C2loLJ`U3>|1P22O3;zTA0t^EL{t5vC3kLr2^Zx_;{{;jL`Uv&{1`7oN1^NC13I`Yo4gC8D2LJ;M4GQrC4F&@W1qTEO6AJ<N_WS?)0R;j
D1pWK>{Qw041_=ZR3<nDO6b1zX3jq2A6AK0R2oL`N4gUTA{SF!90uc!X4hjhf2mkl&00s~b3=9JU_X7*~{QCF=5efMK_YMU7`Thb21N;H{0|y2J0RR941qcER2L<o+`uPC{1PulE1_1K_0tNv90SF2
9`v3_3`~d_57zG0M_~#cC6%q{w0tx~E{R9aD^#B6}2>|^F4hHt}1o{F81q1^71rG)8{sRXC1qA>74hQ<`{tf~I0|o;A1O)c#`w9dF00ag975@PJ_xSVy1PTZJ3IPfE0s;jJ2>=EH1P})P0Rj8|0R;#
I0t*EG`T_(01q22P{{;gG_XY(81PKHO{S6WT1qcQL|NZ_7`uh$60{8#?1OWf`?dR$5>hkC62mAyD`~Lp_0RRC52?PiQ_U-KZ^8EVr1OWQ)6dDc$0r>&^`}g+r2LAyF2nGcR0{Qj&1N;T{^8f}23IhQ
D0R!~!^9Ke61qT8J0sr~~{`&_I2MY}e1_Ay3_xAY&1PK5P{0I~S`~wRG1_}xN@(BP8{{I006AKUu2Ko>Y5eyX>0}Bxe0tpig3Iqod_44=x_5<<~{Qd#{{Q&#`{OJ7!3>5$Q1^xi|1qcuj{Qv&|0|EQ
?{PO?<{{8_71_J^A2om%T4Fd)O2mb^71_c2K1_=ED`vv>}>jwV=3I+ZK2?+=U0v-
Pc4+jPS|NQs(`VAu$8v_FU2n7BC1qlQE|Ns94`~2>{?Ghjm`1<ht0q^p^$HTS8$Mf*c{{i*^3K9PK3kd`U`~(030tNjF0tE&F3k(hU;T{O<^#lY22m}M;>;d)y{0IR4`vCj=4+IDD=JEpl0s{jC2L2
5A0{{U0|NQ>=0|^5B0Rsd83IhQG2MhWD0R{mA1_T5A_8S@7-}wU$008;!?g{Y!^8^V6{{s&Z3=IMc_v-
`$0tf>K4h<U<?fU%i{Rs#I|Mv$A{Q&|10|^NQ1NsF83j+rT{{j981PBTS_5%Y00|g2N2@MPj1OWj71^of?_6_R+4F~}F4hH=63jyp22@VPb00IXN843ar4Gjke0|x;I3HAmJ1`G-
Q{RRF2{|pZb0R9611P1>A{{Z&@0RspJ0tNvF@EQ#6;{^c-
2?+uK^B4XE`UVFD0ssN}_6!OX0s;K{1pM^;1ppHV4+8%L1qA&D`v46E{r~*{1Of>N`4R#L3IhfK0|5g1`TqR)0s;a1{QUs?|Ni**{{jL20sa8~{`>v?`~v&>0Q&j-
0|Eg50sR61`UL$10s;R20{#5``~L$4{{i{{1pWI00sZ>^{{jF1|NQy<0s8p)00R2{`v3U*0s{O50|EgA0Rsa1{{s8|{{;K}{QLd@`~Ls@_xu3=1o!;;{rmd>0{#B_`T79*1pEE``vU{}{Qv*^`U3*|
{{i~^`~U+4`TYR;{`&*?{r&m@`~m&{`~Lj>0Qv#{{{H#^_yGU_00II1|Na641p5X0{r&j?1O5E`0RsC3{rmg_1N{U30s{p4{Qmp>`T_g-
{QCa>0r~y@0sa63{RI2@{{Q{~1q1;50RaF30s;X30Q&p@`~v#_0{Z{^{R9I81pNa5|Ni{|0t5mB{{#R8|NH>|{Q>;|`~3w31O)&C1pfg41p)#A`UL?1`}zO_0|EL20R;U31Ofp11ONm90{;8_0s;j7
{{8v_`~m|5{Qdv_0sH{~{R0C7{{8|2`uqa}0sH~`0{i>>|NH&>`~Us>0Q>*@0s{gB{{Q;`{Q~^`0RH{{0R005|Ns310r~*@1qJ;60sQ;{0Q>#_`vU&@`1||;{`Ua?0RZ~{{{jC2`uO|)0Qv#@_y7C*
{rdm>{{8#^0R8*``TYF={Q>v+0RaR20{;X3`~?3100RU50RH;_|NR2{{QCj>1pWN{|M~&^{sR001OWmB{s8>|`vm^~1Oop400R5{`~m?20RjN}0RIE|0sj8``u_s{0s92~1OWj7{{H*`{{;L51pNC1
{`~*~`~Lp`{{#8}0sa2{{Q&{|0{{K|{`~|3`~U#~{Qvy`{Q>*?{QLm~{r~|41N{5~{r&;~0RsE~|NR90`vm_1{{Q_6{r?OD2?75E{{jLA4j2RN1PcZU3kwnY_y-
9K2>bW@{R06G2?FsF1PT5A`~U>@^aTzI3I6=^{r&X-3<2{F3IX{23-
%TN==|mYB^wD5`}*|%1_uTQ0|EB`009OC`uG0?0|f;I1^xQ`2@L@N1ONpF4g>}c`vCy^{rm$95eyOk`~m$21popG{{jF2`2hz4|Ns33{R064`33(0{{aOA7yat>{p#-
M^6c^k4hQ)L^Xc*Q`1<z>5dZxE`wHv__5uV968QTD4GQ=Q^9=?51O5pA`uqn62?zuK`2G0-
3HbW}2mSs62l@f|00#d32K)g31or&~69E7Q{`>q05eWtY`3eXF{s0CG4E_QM1qJyD0s;p82?GB0{r3s`0tyNQ0|Ea50Rj921_1s3`uY6XB@)i}-
4GP@`RLZ^0NDZT*ary)4Fm%P1^Dv%0|NXD2LAp7_zVFG{RRFA0sZ_42oVkt1Oo&D0sZ#-
_XqX?_5=g~0Q?9A{R0O43Je4S1pfm01OXZa4G{$b0|5m0`~wOF1_lED1pEL74EOr|2?hcI1P1&0_x%F?3<UrC1^oO0`T+w33H$u~`wA8n1OMyh@9YE(1`P@M0RssV<@@{`0tNW=`tkq#0s#pQ2?GH6
{pAV)0R#{S0RI62{RIH~2n78I00R2}5D*9k015;I2LuHR_6h?7{s#sB1OEF26#MlA{{II77yJP3{POMj?+OO`1N8s;0|EC6^!@?}{{a5^@%#$}1pxi@1^f350RR373I+WA`~w30?*S422K)pA2L1#G
0RaF73kdxO3H|!?`vVyb5C{kT00993{rLn36bJS70|5p5{Q?sW1_A{H1^)yF`~>&}2L}HJ2nGub015O30{sLB4GI7H<pmGZ+XxXD2LBWX0P_?N1o-
s&1_%BR87mJC`v3p>0{;*M{PYJ91^@T}1rPoG5FiW#{s8&@5&r=Q6&(8U4;2*^`v(^S68rH62mtr~0QUY38UXC}0{H<12m%QG0{jR1@c#q<4G01P1_A>Y6a)MD6A1wQ{Q(Xk7yk$i1_BQM_45V#00I
IA3=aSP^c435?*9h~8yN-w|Md9s2nquS6BG&r{_qI@3=ake{tyif?*sA)5+Vlr0|o%?=K$;t-
uM3i0RssI_W}P71OWO10S6EI4+Ied5cd270sR6A_X+L>3knSX^#A<t1rGNF`uF<!2MY!J@%#h@0R#XD1pess5Etz9{RIpH0s{>P5epCQ0|Ed2_4D-
o2oL}N0s{N@{`UY17YO140u}h?5a|LCG|CGi;P(Ft2LS~C3=;Y6_y!3C2?_=T1`6r{{R9I7`~(L2?*beA1o-
|1{{{l}{t@T=_zwdH0tE#C_WTDX5()wV5D^Xj0_qL#0UHet1_>b@|N8Xz{Qw04{`~g(2@LJ#2NDMb1`7)f4F(MZ`}G401_c5J78UFC4iXIn^Xum94jdUF1q1a30{r;)_3`l^`1}bZ77_yX3i1IH6$k
tL0|@&75&Rhl5&r`X0s0070|f^X3<&@Q0R#g11qAyA^aKP30{Z&*-
~#ae1PB8C{PySG>lNey`vL+492ph@_4e)c^$ZaH5DWeG2l)I9_W}U=0SFZl{`>6)_W=C?1p)Z}2^sDG`Um^^3=aqn_Vx}9{P_Y91P22C2?yfx1`q}U2?zb~;s*r}1^)F1@%ID}3lsF{2m$vC0|p2B0
0R#X1O^5O2mk^E{SyBP1N{I3)lZ`n6o25~=xSmgA`IzCCGy5bU0nA+nbtOP<sDQp&I`}}@(1J193TxL;P~thCEe8_93u|_2<Z|o!R03i&gL`U=jIM7!v6#A=Gg5VHTn-mI}Qy$`4uz7ydw)85Bm`g)
xPo|0X`HA4)pQJEba0?+s7oq1mM5=3g;T|>Han)A`%zZ-
!JtZ`V#h183qUl49^hNDIyi^{u$u0BMt8R7Wo&h`qmQ|5ZTx>C)y7@@a4N){q?%p8s;Jb7Y!rc1F_z}88H*{(;?gKE&16owBW}*6&)ou<`T{n5-imE-
p(7k>b3<7;wvUE4*eVe70e4Y>Fy~j>Dl!n3JAID783GD5brkF9~vbw4*vW6BKg};>KO$c$ROnD$RV>H8tCmnI=tEF{psYtIROR-
A{sEpCK&weHUPg4$qP{w>i`GT$;u)0{M+lzAlVxD4>&iU2;|Z~8t2~h*y;ZY_7ecN=l>_JAQtd1$k*;157rec+6NB_AJjfNI?2uP@5u5yF7C`A+5q4T<s9YP`VBsWDA)l#&=(fkCGgJf{4ognrw6PT
_8ANRxcdSdxIreq-_t7R;o`;41+d2Y^f1-mwa4WK_xd2I7U1*@#qsX^D<nesFbotj^#C6H@c`#BVL|7&?e^Ku&lmLG_ax-t*arUl`5_ei@<RRuDJ<0$I?u}g*BJNi-
{U4Gza19>{UrUv)BY%~L@yW?8TAwL+$qHa1Qz|`p8Wcu3@GIz_!JTG+3EKq4G`P|A;kdg{@rgv3L77REG60B6XFP_`X~k}Aq5THBNh+w07DAH0nb+&|NQIW_68vIyX^1){_Pe7#vk447N0=}{1(}+0
RHba-3%(+8QT21A|kyI*cs{e|LF7?CxP)QJr=scLrmNp#5(QD9TJoY
"""
SIGN_SHAPES = [
    ((10, 1, 3, 3), 0.0076613),
    ((10,), 0.0022909),
    ((16, 10, 3, 3), 0.0078612),
    ((16,), 0.0017304),
    ((24, 16, 3, 3), 0.0049877),
    ((24,), 0.001743),
    ((24, 144), 0.0068406),
    ((24,), 0.0018328),
    ((9, 24), 0.0071763),
    ((9,), 0.0020801),
]
SIGN_WEIGHTS = """
AsJmULf!84fiM;c^duoEMIe<fJGJmoFZ?9rz`pqo`z%RFIq38`ApheqH!nLADF`tC{OTn+Kd%X6nDQL2%{crtMgLUs_9iDIA}Z+r>j(M-
J>a_=8RQZG0SAEq00M1p`}6ko|N8a<|NQw1@&5z{@cRh@1NjH|_6h<1_4@Pm`~L9?2=oZ{^$Pd={|5j3|M~O*{{;E*{PFz+0R{jD3jhH51_t#C0{rpt^Yiuk^Yi@j`~Uz31@{Ed2Ib7*(eBFs1Q_-
c8T=L&2mL1m81M=_^$iC6^9k7G?er7+A0G(}10x#!_8t8U7WoGf{T2uxEa(LX@&OJP>>2|18u0h>00{^8^b!yO`TZB^9rNEC%INIOQ$M)#)c*Pl{1Ev20{Q?E`tT+O3KrTGG%pMU{`dR+*W2p%?cf3
w*60HD`Vt-q`0wHR@d+RM2m|Bv84?C61Oo~7{RQ{{4hjqY`u+9&74QZK6%Pjo^~dt>whin8_yh+91@#l{<_i4)D+3cD{S*)S;{xIA;Ke2M^cVF10SW;Q2nP!O5A*pA1Rn(%8~*+b-
}Vyv<{A3~8v^$U3k(Ya2LS^94ha1O76bbS>B<rhzwR?VC-wCG0008^?&lOD`|%wv3<=`<<@^cu_ZsTl7XtMc(eeY#>=OIx{O$=21qL7&5%CJ`00Z0_|NiX^5DpXv3j+uL_Wc461Pb^Z6zK&3@&Ok0?
=R&36WawM@a+%h2m|f^Chipm`4`^?5h=?8^YRSi+Xeyf`6Ki61lj8d4(KWI0tV{)4*VAp>-zBR4<FU{2IUI+`3npG1Qi7e{{IpM7WfYd2l))}>+}WW^6|g>@b>Zg`uXS?BN_bz^YZfQ3K#nd2?-
Dk2NEtL7w!BO|N9*u7YFwI2<zwl7YYIf9qirK3IPuF`w{Tz;}{$c1@Q*^^zi`<761SG5&8b`3<ybC^9{3f3I8(h<^byLCk*@w0pH{F4>JcG5#HoH<liRv7YEtz&fw_@`y2oA_wV82BkueY{?OIk<r4
b#`3Cm=?Dj$o6AT3e^8M`@^!*hA0`LR+{Q&g}3E~v>>HqW(4E6^7^XmBs{R|BA5D*ph2OJmj{Qmdr2Kf;e?*<4J+3*4R_YU^?`0or4@e1(+{qGC!4+Z)A_5up__4OPS4FnMY`~wCH0|5O39TWx-
4;uT>*X-fW>8#HK7xnTO{_*h){TiJjB(L}n0U}53_8lSj-VPA}?D!)W-
24{p1MdeV3+Dh36CM;hK?vwPC=&(791q$6%JTOL{R<iK_W=VI2qFLcDI5R`0{i;@`}YL(|M>j+0sam2_x%9~0R;v83jYBC0s;f~`33^``}F(&1N#5{_5l3#_6Q62{rv^}|NIB~0ssI5`~3a<2>AB;_
W=R_{r&j%0{a8{{{sLB1_k>MMFQvl0~st1|N8^=4IBaj{ule*4fE;|2L<=|3g`73^zsMf=n~TQ6#M}Q01^HF_5KbR1rz}c7U=-~{ss031|0bb6%zjN3Je7Q`vCp(?*$0|9Qft?!OhC*+|SYS-VFWn4
iWkgAo%#`_x=6f7$O5A0__F{?&k^bBL3hKA_5X3Bn=4u00aF876keN^cxicFB%5-4)p{H$r1<V1_|;8|MnFU`4;~M1Qq-
J0Pgz%0M{TVfiU+1{{h_g_0$dY{t5~61MU726xs<A!1L}F69xGE>k04x%l_!|^at<(^~(78@&yC#4(<8s=kgB?@(k|t3HSyI2@4AZ`~wXf4j2*u7z7p;^YsM&*$n&!9t!XU_xtYe3I8GPKO_4i_AT-
V+XUAR@9r4=4({XyC)fJ>>j4S$4DRs+1NRZ`9}o-
=^egHd;R_V!8vqOh3h)N~^Zy700t5@{1{n$p`xNUE1^@{}KkzLE8X4OI2mI03^a1e!CkVOAyAv`v<<7`Q925`q0nQl_66FaO`~TbwD+==HD*y5Q3oPB*;SD1)1OgiWwZZ@k`t}$R1M%r1_URPp?-
3914zwBD&<`rpE$P@9(tjHk`uzF_`ThL&4D{{K<N?kQA{`dq5#K=!A>t|p<MieE?)WGK0|xU8{nzOv^u-
R+zyt=w58oP3uFSUj%rXG`_l?&}+4BbX3>e@4{PzJYB=PqZ@hi~*6HW383hxUE`u+>{_W|(t{p}6x0}$TV^Va(a0yGdF7ArX{>@pJX<Pyyd{R0XFEfd;8wj|y(0S^HI{Q2?q1@rU};vn1d7!M*29?c
>0^W!E4@DuD9-w6Tq{NwTl<}(lF)%g|u{|Fc44CL$z1=>IO_8I~L{`98t^1vb=85siuIsO3#`v4dXHSg08@AB~T3kUQM?+gJH2MPBR`S&3Y*ZkfA7}@^$vNZJaCHfK|-
75zD4<PCtA<*>n5a#1B%M4BR2MzM}5A*l^1`zQ1{PFVh{rCp^@C5n)@Bsw-2?hBH`U?y73km@B@(cFz_51S-
5B~c80u1^0@9*;f01E&3@bL}^`VS2H{}1vB^6(Av^8on!_x=y~|L^h&1PJ>7^#}n6@C^0x^bYU$_V^D3?g;(*00j#A_xAnv^aT$A_44rk|NR5;{Qdq2@%Hfa4+!%7{r?32{|fQv+vFw3{~{6!Ht*;A
u?6`N0Mi8Z7s>$!`|!f-5H9bxIVCI}5;^(i*#z(4*bfUm?-
>Uc@+%_v3g_Sq5EBa^3`Oq$2uT|H^5WsM5D5zm1NQLq_5T1C1IY66@$K^&8yx)21S;ql^$_mrB{BEb8y6x!=+qV3=IPfmxu_}C_VWfM{rwIB^7{o23=`+~ANA`I3l{(jBJT(j=K=*2{nzje<pBW>*Z
w2#>kstY0P_YU0TJK_5z*la1^xyy>KL^FDnc0<0od*80v{0v7zXU=^%dvY9rn&Z?ezik_w)!3_zLyu{|FTn1?~k2@(9)V1=tE30rAHg1_<~H=KdNE1QiDP4Ilsl`wso~5)Jte`T`63_5kz({T%%SCk
r0g)#L^7D(CY4?B&}OBN^}v_v+vg1n?66_Z%UZoA3$?038Sd76I1r_3soa(ZJmS-73uH;S&-2>-Zk-2KMaQ<n0prI{WVb93c)2@(={_^ZfQ39r^|K5drh@;RE6r2OAgB?ETjI+4d>;9VG_~BIFSE3-
#vo-2xm04l`H_^78}s0`mF*2LA}SAP<=u`KtN)?fx0P`5^@fA?5NSvF!-J7wz=D0uABZ`u`8~)f)iH69@VV1>G1i>^MUY^mP?78T<dT1@+eP2nG1#_UrMz3i-
+^`|kGe5dQiJ3ik{O0~X>Z`|IW8>lfDX5gq9L&LZIV5#;a!`y~4S-vQzj=H&npFE|Gffd~fq5C-
@21NI9L`t{%P1rQ)205R?aAsF>O?(iA&_~{1*_8R>LA_5Kv1^g1!9_I2F75nxU6xtUA2ixiL#M!>r^f3k42G{St6(l1K7!wZ=92)%W1MTSz?iB_6@%j1<5c&88@c01y{38et>)F%${q+zI0xSO~2mu
!H_#7Gf1`G)K6%_Xc@9hKL0@v)~^aKd{@(%p@0^t7)_uwcH0ORfj@eKnp1s&|*7YE||{T&|m!~g;>BKye!C<);V@6ie^0U;pzFj~XZ9@D<n?h@t9VkHF~5*H>L1Q{GA14tUxx4jYh`v46O{SXTK{{Q
#)9PIxL3>_c~1M>12@EtVW@a_`(<oeb99rODX`ui673<UxB*f|#0BO%NJ3=Ied^8Wz#4d(jY3<K%~Ci)c_{xSnF_!0Q{1L_L^@dOVU1p6KG@!~+`_$%cj00GME{vILb{^b7;+U5n;01flo1=}6w0tg
%=0|yo&6CfcM6vznO1{wSf_4oV>3keVH?CA&y`Vayl_w3{B)b9x%6e0s0BGVY+&m{%^1RwX^9QYv|4E-|94CEC4^bh{_2M+W10sQ#v3-
k^A5D6Ii9Q_9Z6#5GK0sb2X7xVr2@eS|^^bq;%5bqlk8x0o^4i^sd^#;D{$FI~21rzM|775(;{SXHm92)ow6!G`>;t3EC1t9ed2oU@C@%;%4>E{ja0uTxH_w)B1;p!6t2<r<9@#6sS=^Xt6@evjj{|
F=_#}Nkm-4N_13JD7M@&O3-^ZN(u3k~cE02(kF>loGT3GO5r4)!Af>-6*${pac@4E-nW8W;E<D-j$C?(5dayubV#@b)SZ{OJAv9uVN=77h6|B@-
|VA_f=(+ug<n0~!Je4GH%C_5J?u^a%;>=lAgx4glfq>ih%p9}?OcH!3t14mA1;1{DJd68!f4^9JGE)B@$l0~7QG2?YuD1qt@q=Qr2X9^u^NB;ge#=pDKU1=RT@;pP9y9N#Jk1jZTN@XGMk@f6tw0Ug
#99_3jPEFUiIrY6xE%dqdC_WU8?7X{<jDJ1%(4gmJqAHWOn`Sb$v`ST1T4I<<xBklhW7!$wRApq6%*c-
+tEz=+!1yS|%?C$jU=Dz(E{Y2wL7YRbK`UwCA00#~A1NHt0^YsMhBHjQ0^BNM=A`9;K`}5Yp_VE|=84uzok+0TI4cRC9CJGS!yv_qIMIad<?HthB?#%=c$>-
$~86NKZ@BRxnC<)dHD;OL22L|!<0{#a3{r&I~83hLI`{)kp2;c$s-
wpp904gmt02c)L<O=lM=lHkg<me3~5%LW*0q4In5(NSA5CQ)B@hB1d4H)Y883rW`1_S^7{udD!?gkGP1OV&?^3)v>*%B`F73Tlf3L*do8Qky#52*0v!}Qhq1OfCg5gH5)2oDGMFZ3EE8tL8&_5tJe`
R@Gh2lV*)0`>$G0tf;E0SO-#?E>TV0o?%I<KVUw^y4ZL)fnvC`UwpfCjC3`_4wxo-|`sj2KV;?@dfe#_3Yvj+tT&<1{MkV{Qn&h8~GRa@b&oe00j&Y3Ih2)=F{Zk<Ra(!=<)y;BHGLm4iWVZ5g-
IA3F1sU6aGi@1_$sT_WSz?@Dbq|$N@X<<p}%m2?GG}1N-ph;tBrl_Uz^C?awXc)BE}C3kn<gFZBHe_ZuDb4fN;+?-L~j6#(`bA^hhd|NZjz3k?DG@e~F75*`)w?H>&9<Q?w%?amVI=?U}*3JM7%-
tzwP(eMK66V&tN3en{l>+t#d`}_m%8w~Ff^}gl5*{S6>1^Dm@3kU-S3I68>4jBF^GXDSz2MG}Q1Pk#61^)&6{`&YD^xy0Z9tS2N4gMM+;mF|%-
2L<V5Df<qKMMyQAOh(Y4D%TS_X7hB{sjB>`3e^C{ub#a?Ftel3)=(#?G^e290ULn+3@oD`Qh#~GuY$B^XvEz1?30`6V=EEK_UC~`}6Yk0Q~J0|4}aj5-1=LDC-
FX0v-eB%E}Bd<n9U#1O*Ha01)*B0{inO@BR-H_umWD<Iow;&>r6#7xEz;?E?$w^#0%h6WSoz<Rt9=2t_Oh1M&6_@(S_}3j_QS`tSf0(CG}Q^7Z4EKHnPk?GyFo8z1=U{tCI#&j(WY_t_xn0nPUo_2n
ul(%}^^zuXl7@3Rxu);jRQ9RR-
e()v^*021g~@HY|LAUqBT_4ot;_W$$${sjHp?k@h^1o2AZ3PB6u12Jam6dV#2>kIn%1_#a;{Tt8t8}0Q$_1NeP^zrrz{ss;52@40w0on8B`|;Y;?h54N{_NrU`S=6e<^Sg3;pz1B^6u#M=;Qwj?(o^
;`1b4R?DgU2^a1eZ=Jx6A=kfUJ=H&SE_Uh;6?C9+24(9m+=Ijvu0sZ?6`2_v)3+DRq)$HZ#<qX>S_0;Ct`0VTI-
Sh75^6cd8<Ky<>^yT9D2;Bkn;@!{K1Q7HM1N9CJ_z?CQ0U#&;7Y6_T9{Ln4<NVkB^63B^6$%g)5BLbq-RT419T@)f3HQwd@Dlvv2iO+g_VfxC?-
Tjf|J&UDAo3y;2?h}lA`cDm9qtGP6W{^)0|WRC_4We!?*sD$D%|oX-
{R#85d#Y&3pETC^4$6!`x6%X0t*+}CjJ=^4+#JB_s1!~5C;GC_YnsK^%?pA_zC{k?eiiH{`Khg2mt}}`tJY@7z_6M{r2z+@*n*W{`2P71_k)}@d5b>^84rI6Z`Qk@%8M%_v-
=T2LAU56A%#?2m<#G5Hb)54GZz~_5<|_`t|x2|LPS30rC0_2l?;_6Z9GL`|kt%{O$_~0r>9_^8+FX{vHbb{NVf#*XBD1_zdvy1_AX10weUzIM&(|``Y9h+T8*3^YQNn@z@jj?Dp#F^2`VJ<NF~H$<6
&j872q&2nZSc1Pu5u5DVe<90VW=0UPe<`3ngU7z-Q;_R!`2C+O-
t<qG)n4e<F94*3b~|I`!}*ai>o@AT{i4D$~M1l0B)1qe3u6*U3i{tO4#2Lj;l03kB}CJFB%5A*vC2?P2C{Q3IkAQ#ml8^P314*c%><qYBf8YlYw-
~8{vzTXeJV$7x9`RDdQ1T*H{_u%B$&=DaAM={vzQ!5=T?ED4B6bjY@EG6mf`~DRE5xL_K@azfm0Rr;-{qP6VClk~Q#OVFr760BSB@g}l;{5URAUN9wH53Hc8tDrl0|na)?g$3m8U`cv6jv7-
8W6rxLMt#be_jvx5GE#+IWag$59KEF_z@WS_xcX^0Rj61_6Y_&@&GCa00aF92LK)t7XSbZ-
R|Qu>G|gX`WNy20ucNE`1=O!>H`Q12?+}i1PlrS_!JEc6&UdI{Obk(DH8ku6bt(d90>;$8UzI$7!wc#0r&z70SXKH3Hcoe6d?lo<M;aq`xN{B4*2&c2MHe%^a%_84*T*H1px~K@&^_A>=G944I29c`
uY0*2m1#P><=T?0{{8~{`vk1`~wOK|GDcn$pj1r5&8oF4Gr!B81?%769^vg4HX0b5&QQ30|^2R9`_0$=KvD@77_&j2MiGh_5%hK69fAX><kIn3KbXq^cVyK_7nyM5E2FY1quK85CabQ`v?yY6aWeh6
%7pz68sMZ_Y?r>`VJut_zM;869EJb1^o&72@C)u^Z_#-^$-
aQ791J?_yrC8=h6uw!wmfv1pV?20u==e5CR159rP6x1Og8B{rLp(|NG_`8w&Ln^zjVX2Ra1y2J89+?F0k}`3UL=0uu)U`2qtJ5A*IA0qE8w^!WGl-
3{{${s#^I7y<kc2>Sy1>;4iMAO|uM4j>N(_WS?x0Q3F={t5X2^!x|+0SD^!?DYE@1qk;D`1kYn0{Q>^00Z~+0POVj3itQ@_4)hw_5TV63jg~D`u+O}^$Gm~{QCw5`Uw63{R7<l<pK5c2=fL60{is}_
x=6#_Vxq%{`vg*1q22H^5+2o_wf7!_XPj;^Yr)p0rdL!`U?2-
{P_C<^#cX@1^EUB^aBL&1^EUD{r39&`}_*@_XPtJ5B~`K1OD;#0Pyq&`1|zs1PJ;E0}1m13iJN=^91ws`1%9+_xJq@^#=v@`}+d^_w)V<^!x?-_yPU`3-
<Z<0`~L*1_%HN^aJ?x@b2pP^a1((2L<x^`~3d!`1uI-2MYHH2>|y31_1>0{R;I1`26|!_5KO@_Xqj|{16fO_zDRI00R64_5TI<00RE_>Jb?X3IY%W{`Ly`1qT23-2?O={^|$?4-
x<R0tNmJ_X7j{2L}KR0u2of4E_-U0vHGmAPxEm{Ojr%8Wj!p3JU@Q`~?RD5&-xP4F3WB4G9$s2L1T_2Jj>K4*dE1@d@(%{S5>M1_cTG4D}2G83hRz1qTEX_XQyV7Ubyy0Rg=sIL#yI0{aL30tEs0D-
GWd!Vv|r`1qFSC-)2j4dxgK<pv2I{Rq_*?cNm#`y}cG3iHGu48R)qiVXj{3j*IP01FoFE%hG(tGeGW&ELnk8V?QC!V~=VA`<}u-
`mc_73C%p7W4KO)7=CG0{8sw0t^NA9J})!`19%b%r61d%@^1U6z&QY?)mWf5BT->1NHy~0}2KB`3DdK0|NgB{_p<!1N-
g=|M3I_0~itm3I_TG2=e|3{Q~m*^Y8Nl_52C_0R;F52Kn^@3hn;!?gstx0q^+h@a_Eu{`?B={sip#_4NJt_xbe$0Q~#``R)Jm`u+Fl00Z<00SoyE{RI97{{Z&&2>15>`UCL(|N8m*@csh(0u4aq|K|
Y<2k9CY0Q~p+3<d`(0|qW56B!U5K^PkK@B#+s!rBc95&-
)U1PL7*5Eu#p`t$}15dGyG4+#JA{`wCN1o09TA_CYP0{q|I3KIeK7xU{E@%RuQEB6FY93vAG6b=jz4CCq%{QM3E2LAE+3hn;$9u_AT92y4>02K`P67>l<2l@R11~eZc>kk(M0{jgQ(gO_Z00;dC3I`
4F=L-!G76AMK2mBi!02TNS(Iwmt^yB{B;|T)T0P_|L{S^rM4h{qp^$h{@0T&Jk0}T@i6$$eN=j*#B8t@9-A}anC2?Y-N4G{7T85a*EE&>i8{P_y(_X{2R5dQuB=>h`>83*<oBM1oy1n&P9{pR)-
68sMY0t7Mq6X7x510M<h7zYsd1Oop6_V@%m7WE$*`vnmL2KW{g00aU2)$#lx5Ger-2MqTM00;~Q3jhrW`xXii5(EtU4FmQG4*m}O{{-
^$?g%XX4G$11`2Ga`{P__F8v_;!1_1^H^!EAq1R4+p3IGP}7!dgd0sHI;@COP8?GXMC5ElRZ{1yfG{Qva$7ANfj1-
TOc3j`Jc_4o?z2MYxC`U(mZ_uj%B=?)6~7zh~<6Wrbl3o8)z1{3KB?&<6F`w$BX)Z_pIn+oC{`{o1R8vXbQ4+r`D$`R=N0Q@n&HwhCE@)QX26!;0^00<1t-
00}j(dp3<2OSUN2+{Q777Pji_4f<}wi3n&*%b2??dbvo#{mPP76aB24<Eh@1^@uu0pJP@@cIVw0sZ~;`}hqf4>lI__VfPh{t*ZP{QK<ryZ{&oI5GX`@f#W!3<?Jh_5%q5(-
Hy%`1tb#00ABb3m66z*9XY~2><2`A^ZXQ3;PZD_5%3^0s-y(=+^A(<M0#;2?rVh_vH%i2+RWv|L*f10S4|0?-
uz03ikQ<|LPM31QhTS6BiE{7bEuy1_Jsl0T>P$`~w65000cbA{N3+4jK{R0uANv03QMd6CVNl9S9R9Aq)Tu2K*ce3>Fd^HuVA&0tf&O>IxkFBmoQ_`S&IK3LW__`11b?=llfQ@dN?>*8uta2I%zp4H
N(N0`?ma8VeT$-s1)J2KE5~3JV1p5g7vD3-
IXx3Lz8p1_mGo9}Oh)6Bhy|`z;^x6935y{So#1`wR&x_32j>1Pc2u3+x>q5!oUFEA;U4sO|*o!uQ|u<|+sF3;Pf91PUPo_ZR8<8wCqE_Vn|%66Pm4`wAoS2`DHc`{pkA?C$^&%L5$8!1m|~DG?YL3L
on91R%vO87cGt1r-nW+q>1~Bhm-?7_%DnBMJK(9{VT(5)aGV>=m9c(@5|z3lSU&`Tha`0|W!478&vg{__bG{POey3<wPjJp1s$-
;vRo!Qb%D5dHW76$k?J5amOo%<<F~+Yrdy*cr)^wYd!jF#i=O5a<CS)~ome?9u=d#1JCr75)Da_6r^a{TBxc2p|az_caXj5Bc==`MK`*{r(s57Yf}B0}%=U4EG=T2>>Js2ni4T3<CuG7Yqjo0rmj-
`2-0c0UIa~2?GTR3J(YQ_X__6-
|F!g0ucuZ2LSmG`uzq23H}KG9Rd9g2Mh)L0SyK56%7g&1pnm_|L_z21`GQ7`UU$3{`v$A90CIy{P+X|{{0010r>(41^Ny8^a}L%1_AT@0rvw20R#OF5fBCm77POv5C;<!`yUVc6ARM=6u;yR`L78J2
M7rY2LKWD5&gO(#`+Ju`3%DJ4)y5^2p}f>N)-m?1N+?i4#Er#i}Df^?gY~g6WIs)?eYs0^ZOkC;ScTF7Y_OH`?l{6y(HbP2m%lO-wPAW4f_S!(Gau#6#e!0`seim5vu_I1Ox{N^A-
IK@fGRx0qY70$mJKC;tbaU8VC0t76R1k6$|zH5Z2x#_xA+-
0|yJz!P(js`Ue!eo(lR2>*xI$1_>AQ3lbf~@d|+n3fBV&+QAwP00ghx8|n!S4*3iP==&M<2>}%L_!Q0N0u&GN=k(z8;T;SD!xs|l?(!Y$8ZG$(3I@#A0wLS|C;{^U5DE(g8S5Ae;u#9s_}dmR^al+B
-Vn+B8`$RY5diQo5)c*>?CKi+{0R5}0SyiO5(ly^;{O8R`vMjX2jkoa5G)b(2NntS_6QB>3Ks?lz3~wW)esy70{Qs`>ku0i4DJO11rQJI82ii>DgOZu@eT^Z695bR!ww0o9m?JH)9vLT5BUQ71?2`2
0si&@1L+6^@b|t2B;x?~0sh|%$p8wd3Jm=c0rlz#5BCEg1UDS+8T<qm0RR2<0Rr&_6x;mv2>=cX1q3Y|5cviHE(H%R_AL|=3=9Mb1}*;w|N0CD{}nd+2^9nlA_EQ;0}A^E4*MJf_#6uUGh84n009vb
2?z=j_YoB0@dWq;`UfHs03q`T6#@1U2`&Q>_3s1}<?{Lc`vm|J7ZM8)3L6I6I~F4m2>RF!2>vAk06QlTAS(g|{`L6(2lpR26#y*+7$gZD8Vw~K3HK2K(f|Jf?+yGG|Lz9!_zw&WAOZ>r3<Mhm{`~;x
=>Yln`~%qk6!s7b>KzyV>lYs@```WU)c_6i9s>>w@EiXJ8T}9#5)ly(3l94R0~h)7<NN;*?g9h~_xTJQ1_9{;5(5kZ5)2v{8!r3m6%y+V5+oH17X<GX4E**C3jX~R?)vTz<_-
oM1^)LM6W|sD`x6!C>;~)8`05uC_VyA8_znH}^#vpL`}6wq>*@?J(gD@3`Vto!BNq(m;_xOI2I=h<_vQoW^$sTg^Be;h9|{KcBMHC=5h%wk5gP>S^7!)(1q%fR2LS&l2H_a^4Dk&K$qxAT8x5=z3kU
k@1N`s;6#@tP{`mv^0{9350wVtQ0rCdt?e5e87ZwK%+4=Gt4D$Ty01Mm-4&?$9BNXom9}Dsj3=I(j2@d-
03?eEiA_@QS0tXWn?&|>y84TzV8y*e<836$`1s@pq3jhx40u>bo4g(|p0rUL>5DWeIAQKG-<^Kl^0q_(J7zYRv0}tx@@DnxyJS-
+B4pJ8d$P^PlA%70oHtzIfU}8o}8z2ts>=E?#{|^}I8UhBL8>S5E6%qj+8R+uy_~-l;_4OrBANQm!>mBAUC<OKB<OT}&<pk{n&Jfew!6-cQ_)M%R9t;ZP?-
AVk>*^Tk#_|vr@({=~<?HC(3mq;h>>cj<>g?AO7wP%+5994R_bfrp4dWaT5$+`z66#C@AKT^w&EW(Q5-axS1MLw7{mtm<8T~2k3<B@z79xKY`$P~A>&>YlGZNeC@(cSE`8wJJ5WfOJ-
5l%h{Ounm?D7o(5bya7C>`q==MCyg_WJ7r&>I}@>laNB4+7%bfd
"""


def _network(shapes: list, weights: str) -> list[NDArray]:
    raw, result, at = np.frombuffer(base64.b85decode("".join(weights.split())), dtype=np.int8), [], 0
    for shape, scale in shapes:
        size = int(np.prod(shape))
        result.append(raw[at : at + size].reshape(shape).astype(np.float32) * scale)
        at += size
    return result


def _seen_through(x: NDArray, kernel: NDArray, bias: NDArray) -> NDArray:
    count, _, high, wide = x.shape
    out = np.zeros((count, len(kernel), high - 2, wide - 2), np.float32) + bias[None, :, None, None]
    for i in range(3):
        for j in range(3):
            out += np.einsum("ncyx,kc->nkyx", x[:, :, i : high - 2 + i, j : wide - 2 + j], kernel[:, :, i, j], optimize=True)
    return np.maximum(out, 0)


def _halved(x: NDArray) -> NDArray:
    count, deep, high, wide = x.shape
    return x[:, :, : high // 2 * 2, : wide // 2 * 2].reshape(count, deep, high // 2, 2, wide // 2, 2).max(axis=(3, 5))


def chances_of(pictures: list[NDArray], kind: str) -> NDArray:
    """How likely each picture is each of LOUD or of SIGNS; the first is none of them."""
    a, a0, b, b0, c, c0, d, d0, e, e0 = _network(*((WORD_SHAPES, WORD_WEIGHTS) if kind == "word" else (SIGN_SHAPES, SIGN_WEIGHTS)))
    result = []
    for first in range(0, len(pictures), 256):
        x = np.stack(pictures[first : first + 256]).astype(np.float32)[:, None]
        x = _seen_through(_halved(_seen_through(_halved(_seen_through(x, a, a0)), b, b0)), c, c0)
        last = np.maximum(x.reshape(len(x), -1) @ d.T + d0, 0) @ e.T + e0
        last = np.exp(last - last.max(axis=1, keepdims=True))
        result.append(last / last.sum(axis=1, keepdims=True))
    return np.concatenate(result)
'''

STAFF_PARSING_L35 = [
    ('from homr.printed_texts import drop_from_above,', 'from homr.printed_marks import Marks, drop_read, find_marks, put_marks  # Melodraft L35: how loud, hairpins and articulations\nfrom homr.printed_texts import drop_from_above,'),
    ('''    try:
        drop_loudness(texts)  # Melodraft L50
''', '''    marks = Marks()  # Melodraft L35
    try:
        marks = find_marks(lanes, image, texts)  # (before any symbol goes: the lanes say which one by its number)
    except Exception as e:  # noqa: BLE001 (a score with the marks homr read, not no score)
        eprint("The marks of the page could not be read:", repr(e))
    try:
        drop_loudness(texts)  # Melodraft L50
'''),
    ('''        eprint("The marks read twice could not be dropped:", repr(e))
''', '''        eprint("The marks read twice could not be dropped:", repr(e))
    drop_read(marks, lanes)  # Melodraft L35
'''),
    ('''    try:  # Melodraft L23y
        changed = bool(put_sung(sung, image)) or changed
''', '''    try:  # Melodraft L35
        changed = put_marks(marks, lanes) or changed
    except Exception as e:  # noqa: BLE001
        eprint("The marks of the page could not be put in the score:", repr(e))
    try:  # Melodraft L23y
        changed = bool(put_sung(sung, image)) or changed
'''),
]
MODEL_L35 = [
    ('''Item = Note | Attribute | Dynamics |''', '''@dataclass
class Hairpin:  # Melodraft L35: "crescendo", "diminuendo" or "stop"
    staff: int
    type: str
    placement: str
    time: int = 0


Item = Note | Attribute | Dynamics | Hairpin |'''),
]
BUILDER_L35 = [
    ('''            self.handlers[kind_of(group)](group, index)
''', '''            self.add_marks(group, index)  # Melodraft L35: how loud, and the hairpins
            self.handlers[kind_of(group)](group, index)
'''),
    ('''    def close_measure(self) -> None:
''', '''    def add_marks(self, group: SymbolChord, index: int) -> None:  # Melodraft L35
        ends = None
        for symbol in group.symbols:
            for what, staff, above in getattr(symbol, "melodraft_loud", ()):
                self.measure.items.append(m.Dynamics(staff, [(what, None)], self.time))
                self.measure.items[-1].placement = "above" if above else "below"  # type: ignore[union-attr]
            for what, staff, above, at in sorted(getattr(symbol, "melodraft_hairpins", ()), key=lambda one: one[0] != "stop" or one[3] == ""):
                time = self.time
                if at == "half":
                    time += self.divisions(symbol.get_duration().fraction or self.nominator) // 2
                elif what == "stop" and not at:  # at the next note or rest, or at the end of the measure
                    if ends is None:
                        ends = self.time + self.divisions(symbol.get_duration().fraction or self.nominator)
                        for later in self.groups[index + 1 :]:
                            if later.is_barline() or later.rhythm == "newline":
                                break
                            if kind_of(later) == "notes" and later.start > group.start:
                                ends = min(ends, self.divisions(later.start, minimum=0))
                                break
                    time = ends
                self.measure.items.append(m.Hairpin(staff, what, "above" if above else "below", time))

    def close_measure(self) -> None:
'''),
    ('''            self.measure.items.append(self.measure_rest(get_staff(rest)))
            if getattr''', '''            self.measure.items.append(self.measure_rest(get_staff(rest)))
            if getattr(rest, "melodraft_signs", ()):  # Melodraft L35: a fermata over it
                self.add_articulations(self.measure.items[-1], "_".join(rest.melodraft_signs))
            if getattr'''),
    ('''        self.add_articulations(note, symbol.articulation)
''', '''        self.add_articulations(note, with_signs(symbol))  # Melodraft L35
'''),
    ('''def kind_of(group: SymbolChord) -> str:
''', '''def with_signs(symbol: EncodedSymbol) -> str:  # Melodraft L35
    """The articulations of a note, with those which were found in the picture."""
    own, signs = symbol.articulation, getattr(symbol, "melodraft_signs", ())
    if own.startswith("dynamic"):
        return own if not signs else "_".join(signs)
    return "_".join(dict.fromkeys([*(one for one in own.split("_") if one and one != nonote), *signs])) or own


def kind_of(group: SymbolChord) -> str:
'''),
]
WRITER_L35 = [
    ('''        if isinstance(item, m.Dynamics):
            _dynamics(self.xml, item)
''', '''        if isinstance(item, m.Dynamics):
            _dynamics(self.xml, item)
        elif isinstance(item, m.Hairpin):  # Melodraft L35: the hairpins
            _hairpin(self.xml, item)
'''),
    ('''        if isinstance(item, m.Dynamics | m.OctaveShift) or''', '''        if isinstance(item, m.Dynamics | m.Hairpin | m.OctaveShift) or'''),
    ('''    if isinstance(item, m.Words) and item.staff:  # Melodraft L35b: after the attributes, which are one element
''', '''    if isinstance(item, m.Words) and item.staff or isinstance(item, m.Hairpin) or hasattr(item, "placement"):  # Melodraft L35b, L35: after the attributes, which are one element
'''),
    ('''    direction = _sub(parent, "direction", placement="below")
''', '''    direction = _sub(parent, "direction", placement=getattr(dynamics, "placement", "below"))  # Melodraft L35
'''),
    ('''def _octave_shift(parent''', '''def _hairpin(parent: ET.Element, hairpin: m.Hairpin) -> None:  # Melodraft L35
    direction = _sub(parent, "direction", placement=hairpin.placement)
    _sub(_sub(direction, "direction-type"), "wedge", type=hairpin.type, number=str(hairpin.staff))
    _sub(direction, "staff", hairpin.staff)


def _octave_shift(parent'''),
]

STEPS = [
    ('staff_parsing.py', 'Melodraft L23d: each staff is read once', REPLACEMENTS),
    ('staff_parsing.py', MARK_L23D3, STAFF_PARSING_L23D3),
    ('main.py', MARK_L23D3, MAIN_L23D3),
    ('autocrop.py', MARK_L23M, AUTOCROP_L23M),
    ('main.py', MARK_L23M, MAIN_L23M),
    ('title_detection.py', MARK_L23M, TITLE_DETECTION_L23M),
    ('music_xml_generator.py', MARK_L23M, MUSIC_XML_L23M),
    ('pdf_utils.py', MARK_L23N, PDF_UTILS_L23N),
    ('relieur.py', MARK_L23N, RELIEUR_L23N),
    ('main.py', MARK_L23N, MAIN_L23N),
    ('transformer/decoder_inference.py', MARK_L23O, DECODER_L23O),
    ('music_xml/builder.py', MARK_L23O, BUILDER_L23O),
    ('music_xml/writer.py', MARK_L23O, WRITER_L23O),
    ('staff_dewarping.py', MARK_L23M3, STAFF_DEWARPING_L23M3),
    ('main.py', MARK_L23M3, MAIN_L23M3),
    ('pdf_utils.py', MARK_L23T, PDF_UTILS_L23T),
    ('main.py', MARK_L23T, MAIN_L23T),
    ('color_adjust.py', MARK_L23W, COLOR_ADJUST_L23W),
    ('main.py', MARK_L23W, MAIN_L23W),
    ('title_detection.py', 'def _part_name(', TITLE_DETECTION_L23X),
    ('main.py', MARK_L23X, MAIN_L23X),
    ('music_xml_generator.py', MARK_L23X, MUSIC_XML_L23X),
    ('autocrop.py', MARK_L23O3, AUTOCROP_L23O3),
    ('main.py', MARK_L23O3, MAIN_L23O3),
    ('relieur.py', 'Melodraft L23n, L23o3', RELIEUR_L23O3),
    ('simple_logging.py', MARK_L27, SIMPLE_LOGGING_L27),
    ('staff_parsing.py', MARK_L27, STAFF_PARSING_L27),
    ('main.py', MARK_L27, MAIN_L27),
    ('main.py', MARK_L23O5, MAIN_L23O5),
    ('transformer/vocabulary.py', MARK_L23O6, VOCABULARY_L23O6),
    ('main.py', 'def is_footnote(', MAIN_L23O6),
    ('staff_parsing.py', MARK_L23O6, STAFF_PARSING_L23O6),
    ('main.py', MARK_L32, MAIN_L32),
    ('title_detection.py', MARK_L33, TITLE_DETECTION_L33),
    ('music_xml/model.py', MARK_L33, MODEL_L33),
    ('music_xml/writer.py', MARK_L33, WRITER_L33),
    ('music_xml_generator.py', MARK_L33, MUSIC_XML_L33),
    ('autocrop.py', MARK_L36, AUTOCROP_L36),
    ('main.py', MARK_L36, MAIN_L36),
    ('number_recognition.py', MARK_L36, NUMBERS_L36),
    ('autocrop.py', 'def on_white(', AUTOCROP_L38B),
    ('measure_reader.py', MARK_L42, MEASURE_READER),
    ('printed_signs.py', MARK_L42, PRINTED_SIGNS),
    ('transformer/decoder_inference.py', MARK_L42, DECODER_L42),
    ('transformer/staff2score.py', MARK_L42, STAFF2SCORE_L42),
    ('staff_parsing.py', MARK_L42, STAFF_PARSING_L42),
    ('main.py', MARK_L42, MAIN_L42),
    ('main.py', MARK_L43C, MAIN_L43C),
    ('relieur.py', 'Melodraft L43c', RELIEUR_L43C),
    ('staffs_together.py', MARK_L44, STAFFS_TOGETHER),
    ('staff_parsing.py', MARK_L44, STAFF_PARSING_L44),
    ('main.py', MARK_L44, MAIN_L44),
    ('long_rests.py', MARK_L44B, LONG_RESTS),
    ('staff_parsing.py', MARK_L44B, STAFF_PARSING_L44B),
    ('number_recognition.py', MARK_L44B, NUMBERS_L44B),
    ('music_xml/builder.py', MARK_L44B, BUILDER_L44B),
    ('music_xml/writer.py', MARK_L44B, WRITER_L44B),
    ('exercises.py', MARK_L42C, EXERCISES),
    ('staff_parsing.py', MARK_L42C, STAFF_PARSING_L42C),
    ('number_recognition.py', 'Melodraft L42c', NUMBERS_L42C),
    ('music_xml/model.py', 'Melodraft L42c', MODEL_L42C),
    ('music_xml/builder.py', MARK_L42C, BUILDER_L42C),
    ('music_xml/writer.py', MARK_L42C, WRITER_L42C),
    ('music_xml_generator.py', MARK_L42C, MUSIC_XML_L42C),
    ('relieur.py', MARK_L42C, RELIEUR_L42C),
    ('printed_texts.py', MARK_L35B, PRINTED_TEXTS),
    ('fingerings.py', MARK_L35B, FINGERINGS),
    ('staff_parsing.py', MARK_L35B, STAFF_PARSING_L35B),
    ('main.py', MARK_L35B, MAIN_L35B),
    ('music_xml/model.py', 'Melodraft L35b', MODEL_L35B),
    ('music_xml/builder.py', MARK_L35B, BUILDER_L35B),
    ('music_xml/writer.py', MARK_L35B, WRITER_L35B),
    ('hidden_staffs.py', MARK_L32B, HIDDEN_STAFFS),
    ('printed_texts.py', MARK_L32B, PRINTED_TEXTS_L32B),
    ('staff_parsing.py', MARK_L32B, STAFF_PARSING_L32B),
    ('system_repair.py', MARK_L32B, SYSTEM_REPAIR_L32B),
    ('main.py', MARK_L32B, MAIN_L32B),
    ('movements.py', MARK_L50, MOVEMENTS),
    ('transformer/decoder_inference.py', MARK_L50, DECODER_L50),
    ('exercises.py', MARK_L50, EXERCISES_L50),
    ('title_detection.py', MARK_L50, TITLE_DETECTION_L50),
    ('hidden_staffs.py', MARK_L50, HIDDEN_STAFFS_L50),
    ('printed_texts.py', MARK_L50, PRINTED_TEXTS_L50),
    ('staff_parsing.py', MARK_L50, STAFF_PARSING_L50),
    ('music_xml/mapping.py', MARK_L50, MAPPING_L50),
    ('music_xml/builder.py', MARK_L50, BUILDER_L50),
    ('music_xml/passes.py', MARK_L50, PASSES_L50),
    ('music_xml_generator.py', MARK_L50, MUSIC_XML_L50),
    ('main.py', MARK_L50, MAIN_L50),
    ('divided.py', MARK_L51, DIVIDED),
    ('hidden_staffs.py', MARK_L51, HIDDEN_STAFFS_L51),
    ('staffs_together.py', MARK_L51, STAFFS_TOGETHER_L51),
    ('movements.py', MARK_L51, MOVEMENTS_L51),
    ('printed_texts.py', MARK_L51, PRINTED_TEXTS_L51),
    ('title_detection.py', MARK_L51, TITLE_DETECTION_L51),
    ('music_xml_generator.py', MARK_L51, MUSIC_XML_L51),
    ('staff_parsing.py', MARK_L51, STAFF_PARSING_L51),
    ('main.py', MARK_L51, MAIN_L51),
    ('parts_after.py', MARK_L59, PARTS_AFTER),
    ('printed_texts.py', MARK_L59, PRINTED_TEXTS_L59),
    ('staff_parsing.py', MARK_L59, STAFF_PARSING_L59),
    ('main.py', MARK_L59, MAIN_L59),
    ('lyrics.py', MARK_L23Y, LYRICS),
    ('printed_texts.py', MARK_L23Y, PRINTED_TEXTS_L23Y),
    ('staff_parsing.py', MARK_L23Y, STAFF_PARSING_L23Y),
    ('music_xml/builder.py', MARK_L23Y, BUILDER_L23Y),
    ('music_xml/writer.py', MARK_L23Y, WRITER_L23Y),
    ('staff_detection.py', MARK_L23W2, STAFF_DETECTION_L23W2),
    ('relieur.py', 'staffsgone', RELIEUR_L23W2),
    ('main.py', MARK_L23W2, MAIN_L23W2),
    ('autocrop.py', MARK_L60, AUTOCROP_L60),
    ('two_pages.py', MARK_L60, TWO_PAGES),
    ('main.py', MARK_L60, MAIN_L60),
    ('parts_after.py', 'dict.fromkeys(self.left)', PARTS_AFTER_L60),
    ('title_detection.py', MARK_L23M4, TITLE_DETECTION_L23M4),
    ('title_detection.py', MARK_L23X2, TITLE_DETECTION_L23X2),
    ('divided.py', MARK_L23X2, DIVIDED_L23X2),
    ('tuplets_by_time.py', MARK_L62, TUPLETS_BY_TIME),
    ('staff_parsing.py', MARK_L62, STAFF_PARSING_L62),
    ('transformer/vocabulary.py', MARK_L62, VOCABULARY_L62),
    ('tablature.py', MARK_L61, TABLATURE),
    ('main.py', MARK_L61, MAIN_L61),
    ('staff_parsing.py', 'Melodraft L61', STAFF_PARSING_L61),
    ('transformer/staff2score.py', 'Melodraft L61', STAFF2SCORE_L61),
    ('transformer/decoder_inference.py', 'Melodraft L61', DECODER_L61),
    ('staff_parsing.py', MARK_L23N2, STAFF_PARSING_L23N2),
    ('music_xml/builder.py', MARK_L23N2, BUILDER_L23N2),
    ('music_xml/writer.py', MARK_L23N2, WRITER_L23N2),
    ('printed_marks.py', MARK_L35, PRINTED_MARKS),
    ('staff_parsing.py', MARK_L35, STAFF_PARSING_L35),
    ('music_xml/model.py', MARK_L35, MODEL_L35),
    ('music_xml/builder.py', MARK_L35, BUILDER_L35),
    ('music_xml/writer.py', MARK_L35, WRITER_L35),
]


def main() -> None:
    if len(sys.argv) > 1:
        folder = sys.argv[1]
    else:
        spec = importlib.util.find_spec('homr')
        if spec is None or spec.origin is None:
            sys.exit('homr is not installed')
        folder = os.path.dirname(spec.origin)
    for name, mark, replacements in STEPS:
        path = os.path.join(folder, name)
        if isinstance(replacements, str):
            with open(path, 'w', encoding='utf-8', newline='\n') as f:
                f.write(replacements)
            print(path, 'written')
            continue
        with open(path, encoding='utf-8', newline='') as f:
            raw = f.read()
        newline = '\r\n' if '\r\n' in raw else '\n'
        text = raw.replace('\r\n', '\n')
        if mark in text:
            print(path, 'has the change already:', mark)
            continue
        for old, new in replacements:
            if text.count(old) != 1:
                sys.exit(f'{path}: expected one of {old.splitlines()[0]!r}, found {text.count(old)}')
            text = text.replace(old, new)
        with open(path, 'w', encoding='utf-8', newline='') as f:
            f.write(text.replace('\n', newline))
        print(path, 'changed')


if __name__ == '__main__':
    main()
