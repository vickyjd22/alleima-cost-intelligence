# Role Permission Matrix

See docs/ROLE_PERMISSION_MATRIX.md existing + 15 demo roles in profile switcher. Maker-checker enforced in demo approvals; production enforcement in Functions + Firestore rules.

## Demo personas (v2)

The review build signs in without a password through twelve personas (`src/domain/personas.ts`). Each has a fixed uid so maker != checker holds inside one browser. Approval chains are in `src/domain/workflow.ts` and listed in the Audit screen.

| Persona | Role | Raises | Approves |
|---|---|---|---|
| Costing Analyst | costing | rate, run, allocation, policy, close, unlock, variance | n/a (maker) |
| Costing Manager | costing | | costing review steps |
| Finance Controller | finance | | finance steps, variance closure, allocation review |
| Plant Head | management | | policy, close sign-off, unlock |
| Production Manager | productionMgr | WIP adjustment, abnormal loss | operations steps, variance owner step |
| Process Engineer | engineering | BOM/routing, productivity, new product | |
| Shop-floor Supervisor | supervisor | production entries | |
| Stores Executive | stores | receipts, issues, reservation | |
| Quality Engineer | quality | quality clearance | |
| Sales Manager | sales | work orders | |
| Cost Auditor | auditor | | read-only |
| System Admin | clientAdmin | | no approvals |
