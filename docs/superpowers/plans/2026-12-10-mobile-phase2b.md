# Factory Mobile Phase 2B Implementation Plan

> Use superpowers:executing-plans in this session. The user has approved the Phase 1.1 design and explicitly requested implementation and local verification.

**Goal:** Make existing Factory operational workflows compact, discoverable and safe on mobile.

**Architecture:** Retain the existing React routes, authenticated image component, mutation APIs and OTA protections. Add only an assigned-task server scope and authorized Style summary projection. Present authoritative workflow facts without changing business rules.

**Tech Stack:** React, TanStack Query, React Router, Vitest, Express, Prisma, existing tokens.

**Spec:** `docs/implementation/mobile-phase2b-spec.md`; visual reference is the original checkout's `.artifacts/mobile-phase1-1-prototype/app`.

## Global constraints

- Stack on `cb7c201` without merging main. Preserve both existing worktrees and documentation evidence.
- Documentation environment permits reads and authentication only. Preserve 0008, 0004 and all reservations. No reset, reseed, master edits, direct SQL writes or business transactions.
- No native dependencies/configuration, QA execution redesign, Distributor or financial workflows. No deployment, distribution, merge or OTA publication.
- Existing mapping, live origin, role, thumbnail authorization, expected versions, disclaimer revisions and idempotency remain authoritative.
- Isolated fixtures may exercise write paths; documentation scenarios must not be advanced.

## Review focus

- Search/scope changes during a pending page request must never mix records from different queries.
- Quantity edits and unrelated draft fields survive failed saves; refreshing a stale record never silently rebases a draft.
- Repeated taps and ambiguous network outcomes reuse the exact pending request, without reporting success early.
- Independent pre-production gates and latest Inline QA results control stage actions; Factory never gains Undo authority.
- Narrow screens, dark mode, missing images and sticky controls remain readable and reachable.

## Tasks

### Task 1: Baseline and QA discovery correction

Files: `shell/mobile-navigation.ts`, its tests; local evidence harness.

- [x] Capture fingerprint, baseline suites and actual Factory before screenshots; refresh scenario manifest and snapshot business hashes.
- [x] Reproduce PPM search returning no configured PPM activity using actual read-only QA responses.
- [x] Add failing navigation test, use supported verified activity-name search, rerun navigation/QA tests and verify returned activities.

### Task 2: Assigned-work contract and cards

Files: API job-orders validation/service/tests, `packages/types/src/operations.ts`, mobile Factory list/tests.

Interfaces: optional `scope: ACTIVE | HISTORY` intersects existing `status`; absent scope preserves prior behavior. Optional `primaryStyle` follows `JobOrderSummary.primaryStyle`.

- [x] Test >50 records, search and scope before pagination, factory/live isolation, missing images and absence of restricted fields.
- [x] Implement narrow additive scope and Style summary, preserving current default and limits.
- [x] Test list load-more, errors/retries, URL search/scope/status and contextual links, then implement infinite-query cards.

### Task 3: Detail, confirmation and stage execution

Files: Factory detail, focused Factory components/workflow helper and tests.

Interfaces: existing JobOrderDetail runtime stages/quality history and preparedQuantityEntry; existing action endpoints and bodies.

- [x] Add failing tests for independent gates, Inline QA completion locks, authorized Undo, terms/revision/version and duplicate/error handling.
- [x] Implement compact detail overview, contextual links, expandable authorized information, commercial review and stage confirmation/remarks/reason controls.
- [x] Verify role restrictions and request bodies against existing backend rules; no new permission or workflow contract.

### Task 4: Prepared editor and scoped dirty baselines

Files: prepared editor/helpers/tests, OTA dirty tracker/tests, Factory detail integration.

Interfaces: line-size IDs; existing prepared quantity action, version/idempotency; Final coverage availableBySize. Scope dirty resets to the successfully saved form only.

- [x] Test unequal plans, actual selected Style IDs, integer/bulk/step entry, caps/floors, totals, failed/stale saves and duplicate retries.
- [x] Implement style-grouped editor and review/save; show authoritative commitments only, explicitly report gaps.
- [x] Test and implement scoped saved baselines for navigation and OTA trackers, retaining unrelated draft protection and pending writes.

### Task 5: Verification and review evidence

Files: assessment, coverage matrix, changed-file inventory and local review ZIP.

- [x] Run mobile/client and relevant API regression suites, build, typecheck, lint, OTA safety tests and responsive browser checks.
- [x] Capture actual after screenshots at 320/360/412px in light/dark; fixture-only write-path evidence distinctly labelled.
- [x] Compare business hashes and fingerprints; retain local APK 0.3.0 evidence and known biometric timing limitation.
- [x] Review branch, correct material issues with regression tests, package representative evidence and stop for review.

## Execution ledger

2026-12-10: Created sibling worktree `C:/Users/kalay/workspace/erve-mobile-phase2b` on `feature/mobile-polishing-phase2b`, stacked at cb7c201. Ruling: use the established sibling worktree convention to avoid modifying the dirty documentation checkout. Refreshed shared manifest read-only: 10 Job Orders, 0 executions, 27 documents. Baseline hashes recorded for 108 business tables. All documentation transactions remain prohibited.

2026-12-10 completion ledger: QA mismatch reproduced with actual returned activity identity and corrected (red/green navigation tests). Assigned scope/Style summary and actor capability contract verified against isolated >50-record fixtures. Factory forms, stage/quantity safety and focused dirty baselines implemented and tested. Fresh reviewer findings reproduced and fixed: cached-form refresh retention, equal-version QA/commitments, revised retries, legacy flags, actor/factory viability and gateway envelopes. Full mobile 571 passed/1 existing skip; API 95; client 57; targeted web 13. Final visual-only review-focus/compact-total change: prepared editor 9 passed and mobile rebuild/lint passed. Actual browser 87 checks/34 captures; fixture browser 30 checks/11 captures and four intercepted writes. 108 business hashes and all 27 manifest records/reservations unchanged. Native fingerprint unchanged; 0.3.0 APK hash rechecked. Biometric timing flake retained; final full suite passed without auth changes. User stop point means keep the local stacked branch/worktree and compact review ZIP; no merge/push/deployment/publication/distribution.

Final contract audit: internal Factory activation status is explicitly excluded from the QA work identity. Regression observed red then green; all 7 QA work tests passed, including the 105-candidate pagination case. API typecheck passed.
