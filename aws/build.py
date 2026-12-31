"""Makes the program that runs on AWS out of a copy of this repository: the server, the rules and the pages in one zip.
The small deployer in template.yaml fetches the repository and calls build(). Try it here with: python3 aws/build.py out.zip"""
import gzip, hashlib, io, json, pathlib, re, sys, zipfile

TYPES = {'.json': 'application/json', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json'}


def build(root, version, firebase=False):
    """firebase: only the pages, exactly as they are on GitHub Pages; sign-in and data stay in Firebase (pages-only.yaml)."""
    root = pathlib.Path(root); web = root / 'web'; files = {}; out = io.BytesIO()
    real = json.loads((root / 'aws/site.json').read_text())['real']
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        def add(name, data):
            i = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)); i.external_attr = 0o644 << 16; i.compress_type = zipfile.ZIP_DEFLATED; z.writestr(i, data)
        for f in [root / 'aws/server/pages.mjs'] if firebase else sorted((root / 'aws/server').glob('*.mjs')): add(f.name, f.read_bytes())
        if not firebase: add('database.rules.json', (root / 'database.rules.json').read_bytes())
        pages = {str(f.relative_to(web)): f for f in sorted(web.rglob('*')) if f.is_file() and f.suffix in TYPES and f.suffix != '.json'}
        if not real: pages = {n: f for n, f in pages.items() if n.startswith('test/')}
        if firebase:
            for d in ('', 'test/') if real else ('test/',): pages[d + 'database.rules.json'] = root / 'database.rules.json'
        else:
            pages['copy.html'] = root / 'aws/copy.html'; pages['client.js'] = root / 'aws/client.js'; pages.setdefault('setup.js', web / 'setup.js')
        for n, f in pages.items():
            d = (root / 'aws/client.js' if n.endswith('vendor/firebase.min.js') and not firebase else f).read_bytes()
            if n.endswith('.html'):
                # A version on each address stops a browser from mixing a new page with old code, as in pages.yml.
                t, k = re.subn(r'(<script src="[a-z/.-]+\.js)"', r'\1?v=' + version[:10] + '"', d.decode())
                if k != t.count('<script src='): raise ValueError('a script without a version in ' + n)
                d = t.encode()
            gz = f.suffix != '.png'; at = hashlib.sha256(d).hexdigest()[:20]
            files[n] = {'at': at, 'tag': at, 'type': TYPES[f.suffix], 'gz': gz}
            if 'site/' + at not in z.namelist(): add('site/' + at, gzip.compress(d, 9, mtime=0) if gz else d)
        add('site/files.json', json.dumps({'real': real, 'version': version, 'files': files}))
    return out.getvalue()


if __name__ == '__main__':
    pathlib.Path(sys.argv[1]).write_bytes(build(pathlib.Path(__file__).resolve().parent.parent, sys.argv[2] if len(sys.argv) > 2 else 'local00000', 'pages-only' in sys.argv))
