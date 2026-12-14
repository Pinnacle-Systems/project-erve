# Mobile Phase 2D Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development to implement and review the workflow task; root coordinates local evidence and packaging.

**Goal:** Activate Distributor inventory, one-size FIFO sales and return entry, authorized history/details and permitted cancellation.

**Architecture:** Reuse existing retail-store-inventory and Store FIFO APIs, existing shared types, branded mobile components and focused-navigation/HTTP/OTA guards. No new API dependencies are planned; preserve server allocation and permissions.

**Tech Stack:** React, React Query, TypeScript, Vitest, Express/Prisma and existing browser CDP harness.

**Spec:** `docs/implementation/mobile-phase2d-spec.md` (accepted user specification).

## Global constraints

- Stack on `fd0952a`, branch `feature/mobile-polishing-phase2d`; preserve all earlier worktrees and documentation checkout.
- No shared documentation business writes, master/mapping/account edits, reseeding or downstream transactions. Only verified local documentation reads/authentication; isolated API tests and clearly labelled browser mocks for populated cases.
- No permission broadening, alternate ledger/FIFO, batch API, receipt/approval/credit-note/financial actions, Accountant or Senior Management dashboards.
- Native fingerprint `ce6e76529ba38c4759b5971f4b042173`; no native dependencies, permissions, templates, configuration, signing, keys, ADB, merge, deployment, OTA publication or APK distribution.
- User approved existing design and implementation directly; no new prototype/discovery or approval cycle.

## Review focus

- Ambiguous network outcomes must retain an immutable payload/key for exact retry; changed inputs must never reuse a successful key.
- Same-frame duplicate taps and repeated size entry must never resend old size/quantity.
- Account/Store/query isolation and cancellation version conflicts must fail safely.
- Pending and approved return reservations, OUTRIGHT and date-ineligible receipts must keep their existing distinct semantics.
- Real empty documentation reads and populated fixtures must be separately labelled; no claim of device or populated operational acceptance.

## Tasks

### Task 1: Distributor operational workflow

**Files:** Create `apps/mobile/src/pages/distributor/*`; modify `apps/mobile/src/routes/AppRoutes.tsx`, `apps/mobile/src/shell/mobile-navigation.ts`, shell labels and mobile styles only as needed. Reuse inventory/FIFO/sales-report/return API modules and shared types without API changes unless an established gap requires an additive contract.

**Interfaces:** Consume GET `/retail-store-inventory` (Store cursor, storeKey/style filters, complete native matrices), GET `/retail-store-inventory/sources`, GET `/retail-store-inventory/store-fifo/availability`, POST FIFO `/sales-reports` and `/returns` with Idempotency-Key, GET `/distributor-sales-reports` and `/:id`, GET `/distributor-returns` and `/:id`, POST `/:id/cancel` with expectedVersion. Confirm actual API mounts before using them.

- [ ] Read specification and actual service/routes/types/web dialog/card contracts.
- [ ] Write and run failing user-behavior tests for Distributor navigation, server filtered/cursor inventory/history, native assortment, OUTRIGHT handling, account query keys, authoritative availability, numeric validation, explicit review, exact retry, double taps, changed failed payload, next-size reset/refetch, lifecycle details and version cancellation.
- [ ] Implement compact Home actions and Home/History persistent destinations, focused entry, style-oriented Store selection/search/source views, sales/return entry and result continuation, authorized history/details/cancellation.
- [ ] Run focused tests, mobile types/lint/build; self-review against all specification sections. Commit implementation and tests; write report with precise contracts, test evidence and limitations.
- [ ] Independent task review and fixes.

### Task 2: Phase 2C follow-up, verification and review package

**Files:** QA presentation files only for established wrapping/wording/contrast findings; `docs/implementation/mobile-phase2d-*`; reproducible verification tooling under `tools/mobile-phase2d/`; ignored evidence `.artifacts/`.

- [ ] Complete independent Phase 2C form/transaction-safety review against accepted baseline; fix only reproduced/established defects, preserving biometric baseline evidence.
- [ ] Refresh shared local scenario manifest and capture business-table preservation before/after; run relevant isolated FIFO/authorization/API, shared/web, client, Factory/QA/OTA/mobile regression and builds.
- [ ] Capture actual authorized documentation reads and separately labelled populated fixture scenarios at 320/360/412px light/dark, with resolved-theme assertions and blocked documentation business writes.
- [ ] Compare native fingerprint and protected files; record remaining populated/device/APK/rollout limitations.
- [ ] Produce assessment, changed files, workflow/permissions matrix, contract/compatibility report, patch, screenshots, test/preservation/native evidence, Phase 2E recommendation and compact ZIP. Final independent whole-branch review; stop locally.

## Ledger

2026-12-11: Created sibling worktree `C:/Users/kalay/workspace/erve-mobile-phase2d` from accepted `fd0952a`. Documentation checkout dirty state retained. Existing APIs cover planned workflows; sales history supports cursor only, returns supports status before pagination; do not invent unsupported Store/style history filters. Inventory pagination is by Store with full matrices, not Style. No API enhancement currently justified.

Preflight: Task 1 internally agrees (existing API contracts consumed; tests exercise effects). Task 2 internally agrees (read-only actual evidence, isolated fixture writes). Shared interface: Task 1 creates mobile routes/pages; Task 2 consumes them for screenshots/regression and may adjust only QA presentation. No concurrent mutation of those files. Ruling: implement approved existing design directly because user explicitly excluded another discovery/prototype exercise.
