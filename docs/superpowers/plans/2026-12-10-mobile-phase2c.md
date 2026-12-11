# Mobile Phase 2C implementation plan

**Goal:** Complete quality operational workflows using the accepted Phase 1.1 design and existing pinned runtime forms.

**Spec:** `docs/implementation/mobile-phase2c-spec.md`.

**Architecture:** Add exact pinned identity filters and a separate Merchandiser read-only discovery route. Preserve mutation policies. Use activity-focused mobile entry and opt-in mobile form composition, existing authoritative coverage/history and scoped transaction baselines.

## Global constraints

- Stack on `cd8b097`; preserve documentation and Phase 2A/2B worktrees. No merge, deployment, OTA publication or APK distribution.
- Documentation reads/authentication only. Preserve 0008, 0004 and all reservations. No reset, reseed, master changes or direct business SQL writes.
- Use isolated `erve_test` fixtures and labelled browser mocks for writes. No new native dependency/configuration/permission/template/signing/key changes. Fingerprint `ce6e76529ba38c4759b5971f4b042173`.
- Existing execution/detail authorization, pinned definitions, component support, calculations, versions, evidence, idempotency and QA rules remain authoritative.
- No Distributor transactions or financial/management dashboards. No additional prototype or general discovery cycle.

## Review focus

- Old APIs must fail visibly before scoped Factory/QA results are presented.
- Read-only discovery must not grant any mutation or change execution-detail restrictions.
- Renamed/custom activities must be matched by pinned IDs/codes before pagination.
- Evidence refresh, failed saves and stale conflicts must retain unrelated drafts.
- Actual theme must be asserted before labelling captures; fixtures must remain distinct from real documentation records.

## Tasks

- [x] 1. API contracts: tests first for exact `formCode` and `activityId`, pre-pagination matching, minimal Style summary, separate read-only visibility and capabilities. Implement without altering mutation rules. Run API contract/authorization regression.
- [x] 2. Discovery and activity entry: capability protection for Factory/QA, durable Home filters, transaction cards and focused selected-activity route. Explicit Sample size/quantity and Final allocation start, draft resume/final history, role-safe links. Test no automatic start and exact selected IDs.
- [x] 3. Execution forms: opt-in mobile continuous/collapsible pinned sections, configurable progress/incomplete-field navigation, evidence states, saved-baseline and safe stale/failed/pending/duplicate behavior. Preserve Sample bridge, PPM, Inline/Final disposition/history. Run shared/web regressions for shared changes.
- [x] 4. Verification/evidence: preserve baseline business hashes and native fingerprint, fix dark fixture capture labels using resolved-theme assertions, test 320/360/412px light/dark, retain biometric flake, record actual versus fixture evidence, review and package compact ZIP/patch/coverage/assessment. Stop locally.

## Ledger

2026-12-10: Sibling worktree `erve-mobile-phase2c`, branch `feature/mobile-polishing-phase2c`, created from cd8b097. Accepted spec/design authorize implementation directly. Manifest refreshed: 27 documents, 10 Job Orders, zero executions/inspections; existing documentation work has not advanced. Read-only hashes captured for 108 business tables. Use delegated tasks sequentially per subagent-driven-development; root handles integration/evidence and explicitly scoped files. No general discovery/prototype cycle.

2026-12-11: API committed b639593. Integrated discovery/forms and review corrections: exact pinned identities, safe start/history/draft priority, per-read capabilities and response validation, cancelled-job locks, account query-cache eviction, user-owned Sample drafts, pending batch-reason lock and query-aware navigation. Actual browser checks 71/71; documentation hashes and all manifest records unchanged. Final fixture recapture and review packaging follow local verification; no release actions authorized.

Final verification: actual 71 checks / 23 captures and fixture 71 / 26 passed; all 108 business hashes and manifest documents unchanged. Mobile build, mobile/shared/web types, changed-file lint, shared 56 and web 68 tests passed. Final mobile suite: 599 passed, one skipped, two legacy biometric timing failures; focused rerun reduced this to one failure reproduced on unchanged Phase 2B. Initial branding timeout passed in final full run. Existing native fingerprint preserved. Review artifacts include assessment, inventory, roles/workflows, API rollout/rollback, patch, representative separately labelled screenshots and checksums; no release performed.
