import csv, io, json, re, shutil
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

SOURCE = 'https://storage.data.gov.my/dictionaries/postcodes.csv'
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '_site'

def parse(raw):
    reader = csv.DictReader(io.StringIO(raw.decode('utf-8-sig')))
    required = {'state', 'city', 'postcode'}
    if not required.issubset(reader.fieldnames or []):
        raise ValueError('Unexpected government dataset columns')
    rows = set()
    for row in reader:
        state, city, code = ((row[k] or '').strip() for k in ('state','city','postcode'))
        if not state or not city or not re.fullmatch(r'[0-9]{1,5}', code):
            raise ValueError(f'Invalid postcode record: {row!r}')
        rows.add((state, city, code.zfill(5)))
    if not rows:
        raise ValueError('Empty dataset; refusing to publish')
    return [dict(state=s, city=c, postcode=p) for s,c,p in sorted(rows, key=lambda r:(r[0].casefold(),r[1].casefold(),r[2]))]

def main():
    with urlopen(Request(SOURCE, headers={'User-Agent':'Averix-postcode-directory/1.0'}), timeout=60) as res:
        raw = res.read()
    rows = parse(raw)
    OUT.mkdir(exist_ok=True)
    shutil.copyfile(ROOT/'site'/'index.html', OUT/'index.html')
    shutil.copyfile(ROOT/'site'/'credits.html', OUT/'credits.html')
    (OUT/'postcodes.json').write_text(json.dumps(rows, ensure_ascii=False, separators=(',',':')), encoding='utf-8')
    meta = {'source':SOURCE,'catalogue':'https://data.gov.my/data-catalogue/poskod','provider':'MCMC','license':'CC BY 4.0','retrieved_at':datetime.now(timezone.utc).isoformat(),'records':len(rows)}
    (OUT/'metadata.json').write_text(json.dumps(meta, indent=2), encoding='utf-8')
    print(f'Prepared {len(rows)} distinct state/city/postcode records.')

if __name__ == '__main__':
    main()
