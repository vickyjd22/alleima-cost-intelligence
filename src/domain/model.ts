/** Operational records of the v2 costing flow (work orders, entries, runs, close). */
import type { AuditMeta, WorkOrder, AuditEvent } from './types';
import type { ProductivityTable, RateCard, Routing, StandardCostResult } from './standardCost/types';
import type { SopicRow } from '../lib/reconciliation';
import type { ApprovalRecord } from './workflow';

export interface WorkOrderRec extends WorkOrder {
  customer: string;
  period: string;
  /** Effective standard cost run used to cost this order. */
  stdRunId: string;
  heatId: string;
  /** Raw-material kg issued from stock against this order. */
  rmIssuedKg: number;
  orderNo: string;
}
export type { AuditMeta };

export interface ProdEntry {
  id: string;
  woId: string;
  seq: number;
  inputKg: number;
  goodKg: number;
  /** recoverable scrap returned to stores */
  scrapKg: number;
  rejectKg: number;
  reworkKg: number;
  hours: number;
  at: string;
  by: string;
}

export interface Heat {
  id: string;
  itemCode: string;
  description: string;
  receivedKg: number;
  /** actual landed rate per kg (manual §6.1) */
  landedRate: number;
  receivedOn: string;
}

export type RunStatus = 'Draft' | 'InReview' | 'Rejected' | 'Approved' | 'Effective' | 'Superseded';

export interface CostRun {
  id: string;
  productId: string;
  version: number;
  status: RunStatus;
  approvalId: string | null;
  /** Frozen inputs: approved runs are immutable (rule COST-02). */
  snapshot: { routing: Routing; tables: Record<string, ProductivityTable>; cards: Record<string, RateCard> };
  result: StandardCostResult;
  supersedes: string | null;
  createdBy: string;
  createdAt: string;
  effectiveFrom: string | null;
  note: string;
}

export interface Investigation {
  id: string;
  woId: string;
  category: 'Material price' | 'Material usage' | 'Scrap recovery' | 'Efficiency' | 'Yield' | 'Utilization' | 'Cost';
  baseline: number;
  actual: number;
  amount: number;
  rootCause: string;
  corrective: string;
  owner: string;
  due: string;
  approvalId: string;
}

export interface CloseState {
  period: string;
  /** step id -> done flag. Automatic checks are computed; manual ones are ticked here. */
  manual: Record<string, boolean>;
  locked: boolean;
  signOffApprovalId: string | null;
  unlockApprovalId: string | null;
  lockedAt: string | null;
}

export interface SopicInvoice extends SopicRow { customerName: string; dispatchKg: number }

export interface CcMonth {
  costCentre: string;
  scheduledHrs: number;
  availableHrs: number;
  productiveHrs: number;
  breakdownHrs: number;
  changeoverHrs: number;
  budgetedHrs: number;
  actualCost: number;
}

export interface AllocationPool {
  id: string;
  costCentre: string;
  name: string;
  amount: number;
  driver: string;
  /** receiving cost centre -> driver quantity */
  quantities: Record<string, number>;
}

export interface AuditLogEntry extends AuditEvent { actorName: string; role: string }

export type { ApprovalRecord };
