from pathlib import Path
import hashlib
root=Path(__file__).resolve().parents[1]
errors=[]
rows=(root/'app/SHA256SUMS').read_text('utf8').splitlines()
for line in rows:
    expected,name=line.split('  ',1)
    path=root/name
    if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest()!=expected:
        errors.append(name)
if errors:
    raise SystemExit('Missing or modified: '+', '.join(errors))
print('Files verified:',len(rows))
