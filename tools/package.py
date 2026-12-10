"""Prepare Foundry release assets locally. Never commits, uploads, or publishes.

Writes dist/<id>-<version>.zip (everything Foundry loads, under a <id>/ folder), dist/system.json and
dist/SHA256SUMS.txt. With --release it first checks that system.json points its manifest and download at
this version's GitHub release.
"""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.parse import urlparse
from zipfile import ZipFile, ZIP_DEFLATED

parser = argparse.ArgumentParser()
parser.add_argument('--release', action='store_true', help='Require publishable GitHub manifest/download URLs')
args = parser.parse_args()
root = Path(__file__).resolve().parent.parent
manifest_bytes = (root / 'system.json').read_bytes()
manifest = json.loads(manifest_bytes)
filename = f"{manifest['id']}-{manifest['version']}.zip"
if args.release:
    repo = manifest.get('url', '').rstrip('/')
    parsed = urlparse(repo)
    if parsed.scheme != 'https' or parsed.netloc != 'github.com' or len(parsed.path.strip('/').split('/')) != 2:
        raise SystemExit('Set system.json url to the real HTTPS GitHub repository URL.')
    expected = {
        'manifest': f'{repo}/releases/latest/download/system.json',
        'download': f"{repo}/releases/download/v{manifest['version']}/{filename}",
    }
    for key, value in expected.items():
        if manifest.get(key) != value:
            raise SystemExit(f'Update system.json {key} to {value}')

# The compendium packs' LevelDB lock and log files are made by a running Foundry, and the
# plain-text sources in packs/_source are only read by tools/build-packs.mjs.
SKIP_IN_PACKS = {'LOCK', 'LOG', 'LOG.old'}
destination = root / 'dist' / filename
destination.parent.mkdir(exist_ok=True)
files = [root / name for name in ('system.json', 'README.md', 'LICENSE')]
for folder in ('LICENSES', 'scripts', 'module', 'templates', 'styles', 'lang', 'assets', 'packs', 'vendor'):
    for p in (root / folder).rglob('*'):
        if not p.is_file():
            continue
        rel = p.relative_to(root).as_posix()
        if folder == 'packs' and (p.name in SKIP_IN_PACKS or rel.startswith('packs/_source/')):
            continue
        files.append(p)
files.sort(key=lambda p: p.relative_to(root).as_posix())
with ZipFile(destination, 'w', ZIP_DEFLATED) as archive:
    for path in files:
        archive.write(path, f"{manifest['id']}/{path.relative_to(root).as_posix()}")
with ZipFile(destination) as archive:
    assert archive.testzip() is None
    assert archive.read(f"{manifest['id']}/system.json") == manifest_bytes
    names = set(archive.namelist())
    for path in manifest['esmodules'] + manifest['styles'] + [i['path'] for i in manifest['languages']]:
        assert f"{manifest['id']}/{path}" in names, path
    for pack in manifest.get('packs', []):
        assert f"{manifest['id']}/{pack['path']}/CURRENT" in names, pack['path']
    assert all(n.startswith(manifest['id'] + '/') and '..' not in n.split('/') for n in names)
manifest_path = destination.parent / 'system.json'
manifest_path.write_bytes(manifest_bytes)
checksums = destination.parent / 'SHA256SUMS.txt'
checksums.write_text(''.join(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n'
                             for p in [manifest_path, destination]), encoding='utf-8')
print(f'Prepared {destination} ({len(files)} files), system.json, and SHA256SUMS.txt. Nothing uploaded.')
