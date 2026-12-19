import sys, zipfile
z = zipfile.ZipFile(sys.argv[1]); n = [x for x in z.namelist() if x.endswith('.xml') and not x.startswith('META-INF')][0]
open(sys.argv[2],'wb').write(z.read(n))
