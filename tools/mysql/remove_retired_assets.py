"""Delete only the explicit retired Slide 22 code paths after the new API is live."""
import json,os,re,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[2]
paths=json.loads((root/'tools/mysql/retired-slide22-files.json').read_text())
assert len(paths)==25 and len(set(paths))==len(paths)
for path in paths:
    assert re.fullmatch(r'(?:backend/src/)?[a-z0-9-]+\.(?:php|js|css)',path),path
    assert not (root/path).exists(),path
commands=['set cmd:fail-exit yes','set ftp:ssl-allow yes','set ftp:ssl-force yes','set ftp:ssl-protect-data yes','set ssl:verify-certificate yes','set net:max-retries 2','set net:timeout 20']
commands += ['rm -f /htdocs/'+path for path in paths]
commands += ['bye']
subprocess.run(['lftp','-u',os.environ['FTP_USER']+','+os.environ['FTP_PASS'],'ftp://'+os.environ['FTP_HOST']],input='\n'.join(commands)+'\n',text=True,check=True)
print('Removed 25 retired Slide 22 code assets; server configuration and other modules unchanged.')
