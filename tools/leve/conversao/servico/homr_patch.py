# Items L23d, L23d3, L23m and others: small changes to homr 1.0.0 (AGPL-3.0, https://github.com/liebharc/homr), applied after
# pip installs it (L23m's, L23n's and L23o's are at the end: the page of a photo straightened, the title and composer,
# where each page begins, how sure homr was of each note; L23w's, the dots of a screen; and L23x's, the parts' names;
# L27's, how far it is, said as it goes; L23o5's, the staffs of the other side of the sheet; and L32's, where a system ends):
#   python -I homr_patch.py [<the homr package folder>]     (without the folder: the homr this Python imports)
#
# Why (docs/LEVE-REGISTRO.md, L23d): when a staff is hidden in some systems of a page, homr reads the staffs across
# systems as parts (staff_parsing._assign_parts), but only if each smaller system fits into the largest one in one way.
# A lead sheet whose bass staff is hidden after the intro (the "All Dudes" demo: systems of 2, 2, 1, 1... single
# staffs) fits both ways, so homr read every staff as a system of its own, one after the other: the bass of the intro
# came after the melody, and the piano had 48 measures instead of 37 (16% of the notes by measure). The change: when
# the fit is not unique, the staffs of a smaller system take the slots whose staffs in the largest systems start with
# the same clef (each staff is read once; the reading is kept for the parts). If the clefs don't decide either, homr
# goes on as before.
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

HELPERS_AFTER = '''def _leading_signs(symbols: list[EncodedSymbol], prefixes: tuple[str, ...]) -> list[EncodedSymbol]:'''

HELPERS = '''def _leading_clefs(symbols: list[EncodedSymbol]) -> tuple[str, ...]:  # Melodraft L23d
    return tuple(s.rhythm for s in _leading_signs(symbols, ("clef",)) if s.rhythm != "chord")


def _assign_parts_by_clef(  # Melodraft L23d
    staffs: list[MultiStaff], read: Callable[[Staff], list[EncodedSymbol]]
) -> list[tuple[int, ...]] | None:
    """
    Like _assign_parts, for systems which fit into the largest system in more than one
    way, e.g. a lead sheet whose bass staff is hidden after the intro: their staffs take
    the slots whose staffs in the largest systems start with the same clef. None if that
    isn't unique either.
    """
    layouts = {_layout(row) for row in staffs}
    largest = max(layouts, key=len)
    if any(len(layout) == len(largest) and layout != largest for layout in layouts):
        return None
    slot_clefs: list[set[tuple[str, ...]]] = [set() for _ in largest]
    for row in staffs:
        if _layout(row) == largest:
            for slot, staff in enumerate(row.staffs):
                slot_clefs[slot].add(_leading_clefs(read(staff)))
    result = []
    for row in staffs:
        layout = _layout(row)
        if layout == largest:
            result.append(tuple(range(len(largest))))
            continue
        clefs = [_leading_clefs(read(staff)) for staff in row.staffs]
        matches = [
            slots
            for slots in itertools.combinations(range(len(largest)), len(layout))
            if all(largest[slot] == grand for slot, grand in zip(slots, layout, strict=True))
            and all(clef in slot_clefs[slot] for slot, clef in zip(slots, clefs, strict=True))
        ]
        if len(matches) != 1:
            return None
        result.append(matches[0])
    return result


'''

REPLACEMENTS = [
    # Callable for the type of read()
    ('import itertools\nimport math\n', 'import itertools\nimport math\nfrom collections.abc import Callable  # Melodraft L23d\n'),
    (HELPERS_AFTER, HELPERS + HELPERS_AFTER),
    # Each staff is read once, also when the clefs are needed to assign the parts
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
        if assigned is None and selected_staff < 0:  # Melodraft L23d
            assigned = _assign_parts_by_clef(staffs, read)
            if assigned is not None:
                eprint("Staffs are hidden in some systems, told apart by their clefs:", assigned)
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


def between_systems(staffs: list[Staff], pairs: list[tuple[int, int]], same: list[bool], gray: NDArray) -> list[int]:
    """Which of the pairs taken for staffs of one system are the last staff of one and the first of the next."""
    if sum(same) < 2:  # noqa: PLR2004
        return []
    ends = [(staff.min_x, float(np.mean(staff.grid[0].y))) for staff in staffs]
    slopes = [(a[0] - b[0]) / (a[1] - b[1]) for i, a in enumerate(ends) for b in ends[:i] if abs(a[1] - b[1]) > 1]
    slope = float(np.median(slopes)) if slopes else 0.0
    edge = (slope, float(np.median([x - slope * y for x, y in ends])))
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
    return staff_relations.group_staffs(staffs, pairs, probabilities)
'''),
]

# (file, the text which says the change is there already, its replacements), in this order
STEPS = [
    ('staff_parsing.py', 'def _assign_parts_by_clef(', REPLACEMENTS),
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
