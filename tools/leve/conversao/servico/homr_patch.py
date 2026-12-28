# Items L23d, L23d3, L23m and others: small changes to homr 1.0.0 (AGPL-3.0, https://github.com/liebharc/homr), applied after
# pip installs it (L23m's, L23n's and L23o's are at the end: the page of a photo straightened, the title and composer,
# where each page begins, how sure homr was of each note; L23w's, the dots of a screen; and L23x's, the parts' names;
# L27's, how far it is, said as it goes; L23o5's, the staffs of the other side of the sheet; L32's, where a system ends;
# L33's, the tempo printed over the first staff; L36's, the light on the page, and a page held at an angle; L42's, the
# measures which do not fill their time, read again; L43c's, the time signature a score goes on in; L44's, the
# measures left blank in one staff, and the two hands of a piano whose brace can't be seen; L44b's, the rests of many
# measures; and L42c's, the numbers of a book of exercises and the C of a time signature):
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

# (file, the text which says the change is there already, its replacements), in this order; a text instead of the
# replacements is a new file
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
