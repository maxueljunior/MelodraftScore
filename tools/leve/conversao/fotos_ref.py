# Item L23d2: fixes the transcriptions of sheet-music-photos (https://github.com/liebharc/sheet-music-photos, cloned to
# .cache/conversao/photos as in L23d) which don't match their page, and writes them to .cache/conversao/photos-ref/<id>/
# page.musicxml (the others are not copied: use the dataset's).
#   python -I tools/leve/conversao/fotos_ref.py
#
# "Mister Gallagher and Mister Shean" (commit e03314b): the first measure of page 3 (the voice's "Shean", a half note)
# is the last measure of the transcription of page 2, and missing from page 3's. On the scans page 2 ends with
# "Why Mis-ter" and page 3 starts with "Shean" (docs/LEVE-REGISTRO.md, L23d2). So homr's reading of page 3 had one
# measure more than the transcription, and every measure after it was compared with the wrong one (27.5% by
# measure); page 2's had one less (95.8%). The measure goes from the end of page 2 to the start of page 3, with page 3's key, time and
# clefs; the divisions are the same in both files (10080).
import copy
import os
import sys
import xml.etree.ElementTree as ET

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '.cache', 'conversao')
SCANS = os.path.join(ROOT, 'photos', 'scans')
OUT = os.path.join(ROOT, 'photos-ref')
GALLAGHER = 'own-mister-gallagher-and-mister-shean-p'


def load(page_id: str) -> ET.ElementTree:
    return ET.parse(os.path.join(SCANS, page_id, 'page.musicxml'))


def save(tree: ET.ElementTree, page_id: str) -> None:
    folder = os.path.join(OUT, page_id)
    os.makedirs(folder, exist_ok=True)
    ET.indent(tree)
    tree.write(os.path.join(folder, 'page.musicxml'), encoding='utf-8', xml_declaration=True)
    print('written', os.path.join(folder, 'page.musicxml'))


def divisions(part: ET.Element) -> set[str]:
    return {d.text or '' for d in part.iter('divisions')}


def gallagher_p2_p3() -> None:
    p2, p3 = load(GALLAGHER + '2'), load(GALLAGHER + '3')
    parts2, parts3 = p2.getroot().findall('part'), p3.getroot().findall('part')
    if len(parts2) != len(parts3) or any(divisions(a) != divisions(b) for a, b in zip(parts2, parts3)):
        sys.exit('the parts of pages 2 and 3 changed: check the dataset')
    for part2, part3 in zip(parts2, parts3):
        measures2, measures3 = part2.findall('measure'), part3.findall('measure')
        if len(measures2) != 18 or len(measures3) != 16:  # as in commit e03314b
            sys.exit('the measures of pages 2 and 3 changed: check the dataset')
        moved = copy.deepcopy(measures2[-1])
        part2.remove(measures2[-1])
        first = measures3[0]
        attributes = first.find('attributes')
        for old in moved.findall('attributes'):
            moved.remove(old)
        if attributes is not None:
            first.remove(attributes)
            moved.insert(0, attributes)
        part3.insert(list(part3).index(first), moved)
        for number, measure in enumerate(part3.findall('measure'), start=1):
            measure.set('number', str(number))
    save(p2, GALLAGHER + '2')
    save(p3, GALLAGHER + '3')


if __name__ == '__main__':
    gallagher_p2_p3()
