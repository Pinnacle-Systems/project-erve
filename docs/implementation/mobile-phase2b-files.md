# Phase 2B changed-file inventory

Base: `cb7c201`. Branch: `feature/mobile-polishing-phase2b`. Only this sibling worktree is changed.

| File | Responsibility |
| --- | --- |
| `apps/api/src/modules/job-orders/job-orders.quality-work.test.ts` | QA queue identity projection compatibility regression |
| `apps/api/src/modules/job-orders/job-orders.service.ts` | Assigned scope, authorized Style/next-action and actor/Factory capability projections; legacy flag preserved |
| `apps/api/src/modules/job-orders/job-orders.test.ts` | Paginated summary, authorization, backward compatibility and capability integration fixtures |
| `apps/api/src/modules/job-orders/job-orders.validation.ts` | Optional ACTIVE/HISTORY assigned scope |
| `apps/mobile/src/ota/update-guards.test.tsx` | Regression coverage for the associated workflow and failure states |
| `apps/mobile/src/ota/update-guards.ts` | Managed-form saved baselines while retaining unrelated dirty fields |
| `apps/mobile/src/pages/DashboardPage.test.tsx` | Regression coverage for the associated workflow and failure states |
| `apps/mobile/src/pages/job-orders/FactoryActions.test.tsx` | Regression coverage for the associated workflow and failure states |
| `apps/mobile/src/pages/job-orders/FactoryConfirmation.tsx` | Commercial review sheet, acknowledgement/revision and confirmed response handling |
| `apps/mobile/src/pages/job-orders/FactoryPreparedEditor.test.tsx` | Regression coverage for the associated workflow and failure states |
| `apps/mobile/src/pages/job-orders/FactoryPreparedEditor.tsx` | Applicable sizes, cumulative integer/bulk entry, commitments, review/save and safe recovery |
| `apps/mobile/src/pages/job-orders/FactoryProductionPanel.tsx` | Runtime stage states, review/remarks, permitted Undo and gate controls |
| `apps/mobile/src/pages/job-orders/FactoryTaskDetailPage.test.tsx` | Regression coverage for the associated workflow and failure states |
| `apps/mobile/src/pages/job-orders/FactoryTaskDetailPage.tsx` | Operational overview, contextual sections, retained commercial/history information and recoverable refreshes |
| `apps/mobile/src/pages/job-orders/FactoryTaskListPage.test.tsx` | Regression coverage for the associated workflow and failure states |
| `apps/mobile/src/pages/job-orders/FactoryTaskListPage.tsx` | URL search/scope, infinite cursor cards, Style thumbnails and list states |
| `apps/mobile/src/pages/job-orders/factory-action.ts` | Guarded/idempotent writes, robust errors and authoritative response snapshots |
| `apps/mobile/src/pages/job-orders/factory-workflow.test.ts` | Regression coverage for the associated workflow and failure states |
| `apps/mobile/src/shell/mobile-navigation.test.ts` | Regression coverage for the associated workflow and failure states |
| `apps/mobile/src/shell/mobile-navigation.ts` | Verified configured PPM activity-name search |
| `docs/implementation/mobile-phase2b-assessment.md` | Specification, implementation plan, review report, coverage, inventory or device acceptance instructions |
| `docs/implementation/mobile-phase2b-coverage.csv` | Specification, implementation plan, review report, coverage, inventory or device acceptance instructions |
| `docs/implementation/mobile-phase2b-device-checklist.md` | Specification, implementation plan, review report, coverage, inventory or device acceptance instructions |
| `docs/implementation/mobile-phase2b-files.md` | Specification, implementation plan, review report, coverage, inventory or device acceptance instructions |
| `docs/implementation/mobile-phase2b-spec.md` | Specification, implementation plan, review report, coverage, inventory or device acceptance instructions |
| `docs/superpowers/plans/2026-12-10-mobile-phase2b.md` | Specification, implementation plan, review report, coverage, inventory or device acceptance instructions |
| `packages/shared/src/factory-workflow.ts` | Shared presentation of existing runtime gate/action facts |
| `packages/shared/src/index.ts` | Export the shared Factory runtime presentation helper |
| `packages/types/src/operations.ts` | Optional assigned Style/next-action and detail capability response types |

No native dependency/configuration, schema, client transport, authentication implementation or web application source changed. Local evidence harnesses and captures live under the original checkout's ignored `.artifacts/mobile-phase2b/`; the compact ZIP includes the representative evidence and an implementation patch.
