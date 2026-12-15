#!/usr/bin/env python3
"""Regenerates sw.js with the full asset list and a content hash version.
Run after changing any file:  python3 build.py"""
import hashlib, json, os
ROOT = os.path.dirname(os.path.abspath(__file__))
INCLUDE = ['index.html', 'manifest.webmanifest', 'sw.template.js', 'css', 'js', 'games', 'vendor', 'fonts', 'icons']
files = []
for item in INCLUDE:
    p = os.path.join(ROOT, item)
    if os.path.isfile(p): files.append(item)
    else:
        for dp, _, fns in os.walk(p):
            for fn in sorted(fns):
                files.append(os.path.relpath(os.path.join(dp, fn), ROOT).replace(os.sep, '/'))
files.sort()
h = hashlib.sha256()
for f in files:
    with open(os.path.join(ROOT, f), 'rb') as fh: h.update(f.encode()); h.update(fh.read())
ver = h.hexdigest()[:10]
assets = ['./'] + ['./' + f for f in files if f != 'sw.template.js']
tpl = open(os.path.join(ROOT, 'sw.template.js')).read()
out = tpl.replace('__VERSION__', ver).replace('__ASSETS__', json.dumps(assets, indent=2))
open(os.path.join(ROOT, 'sw.js'), 'w').write(out)
print(f'sw.js: {len(assets)} dosya, sürüm {ver}')
