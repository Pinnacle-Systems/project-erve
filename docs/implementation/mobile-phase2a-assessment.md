# ERVE Mobile Polishing — Phase 2A assessment

**Review date:** 10 December 2026 (IST). **Status:** implemented and locally verified; ready for review with the native and production-provenance limitations below. Phase 2B has not started.

## Result and boundaries

The operational React application now has the approved compact branded shell, meaningful header titles and parent navigation, role-aware Home/work navigation, compact operational tiles, focused detail/transaction mode, and authenticated Style thumbnails. Existing account/profile, appearance selection, biometric enrollment and OTA notification infrastructure remain in place. The Phase 1.1 prototype supplied the visual patterns; its fixture data and transaction implementation were not copied.

Unsupported home counts and the legacy recent-activity feed were removed. Home does not query truncated Factory/QA/Job Order lists or label loaded-page lengths as totals. Actual lists load when opened. No inactive finance/reporting/Distributor tiles, role selector, new permissions, backend changes or business-rule changes were introduced.

The native fingerprint is unchanged: `ce6e76529ba38c4759b5971f4b042173`. Offline inspection establishes compatibility with the local 0.3.0 APK candidate. Its identity as the APK actually distributed to production users is awaiting confirmation; native execution of the new bundle is not certified.

## Engineering and preservation

- Feature worktree: `C:/Users/kalay/workspace/erve-mobile-phase2a`, branch `feature/mobile-polishing-phase2a`.
- Starting commit: fetched `origin/main`, `1fbf9ec2afadc42d86a61495d701ae522abd3cfb`. Original documentation checkout: `feature/user-documentation-pilot` at `77808d9c3370309424b627dfed435ec6b25f3e5a`.
- Latest main added only the accepted web Order Sheet thumbnails. The original checkout's `.gitignore`, CDP-driver edits, documentation scripts, plans and guides were preserved.
- No AGENTS.md or standalone current implementation SOP/UI-patterns document was found in the checkout or checked ancestors. Reviewed available mobile scope, authorization definitions, existing mobile/shared UI composition, QA contracts, documentation coordination instructions, approved prototype/mapping and OTA documentation. The older scope document's Merchandiser QA discovery claim is contradicted by current backend enforcement; this phase follows the enforced contract.
- Read `.artifacts/documentation/shared-workflows/scenario-manifest.json` before scenario access. All records, including Job Orders 0008 and 0004, were preserved.
- The existing local PostgreSQL container was stopped initially and was started without restore, reseed, migration or data preparation. Configuration verification required loopback access, database `erve_documentation`, login `erve_documentation_app`, and the prepared-documentation marker/state. Integration switches remain disabled and the existing documentation API process uses its loopback-only network guard.
- Preservation queries used `default_transaction_read_only=on`. Before/after ordered row-content SHA-256 hashes and counts match for all **108 compared business tables**. Authentication/session/device/rate-limit, users, audit and migration/documentation metadata tables were excluded explicitly; authentication legitimately creates sessions. This is a scoped business-data comparison, not a claim that session metadata stayed identical.
- Browser verification allowed local reads and authentication only. Zero business mutation requests were sent. No additional fixtures, master edits, production-server calls, publication, merge, deployment or APK distribution occurred.
- Phase 0 findings, Phase 1 and Phase 1.1 apps/evidence remain in the original checkout. The Phase 0 register is retained, not replaced by this report.

## Implemented roles and routes

| Role              | Home actions                                                   | Secondary navigation                                | Actual destination/scope                                                                                                                                                                                                                     |
| ----------------- | -------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Factory User      | Assigned jobs; Production; Prepared quantities; Quality status | My Work (`/work`)                                   | `/factory-tasks`; section shortcuts carry `?section=production`, `prepared` or `quality` into the assigned list. Selecting a job targets its corresponding detail section. Existing factory assignment enforcement remains authoritative.    |
| QA User           | PP Sample; PPM; Inline QA; Final QA; Reinspection              | My Work (`/work`)                                   | `/qa?search=PP%20Sample`, `PPM`, `Inline`, `Final`; `/factory-rework`. Search is the existing server's case-insensitive activity/job/factory search, not a new activity-type enum. Applied search stays visible and survives status changes. |
| Merchandiser      | Job Orders; Production & quality                               | Job Orders (`/job-orders`)                          | Active live Job Orders; `?section=quality` carries selection into the job's quality section. Authorized detail/history reads remain available. No QA work/reinspection discovery link or request.                                            |
| Administrator     | Job Orders; QA work; Production exceptions; Reinspection       | Operations (`/work`)                                | `/job-orders`, `/qa`, `/job-orders?delayed=true`, `/factory-rework`. Production exceptions means delayed active live jobs using the supported server filter; it is not an invented exception feed or aggregate.                              |
| Accountant        | Explicit existing mobile scope message; profile/appearance     | Home only                                           | No new financial screens or inactive Finance tile.                                                                                                                                                                                           |
| Senior Management | Explicit existing mobile scope message; profile/appearance     | Home only                                           | No new dashboards or inactive Reports tile.                                                                                                                                                                                                  |
| Distributor       | Explicit existing mobile scope message; profile/appearance     | Home only                                           | No stock, sales, returns or inactive History tile.                                                                                                                                                                                           |
| Multiple roles    | Union of each role's supported actions, each action ID once    | Operations, otherwise My Work, otherwise Job Orders | Role union is tested using mocked identities; no multi-role documentation account was created. No backend access is added.                                                                                                                   |

Existing route guards and authorization constants were preserved. The new `/work` route is a navigator over the same authorized actions, not a new operational feed. Existing detail routes remain accessible: `/factory-tasks/:id`, `/job-orders/:id`, `/qa/:id` and `/quality-executions/:executionId`.

QA queue cards now target the selected activity's stable element ID on its Job Order. Opening a record does not start an execution. Merchandiser execution-detail Back returns to Job Orders rather than the forbidden QA discovery API.

## Shared mobile component inventory

| Component/foundation                               | Use in this phase                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AuthenticatedShell`                               | Canonical existing ERVE asset, compact header/title/Back, one content scroller, minimal persistent navigation, existing account and enrollment interactions.                                                                                                                                              |
| `mobile-navigation.ts`                             | Shared role/action policy, secondary label/destination and focused-route context.                                                                                                                                                                                                                         |
| `MobileNavigationTile`, `MobileIcon`               | Compact actionable Home/work tiles using existing theme tokens.                                                                                                                                                                                                                                           |
| Compact attention composition in `DashboardPage`   | Action prompt without fabricated operational counts.                                                                                                                                                                                                                                                      |
| `MobileState`                                      | Explicit locked/scope state for roles whose new workflows are deferred; supports empty/loading/error composition without fabricating data.                                                                                                                                                                |
| `MobileTransactionCard`                            | Operational Job Order cards.                                                                                                                                                                                                                                                                              |
| `MobileStyleThumbnail`                             | Authenticated blob fetch through the existing API client, readable fallback, lazy image display, request cancellation and object-URL cleanup; consumed by internal Job Order list and details. Factory summary API lacks Style metadata, so no per-row detail-fetch fanout was added to the Factory list. |
| `FocusedTransactionLayout`                         | Hides bottom navigation at existing protected detail/entry boundaries; retains header context and Back. Uses router transition blocking, existing dirty-field tracker, existing HTTP write tracker and shared `ConfirmDialog`.                                                                            |
| Existing search/filter and status composition      | Retained mobile list controls and existing operational-state labels; QA search/status is URL-backed and server-filtered.                                                                                                                                                                                  |
| Existing quantity/batch/action/evidence components | Retained existing number/size controls, `FinalBatchAllocationForm`, `QualityExecutionForm`, QA checklist, evidence gallery, action areas and confirmation dialogs. No business forms were prematurely migrated.                                                                                           |

New numeric editors, size-wise quantity editors, sticky transaction action bars and KPI cards were not needed to establish this navigation foundation. Their existing operational versions remain in place; detailed redesign and dedicated new abstractions belong to the respective workflow phases.

## Focused transaction and OTA safety

The shell removes persistent bottom navigation on existing operational detail routes. A single React Router data router enables blocking of links, programmatic switches and history Back while preserving the existing route tree and providers. Edited fields cause a review dialog; Stay preserves the mounted form. Navigation confirmation is held while API saves/evidence uploads are on the wire. Browser close/reload retains a native before-unload warning for edited fields or active writes.

The guard conservatively warns after a field edit even if a subsequent save has persisted it; it does not infer that every field on a mixed-action page was saved. Transaction versions, quantities, eligibility, idempotency, mutation handlers, pinned forms, evidence uploads and outcomes were not changed.

Existing OTA route, dirty-field, mutation-cache, in-flight HTTP and activation guards were retained and tested. Bottom navigation reserves the published OTA banner height; focused content retains its clearance. The existing viewport/safe-area and native theme-surface handling remain in place. No native dependencies, permissions, templates, launcher/splash assets, Capacitor configuration, manifests or lockfile changed.

## Merchandiser read-only discovery contract still required

Current `GET /job-orders/quality-work` and `/job-orders/quality-work/summary` require `ADMIN` or `QA_USER`. `MERCHANDISER` execution-detail reads do not imply work-discovery or execution authority. This implementation avoids those discovery calls for Merchandiser-only users.

For a subsequent backend decision, the exact required contract is:

1. An explicitly authorized **read-only** quality-work discovery endpoint (either a separate visibility endpoint or a separately guarded read policy for the current endpoint); Merchandiser may discover only Job Orders and execution summaries it is already allowed to read.
2. Preserve the current cursor-paginated `PaginatedResponse<QualityWorkItem>` envelope: stable `jobOrderId`, `jobOrderNumber`, minimal factory identity, stable `processFlowVersionStageId`, activity name/sequence/status, pinned form/version, eligibility and available execution/history links. Do not advertise mutation capability from visibility access.
3. Apply filters **before pagination**: `status` (`NOT_AVAILABLE`, `AVAILABLE`, `IN_PROGRESS`, `COMPLETED`, `FAILED`, `MISSED`), boolean `conflict`, `factoryId`, trimmed `search`, `cursor`, and integer `limit` 1–100 (default 25). Search must retain the existing job number/factory code/name/activity name behavior.
4. If aggregate counts are exposed, provide an authorized summary with the same organizational/eligibility scope and explicit supported filter scope. The current summary accepts only `factoryId`; a page length is never a replacement total.
5. Keep all execution create/start/update/finalize/retry and reinspection readiness/cancel/reject policies unchanged. Add authorization tests proving discovery/detail reads succeed while each operational write remains forbidden to Merchandiser-only users.

No such endpoint or policy change was made in Phase 2A.

## Verification and evidence

| Check                              | Result and limits                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile regression suite            | **43 files; one complete run passed 538 tests with 1 existing skip.** Final split verification passed the known flaky biometric file (23 tests) and the remaining 42 files (515 passed, one existing skip). Includes current authentication, secure session/biometrics, operational forms, evidence, theme and OTA service/guard/tooling tests, plus new role-union/context/focused-navigation tests. |
| Client regression                  | **4 files; 57 passed.**                                                                                                                                                                                                                                                                                                                                                                               |
| Existing web regression            | **5 tests passed** in the existing Order Sheet list regression; no web/shared/backend source changed. This was targeted coverage, not the entire web test suite.                                                                                                                                                                                                                                      |
| Builds                             | Mobile and web production builds passed, including their TypeScript checks. Existing large-chunk warnings remain.                                                                                                                                                                                                                                                                                     |
| Lint/format                        | Mobile ESLint and formatting of changed source passed.                                                                                                                                                                                                                                                                                                                                                |
| Independent source review          | Two important findings (role union and router-wide unsaved protection) were reproduced with failing tests and corrected. Re-review reported no critical/important findings.                                                                                                                                                                                                                           |
| Actual application browser checks  | **141 checks passed across 52 captures**: all seven documentation logins/homes; 320, 360 and 412px at 800px height; light and system-dark; all 15 role-specific tile destinations; selected-activity focus; Factory contextual detail navigation; loading, error, empty and scope/locked states; new navigation touch-target geometry.                                                                |
| Actual browser unsaved-flow checks | **10 further checks passed**: edited PP Sample start quantity; header Back and history Back; Stay preserves the entered quantity; confirmed Leave returns to QA; account/appearance access; zero business writes. Two additional captures. These are browser tests, not native Back certification.                                                                                                    |
| Unavailable operational states     | Existing documentation data contains no populated executions/batches/evidence/stock transactions suitable for full native transaction walkthroughs. Isolated unit fixtures/mocks cover guard/write states without creating business records. No executed transaction or native evidence-upload claim is made.                                                                                         |
| Documentation preservation         | All 108 compared business-table hashes/counts unchanged; zero business write requests.                                                                                                                                                                                                                                                                                                                |

Initial full runs hit filesystem/worker timeouts and an existing biometric timing flake, also reproduced on the unchanged baseline. Isolated baseline reruns passed (53 tests). A complete feature run passed 538 tests with one skip; a subsequent final full run reproduced the same pre-existing biometric timing failure (537 passed, one failed, one skipped). That unchanged biometric file passed all 23 tests in isolation; the remaining 42 files passed 515 tests with one existing skip in a separate final run. No assertions or timeout configuration were weakened. This known full-suite timing instability remains a limitation rather than an unrelated authentication change. Capture harness navigation-context retries are recorded privately and are not counted as application checks. Deliberately induced local-network failures generated the expected QA error state.

Representative before images are unchanged **actual Phase 0 operational screenshots**, captured 4 December at 412×915. Mobile code at that baseline matches the pre-change code at the fetched main baseline. After images show the actual integrated app against the same preserved documentation records at 320/360/412×800. They are not prototype screenshots. Different capture heights are identified in the review gallery; no image was rescaled to imply identical geometry.

Private raw evidence lives under `.artifacts/mobile-phase2a/` in the original checkout and test/build evidence under the same directory in the feature worktree. The external ZIP includes the assessment, screenshot inventory and representative original PNGs, not browser profiles, authentication data, APKs, database snapshots or raw logs.

## Native fingerprint and APK compatibility

| Artifact                                             | Version/source                                                                                     | Embedded fingerprint               | Assessment                                                                                                                                          |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Starting and final source                            | `0.3.0`, native inputs unchanged                                                                   | `ce6e76529ba38c4759b5971f4b042173` | Equal before/after; OTA-first source constraint satisfied.                                                                                          |
| Local Downloads `erve-0.3.0-production-77808d9c.apk` | versionName `0.3.0`, versionCode `300`; embedded source `77808d9c3370309424b627dfed435ec6b25f3e5a` | `ce6e76529ba38c4759b5971f4b042173` | Offline native-identity match; embedded server override absent. Signature verifies. Candidate production applicability pending user identification. |
| Local Downloads `erve-0.2.0-production-7fa3a401.apk` | versionName `0.2.0`, versionCode `200`; embedded source `7fa3a4018217196e6b0acd993eccc83db1224fc4` | `c9d730cdccfdfbc7961924239e2b6144` | Does not match this bundle's native layer. Do not assume compatibility with that installed population.                                              |

0.3.0 APK SHA-256: `b602c5364c31fbc2533e276fe2b5d33e019efd07b16181c889e2cb076bed419e`.

0.2.0 APK SHA-256: `008ec84d12198533e95b6b8f387a246f87d6b185853ee801124aafce500cdf96`.

Both candidates have signing-certificate SHA-256 `3dad6e82e56c742dfe4514785462edc9998c5bddc73b7ccc00bafe783337fc0e`, app ID `com.erve.mobile`, min SDK 24 and target SDK 36. Inspection used local ZIP metadata, `aapt` and `apksigner`; no production service was contacted. A production filename/channel and valid signature do not establish that the artifact was actually distributed. No APK was installed or distributed and no OTA bundle was published.

The existing emulator booted and initially reported `RUNNING_UNLOCKED`, with an Android keyguard still reported locked; package resolution found `com.erve.mobile/.MainActivity`, installed version 0.3.0/code 300. It was unavailable on a later follow-up. Automatic approval review rejected the local ADB port-forwarding/browser-launch command as **blocked by policy**. Consequently the new bundle was not run on Android, and keyboard, hardware/system Back, biometric, native evidence and OTA-activation behavior remain unverified.

## Remaining defects and recommended Phase 2B

- Retain Phase 0 MV-01–MV-09 and additional findings as the historical register. This phase removes defective home count calculations and exposed Merchandiser discovery, improves compact navigation and activity targeting, and adds thumbnails where existing contracts support them. It does not silently resolve unrelated workflow rules.
- Factory pagination (MV-04) remains the existing 50-row list limitation. Home supplies no total that masks it. Detailed quantity entry, per-size reservations and production actions are unchanged.
- QA start-control sizing/overflow and detailed Sample/PPM/Inline/Final/reinspection execution interactions remain workflow-phase work. The new shell does not certify every existing form control at 320px.
- QA search shortcuts use the supported free-text discovery contract; custom activity names may require editing the visible search. No exact activity-type filter was invented.
- No finance, management aggregates or Distributor functional screens/transactions were added. Dashboard filter-scope and aggregate definitions still require their dedicated contracts/implementation phases.
- No real multi-role documentation identity or populated inspection/evidence fixture was added. Browser mocked/isolated role and state tests are distinguished from actual account reads.
- Release readiness still requires approved production APK identity and a permitted native-device run of this bundle. Local source compatibility alone does not authorize deployment or OTA publication.

**Recommended Phase 2B:** Factory assigned-work pagination and transaction polish: retain mapped-record access, implement cursor pagination, refine production-stage context/review and size-wise prepared quantities using authoritative per-size plans/reservations, provide numeric keyboard/sticky-action behavior, and verify unsaved/stale/idempotent recovery on a permitted Android device. Reuse existing documentation scenarios only after owner coordination; use isolated test fixtures for unavailable states. Keep QA execution redesign, Distributor workflows and reporting aggregates in their own subsequent phases.

## Changed source-file inventory

All application changes are mobile-specific:

- `apps/mobile/src/App.tsx`
- `apps/mobile/src/index.css`
- `apps/mobile/src/pages/DashboardPage.tsx`
- `apps/mobile/src/pages/DashboardPage.test.tsx`
- `apps/mobile/src/pages/LoginPage.layout.test.ts`
- `apps/mobile/src/pages/job-orders/FactoryTaskDetailPage.tsx`
- `apps/mobile/src/pages/job-orders/FactoryTaskListPage.tsx`
- `apps/mobile/src/pages/job-orders/OperationalJobOrderListPage.tsx`
- `apps/mobile/src/pages/qa/QaQueuePage.tsx`
- `apps/mobile/src/pages/qa/QaQueuePage.test.tsx`
- `apps/mobile/src/routes/AppRoutes.tsx`
- `apps/mobile/src/shell/AuthenticatedShell.tsx`
- `apps/mobile/src/shell/AuthenticatedShell.test.tsx`
- `apps/mobile/src/shell/FocusedTransactionLayout.tsx`
- `apps/mobile/src/shell/FocusedTransactionLayout.test.tsx`
- `apps/mobile/src/shell/mobile-navigation.ts`
- `apps/mobile/src/shell/mobile-navigation.test.ts`
- `apps/mobile/src/components/mobile/MobileIcon.tsx`
- `apps/mobile/src/components/mobile/MobileNavigationTile.tsx`
- `apps/mobile/src/components/mobile/MobileState.tsx`
- `apps/mobile/src/components/mobile/MobileStyleThumbnail.tsx`
- `apps/mobile/src/components/mobile/MobileTransactionCard.tsx`

Documentation: this assessment and `docs/superpowers/plans/2026-12-10-mobile-phase2a.md`. No source changes to `apps/web`, `apps/api` or shared packages.

**Stop point:** keep the local feature branch/worktree for review. No merge, deployment, OTA publication, APK distribution or automatic Phase 2B work.
