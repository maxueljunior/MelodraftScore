# Items L23d and L23d3: two small changes to homr 1.0.0 (AGPL-3.0, https://github.com/liebharc/homr), applied after pip
# installs it:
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

# (file, the text which says the change is there already, its replacements), in this order
STEPS = [
    ('staff_parsing.py', 'def _assign_parts_by_clef(', REPLACEMENTS),
    ('staff_parsing.py', MARK_L23D3, STAFF_PARSING_L23D3),
    ('main.py', MARK_L23D3, MAIN_L23D3),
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
