# ERVE Mobile Phase 2B — Factory workflows

Review date: 10 December 2026 (IST). Implemented and locally verified on `feature/mobile-polishing-phase2b`, stacked directly on Phase 2A `cb7c201`. Kept locally for review; no merge, deployment, OTA publication or APK distribution.

## Implementation

The actual Factory assigned-work list now uses the accepted transaction cards, authenticated Style thumbnails, ordered/prepared quantities, current operational state and the next permitted Factory action. Active work is the default; Awaiting confirmation and History use server filters. Search applies to the Job Order number on the server. Cursor-based Load more, failed-page retry, initial loading, refresh, empty and error states remain distinct. Changing scope/search cannot append a response from an older query. No per-row Job Order detail requests were added.

The existing detail route now has contextual Production, Prepared quantities and Quality status links, compact runtime stages, next-action navigation, and expandable commercial terms, size assortment and acknowledgement history. Existing quality execution/history links, QA gate visibility and correction history remain accessible under their existing authorization. The shared page still serves its existing Admin, Merchandiser and QA viewers.

Confirmation uses the accepted commercial review sheet, current disclaimer content, mandatory acknowledgement, exact disclaimer revision and Job Order version. Stage start/completion use explicit review, optional completion remarks, and existing server eligibility. Authorized Admin/Merchandiser Undo retains its required reason, time window and downstream/Final QA restrictions; Factory-only users never get Undo. PP Sample and PPM remain independent gates; an effective finalized pre-production result is respected and the effective Inline QA result controls completion.

The prepared editor displays the selected Style once with its actual applicable line-size IDs. Each size shows ordered quantity, saved quantity, a new cumulative integer entry, plus/minus controls and authoritative Final QA commitments when returned. Set all sizes is an explicit convenience, never an equal-production rule. Unequal plans remain supported. Review lists the saved/new/remaining values, focuses the review panel and leaves a compact sticky total/save area. Invalid input is retained with a validation message; it is never clamped.

The existing Final activity `coverage.availableBySize[].allocatedQuantity` is used only when `preparedQuantityAuthoritative` is true. Missing per-size commitment data is displayed as unavailable, with server validation on save. No reservation estimate or extra commitment endpoint was introduced.

Successful writes update only their own saved baseline. Other stage remarks, quantity drafts or quality fields remain protected. Failed saves preserve input and the exact original request for retries; edits after a failure require review of a new request. Stale drafts stay on their original version. Refresh compares against authoritative values and requires explicit discard before starting a new plan; it cannot silently overwrite or rebase concurrent changes. Cached forms survive recoverable GET/refetch failures; revoked/missing access still removes the protected screen. Same-version QA and allocation updates replace older local snapshots.

## QA shortcut correction

Reproduced against the documentation API before implementation:

| Search | Actual returned activities |
| --- | --- |
| `PPM` | None |
| `SIZE SET / PRE-PRODUCTION REPORT` | Job Order 0004, configured activity, form code `PPM` |
| `PP Sample` | Job Order 0004, `PP SAMPLE CHECKLIST`, form code `SAMPLE` |
| General QA Work | Both configured pre-production activities on 0004 |

The PPM shortcut now uses the verified activity-name search. The resulting queue and activity identity were checked again in the browser. Permissions and search semantics are unchanged. Durable activity/form-code filtering remains Phase 2C work.

## API contract and compatibility

| Change | Contract |
| --- | --- |
| Assigned-task filtering | Optional `scope=ACTIVE\|HISTORY`, intersected with the existing single `status`, number search and mapped-factory/live-workflow predicates **before** cursor pagination. Limit remains 1–50. |
| Active | Existing operational set: `SENT_TO_FACTORY`, `CONFIRMED_BY_FACTORY`, `IN_PRODUCTION`, `PRODUCTION_COMPLETE`, `READY_FOR_QA`, `QA_IN_PROGRESS`, `QA_PASSED`, `PARTIALLY_QA_PASSED`. |
| History | `CLOSED` and `CANCELLED`; separate selectable status within History. “Completed” means the terminal `CLOSED` state. Production Complete remains active while its remaining operational lifecycle is open. |
| No scope supplied | Existing supported statuses, pagination, response envelope and legacy `actionRequired` calculation remain unchanged. Unsupported/non-operational statuses do not acquire visibility. |
| Assigned Style projection | Optional `primaryStyle` reuses the existing single-Style resolver and minimal primary-image metadata; inconsistent identities are explicit and missing images have a fallback. |
| Assigned next action | Optional `nextAction` supplies an actor/factory-aware label and detail section, or null. New cards use this field rather than the legacy status flag. |
| Detail capability projection | Optional `factoryActionEligibility: {confirm, production}` describes existing actor/mapping/Factory viability. Runtime stage/QA/quantity prerequisites remain separate. Inactive Factory users cannot advance work; existing Admin/Merchandiser production oversight remains intact. Confirmation remains mapped-Factory-only. |

These are additive read contracts. No schema, stored data, mutation endpoint, eligibility rule, authorization grant or image-content policy changed. Factory status is read internally for the projection and is not added to the returned Factory identity. Order Sheet, Distributor, forecast, prices and other planning fields are absent from the assigned summary. Existing authorized detail commercial information is retained.

**Rollout dependency:** the new mobile list requires the enhanced API. Deploy server support before exposing these views through a future OTA release; an older server silently ignores the unknown `scope` parameter. This phase does not deploy either component.

## Verification

| Check | Result |
| --- | --- |
| Full mobile suite | 47 files; **571 passed, 1 existing skip**. Includes OTA guards/services/tooling, auth, themes, existing operational screens and new Factory tests. |
| Final prepared editor verification | **9 passed**, after the final review-panel focus/compact totals adjustment. |
| API regressions | Job Order integration and historical queue-isolation suites: **95 passed** on the isolated `erve_test` database. Includes >50 assigned records, cursor/search/scope, actor/mapping isolation, restricted fields, image authorization, revisions, quantity caps/floors and existing mutation contracts. |
| QA response compatibility | **7 passed** in the QA work suite, including pagination beyond 105 candidates and the minimal Factory identity projection. Internal activation status is excluded. |
| Client/root test command | **57 passed** across 4 files. |
| Targeted web regression | Existing Job Order required-action tests: **13 passed**. No web source changed; this is not a full web-suite claim. |
| Build and static checks | Mobile production build, mobile/API/shared TypeScript checks, mobile ESLint, formatting of changed mobile/shared source and `git diff --check` passed. Existing large-chunk build warning remains. |
| Actual documentation browser | **87 checks / 34 captures**, light/dark at 320, 360 and 412px. Actual list/details/locked stages/quantities, protected 0008 terms review, History/confirmation/search and actual PPM results. Zero forwarded business mutations. |
| Matched baseline captures | **20 checks / 10 captures** from the unchanged Phase 2A worktree, using the same 0004/0008 records and both themes at 320px. Its scope-omitted requests also exercise compatibility with the enhanced read API. |
| Isolated browser transactions | **30 checks / 11 captures**, explicitly labelled `FIXTURE / LOCAL ONLY`. Four prepared-quantity requests were fulfilled by the browser harness, never forwarded. Covers input retention, exact retry, unrelated dirty remarks, successful baseline, pending-write navigation and stale recovery. |
| Fresh source review | Six important findings were verified and corrected with failing-then-passing regression tests: recoverable refreshes, same-version authoritative data, edited retries, legacy flags, actor/factory viability and non-API gateway errors. The reviewer did not execute transactions or device operations. |

Earlier runs are retained as evidence: one baseline branding filesystem-scan timeout passed on a targeted rerun; one full run caught a now-updated PPM-link expectation. The known biometric timing flake (`keeps the working session after one prompt, then offers (never forces) the upgrade`) reproduced in a full run, then passed unchanged in isolation; the later full suite passed. Authentication code, timings and assertions were not weakened. A pre-existing PostgreSQL client concurrency deprecation warning appeared in API tests.

The first after-screen run exposed an older API source process through returned cancelled records/missing Style fields. It was replaced with an absolute Phase 2B entry path and a fresh loader cache. Final captures verify actual enhanced response contents; they are not route-only evidence.

## Documentation preservation

The existing verified local environment was reused: loopback-only API, `erve_documentation`, `erve_documentation_app`, documentation marker/preparation state and original uploads. External integrations stayed disabled. The shared scenario manifest was refreshed before testing and after verification.

Read-only before/after row-content SHA-256 hashes and counts match for all **108 compared business tables**. Sessions/auth rate limits/trusted devices/users/audit/migration/documentation metadata are excluded explicitly; authentication is expected to change session metadata. The 27 document identities, statuses, versions, protections and reservations also match.

| Protected Job Order | Before and after |
| --- | --- |
| EIJO/26-27/0008 | `SENT_TO_FACTORY`, version **3**, `ACKNOWLEDGED_PROTECTED`; remains unconfirmed. |
| EIJO/26-27/0004 | `CONFIRMED_BY_FACTORY`, version **10**; remains the preserved progression scenario, not advanced. |

All other documentation transactions and reservations were preserved. No reset, reseed, master changes, direct SQL writes or business API mutations were performed against documentation data. Existing migrations were applied only to the separately guarded disposable `erve_test` database so automated fixtures could run. Browser transaction states unavailable in documentation were mocked.

The original documentation checkout remains on `feature/user-documentation-pilot`, including its pre-existing `.gitignore`, CDP-driver, guide, plans and script changes. The Phase 2A worktree and its ZIP/screenshots/APK evidence are preserved.

## Native compatibility and limitations

Before and after fingerprint: **`ce6e76529ba38c4759b5971f4b042173`**. Recomputing from the preserved Phase 2A worktree gives the same result. Native dependency manifests, lockfile, permissions, templates, Capacitor/signing configuration and OTA keys are unchanged.

Retained local 0.3.0 APK evidence: `com.erve.mobile`, versionCode 300, matching embedded fingerprint; SHA-256 `b602c5364c31fbc2533e276fe2b5d33e019efd07b16181c889e2cb076bed419e` was rechecked. The APK's identity as the version actually distributed in production remains unconfirmed. Offline compatibility does not certify execution of the new bundle on a device.

No ADB forwarding, launch, install or alternate policy-bypass command was attempted. Phase 2A's automatic-approval rejection and subsequent unavailable emulator remain limitations. Native keyboard/Back, biometric timing, real-device safe areas and OTA activation require the [manual device checklist](mobile-phase2b-device-checklist.md). No native build or APK distribution was attempted.

## Review artifacts and remaining work

Changed-file responsibilities are in [the inventory](mobile-phase2b-files.md), workflow coverage is in [the matrix](mobile-phase2b-coverage.csv), and the input specification and execution ledger are retained alongside this report. The compact local `ERVE-Mobile-Phase2B-review.zip` contains selected genuine before/after PNGs, distinctly labelled fixture captures, sanitized verification/preservation/native summaries, the implementation patch and these review documents. Full browser profiles, credentials, raw database data and full test output are excluded. The local review application is at `http://localhost:5176` with the loopback API on port 4002.

Phase 2C recommendations: durable activity/form-code discovery with explicit authorization; QA execution/attempt/batch UX using populated owner-approved scenarios; device acceptance and confirmation of the production APK identity; and server-before-OTA release coordination. Additional Distributor, finance and management work remains outside this phase. Per-size commitments are shown only when the existing response is authoritative; no estimate fills that gap.

Implementation decisions: retained the accepted design without another prototype/approval round; used a sibling worktree to preserve the documentation checkout; used isolated fixtures and capability projections to keep business rules intact. The capability read projection is the additional contract needed to avoid advertising actions that the current actor/Factory cannot perform. The costs of these decisions are a paired API rollout and explicitly limited write-path/device evidence, both recorded above. No important review finding remains deferred.
