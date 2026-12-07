import React, { useState } from 'react';
import { StatusChip } from '../../src/components/StatusChip';
import { Chips, Grid, Note, Row, Screen, Section, Stat, T } from '../../src/components/v2/kit';
import lineage from '../../src/data/alleima/lineage.json';
import sources from '../../src/data/alleima/dataSources.json';

interface Lin { file: string; sheet: string; rows: number; cols: number; status: string }
interface Src { no: number; domain: string; source: string; system: string; fields: string; frequency: string; owner: string; sheet: string; status: string }

/** What is real and what is assumed, so nobody mistakes sample numbers for client data. */
const ASSUMPTIONS: [string, string, string, string][] = [
  ['Product 4156768 routing, yields, hourly rates, productivity', 'Real', 'Slide 115', 'Budget hours per year (2,000) are assumed: the slide gives rates only.'],
  ['Pilgering productivity matrix (OD x wall)', 'Real', 'Slide 111', 'Table values follow the slide: 100 at OD 18 / wall 1.0 up to 279 at OD 36 / wall 3.6.'],
  ['Cost centre master (127 lines) and Flow classification (119)', 'Real', 'Manual Annexure H, template M01', 'Nine centres have no Flow in the template: management to confirm.'],
  ['G/L allocation keys (199), validation rules, close steps, report catalogue', 'Real', 'Template M12, M17, T10, R01', 'Proposed key is blank for some G/L lines: management to confirm.'],
  ['HF / CF / U-bend routes and cost centre codes', 'Real', 'Manual §5', 'Yields per operation and productivities are assumed.'],
  ['Products 4156801, 4156802, 4156803, alloys, sizes', 'Assumption', 'Product Master (encrypted)', 'Replace when the Product Master is readable.'],
  ['Rate cards and budget hours of non-slide cost centres', 'Assumption', 'CC Report, Conversion Cost Allocation Format (encrypted)', 'Replace with budgeted pools and hours.'],
  ['Raw material heats, landed rates, balances', 'Assumption', 'RM BAR Stock statement (encrypted)', 'Replace with the heat-wise stock report.'],
  ['Work orders, travellers, operation quantities and hours', 'Assumption', 'PPC Sep 2026, WIP Report (encrypted)', 'Generated so actuals drift realistically from standard.'],
  ['SOPIC invoices, ledger total, dispatch weights', 'Assumption', 'SOPIC Sales Sep 2026 (encrypted)', 'Includes an Invoice No. 0, a blank number and an unknown profit centre on purpose.'],
  ['Service cost pools and drivers (maintenance, quality, stores, HR, EHS)', 'Assumption', 'CC Report (encrypted)', 'Drivers follow manual §15.2; amounts are assumed.'],
  ['Machine month data (loading, breakdown, budget vs actual)', 'Assumption', 'PPC / CC Report (encrypted)', 'Used for utilization KPIs and cost-centre variances.'],
  ['Selling and distribution per kg, price mark-up, variance materiality', 'Assumption', 'Management decision pending', 'S&D needs a causal driver (§16.3).'],
  ['Currency', 'Open', 'Slide 115', 'Slide numbers carry no currency symbol; amounts are shown as plain currency units.'],
];

export default function DataLineage() {
  const [tab, setTab] = useState<'assumptions' | 'files' | 'sources'>('assumptions');
  const files = lineage as Lin[];
  const enc = files.filter((f) => f.status === 'encrypted').length;
  const readable = files.filter((f) => f.status === 'readable');
  return (
    <Screen eyebrow="Governance & Reports" title="Data Lineage & Assumptions" sub="Which numbers come from the reference files and which are labelled assumptions. Nine of the ten Excel files in References are Office-encrypted and could not be read; everything that would have come from them is a clearly marked placeholder.">
      <Row>
        <Stat label="Readable sources" value={String(new Set(readable.map((r) => r.file)).size)} sub="manual, two slides, input template" tone="ok" />
        <Stat label="Encrypted files" value={String(enc)} sub="not readable; replaced by assumptions" tone="warn" />
        <Stat label="Template sheets read" value={String(readable.filter((r) => r.file.endsWith('.xlsb')).length)} />
      </Row>
      <Note tone="warn" title="To replace assumptions with client data">Remove the Office protection from the encrypted files (or provide the password), place them in References, then run the two extraction scripts in scripts/. The engine and screens do not change: only the data files in src/data/alleima.</Note>
      <Chips<'assumptions' | 'files' | 'sources'> value={tab} onChange={setTab} options={[{ id: 'assumptions', label: 'Real vs assumed' }, { id: 'files', label: 'Reference files' }, { id: 'sources', label: 'Data source matrix' }]} />
      {tab === 'assumptions' ? (
        <Section title="Real vs assumed data">
          <Grid cols={[
            { key: 'a', header: 'Area', width: 380, render: (r: (typeof ASSUMPTIONS)[number]) => <T bold>{r[0]}</T> },
            { key: 'b', header: 'Status', width: 110, render: (r) => <StatusChip label={r[1]} tone={r[1] === 'Real' ? 'ok' : r[1] === 'Open' ? 'info' : 'warn'} /> },
            { key: 'c', header: 'Source', width: 280, render: (r) => r[2] },
            { key: 'd', header: 'Note', width: 460, render: (r) => r[3] },
          ]} rows={ASSUMPTIONS} />
        </Section>
      ) : null}
      {tab === 'files' ? (
        <Section title="Reference files">
          <Grid cols={[
            { key: 'f', header: 'File', width: 420, render: (r: Lin) => <T bold>{r.file}</T> },
            { key: 's', header: 'Sheet / part', width: 220, render: (r) => r.sheet },
            { key: 'r', header: 'Rows', width: 70, align: 'right', render: (r) => String(r.rows) },
            { key: 'st', header: 'Status', width: 120, render: (r) => <StatusChip label={r.status === 'readable' ? 'Read' : 'Encrypted'} tone={r.status === 'readable' ? 'ok' : 'error'} /> },
          ]} rows={files} />
        </Section>
      ) : null}
      {tab === 'sources' ? (
        <Section title="Data source matrix (template S01)" sub="Where each input will come from in the live system.">
          <Grid cols={[
            { key: 'n', header: '#', width: 40, render: (r: Src) => String(r.no) },
            { key: 'd', header: 'Domain', width: 150, render: (r) => <T bold>{r.domain}</T> },
            { key: 's', header: 'Source report', width: 260, render: (r) => r.source },
            { key: 'sy', header: 'System', width: 170, render: (r) => r.system },
            { key: 'f', header: 'Frequency', width: 130, render: (r) => r.frequency },
            { key: 'o', header: 'Owner', width: 180, render: (r) => r.owner },
            { key: 'sh', header: 'Template sheet', width: 150, render: (r) => r.sheet },
            { key: 'st', header: 'Status', width: 160, render: (r) => r.status },
          ]} rows={sources as Src[]} />
        </Section>
      ) : null}
    </Screen>
  );
}
