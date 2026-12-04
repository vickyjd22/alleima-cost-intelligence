import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppShell } from '../AppShell';
import { Button, ProgressBar, ProgressRing } from '../ui';
import { Icon, type IconName } from '../Icon';
import { CardTitle, ComboChart, DashCard, MetricTile } from '../DashboardWidgets';
import { StatusChip } from '../StatusChip';
import { useSession } from '../../store/session';
import { modulesForRoles } from '../../config/modules';
import type { Role } from '../../lib/permissions';

const ROLE_LABELS: Partial<Record<Role, string>> = {
  management: 'MANAGEMENT', costing: 'COSTING', finance: 'FINANCE', productionMgr: 'PRODUCTION',
  supervisor: 'PRODUCTION', operator: 'SHOP FLOOR', sales: 'SALES', clientAdmin: 'ADMIN', platformAdmin: 'ADMIN',
};
const roleLabel = (roles: Role[]): string => ROLE_LABELS[roles[0] as Role] ?? 'USER';
import { fontStack, palette, radius, type } from '../../theme/tokens';
import {
  COST_HIST, FLOW, MONTHLY_PROD, MONTHS, PRODUCTS, STAGE_DEFS, YIELD_HIST,
  calc, exportPdf, flowById, inr, num, resetInputs, setInputs, stageQty, useInputs, type Calc, type Inputs,
} from './flow';

/* ------------------------------------------------------------- Page frame -- */

function FlowPage({ id, children, actions }: { id: string; children: React.ReactNode; actions?: React.ReactNode }) {
  const router = useRouter();
  const { roles } = useSession();
  const step = flowById(id)!;
  // Only the steps this role can open, in process order.
  const allowed = new Set(modulesForRoles(roles).map((mod) => mod.id));
  const steps = FLOW.filter((f) => allowed.has(f.id));
  const pos = steps.findIndex((f) => f.id === id);
  const prev = pos > 0 ? steps[pos - 1] : undefined;
  const next = pos >= 0 ? steps[pos + 1] : undefined;
  const go = (r: string) => router.push(r as never);
  return (
    <AppShell roles={roles}>
      <View style={{ gap: 20 }}>
        <View style={s.tracker}>
          {steps.map((f, idx) => {
            const active = f.id === id;
            const done = idx < pos;
            return (
              <Pressable
                key={f.id}
                onPress={() => go(f.route)}
                accessibilityRole="button"
                accessibilityLabel={`Step ${f.n}: ${f.title}`}
                style={[s.trackItem, active && s.trackActive, done && s.trackDone]}
              >
                <View style={[s.trackNum, active && { backgroundColor: '#fff' }, done && { backgroundColor: palette.tint }]}>
                  {done ? <Icon name="check" size={12} color="#fff" strokeWidth={3} /> : (
                    <Text style={[s.trackNumT, active && { color: palette.tintPressed }]}>{idx + 1}</Text>
                  )}
                </View>
                <Text style={[s.trackT, active && { color: '#fff' }]} numberOfLines={1}>{f.short}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={s.head}>
          <View style={{ flex: 1, minWidth: 240 }}>
            <Text style={s.eyebrow}>STEP {pos + 1} OF {steps.length} · {roleLabel(roles)}</Text>
            <Text style={s.h1} accessibilityRole="header">{step.title}</Text>
            <Text style={s.sub}>{step.blurb}</Text>
          </View>
          <View style={s.headActions}>{actions}</View>
        </View>

        {children}

        <View style={s.footer}>
          {prev ? <Button label={`Back: ${prev.short}`} icon="arrowLeft" variant="secondary" onPress={() => go(prev.route)} /> : <View />}
          {next ? <Button label={`Next: ${next.short}`} iconRight="arrowRight" onPress={() => go(next.route)} /> : (
            <Button label="Back to start" icon="rotateCcw" onPress={() => go(steps[0]?.route ?? FLOW[0]!.route)} />
          )}
        </View>
      </View>
    </AppShell>
  );
}

/* -------------------------------------------------------------- Widgets -- */

function Stat({ label, value, tone, sub }: { label: string; value: string; tone?: string; sub?: string }) {
  return (
    <DashCard style={s.stat}>
      <Text style={s.statL}>{label}</Text>
      <Text style={[s.statV, tone ? { color: tone } : null]} numberOfLines={1}>{value}</Text>
      {sub ? <Text style={s.statS}>{sub}</Text> : null}
    </DashCard>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.info}>
      <Text style={s.infoL}>{label}</Text>
      <Text style={s.infoV}>{value}</Text>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={s.legendItem}>
      <View style={[s.dot, { backgroundColor: color }]} />
      <Text style={s.infoL}>{label}</Text>
    </View>
  );
}

/** Numeric input. Keeps its own text so the field can be cleared while typing. */
function NumField({ label, unit, k, v, w = 150 }: { label: string; unit?: string; k: keyof Inputs; v: number; w?: number }) {
  const [text, setText] = useState(String(v));
  return (
    <View style={[s.field, { minWidth: w }]}>
      <Text style={s.fieldL}>{label}</Text>
      <View style={s.fieldBox}>
        <TextInput
          value={text}
          onChangeText={(t) => {
            const clean = t.replace(/[^0-9.]/g, '');
            setText(clean);
            setInputs({ [k]: clean === '' || clean === '.' ? 0 : Number(clean) } as Partial<Inputs>);
          }}
          keyboardType="decimal-pad"
          accessibilityLabel={label}
          style={s.fieldIn as never}
        />
        {unit ? <Text style={s.fieldU}>{unit}</Text> : null}
      </View>
    </View>
  );
}

function TextField({ label, k, v }: { label: string; k: keyof Inputs; v: string }) {
  return (
    <View style={[s.field, { minWidth: 200 }]}>
      <Text style={s.fieldL}>{label}</Text>
      <View style={s.fieldBox}>
        <TextInput value={v} onChangeText={(t) => setInputs({ [k]: t } as Partial<Inputs>)} accessibilityLabel={label} style={s.fieldIn as never} />
      </View>
    </View>
  );
}

/** One input block: inputs on the left, formula + live result on the right. */
function CalcCard({ icon, title, formula, calcText, result, children }: {
  icon: IconName; title: string; formula: string; calcText: string; result: string; children: React.ReactNode;
}) {
  return (
    <DashCard style={s.calcCard}>
      <View style={s.stageTop}>
        <View style={s.bigIcon}><Icon name={icon} size={22} color={palette.tint} /></View>
        <View style={{ flex: 1 }}>
          <Text style={s.stageT}>{title}</Text>
          <Text style={s.statS}>{formula}</Text>
        </View>
      </View>
      <View style={s.wrapTight}>{children}</View>
      <View style={s.resultBar}>
        <Text style={s.calcT}>{calcText}</Text>
        <Text style={s.resultV}>{result}</Text>
      </View>
    </DashCard>
  );
}

function Columns({ labels, values, color = palette.tint, height = 150, fmt = (v: number) => String(v), accent }: {
  labels: string[]; values: number[]; color?: string; height?: number; fmt?: (v: number) => string; accent?: number;
}) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values);
  const base = min > max * 0.5 ? min - (max - min) * 1.2 : 0; // zoom baseline for small changes
  return (
    <View style={[s.cols, { height: height + 40 }]}>
      {values.map((v, i) => {
        const h = Math.max(6, ((v - base) / (max - base || 1)) * height);
        const hot = i === (accent ?? values.length - 1);
        return (
          <View key={labels[i]} style={s.colWrap}>
            <Text style={s.colV}>{fmt(v)}</Text>
            <View style={[s.col, { height: h, backgroundColor: color, opacity: hot ? 1 : 0.5 }]} />
            <Text style={s.colL}>{labels[i]}</Text>
          </View>
        );
      })}
    </View>
  );
}

const useModel = (): { i: Inputs; c: Calc } => {
  const i = useInputs();
  return { i, c: calc(i) };
};

/* ================================================== 1 Dashboard ============ */

export function DashboardScreen() {
  const router = useRouter();
  const { roles } = useSession();
  const { i, c } = useModel();
  const go = (r: string) => router.push(r as never);
  const visible = modulesForRoles(roles);
  const allowed = new Set(visible.map((mod) => mod.id));
  const seesCost = allowed.has('step6-cost-calculation');
  const navAll: { t: string; d: string; icon: IconName; id: string }[] = [
    { t: 'Work Order', d: 'Pick product, create work order', icon: 'clipboard', id: 'step2-batch-setup' },
    { t: 'BOM & Route', d: 'Material, machine, cost centre', icon: 'workflow', id: 'step3-process-flow' },
    { t: 'Production', d: 'Enter usage, see yield', icon: 'gauge', id: 'step4-production-entry' },
    { t: 'Costing', d: 'Cost build-up and cost/KG', icon: 'calculator', id: 'step6-cost-calculation' },
    { t: 'Profitability', d: 'Sales, profit and margin', icon: 'trendingUp', id: 'step8-profit-margin' },
    { t: 'Reports', d: 'Trends and cost drivers', icon: 'pie', id: 'step9-insights-view' },
  ];
  const nav = navAll.filter((n) => allowed.has(n.id)).map((n) => ({ ...n, to: `/(app)/${n.id}` }));
  const firstStep = FLOW.find((f) => f.n > 1 && allowed.has(f.id));
  return (
    <FlowPage
      id="step1-dashboard"
      actions={(
        <>
          <Button label="Reset sample data" variant="secondary" icon="rotateCcw" onPress={resetInputs} />
          {firstStep ? <Button label="Start" iconRight="arrowRight" onPress={() => go(firstStep.route)} /> : null}
        </>
      )}
    >
      <View style={s.wrap}>
        <MetricTile icon="package" label="Total Products" value={String(PRODUCTS.length)} sub="In product master" />
        <MetricTile icon="clipboard" label="Active Work Orders" value={i.woCreated ? '1' : '0'} sub={i.woCreated ? `${i.woNo} in production` : 'Create one in Work Order'} subTone={i.woCreated ? 'success' : 'muted'} />
        {seesCost ? <MetricTile icon="boxes" label="Current WIP" value={inr(c.wip)} sub="Material + conversion to date" /> : null}
        {seesCost ? <MetricTile icon="calculator" label="Batch Cost" value={inr(c.total)} sub={`₹${Math.round(c.costPerKg)} per KG`} /> : null}
        {!seesCost ? <MetricTile icon="scale" label="Good Output" value={`${num(i.goodOutput)} KG`} sub={`of ${num(i.batchQty)} KG input`} /> : null}
        <MetricTile icon="gauge" label="Average Yield" value={`${c.yieldPct.toFixed(1)}%`} sub={`${num(c.scrap)} KG scrap`} subTone={c.yieldPct >= 93 ? 'success' : 'warning'} />
      </View>
      <Text style={s.section}>Your steps</Text>
      <View style={s.wrap}>
        {nav.map((n) => (
          <DashCard key={n.t} onPress={() => go(n.to)} accessibilityLabel={n.t} style={s.navCard}>
            <View style={s.bigIcon}><Icon name={n.icon} size={26} color={palette.tint} strokeWidth={1.9} /></View>
            <Text style={s.navT}>{n.t}</Text>
            <Text style={s.navD}>{n.d}</Text>
            <Icon name="arrowRight" size={18} color={palette.tintPressed} />
          </DashCard>
        ))}
      </View>
    </FlowPage>
  );
}

/* ================================================== 2 Product & WO ========= */

export function BatchSetupScreen() {
  const router = useRouter();
  const { i } = useModel();
  return (
    <FlowPage id="step2-batch-setup">
      <DashCard>
        <CardTitle title="Product Master" subtitle="Tap a product to select it" />
        <View style={s.tHead}>
          {['Product Code', 'Product Name', 'Grade', 'Flow Type'].map((h) => <Text key={h} style={[s.th, { flex: 1, minWidth: 90 }]}>{h}</Text>)}
        </View>
        {PRODUCTS.map((p) => {
          const sel = i.product === p.name;
          return (
            <Pressable
              key={p.code}
              onPress={() => setInputs({ product: p.name, grade: p.grade, route: p.flow, woCreated: false })}
              style={[s.tRow, sel && s.tRowSel]}
              accessibilityRole="button"
              accessibilityLabel={`Select ${p.code}`}
            >
              <Text style={[s.td, { flex: 1, minWidth: 90, fontWeight: '700' }]}>{p.code}</Text>
              <Text style={[s.td, { flex: 1, minWidth: 90 }]}>{p.name}</Text>
              <Text style={[s.td, { flex: 1, minWidth: 90 }]}>{p.grade}</Text>
              <View style={{ flex: 1, minWidth: 90, alignItems: 'flex-start' }}><StatusChip label={p.flow} tone={sel ? 'ok' : 'neutral'} /></View>
            </Pressable>
          );
        })}
        <View style={[s.rowBtns, { marginTop: 14 }]}>
          <Button size="sm" variant="secondary" label="View BOM" onPress={() => router.push(FLOW[2]!.route as never)} />
          <Button size="sm" variant="secondary" label="View Route" onPress={() => router.push(FLOW[2]!.route as never)} />
        </View>
      </DashCard>

      <DashCard wash style={{ gap: 16 }}>
        <CardTitle title="Work Order" subtitle="Inputs" />
        <View style={s.wrapTight}>
          <TextField label="Work Order No" k="woNo" v={i.woNo} />
          <TextField label="Customer" k="customer" v={i.customer} />
          <NumField label="Batch Qty" unit="KG" k="batchQty" v={i.batchQty} />
        </View>
        <View style={s.wrapTight}>
          <Info label="Product" value={i.product} />
          <Info label="Grade" value={i.grade} />
          <Info label="Route" value={i.route} />
        </View>
        <View style={s.rowBetween}>
          <Button label={i.woCreated ? 'Work Order Created' : 'Create Work Order'} icon={i.woCreated ? 'checkCircle' : 'plus'} onPress={() => setInputs({ woCreated: true })} variant={i.woCreated ? 'success' : 'primary'} />
          {i.woCreated ? <StatusChip label="In Production" tone="warn" /> : null}
        </View>
        {i.woCreated ? <Text style={s.resultV}>Work Order Created · {i.woNo}</Text> : null}
      </DashCard>
    </FlowPage>
  );
}

/* ================================================== 3 BOM & Route ========== */

export function ProcessFlowScreen() {
  const { i } = useModel();
  const [open, setOpen] = useState(0);
  const q = stageQty(i);
  return (
    <FlowPage id="step3-process-flow">
      <View style={{ alignItems: 'center' }}>
        {STAGE_DEFS.map((st, k) => (
          <React.Fragment key={st.name}>
            <DashCard onPress={() => setOpen(k)} accessibilityLabel={st.name} style={[s.stageCard, open === k && s.stageOpen]}>
              <View style={s.stageTop}>
                <View style={s.bigIcon}><Icon name={st.icon} size={22} color={palette.tint} /></View>
                <Text style={s.stageT}>{st.name}</Text>
                <Text style={s.stageNo}>{k + 1}</Text>
              </View>
              <View style={s.wrapTight}>
                <Info label="Material Qty" value={`${num(Math.round(q[k]!))} KG`} />
                <Info label="Machine" value={st.machine} />
                <Info label="Cost Centre" value={st.cc} />
              </View>
            </DashCard>
            {k < STAGE_DEFS.length - 1 ? (
              <View style={s.arrow}><View style={s.arrowLine} /><Icon name="arrowDown" size={20} color={palette.tint} strokeWidth={2.4} /></View>
            ) : null}
          </React.Fragment>
        ))}
      </View>
    </FlowPage>
  );
}

/* ================================================== 4 Production Entry ===== */

export function ProductionEntryScreen() {
  const { i, c } = useModel();
  return (
    <FlowPage id="step4-production-entry">
      <CalcCard icon="package" title="Raw Material Cost" formula="Actual quantity consumed × actual rate" calcText={`${num(i.rmQty)} × ${num(i.rmRate)}`} result={inr(c.material)}>
        <NumField label="RM Quantity" unit="KG" k="rmQty" v={i.rmQty} />
        <NumField label="RM Rate" unit="₹/KG" k="rmRate" v={i.rmRate} />
      </CalcCard>
      <CalcCard icon="factory" title="Machine Cost" formula="Machine hours × machine hour rate" calcText={`${num(i.machineHrs)} × ${num(i.machineRate)}`} result={inr(c.machine)}>
        <NumField label="Machine Hours" unit="hrs" k="machineHrs" v={i.machineHrs} />
        <NumField label="Rate" unit="₹/hr" k="machineRate" v={i.machineRate} />
      </CalcCard>
      <CalcCard icon="users" title="Labour Cost" formula="Labour hours × labour rate" calcText={`${num(i.labourHrs)} × ${num(i.labourRate)}`} result={inr(c.labour)}>
        <NumField label="Labour Hours" unit="hrs" k="labourHrs" v={i.labourHrs} />
        <NumField label="Labour Rate" unit="₹/hr" k="labourRate" v={i.labourRate} />
      </CalcCard>
      <CalcCard icon="zap" title="Utility Cost" formula="Consumption × utility rate" calcText={`${num(i.kwh)} × ${num(i.kwhRate)}`} result={inr(c.utility)}>
        <NumField label="Electricity" unit="KWH" k="kwh" v={i.kwh} />
        <NumField label="Rate" unit="₹/KWH" k="kwhRate" v={i.kwhRate} />
      </CalcCard>
      <CalcCard icon="building" title="Overhead" formula="Allocated overhead for the batch" calcText="Fixed input" result={inr(c.overhead)}>
        <NumField label="Overhead" unit="₹" k="overhead" v={i.overhead} />
      </CalcCard>
    </FlowPage>
  );
}

/* ================================================== 5 Yield & Scrap ======== */

export function YieldScreen() {
  const { i, c } = useModel();
  const q = stageQty(i);
  return (
    <FlowPage id="step5-yield-loss">
      <DashCard style={{ gap: 14 }}>
        <CardTitle title="Production & Yield" subtitle="Yield % = Good Output ÷ Input Quantity × 100" />
        <View style={s.wrapTight}>
          <NumField label="Input Qty" unit="KG" k="batchQty" v={i.batchQty} />
          <NumField label="Good Output" unit="KG" k="goodOutput" v={i.goodOutput} />
        </View>
        <View style={s.resultBar}>
          <Text style={s.calcT}>{num(i.goodOutput)} ÷ {num(i.batchQty)} × 100</Text>
          <Text style={s.resultV}>{c.yieldPct.toFixed(1)}%</Text>
        </View>
      </DashCard>
      <View style={s.wrap}>
        <Stat label="Input Qty" value={`${num(i.batchQty)} KG`} />
        <Stat label="Output Qty" value={`${num(i.goodOutput)} KG`} tone={palette.success} />
        <Stat label="Scrap Qty" value={`${num(c.scrap)} KG`} tone={palette.error} />
        <Stat label="Yield %" value={`${c.yieldPct.toFixed(1)}%`} tone={palette.tint} />
      </View>
      <View style={s.twoCol}>
        <DashCard style={{ flex: 1, minWidth: 280 }}>
          <CardTitle title="Qty by stage" subtitle="KG remaining as the batch moves along" />
          <Columns labels={['RM', 'Cut', 'Form', 'HT', 'Test', 'Pack']} values={q.map((x) => Math.round(x))} />
        </DashCard>
        <DashCard style={{ flex: 1, minWidth: 280, alignItems: 'center', gap: 14 }}>
          <CardTitle title="Yield" subtitle="Good output as share of input" />
          <ProgressRing value={Math.min(100, Math.round(c.yieldPct))} size={150} stroke={16} color={palette.tint} track={palette.filled}>
            <Text style={s.ringV}>{c.yieldPct.toFixed(0)}%</Text>
          </ProgressRing>
          <View style={s.legend}>
            <Legend color={palette.tint} label={`Output ${num(i.goodOutput)} KG`} />
            <Legend color={palette.error} label={`Scrap ${num(c.scrap)} KG`} />
          </View>
        </DashCard>
      </View>
    </FlowPage>
  );
}

/* ================================================== 6 Cost Calculation ===== */

export function CostCalcScreen() {
  const { i, c } = useModel();
  const items: { t: string; v: number; icon: IconName; col: string }[] = [
    { t: 'Raw Material', v: c.material, icon: 'package', col: palette.tint },
    { t: 'Machine Cost', v: c.machine, icon: 'factory', col: palette.accent },
    { t: 'Labour Cost', v: c.labour, icon: 'users', col: palette.warning },
    { t: 'Utility Cost', v: c.utility, icon: 'zap', col: palette.pink },
    { t: 'Overheads', v: c.overhead, icon: 'building', col: palette.purple },
  ];
  return (
    <FlowPage id="step6-cost-calculation">
      <View style={s.wrap}>
        {items.map((it) => (
          <DashCard key={it.t} style={s.costCard}>
            <View style={[s.bigIcon, { backgroundColor: it.col + '1F' }]}><Icon name={it.icon} size={22} color={it.col} /></View>
            <Text style={s.statL}>{it.t}</Text>
            <Text style={s.costV}>{inr(it.v)}</Text>
            <ProgressBar value={c.total > 0 ? (it.v / c.total) * 100 : 0} height={6} />
          </DashCard>
        ))}
      </View>
      <View style={s.twoCol}>
        <DashCard wash style={{ flex: 1, minWidth: 260 }}>
          <Text style={s.statL}>Total Cost</Text>
          <Text style={s.bigNum}>{inr(c.total)}</Text>
          <Text style={s.statS}>Material + Machine + Labour + Utility + Overhead</Text>
        </DashCard>
        <DashCard wash style={{ flex: 1, minWidth: 260 }}>
          <Text style={s.statL}>Cost per KG</Text>
          <Text style={[s.bigNum, { color: palette.tint }]}>₹{Math.round(c.costPerKg)} / KG</Text>
          <Text style={s.statS}>{inr(c.total)} ÷ {num(i.goodOutput)} KG good output</Text>
        </DashCard>
      </View>
      <CalcCard icon="boxes" title="WIP Value" formula="Material + conversion cost to date" calcText={`${inr(i.wipMaterial)} + ${inr(i.wipMachine)} + ${inr(i.wipLabour)}`} result={inr(c.wip)}>
        <NumField label="Material Cost" unit="₹" k="wipMaterial" v={i.wipMaterial} />
        <NumField label="Machine Cost" unit="₹" k="wipMachine" v={i.wipMachine} />
        <NumField label="Labour Cost" unit="₹" k="wipLabour" v={i.wipLabour} />
      </CalcCard>
    </FlowPage>
  );
}

/* ================================================== 7 Cost Sheet =========== */

function SheetBody({ i, c }: { i: Inputs; c: Calc }) {
  const rows: [string, number][] = [
    ['Material Cost', c.material], ['Machine Cost', c.machine], ['Labour Cost', c.labour],
    ['Utility Cost', c.utility], ['Overhead', c.overhead],
  ];
  return (
    <DashCard style={s.sheet}>
      <View style={s.rowBetween}>
        <View>
          <Text style={s.sheetBrand}>ALLEIMA INDIA PRIVATE LIMITED</Text>
          <Text style={s.sheetT}>Product Cost Sheet</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={s.infoL}>Work Order</Text>
          <Text style={s.infoV}>{i.woNo}</Text>
        </View>
      </View>
      <View style={s.sheetMeta}>
        <Info label="Product" value={i.product} />
        <Info label="Customer" value={i.customer} />
        <Info label="Input" value={`${num(i.batchQty)} KG`} />
        <Info label="Good output" value={`${num(i.goodOutput)} KG`} />
        <Info label="Yield" value={`${c.yieldPct.toFixed(1)}%`} />
      </View>
      {rows.map(([l, v]) => (
        <View key={l} style={s.sheetRow}>
          <Text style={s.td}>{l}</Text>
          <Text style={[s.td, { fontWeight: '600' }]}>{inr(v)}</Text>
        </View>
      ))}
      <View style={[s.sheetRow, s.sheetTotal]}>
        <Text style={[s.td, { fontWeight: '700' }]}>Total Cost</Text>
        <Text style={[s.td, { fontWeight: '700' }]}>{inr(c.total)}</Text>
      </View>
      <View style={[s.sheetRow, { borderBottomWidth: 0 }]}>
        <Text style={[s.td, { fontWeight: '700', color: palette.tintPressed }]}>Cost per KG</Text>
        <Text style={[s.td, { fontWeight: '700', color: palette.tintPressed }]}>₹{Math.round(c.costPerKg)} / KG</Text>
      </View>
    </DashCard>
  );
}

export function CostSheetScreen() {
  const { i, c } = useModel();
  return (
    <FlowPage id="step7-cost-sheet" actions={<Button label="Export PDF" icon="download" onPress={() => exportPdf(i, c)} />}>
      <SheetBody i={i} c={c} />
    </FlowPage>
  );
}

/* ================================================== 8 Profitability ======== */

export function ProfitScreen() {
  const { i, c } = useModel();
  const costs = [
    { l: 'Material', v: c.material }, { l: 'Machine', v: c.machine }, { l: 'Labour', v: c.labour },
    { l: 'Utility', v: c.utility }, { l: 'Overhead', v: c.overhead },
  ];
  let run = c.revenue;
  const bars = [{ l: 'Sales', v: c.revenue, from: 0, to: c.revenue, col: palette.accent as string }];
  costs.forEach((x) => {
    const to = Math.max(run, 0);
    const from = Math.max(run - x.v, 0);
    bars.push({ l: x.l, v: -x.v, from, to, col: palette.error });
    run -= x.v;
  });
  bars.push({ l: 'Profit', v: c.profit, from: 0, to: Math.abs(c.profit), col: c.profit >= 0 ? palette.success : palette.error });
  const H = 190;
  const k = H / Math.max(c.revenue, c.total, 1);
  const good = c.profit >= 0;
  return (
    <FlowPage id="step8-profit-margin">
      <DashCard style={{ gap: 14 }}>
        <CardTitle title="Sales" subtitle="Revenue = Sales Rate × Shipment Qty" />
        <View style={s.wrapTight}>
          <NumField label="Sales Rate" unit="₹/KG" k="salesRate" v={i.salesRate} />
          <NumField label="Shipment" unit="KG" k="shipQty" v={i.shipQty} />
        </View>
        <View style={s.resultBar}>
          <Text style={s.calcT}>{num(i.salesRate)} × {num(i.shipQty)}</Text>
          <Text style={s.resultV}>{inr(c.revenue)}</Text>
        </View>
      </DashCard>
      <View style={s.wrap}>
        <Stat label="Revenue" value={inr(c.revenue)} />
        <Stat label="Cost" value={inr(c.total)} sub={`₹${Math.round(c.costPerKg)} / KG`} />
        <Stat label="Profit" value={inr(c.profit)} tone={good ? palette.success : palette.error} sub={`${inr(c.revenue)} − ${inr(c.total)}`} />
        <Stat label="Margin %" value={`${c.marginPct.toFixed(2)}%`} tone={good ? palette.tint : palette.error} />
      </View>
      <DashCard>
        <CardTitle title="Profit waterfall" subtitle="From sales value down to profit (₹)" />
        <View style={[s.cols, { height: H + 50 }]}>
          {bars.map((b) => (
            <View key={b.l} style={s.colWrap}>
              <Text style={s.colV}>{b.v < 0 ? '−' : ''}{(Math.abs(b.v) / 1000).toFixed(0)}k</Text>
              <View style={{ height: H, width: '100%', alignItems: 'center' }}>
                <View style={[s.col, { position: 'absolute', bottom: b.from * k, height: Math.max(4, (b.to - b.from) * k), backgroundColor: b.col }]} />
              </View>
              <Text style={s.colL}>{b.l}</Text>
            </View>
          ))}
        </View>
      </DashCard>
    </FlowPage>
  );
}

/* ================================================== 9 Dashboard Reports ==== */

export function InsightsScreen() {
  const { c } = useModel();
  const yieldSeries = [...YIELD_HIST, Math.round(c.yieldPct * 10) / 10];
  const costSeries = [...COST_HIST, Math.round(c.costPerKg)];
  const drivers = [
    { name: 'Raw Material', v: c.material, color: palette.tint },
    { name: 'Utility', v: c.utility, color: palette.pink },
    { name: 'Overheads', v: c.overhead, color: palette.purple },
    { name: 'Machine', v: c.machine, color: palette.accent },
    { name: 'Labour', v: c.labour, color: palette.warning },
  ].sort((a, b) => b.v - a.v);
  return (
    <FlowPage id="step9-insights-view">
      <View style={s.twoCol}>
        <DashCard style={{ flex: 1, minWidth: 300 }}>
          <CardTitle title="Yield Trend" subtitle="Yield %, latest bar is this batch" />
          <Columns labels={MONTHS} values={yieldSeries} fmt={(v) => v.toFixed(1)} />
        </DashCard>
        <DashCard style={{ flex: 1, minWidth: 300 }}>
          <CardTitle title="Cost Trend" subtitle="Cost ₹/KG, latest bar is this batch" />
          <Columns labels={MONTHS} values={costSeries} color={palette.accent} fmt={(v) => String(v)} />
        </DashCard>
      </View>
      <View style={s.twoCol}>
        <DashCard style={{ flex: 1.3, minWidth: 300 }}>
          <CardTitle title="Monthly Production" subtitle="Tonnes, with yield % overlay" />
          <ComboChart labels={MONTHS} bars={MONTHLY_PROD} line={yieldSeries} barName="Production (t)" lineName="Yield (%)" height={230} />
        </DashCard>
        <DashCard style={{ flex: 1, minWidth: 280, gap: 14 }}>
          <CardTitle title="Top Cost Drivers" subtitle="Share of this batch's cost" />
          {drivers.map((d) => {
            const pct = c.total > 0 ? (d.v / c.total) * 100 : 0;
            return (
              <View key={d.name} style={{ gap: 6 }}>
                <View style={s.rowBetween}>
                  <Text style={s.infoV}>{d.name}</Text>
                  <Text style={s.infoV}>{pct.toFixed(1)}% · {inr(d.v)}</Text>
                </View>
                <View style={s.barTrack}><View style={[s.barFill, { width: `${pct}%`, backgroundColor: d.color }]} /></View>
              </View>
            );
          })}
        </DashCard>
      </View>
    </FlowPage>
  );
}

/* ================================================== 10 PDF Export ========== */

export function PdfScreen() {
  const { i, c } = useModel();
  return (
    <FlowPage id="step10-pdf-export" actions={<Button label="Export PDF" icon="download" onPress={() => exportPdf(i, c)} />}>
      <SheetBody i={i} c={c} />
      <DashCard style={[s.sheet, { gap: 6 }]}>
        <CardTitle title="Profit summary" subtitle="Included in the exported PDF" />
        <View style={s.sheetRow}><Text style={s.td}>Sales value</Text><Text style={s.td}>{inr(c.revenue)}</Text></View>
        <View style={s.sheetRow}><Text style={s.td}>Total cost</Text><Text style={s.td}>{inr(c.total)}</Text></View>
        <View style={[s.sheetRow, s.sheetTotal]}><Text style={[s.td, { fontWeight: '700' }]}>Profit</Text><Text style={[s.td, { fontWeight: '700' }]}>{inr(c.profit)}</Text></View>
        <View style={[s.sheetRow, { borderBottomWidth: 0 }]}><Text style={s.td}>Margin</Text><Text style={s.td}>{c.marginPct.toFixed(2)}%</Text></View>
      </DashCard>
    </FlowPage>
  );
}

/* --------------------------------------------------------------- Styles -- */

const f: object = { fontFamily: fontStack };
const s = StyleSheet.create({
  field: { flexGrow: 1, flexBasis: 150, gap: 6 },
  fieldL: { ...type.caption1, color: palette.text2, ...f } as never,
  fieldBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: palette.cardMuted, borderWidth: 1, borderColor: palette.borderStrong, borderRadius: radius.input, paddingHorizontal: 12, minHeight: 44 },
  fieldIn: { flex: 1, fontSize: 15, fontWeight: '600', color: palette.text, paddingVertical: 8, outlineStyle: 'none', ...f } as never,
  fieldU: { ...type.caption1, color: palette.text3, marginLeft: 8, ...f } as never,
  calcCard: { gap: 14 },
  resultBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, backgroundColor: palette.tintSoft, borderRadius: radius.input, paddingHorizontal: 14, paddingVertical: 12 },
  calcT: { fontSize: 14, color: palette.text2, ...f, fontVariant: ['tabular-nums'] } as never,
  resultV: { fontSize: 20, fontWeight: '700', color: palette.tintPressed, ...f, fontVariant: ['tabular-nums'] } as never,

  tracker: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  trackItem: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, cursor: 'pointer' } as never,
  trackActive: { backgroundColor: palette.tint, borderColor: palette.tint },
  trackDone: { borderColor: palette.tintBorder, backgroundColor: palette.tintSoft },
  trackNum: { width: 20, height: 20, borderRadius: 10, backgroundColor: palette.filled, alignItems: 'center', justifyContent: 'center' },
  trackNumT: { fontSize: 11, fontWeight: '700', color: palette.text2, ...f } as never,
  trackT: { fontSize: 12.5, fontWeight: '600', color: palette.text, ...f } as never,

  head: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' },
  eyebrow: { ...type.caption2, color: palette.tint, ...f } as never,
  h1: { fontSize: 30, lineHeight: 36, fontWeight: '700', color: palette.text, letterSpacing: -0.8, ...f } as never,
  sub: { ...type.callout, color: palette.text2, marginTop: 4, ...f } as never,
  headActions: { flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', paddingTop: 4 },

  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  wrapTight: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  twoCol: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  section: { fontSize: 18, fontWeight: '600', color: palette.text, letterSpacing: -0.3, ...f } as never,

  stat: { flexGrow: 1, flexBasis: 200, minWidth: 180, gap: 6 },
  statL: { ...type.caption1, color: palette.text2, ...f } as never,
  statV: { fontSize: 26, fontWeight: '700', color: palette.text, letterSpacing: -0.5, ...f, fontVariant: ['tabular-nums'] } as never,
  statS: { ...type.footnote, color: palette.text3, ...f } as never,

  navCard: { flexGrow: 1, flexBasis: 200, minWidth: 190, gap: 8, minHeight: 170 },
  bigIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: palette.tintSoft, alignItems: 'center', justifyContent: 'center' },
  navT: { fontSize: 18, fontWeight: '700', color: palette.text, ...f } as never,
  navD: { ...type.subhead, color: palette.text2, flex: 1, ...f } as never,

  tHead: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: palette.separator, gap: 8 },
  th: { ...type.caption2, color: palette.text3, textTransform: 'uppercase', ...f } as never,
  tRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: palette.separator, gap: 8, cursor: 'pointer' } as never,
  tRowSel: { backgroundColor: palette.tintSoft, borderRadius: radius.input },
  td: { fontSize: 14, color: palette.text, ...f } as never,
  rowBtns: { flexDirection: 'row', gap: 8 },

  stageCard: { width: '100%', maxWidth: 640, gap: 14 },
  stageOpen: { borderWidth: 1.5, borderColor: palette.tint } as never,
  stageTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stageT: { flex: 1, fontSize: 18, fontWeight: '700', color: palette.text, ...f } as never,
  stageNo: { fontSize: 13, fontWeight: '700', color: palette.text3, ...f } as never,
  arrow: { alignItems: 'center', height: 40, justifyContent: 'center' },
  arrowLine: { width: 2, height: 14, backgroundColor: palette.tint },
  info: { minWidth: 140, flexGrow: 1, gap: 2 },
  infoL: { ...type.caption1, color: palette.text3, ...f } as never,
  infoV: { fontSize: 14, fontWeight: '600', color: palette.text, ...f } as never,

  cols: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingTop: 8 },
  colWrap: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  col: { width: '70%', maxWidth: 46, borderRadius: 8 },
  colV: { fontSize: 11.5, fontWeight: '600', color: palette.text2, ...f, fontVariant: ['tabular-nums'] } as never,
  colL: { ...type.caption1, color: palette.text2, ...f } as never,
  ringV: { fontSize: 30, fontWeight: '700', color: palette.text, ...f } as never,
  legend: { flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },

  costCard: { flexGrow: 1, flexBasis: 180, minWidth: 170, gap: 10 },
  costV: { fontSize: 24, fontWeight: '700', color: palette.text, ...f, fontVariant: ['tabular-nums'] } as never,
  bigNum: { fontSize: 40, fontWeight: '700', color: palette.text, letterSpacing: -1, marginTop: 4, ...f } as never,

  sheet: { maxWidth: 720, width: '100%', alignSelf: 'center', padding: 28, gap: 6 },
  sheetBrand: { ...type.caption2, color: palette.tint, ...f } as never,
  sheetT: { fontSize: 24, fontWeight: '700', color: palette.text, ...f } as never,
  sheetMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: palette.separator, marginVertical: 10 },
  sheetRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: palette.separator },
  sheetTotal: { backgroundColor: palette.cardMuted, paddingHorizontal: 8, borderRadius: 8 },

  barTrack: { height: 10, borderRadius: 5, backgroundColor: palette.filled, overflow: 'hidden' },
  barFill: { height: 10, borderRadius: 5 },
});
