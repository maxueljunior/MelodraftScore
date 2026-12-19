import sys, xml.etree.ElementTree as ET
out = sys.argv[1]; pages = sys.argv[2:]
base = ET.parse(pages[0]); root = base.getroot()
parts = root.findall('part')
for pg in pages[1:]:
    r = ET.parse(pg).getroot()
    for i, p in enumerate(r.findall('part')):
        if i < len(parts):
            for m in p.findall('measure'): parts[i].append(m)
base.write(out)
print(out, [len(p.findall('measure')) for p in parts])
