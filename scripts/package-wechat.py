from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import hashlib
import json

root = Path('build/black-white-sudoku-wechat-1.0.1')
manifest = json.loads((root / 'manifest.json').read_text())
for name, entry in manifest['files'].items():
    data = (root / name).read_bytes()
    assert len(data) == entry['bytes'] and hashlib.sha256(data).hexdigest() == entry['sha256'], name
out = Path('artifacts')
out.mkdir(exist_ok=True)
archive = out / (root.name + '.zip')
with ZipFile(archive, 'w', compression=ZIP_DEFLATED, compresslevel=9) as z:
    for path in sorted(root.rglob('*')):
        if path.is_file():
            info = ZipInfo((Path(root.name) / path.relative_to(root)).as_posix(), (2026, 12, 14, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            z.writestr(info, path.read_bytes())
with ZipFile(archive) as z:
    assert z.testzip() is None
    assert json.loads(z.read(root.name + '/manifest.json')) == manifest
digest = hashlib.sha256(archive.read_bytes()).hexdigest()
(out / (archive.name + '.sha256')).write_text(digest + '  ' + archive.name + '\n')
print(f'Packaged {archive}: {archive.stat().st_size} bytes; SHA256 {digest}')
