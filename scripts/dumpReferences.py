#!/usr/bin/env python3
"""
Step 1 of the reference extraction: dump EVERYTHING in ./References to plain files
under scripts/raw/ so the data can be inspected and the typed JSON built from it.

  scripts/.venv/bin/python scripts/dumpReferences.py

Outputs
  scripts/raw/manual.txt                  full text of the cost accounting manual (per page)
  scripts/raw/<file>__<sheet>.csv         one CSV per sheet (values only, formulas as cached values)
  scripts/raw/_index.json                 file -> sheet -> rows/cols
"""
import csv, json, os, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REF = ROOT / 'References'
RAW = ROOT / 'scripts' / 'raw'
RAW.mkdir(parents=True, exist_ok=True)

def slug(s: str) -> str:
    return re.sub(r'[^A-Za-z0-9]+', '_', s).strip('_')

def dump_pdf(path: Path) -> None:
    import pymupdf
    doc = pymupdf.open(path)
    with open(RAW / 'manual.txt', 'w', encoding='utf-8') as f:
        for i, page in enumerate(doc, 1):
            f.write(f'\n\n===== PAGE {i} =====\n')
            f.write(page.get_text())
    print(f'manual: {len(doc)} pages')

def write_rows(name: str, sheet: str, rows, index: dict) -> None:
    out = RAW / f'{slug(name)}__{slug(sheet)}.csv'
    n = 0; w = 0
    with open(out, 'w', newline='', encoding='utf-8') as f:
        cw = csv.writer(f)
        for r in rows:
            r = ['' if v is None else v for v in r]
            cw.writerow(r)
            n += 1; w = max(w, len(r))
    index.setdefault(name, {})[sheet] = {'rows': n, 'cols': w, 'csv': out.name}
    print(f'  {name} :: {sheet}  rows={n} cols={w}')

def dump_xlsx(path: Path, index: dict) -> None:
    import openpyxl
    wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    for ws in wb.worksheets:
        write_rows(path.name, ws.title, ws.iter_rows(values_only=True), index)

def dump_xlsb(path: Path, index: dict) -> None:
    from pyxlsb import open_workbook
    with open_workbook(str(path)) as wb:
        for sh in wb.sheets:
            with wb.get_sheet(sh) as s:
                rows = []
                for row in s.rows():
                    vals = {}
                    for c in row:
                        vals[c.c] = c.v
                    if vals:
                        mx = max(vals)
                        rows.append([vals.get(i) for i in range(mx + 1)])
                    else:
                        rows.append([])
                write_rows(path.name, sh, rows, index)

def main() -> int:
    index: dict = {}
    for p in sorted(REF.rglob('*')):
        if p.is_dir() or p.name.startswith('.'):
            continue
        ext = p.suffix.lower()
        print(p.relative_to(REF))
        try:
            if ext == '.pdf':
                dump_pdf(p)
            elif ext == '.xlsx':
                dump_xlsx(p, index)
            elif ext == '.xlsb':
                dump_xlsb(p, index)
        except Exception as e:  # keep going; report at the end
            print(f'  !! failed: {e}', file=sys.stderr)
    (RAW / '_index.json').write_text(json.dumps(index, indent=2), encoding='utf-8')
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
