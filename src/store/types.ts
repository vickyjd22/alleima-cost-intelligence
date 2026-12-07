import type { Masters } from './helpers';
import type {
  AllocationPool, AuditLogEntry, CcMonth, CloseState, CostRun, Heat, Investigation, ProdEntry, SopicInvoice, WorkOrderRec,
} from '../domain/model';
import type { ApprovalRecord } from '../domain/workflow';
import type { Movement } from '../domain/types';
import type { LedgerState } from '../domain/services';

export interface ReconTiming {
  id: string;
  kind: 'sales' | 'dispatch';
  description: string;
  /** value (sales) or kg (dispatch) */
  amount: number;
  explained: boolean;
  note: string;
}

export interface InvoiceResolution {
  action: 'valid' | 'cancelled' | 'creditNote' | 'pc';
  ref: string;
  note: string;
  newPc?: string;
  by: string;
}

export interface WipAdjustment { id: string; woId: string; amount: number; reason: string; approvalId: string; applied: boolean }
export interface AbnormalLoss { id: string; woId: string; kg: number; value: number; reason: string; approvalId: string; classified: boolean }

export interface ScenarioData {
  masters: Masters;
  approvals: ApprovalRecord[];
  runs: CostRun[];
  workOrders: WorkOrderRec[];
  entries: ProdEntry[];
  heats: Heat[];
  ledger: LedgerState;
  movements: Movement[];
  investigations: Investigation[];
  pools: AllocationPool[];
  ccMonth: CcMonth[];
  allocationOverrides: Record<string, number>;
  allocationPosted: Record<string, boolean>;
  invoices: SopicInvoice[];
  ledgerSales: number;
  timing: ReconTiming[];
  resolutions: Record<string, InvoiceResolution>;
  close: Record<string, CloseState>;
  lockedPeriods: string[];
  wipAdjustments: WipAdjustment[];
  abnormalLosses: AbnormalLoss[];
  audit: AuditLogEntry[];
  counter: number;
}

export const STATE_VERSION = 3;
