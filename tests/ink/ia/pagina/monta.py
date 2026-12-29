"""python3 tests/ink/ia/pagina/monta.py <saída.html>: a página das pessoas num arquivo só.
glifos.json: contornos da fonte Leland (MuseScore, SIL Open Font License 1.1), uma unidade por espaço da pauta."""
import base64, os, sys, json
d = os.path.dirname(os.path.abspath(__file__)); r = lambda p, m='r': open(os.path.join(d, p), m).read()
t = r('molde.html').replace('/*FONTE*/', base64.b64encode(r('../../../../leve/src/fonts/archivo-latin-wdth-normal.woff2', 'rb')).decode())
t = t.replace('/*GLIFOS*/', r('glifos.json').strip()).replace('/*COMPASSOS*/', json.dumps(json.loads(r('compassos.json')), separators=(',', ':')))
open(sys.argv[1], 'w').write(t); print(len(t))
