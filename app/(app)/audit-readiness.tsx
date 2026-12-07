import React, { useMemo, useState } from 'react';
import { ExportButton } from '../../src/components/ExportButton';
import { StatusChip } from '../../src/components/StatusChip';
import { Chips, Grid, Note, Row, Screen, Section, Stat, T } from '../../src/components/v2/kit';
import { useScenario } from '../../src/store/scenario';
import { allocationView, profitRows, varianceRows } from '../../src/store/selectors';
import { RACI, RACI_COLUMNS, MAKER_CHECKER, CRA1 } from '../../src/domain/raci';
import { CHAINS } from '../../src/domain/workflow';
import { hasErrors } from '../../src/domain/standardCost/standardCost';
import rules from '../../src/data/alleima/validationRules.json';
import { dateTime, n2 } from '../../src/lib/format';
import type { AuditLogEntry } from '../../src/domain/model';

type Tab = 'trail' | 'rules' | 'raci' | 'mc' | 'cra';
interface Rule { id: string; name: string; severity: string; trigger: string; rule: string; message: string; module: string }

export default function AuditReadiness() {
  const s = useScenario();
  const [tab, setTab] = useState<Tab>('trail');
  const [ent, setEnt] = useState('all');
  const entities = useMemo(() => Array.from(new Set(s.audit.map((a) => a.entity))), [s.audit]);
  const trail = [...s.audit].reverse().filter((a) => ent === 'all' || a.entity === ent);

  const alloc = allocationView(s);
  const margins = profitRows(s);
  const vars = varianceRows(s).filter((v) => v.material);
  const runsErr = s.runs.filter((r) => r.status !== 'Superseded' && hasErrors(r.result));
  const changed = s.runs.filter((r) => r.supersedes).filter((r) => { const p = s.runs.find((x) => x.id === r.supersedes); return p && Math.abs(r.result.total - p.result.total) / p.result.total > 0.02; });
  const bomErr = s.masters.routings.filter((rt) => rt.ops.some((o, i) => o.kgPer100 < 100 || (i > 0 && o.kgPer100 > (rt.ops[i - 1]?.kgPer100 ?? 0))));
  const live: Record<string, { ok: boolean; detail: string }> = {
    V001: { ok: runsErr.length === 0, detail: runsErr.length ? `${runsErr.length} run(s) with critical errors` : 'All runs complete' },
    V002: { ok: margins.every((m) => m.wf.contribution >= 0), detail: `${margins.filter((m) => m.wf.contribution < 0).length} invoice(s) with negative margin` },
    V003: { ok: bomErr.length === 0, detail: bomErr.length ? `Routing check failed: ${bomErr.map((r) => r.id).join(', ')}` : 'Routings step down correctly' },
    V004: { ok: Object.keys(s.allocationOverrides).length === 0, detail: `${Object.keys(s.allocationOverrides).length} manual override(s)` },
    V005: { ok: vars.length === 0, detail: `${vars.length} material variance(s) above threshold` },
    V006: { ok: changed.length === 0, detail: changed.length ? `${changed.length} run(s) differ >2% from the prior version` : 'No material change versus prior versions' },
    V007: { ok: alloc.gate.balanced, detail: `Pool vs allocated difference ${n2(alloc.gate.difference)}` },
  };

  const personName = (r: AuditLogEntry): string => `${r.actorName} (${r.role})`;

  return (
    <Screen eyebrow="Governance & Reports" title="Audit Trail, RACI & CRA-1" sub="Every action carries who, when, what and why (manual §21.2). Standard rate changes need an approval and an effective date; allocation and cost reports are reproducible from frozen runs.">
      <Row>
        <Stat label="Audit entries" value={String(s.audit.length)} sub="this demo session and seed" />
        <Stat label="Approved changes" value={String(s.approvals.filter((a) => a.status === 'Approved').length)} sub={`${s.approvals.filter((a) => a.status === 'Rejected').length} rejected`} />
        <Stat label="Validation rules failing" value={String(Object.values(live).filter((x) => !x.ok).length)} sub="of 7 (template M17)" tone={Object.values(live).some((x) => !x.ok) ? 'warn' : 'ok'} />
      </Row>
      <Chips<Tab> value={tab} onChange={setTab} options={[{ id: 'trail', label: 'Audit trail' }, { id: 'rules', label: 'Validation rules' }, { id: 'raci', label: 'RACI' }, { id: 'mc', label: 'Maker-checker' }, { id: 'cra', label: 'CRA-1 readiness' }]} />

      {tab === 'trail' ? (
        <Section title="Audit trail" right={<ExportButton filename="audit-trail.csv" headers={['At', 'Actor', 'Role', 'Action', 'Entity', 'Id', 'Detail']} rows={trail.map((a) => [a.at, a.actorName, a.role, a.action, a.entity, a.entityId, a.detail])} />}>
          <Chips<string> value={ent} onChange={setEnt} options={[{ id: 'all', label: 'All' }, ...entities.map((e) => ({ id: e, label: e }))]} />
          <Grid cols={[
            { key: 'at', header: 'When', width: 150, render: (r: AuditLogEntry) => dateTime(r.at) },
            { key: 'who', header: 'Who', width: 250, render: (r) => personName(r) },
            { key: 'a', header: 'Action', width: 190, render: (r) => <T bold>{r.action}</T> },
            { key: 'e', header: 'Object', width: 200, render: (r) => `${r.entity} ${r.entityId}` },
            { key: 'd', header: 'Detail', width: 320, render: (r) => r.detail },
          ]} rows={trail.slice(0, 120)} empty="No entries." />
        </Section>
      ) : null}

      {tab === 'rules' ? (
        <Section title="Assisted cost validation (template M17)" sub="Critical errors block approval. Results are evaluated live from the current data.">
          <Grid cols={[
            { key: 'id', header: 'Rule', width: 60, render: (r: Rule) => <T bold>{r.id}</T> },
            { key: 'n', header: 'Name', width: 210, render: (r) => r.name },
            { key: 'sv', header: 'Severity', width: 90, render: (r) => <StatusChip label={r.severity} tone={r.severity === 'Error' ? 'error' : r.severity === 'Warning' ? 'warn' : 'info'} /> },
            { key: 'l', header: 'Logic', width: 330, render: (r) => r.rule },
            { key: 'st', header: 'Now', width: 110, render: (r) => <StatusChip label={live[r.id]?.ok ? 'Pass' : r.severity === 'Error' ? 'Fail' : 'Alert'} tone={live[r.id]?.ok ? 'ok' : r.severity === 'Error' ? 'error' : 'warn'} /> },
            { key: 'd', header: 'Detail', width: 300, render: (r) => live[r.id]?.detail ?? '' },
          ]} rows={rules as Rule[]} />
        </Section>
      ) : null}

      {tab === 'raci' ? (
        <Section title="RACI (manual §22.1)" sub="R responsible, A accountable, C consulted, I informed.">
          <Grid cols={[
            { key: 'a', header: 'Activity', width: 200, render: (r: (typeof RACI)[number]) => <T bold>{r.activity}</T> },
            ...RACI_COLUMNS.map((c, i) => ({ key: c, header: c, width: 100, render: (r: (typeof RACI)[number]) => r.roles[i] ?? '' })),
          ]} rows={RACI} />
        </Section>
      ) : null}

      {tab === 'mc' ? (
        <Section title="Maker-checker controls (manual §22.2) and the chains enforced here">
          <Grid cols={[
            { key: 'a', header: 'Change', width: 220, render: (r: [string, string]) => <T bold>{r[0]}</T> },
            { key: 'b', header: 'Manual requirement', width: 320, render: (r) => r[1] },
          ]} rows={MAKER_CHECKER} />
          <Grid cols={[
            { key: 'k', header: 'Record type', width: 220, render: (r: (typeof CHAINS)[keyof typeof CHAINS]) => <T bold>{r.label}</T> },
            { key: 'm', header: 'Maker', width: 190, render: (r) => r.makerRoles.join(' / ') },
            { key: 's', header: 'Review and approval steps', width: 480, render: (r) => r.steps.map((x) => x.label).join('  →  ') },
            { key: 'r', header: 'Reference', width: 200, render: (r) => r.manualRef },
          ]} rows={Object.values(CHAINS)} />
        </Section>
      ) : null}

      {tab === 'cra' ? (
        <Section title="CRA-1 readiness matrix (manual §21.1)" sub="The cost auditor must be able to trace every cost statement from source ledger to cost centre, quantity, product and sales.">
          <Grid cols={[
            { key: 'a', header: 'Requirement area', width: 240, render: (r: [string, string, string]) => <T bold>{r[0]}</T> },
            { key: 'b', header: 'Primary record / report', width: 320, render: (r) => r[1] },
            { key: 'c', header: 'Frequency', width: 130, render: (r) => r[2] },
          ]} rows={CRA1} />
          <Note tone="info">Manual §21.2: every manual adjustment carries preparer, reviewer, date, reason and source; allocation workbooks are version-controlled; standard rate changes need approval and an effective date.</Note>
        </Section>
      ) : null}
    </Screen>
  );
}
