#!/usr/bin/env python3
"""
Step 2 of the reference extraction: turn the dumped CSVs (scripts/raw) into typed JSON
under src/data/alleima/.  Run dumpReferences.py first.

  scripts/.venv/bin/python scripts/dumpReferences.py
  scripts/.venv/bin/python scripts/extractReferences.py

Only data that is actually readable in ./References is extracted.  Nine of the ten Excel
files are Office-encrypted and cannot be read; they are listed in lineage.json with
status "encrypted" so the app can say exactly where assumptions were used instead.
"""
import csv, json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / 'scripts' / 'raw'
OUT = ROOT / 'src' / 'data' / 'alleima'
OUT.mkdir(parents=True, exist_ok=True)
TEMPLATE = 'Draft_Alleima_Costing_Software_Input_Template_SOW_Integrated_2026_27_xlsb'
TEMPLATE_FILE = 'Draft_Alleima_Costing_Software_Input_Template_SOW_Integrated_2026-27.xlsb'

ENCRYPTED = [
    'Conversion Cost Allocation Format - Sep 2026.xlsx',
    'ProcessRoutingPrintReport.xlsx',
    'Routing_BOM_Templates Alleima.xlsx',
    'Offer_for_Setting_up_of_Costing_System_/CC Report Sep 2026.XLSX',
    'Offer_for_Setting_up_of_Costing_System_/PPC Sep 2026.xlsx',
    'Offer_for_Setting_up_of_Costing_System_/Product Master 13102026.xlsx',
    'Offer_for_Setting_up_of_Costing_System_/RM BAR Stock statement 30092026.xlsx',
    'Offer_for_Setting_up_of_Costing_System_/SOPIC Sales Sep 20226.xlsx',
    'Offer_for_Setting_up_of_Costing_System_/WIP Report Sep 2026.xlsx',
]

def sheet(name):
    p = RAW / f'{TEMPLATE}__{name}.csv'
    with open(p, newline='', encoding='utf-8') as f:
        return list(csv.reader(f))

def table(name):
    """Rows after the header (row index 2); returns list of dicts, skipping empty rows."""
    rows = sheet(name)
    header = rows[2]
    out = []
    for r in rows[3:]:
        if not any(c.strip() for c in r):
            continue
        out.append({h: (r[i].strip() if i < len(r) else '') for i, h in enumerate(header) if h})
    return out

def code(s):
    s = s.strip()
    return re.sub(r'\.0$', '', s)

def write(name, data):
    (OUT / name).write_text(json.dumps(data, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'{name}: {len(data)} rows')

# ── M01 Cost centres ────────────────────────────────────────────────────────
cc = []
for r in table('M01_Cost_Centre'):
    if not r.get('Cost_Centre'):
        continue
    cc.append({
        'code': code(r['Cost_Centre']), 'name': r['Name'], 'responsible': r['Person_Responsible'],
        'category': r['Cost_Centre_Category'], 'profitCentre': code(r['Profit_Centre']),
        'department': r['Department'], 'primaryCostLock': r['Primary_Cost_Lock'] == 'Yes',
        'flow': r['Flow'], 'status': r['Status'],
    })
write('costCentres.json', cc)

# ── M12 G/L allocation keys ────────────────────────────────────────────────
gl = []
for r in table('M12_GL_Allocation_Key'):
    if not r.get('G_L_Account'):
        continue
    gl.append({
        'account': code(r['G_L_Account']), 'name': r['G_L_Account_Name'],
        'classification': r['Classification'], 'category': r['Cost_Category'],
        'currentKey': r['Current_Allocation_Key'], 'proposedKey': r['Proposed_Allocation_Key'],
    })
write('glAllocationKeys.json', gl)

# ── M17 validation rules, T10 close steps, R01 reports, S01 sources, M02 flows ──
write('validationRules.json', [
    {'id': r['Validation_ID'], 'name': r['Validation_Name'], 'severity': r['Severity'], 'trigger': r['Trigger'],
     'rule': r['Rule_Logic'], 'message': r['Exception_Message'], 'module': r['Module']}
    for r in table('M17_Validation_Rules') if r.get('Validation_ID')])

write('closeSteps.json', [
    {'step': int(float(r['Step_No'])), 'activity': r['Activity']}
    for r in table('T10_Monthly_Close') if r.get('Step_No')])

write('reportCatalogue.json', [
    {'id': r['Report_ID'], 'name': r['Report_Name'], 'dimension': r['Primary_Dimension'],
     'secondary': r['Secondary_Dimension'], 'requires': r['Required_Data'], 'metrics': r['Key_Metrics']}
    for r in table('R01_Report_Config') if r.get('Report_ID')])

rows = sheet('S01_Data_Source_Use')
hdr = rows[3]
src = []
for r in rows[4:]:
    if not r or not r[0].strip() or not re.match(r'^\d', r[0].strip()):
        continue
    d = {h: (r[i].strip() if i < len(r) else '') for i, h in enumerate(hdr) if h}
    src.append({
        'no': int(float(d['Sr. No.'])), 'domain': d['Data Domain'], 'source': d['Data Source / Report'],
        'system': d['Tentative Source System'], 'fields': d['Key Data / Fields Expected'],
        'frequency': d['Frequency'], 'owner': d['Source Owner / Function'], 'sheet': d['Template Sheet'],
        'use': d['Software Module / Use'], 'validation': d['Validation / Reconciliation'],
        'status': d['Source Status'],
    })
write('dataSources.json', src)

# ── M11 allocation drivers (category -> driver measure) ────────────────────
drv = []
cat = ''
for r in table('M11_Allocation_Driver'):
    cat = r['Cost_Category'] or cat
    if r['Driver_Measure']:
        drv.append({'category': cat, 'measure': r['Driver_Measure'], 'frequency': r['Frequency']})
write('allocationDrivers.json', drv)

# ── Lineage: every sheet / file, with row counts and status ─────────────────
index = json.loads((RAW / '_index.json').read_text())
lineage = []
for fname, sheets in index.items():
    for sh, info in sheets.items():
        lineage.append({'file': TEMPLATE_FILE if fname.startswith('Draft_') else fname, 'sheet': sh,
                        'rows': info['rows'], 'cols': info['cols'], 'status': 'readable'})
lineage.append({'file': 'Alleima_India_Cost_Accounting_Manual_Updated_V2_0.pdf', 'sheet': '55 pages', 'rows': 55, 'cols': 0, 'status': 'readable'})
lineage.append({'file': '1d6b4e54-c970-45ba-884e-905e0bec4926.png', 'sheet': 'Slide 111: Productivity tables', 'rows': 14, 'cols': 9, 'status': 'readable'})
lineage.append({'file': 'd73a1417-28b4-40cf-8979-563408caf69d.png', 'sheet': 'Slide 115: Calculating the standard cost', 'rows': 12, 'cols': 9, 'status': 'readable'})
for f in ENCRYPTED:
    lineage.append({'file': f, 'sheet': '(encrypted)', 'rows': 0, 'cols': 0, 'status': 'encrypted'})
write('lineage.json', lineage)
