"""Run a portable or source build through its loopback-only launch entry point."""
import subprocess, sys, urllib.request, urllib.error
from pathlib import Path
root=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
p=subprocess.Popen([sys.executable,str(root/'start.py'),'--port','0','--no-open'],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
try:
 line=p.stdout.readline().strip();assert line.startswith('ShotGrade ready: http://127.0.0.1:'),line
 url=line.split('ready: ',1)[1]
 with urllib.request.urlopen(url,timeout=10) as response:assert '<title>ShotGrade' in response.read().decode()
 for path in ['models/pose_landmarker_lite.task','models/efficientdet_lite0.tflite','samples/above-head-shot.webm','samples/dribble-shot-hd.webm','samples/ATTRIBUTION.txt']:
  with urllib.request.urlopen(urllib.request.Request(url+path,method='HEAD'),timeout=10) as response:assert response.status==200
 try:urllib.request.urlopen(urllib.request.Request(url,headers={'Host':'not-local.example'}),timeout=10)
 except urllib.error.HTTPError as exc:assert exc.code==400
 else:raise AssertionError('Unexpected host accepted')
 try:urllib.request.urlopen(url+'samples/',timeout=10)
 except urllib.error.HTTPError as exc:assert exc.code==403
 else:raise AssertionError('Directory listing enabled')
 print('PASS loopback-only launcher, model/sample assets, host guard, directory listing disabled')
finally:
 p.terminate()
 try:p.wait(timeout=5)
 except subprocess.TimeoutExpired:p.kill();p.wait()
