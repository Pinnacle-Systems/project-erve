# ERVE Mobile Polishing — Phase 2C: Quality Operational Workflows

## Review decision

Phase 2B Factory workflows are accepted for continued implementation.

Continue from commit `cd8b097` on `feature/mobile-polishing-phase2b`.

Create a stacked Phase 2C feature branch. Preserve the existing Phase 2A and Phase 2B worktrees and documentation checkout.

Do not merge to main.

Use the approved Phase 1.1 prototype, Phase 0 findings, Phase 2B operational components and shared documentation discovery as references.

No additional general discovery or prototype cycle is required.

## 1. QA work discovery

Improve the existing QA work queue using the accepted mobile transaction-card design.

Include:

- Actual style thumbnail and style number.
- Job Order number and factory.
- Configured activity name.
- Current execution status.
- Next permitted action.
- Available, in-progress, failed and historical work filters.
- Existing reconciliation conflict and missed-activity visibility.
- Cursor pagination, search, refresh, loading, empty and retry states.

Use the existing authoritative quality-work response.

Implement a narrow, backward-compatible activity/form-code filter that matches the pinned activity identity or supported form code rather than configurable display names.

Establish the exact supported classification from the current implementation before defining the contract.

Apply filters before pagination.

Do not derive activity types from sequence numbers, substring matching or invented enums.

Retain existing free-text search and compatibility with existing web/mobile clients.

Replace temporary activity-name searches in the Home shortcuts with the verified durable filtering contract.

Test actual returned activity identities, including renamed activities and custom configurations.

## 2. Role-based quality visibility

Resolve the previously identified Merchandiser quality-work discovery limitation through an explicitly read-only contract.

Restrict discovery to Job Orders and quality information the Merchandiser is already authorized to view.

Preserve existing cursor, filter and organizational scope semantics.

Do not grant QA execution permissions as a consequence of read access.

Retain existing Factory, QA, Administrator, Merchandiser and Senior Management execution-detail restrictions.

Include authorization tests proving that newly permitted discovery does not permit execution start, draft update, finalization, retry, batch mutations or reinspection operations.

Do not introduce unrelated permission changes.

## 3. Activity-focused navigation

When a user selects a quality work item, target the actual selected Job Order and pinned process-flow activity.

Avoid forcing the user to navigate through unrelated Job Order information.

Distinguish:

- Start available activity.
- Resume existing draft.
- Review finalized execution.
- Review failed attempt.
- Start permitted subsequent inspection.
- View locked or unavailable state.

Opening an activity must not automatically create an execution.

Preserve execution IDs, activity IDs, version identity and authorized history.

## 4. PP Sample

Implement the accepted PP Sample interaction design.

Before starting:

- Display Job Order and actual Style context.
- Select an applicable Job Order size.
- Enter valid sample quantity.
- Explicitly start inspection.

After starting:

- Keep the persisted sample context locked.
- Resume the same execution when a draft exists.
- Present the configured checklist in a continuous form with collapsible sections where appropriate.
- Preserve actual question order, wording and response options.
- Show completion progress and help locate incomplete required fields.
- Keep defects, quantities, remarks and evidence easily accessible.
- Retain the existing calculated outcome and finalization rules.
- Preserve failed inspection history and supported retry behaviour.

Do not hardcode the documentation scenario's 12 questions as the universal quality form definition.

Use existing pinned configurations and execution logic.

## 5. PPM

Implement the accepted section-oriented mobile report.

Use the actual pinned form sections and components, including:

- System-populated Job Order context.
- Meeting details and dates.
- Attendee entry.
- Follow-up remarks.
- Evidence.
- Required sign-off fields.

Show required-field completion and preserve draft data across section changes.

Use the existing execution-start operation, draft persistence and finalization contract.

Do not invent PASS/FAIL outcomes, signature drawing, separate approval workflows or unsupported reinspection operations.

PP Sample and PPM remain independent pre-production gates.

## 6. Inline QA, Final QA and reinspection

Inspect and preserve the actual supported execution modes, eligibility, configured components, batch allocation and history.

Improve mobile composition using the accepted shared design patterns.

Pay particular attention to:

- Inline inspection eligibility during its associated production activity.
- Final QA availability based on authoritative prepared quantities.
- Size-wise available and committed quantities.
- Existing batch allocation and coverage rules.
- Inspection outcomes and supported disposition actions.
- Reinspection of eligible failed quantities.
- Existing reconciliation conflicts, cancellations and rejection workflows where authorized.
- Historical execution and batch visibility.

Do not invent an alternative QA ledger or calculate authoritative availability independently of the server.

Detailed interactions not yet supported by populated documentation evidence must be verified using isolated tests and labelled fixtures.

Do not present fixture-based verification as an actual end-to-end transaction.

## 7. Configurable quality form architecture

Reuse the existing quality execution components and pinned form definitions.

Prefer mobile-specific composition or explicitly scoped responsive variants.

Avoid changing desktop behaviour unintentionally.

Preserve all supported component types, validation rules, attachments, required fields, section ordering and finalized read-only presentation.

Do not introduce separate hardcoded forms for every inspection type.

Any shared-component change requires relevant web regression verification.

## 8. Draft, evidence and transaction safety

Reuse Phase 2A and Phase 2B transaction safety patterns.

Preserve:

- Unsaved changes.
- Server-side draft persistence.
- Execution/version identity.
- Existing idempotency contracts.
- Duplicate-tap protection.
- Stale-version recovery.
- Exact-request retry where supported.
- Evidence attachment/upload functionality.
- Pending-write navigation protection.
- OTA update guards.

After a successful draft save, update the saved baseline only for the data actually persisted.

Do not clear unrelated dirty fields.

Retain unsaved input on recoverable failures.

Distinguish uploaded evidence, pending attachments and failed uploads.

Protect attachment requests that operate outside the mutation cache.

Finalization must remain an explicit, validated action.

## 9. Documentation coordination

Use the verified local documentation database and refresh the shared scenario manifest.

Check whether the parallel PP Sample/PPM documentation exercise has progressed since the previous assessment.

Reuse available owner-approved scenarios and evidence.

Preserve Job Order 0008 and all documentation reservations.

Do not progress Job Order 0004, create inspections, finalize quality activities or consume prepared quantities without explicit approval and record-owner coordination.

Do not create duplicate documentation transactions merely to obtain mobile screenshots.

Use isolated `erve_test` fixtures and browser mocks for unavailable states.

No reset, reseed, direct business-data SQL writes or master changes.

## 10. Phase 2B follow-up

Correct the mislabeled dark-mode prepared quantity fixture screenshot and verify the actual dark-mode editor.

Retain the existing Factory workflow tests.

Evaluate a backward-compatible API capability check covering the enhanced Factory and QA read contracts.

Ensure an updated mobile bundle does not silently present incorrect results against an older API.

Document server-first rollout and rollback requirements.

## 11. OTA and native boundaries

Maintain the native fingerprint baseline:

`ce6e76529ba38c4759b5971f4b042173`

No native dependency, permission, template, Capacitor, signing or OTA key changes.

Do not bypass the existing ADB execution restriction.

Retain the matching local 0.3.0 APK evidence and the outstanding production distribution identity question.

Distinguish native acceptance from browser verification.

## 12. Verification

Cover:

- Durable activity filtering and pagination.
- Configurable activity names and pinned form identities.
- Authorized read-only discovery and forbidden mutations.
- Selected activity and execution context.
- PP Sample start, draft resume, failure and retry.
- PPM sections, required fields and independent gate completion.
- Inline QA eligibility.
- Final QA quantity/batch constraints.
- Reinspection and historical execution behaviour.
- Evidence upload, retry and dirty-state protection.
- Duplicate and stale-request handling.
- Existing Factory workflow regressions.
- Light/dark themes at 320, 360 and 412px.
- Relevant mobile, API, shared and web regression tests.
- Existing OTA safety tests.
- Documentation-data preservation.

Verify actual populated transactions only where separately authorized.

Retain the existing biometric timing flake in the limitations register.

## 13. Deliverables

Provide:

- Implementation assessment.
- Changed-file inventory.
- Quality workflow and role coverage matrix.
- API contract and compatibility changes.
- Representative actual operational screenshots.
- Separately labelled fixture screenshots.
- Implementation patch.
- Regression and build results.
- Documentation preservation evidence.
- Native fingerprint comparison.
- Remaining device, workflow and release blockers.
- Recommended Phase 2D Distributor scope.

Prepare a compact external review ZIP.

## Stop point

No merge, deployment, OTA publication or APK distribution.

Do not implement Distributor transactions, Accountant or Senior Management dashboards in this phase.

Stop after Phase 2C implementation and local verification for review.