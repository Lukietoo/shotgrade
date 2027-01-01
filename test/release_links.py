"""Build both release ZIPs into a temporary folder and check that every relative
Markdown link or image in the zipped docs points at a file inside the same ZIP.
Requires a production build (npm run build). Standard library only."""
import re, subprocess, sys, tempfile, zipfile
from pathlib import Path, PurePosixPath
root = Path(__file__).resolve().parents[1]
LINK = re.compile(r'!?\[[^\]]*\]\(([^)\s]+)\)')
failures = []
with tempfile.TemporaryDirectory() as out:
    subprocess.run([sys.executable, str(root / 'scripts' / 'package_release.py'), '--output', out], check=True, stdout=subprocess.DEVNULL)
    archives = sorted(Path(out).glob('*.zip'))
    assert len(archives) == 2, archives
    for archive in archives:
        with zipfile.ZipFile(archive) as z:
            names = set(z.namelist())
            for name in sorted(n for n in names if n.endswith('.md')):
                text = z.read(name).decode('utf-8')
                for target in LINK.findall(text):
                    if re.match(r'^[a-z][a-z0-9+.-]*:', target, re.I) or target.startswith('#'):
                        continue
                    path = target.split('#', 1)[0]
                    resolved = str(PurePosixPath(name).parent / path)
                    parts = []
                    for part in resolved.split('/'):
                        if part == '..' and parts:
                            parts.pop()
                        elif part not in ('', '.'):
                            parts.append(part)
                    if '/'.join(parts) not in names:
                        failures.append(f'{archive.name}: {name} links to missing {target}')
for line in failures:
    print('FAIL', line)
if failures:
    sys.exit(1)
print('PASS every relative link in the release ZIP docs resolves inside its ZIP')
