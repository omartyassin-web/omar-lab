"""Publishable Android release assets. Usage: python make_update.py new_android.html [version]"""
import datetime, hashlib, json, pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent
source = pathlib.Path(sys.argv[1])
version = int(sys.argv[2]) if len(sys.argv) > 2 else int(datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=3))).strftime('%Y%m%d%H%M'))
html = source.read_bytes()
marker = f'<meta name="omar-lab-version" content="{version}">'.encode()
if re.search(rb'<meta name="omar-lab-version" content="\d+">', html):
    html = re.sub(rb'<meta name="omar-lab-version" content="\d+">', marker, html, count=1)
else:
    html, count = re.subn(rb'(<head\b[^>]*>)', lambda m: m[0] + b'\n' + marker, html, count=1, flags=re.I)
    if count != 1: raise ValueError("HTML head not found")
if b'__omarSafeToUpdate' not in html or not html.rstrip().lower().endswith(b'</html>'):
    raise ValueError("The release updater or ending HTML tag is missing")
manifest = (json.dumps(dict(version=version, bytes=len(html), sha256=hashlib.sha256(html).hexdigest())) + '\n').encode()
for name in ('update', 'docs/app-update', 'app/src/main/assets'):
    dest = root / name
    dest.mkdir(parents=True, exist_ok=True)
    (dest / 'index.html').write_bytes(html)
    (dest / 'version.json').write_bytes(manifest)
print(f'Android release {version}, {len(html)} bytes; all three copies synchronized.')
