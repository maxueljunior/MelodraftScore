# Item L23d: a small change to homr 1.0.0 (AGPL-3.0, https://github.com/liebharc/homr), applied after pip installs it:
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
import importlib.util
import os
import sys

MARK = '# Melodraft L23d'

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


def main() -> None:
    if len(sys.argv) > 1:
        folder = sys.argv[1]
    else:
        spec = importlib.util.find_spec('homr')
        if spec is None or spec.origin is None:
            sys.exit('homr is not installed')
        folder = os.path.dirname(spec.origin)
    path = os.path.join(folder, 'staff_parsing.py')
    with open(path, encoding='utf-8', newline='') as f:
        raw = f.read()
    newline = '\r\n' if '\r\n' in raw else '\n'
    text = raw.replace('\r\n', '\n')
    if MARK in text:
        print(path, 'has the change already')
        return
    for old, new in REPLACEMENTS:
        if text.count(old) != 1:
            sys.exit(f'{path}: expected one of {old.splitlines()[0]!r}, found {text.count(old)}')
        text = text.replace(old, new)
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(text.replace('\n', newline))
    print(path, 'changed')


if __name__ == '__main__':
    main()
