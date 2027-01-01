"""Create source and offline portable release ZIPs from a verified production build."""
from pathlib import Path
import argparse, json, zipfile
root=Path(__file__).resolve().parents[1]
ap=argparse.ArgumentParser()
ap.add_argument('--output',type=Path,default=root.parent/'release')
args=ap.parse_args()
out=args.output.resolve();out.mkdir(parents=True,exist_ok=True)
ver=json.loads((root/'package.json').read_text())['version']
docs=sorted(p for p in root.glob('*.md') if p.name!='HANDOFF.md')+[root/'QUICKSTART.txt',root/'start.py']
source=out/f'ShotGrade-v{ver}-source.zip';portable=out/f'ShotGrade-v{ver}-local-build.zip'
def add(z,p,base,parent):
 if p.is_file() and '__pycache__' not in p.parts and p.suffix!='.pyc':z.write(p,base/p.relative_to(parent))
with zipfile.ZipFile(source,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 paths=docs+[root/x for x in ['package.json','package-lock.json','index.html','vite.config.js','.gitignore']]
 paths += [p for d in ['src','scripts','test','docs','public/samples','public/licenses'] for p in (root/d).rglob('*') if p.is_file()]
 for p in paths:add(z,p,Path('ShotGrade'),root)
dist=root/'dist'
assert (dist/'index.html').is_file() and (dist/'models/pose_landmarker_lite.task').is_file(),'Run npm run build with local model assets first'
with zipfile.ZipFile(portable,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 for p in dist.rglob('*'):add(z,p,Path('ShotGrade-local'),dist)
 for p in docs:add(z,p,Path('ShotGrade-local'),root)
 # README's cover image and demo video.
 for p in (root/'docs').rglob('*'):add(z,p,Path('ShotGrade-local'),root)
for path in [source,portable]:
 with zipfile.ZipFile(path) as z:
  assert z.testzip() is None, path
  print(path.name,path.stat().st_size,'bytes,',len(z.namelist()),'files; CRC pass')
