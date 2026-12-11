# Mobile Phase 2C implementation assessment

Date: 11 December 2026 (Asia/Calcutta). Branch: `feature/mobile-polishing-phase2c`, stacked on accepted Phase 2B `cd8b097`. Local review only.

## Result and scope

Implemented quality discovery, selected pinned-activity entry, explicit inspection starts, mobile Sample/PPM/Inline/Final form composition, configured progress, evidence recovery and transaction safety. Existing shared form components and authoritative execution/coverage services remain the source of truth. No schema migration or native dependency/configuration change was needed.

The Phase 2A/2B worktrees and documentation checkout remain separate. No merge, deployment, OTA publication or APK distribution was performed. Distributor, Accountant and Senior Management dashboards are outside this change.

## Workflow and role coverage

| Surface | QA / Administrator | Merchandiser | Factory / Senior Management |
| --- | --- | --- | --- |
| Quality discovery | Existing QA work endpoint, exact identity filters, cursor/search/status/conflict/history | Separate scoped read-only visibility endpoint | Existing discovery restrictions retained |
| Selected activity | Actual Job Order and pinned stage; explicit start, saved draft and recorded history | Review only, no start controls | Existing route restrictions retained |
| Sample | Applicable size and positive whole sample quantity before start; locked persisted context; exact session/form history; configured checklist; calculated outcome | New mobile discovery and Sample views expose no mutation controls | Existing detail restrictions retained |
| PPM | Actual pinned sections, fields, dates, attendees, actions, evidence and signoffs; required-field progress; independent finalization | Read-only authorized details | Existing detail restrictions retained |
| Inline | Existing production eligibility; permitted failed-attempt retry; persisted history | Read-only authorized details | Existing detail restrictions retained |
| Final | Authoritative prepared/committed/available quantities, physical batches, allocation, reinspection, cancellation and permanent rejection | Read-only authorized details | Existing detail restrictions retained |

Canonical installed form codes are `SAMPLE`, `PPM`, `INLINE`, `FINAL`. `PP_SAMPLE` is a different stage identity, not the Sample form code. Custom configured form codes remain supported. Display names and sequence numbers do not classify work.

Completed PPM and passing single inspections do not advertise another start. Final starts require positive authoritative availability without reconciliation conflict. Draft selection searches recorded executions before the legacy projected current execution, preserving a live later batch when an older reinspection is projected. Cancelled Job Orders expose locked history rather than editable forms.

**Existing authorization exception:** legacy PP Sample APIs already permit some Merchandiser supervisor saves/finalizations/reopens. Those backend rules are preserved because this phase must not make unrelated permission changes. New generic quality execution/batch denial tests prove that adding discovery does not grant those mutations. The new mobile Merchandiser discovery and Sample presentation are read-only. This does not claim that every legacy QA API denies Merchandiser writes.

## API contract and rollout

- Existing `GET /job-orders/quality-work` retains QA/Administrator access and old query compatibility. Optional trimmed, exact, case-sensitive `formCode` and `activityId` match the same pinned quality activity before cursor pagination/candidate scanning.
- New `GET /job-orders/quality-visibility` permits Administrator/QA/Merchandiser reads within existing Job Order visibility. It shares the exact filters, cursor and scope semantics without changing mutation policies.
- Optional minimal `primaryStyle` uses the existing Style resolver and authenticated image access.
- New authenticated `GET /job-orders/mobile-capabilities` declares version 1 assigned-task scope/Style and quality identity/Style/read-only visibility support. No capabilities are inferred from a successful unfiltered list.
- Mobile gates the enhanced Factory/quality routes and checks capabilities again before each list read. Unsupported/404/incomplete contracts fail visibly with an API update message. Returned quality identities and Factory task statuses are validated against requested filters/scope; incompatible responses are rejected as a whole, never client-filtered into an apparently complete page.

**Release order:** deploy the compatible API to every instance first, verify capabilities and scoped reads through the real load balancer, then release the mobile bundle. Do not operate a mixed old/new API pool: capability and data requests are separate HTTP requests, so a probe cannot bind the subsequent response to the same instance. An empty response cannot prove filter support. Existing web clients remain compatible with the additive contract.

**Rollback:** roll the mobile bundle back to its previously compatible version before rolling back API capability/filter support. Drain old API instances and caches during rollout. If compatibility cannot be verified, mobile blocks refreshed scoped reads; a previously loaded compatible page must not be treated as newly verified data. Server authorization remains authoritative.

## Draft, evidence and navigation safety

Mobile shared forms retain a stable execution identity across attachment refreshes and failed reads. Saved responses update only their submitted baseline. Stale responses retain the original draft/version and require explicit review/recovery; they do not silently attach old draft values to a new expectedVersion. Existing Sample per-form version/idempotency semantics remain intact.

Synchronous locks prevent same-frame duplicate starts, saves and evidence writes. Failed evidence retains the original file/request for explicit retry and blocks conflicting submissions. Saves, uploads and batch writes participate in the existing HTTP in-flight/OTA guard. Programmatic dirty markers cover response state and separate batch reasons. Batch reasons are disabled while a submitted batch write is pending. Path and query changes are guarded, including Sample session/form switches; hash-only section navigation remains available.

Private query data is synchronously evicted/cancelled at logout, authorization expiry and account identity changes. Sample local drafts are keyed by authenticated user ID and Job Order; old unowned draft keys are removed rather than attributed to the next operator. Existing same-user offline/session-retry behavior is retained.

## Verification and evidence

The review ZIP contains a concise verification summary, changed-file inventory, complete patch from `cd8b097`, representative screenshots, and checksums. Full local logs stay in ignored `.artifacts` folders.

- API: five new contract/authorization cases passed; all 112 selected cases have passing evidence across the serial run and two focused reruns. Initial run had two existing 15-second timeouts; one passed at its normal limit and cancellation passed with a diagnostic 60-second CLI allowance (11.74-second test phase). No assertion or repository timeout was weakened. API typecheck/lint and 57 client tests passed.
- Final full mobile run: 599 passed, one skipped, two failures among 602 tests / 50 files. Both failures were legacy biometric upgrade timing checks (empty request list or still-loading state). A focused 23-case rerun passed the rejected-session case and retained one empty-request-list failure; the unchanged accepted Phase 2B baseline reproduced that same failure (22 passed / one failed). These remain recorded timing limitations; no biometric assertion or scheduling was weakened. All changed quality/auth-cache/Factory/OTA paths passed in the full run, with additional focused draft-isolation, duplicate-start and navigation checks.
- The initial full run had a branding repository-scan timeout; that test passed in the final full run. A separate equivalent direct scan also inspected 1,533 source files and found zero retired UI-package references.
- Shared form/shell: 56 tests passed after the batch-reason and 44px navigation corrections. Web quality form regressions: 68 tests passed. Mobile production build, mobile/shared/web typechecks and changed-file lint passed; the production build retains the existing large-chunk advisory.
- Actual documentation browser run: 71 checks, 23 captures, no failed checks and no blocked business-write attempts. Captured real available Sample/PPM work and selected context, exact returned identities, authenticated Style thumbnail, empty/conflict discovery and Merchandiser read-only views. Actual captures do not claim a populated inspection lifecycle.
- Separate browser fixtures passed 71 checks with 26 captures and no failures. They cover populated Sample/PPM/Inline/Final forms, failed-save presentation and corrected Factory prepared entry. Fixture traffic is fulfilled locally and never forwarded as documentation business writes. Light/dark at 320/360/412px is asserted using the resolved root theme and computed background, not filenames.

The prior Phase 2B dark prepared-quantity capture was mislabeled because changing localStorage alone did not remount the theme provider. This package includes a corrected dark editor screenshot with a theme assertion; it supersedes that image without altering the historical Phase 2B ZIP.

## Documentation and native preservation

Shared manifest refresh still reports 27 documents / 10 Job Orders, zero quality executions, sessions, evidence and Final batches. All 108 business-table content hashes match the baseline. Manifest document records, quantities, versions and reservations are unchanged. Job Order 0004 remains `CONFIRMED_BY_FACTORY` version 10; protected 0008 remains `SENT_TO_FACTORY` version 3. No inspection was created, finalized, or used to consume prepared quantities. No reset, reseed, master change or direct business-data SQL write was made.

Native fingerprint remains `ce6e76529ba38c4759b5971f4b042173`, matching the retained local 0.3.0 APK evidence. No native permissions, templates, signing, OTA keys or Capacitor configuration changed. No ADB operation was used. Browser/build verification does not establish device acceptance.

## Remaining acceptance and release checks

- Complete owner-coordinated populated operational acceptance when documentation transaction approval and scenario reservations are available. Current real records remain untouched; fixture coverage is labelled separately.
- On an authorized physical device verify keyboard/viewport behavior, camera/file picker and authenticated images, upload loss/retry, background/resume, Android Back, slow/stale network recovery, double taps and OTA deferral with unsaved fields or pending uploads. Test biometric unlock timing; the existing timing flake remains on the limitations register.
- Confirm the production APK/distribution identity and signing ownership before distribution; existing local 0.3.0 evidence does not settle that question.
- Validate server-first rollout/rollback through the target infrastructure, with no mixed API pool. No release was performed here.
- Record the legacy Merchandiser Sample supervisor API exception in any broader authorization audit. Changing that policy needs a separately scoped decision.

## Recommended Phase 2D Distributor scope

Start with the Distributor transaction queue and actual authorized detail/status visibility using existing server contracts, cursor pagination and Style identity. Then implement existing dispatch acknowledgement/receipt, sales reporting and returns only where their established permissions, quantity rules, evidence and version/idempotency contracts support them. Use explicit review/submit steps and the same scoped draft, stale recovery, duplicate and navigation protections. Coordinate documentation owners before lifecycle changes. Keep accounting and Senior Management dashboards outside that phase.
