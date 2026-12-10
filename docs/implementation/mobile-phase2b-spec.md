# ERVE Mobile Polishing — Phase 2B: Factory Operational Workflows

## Review decision

Phase 2A's mobile design foundation is accepted, subject to the functional follow-up described below.

Continue from the reviewed Phase 2A commit `cb7c201` on `feature/mobile-polishing-phase2a`.

Create a stacked Phase 2B feature branch without merging Phase 2A into main.

Preserve the existing worktree, documentation workstream and review evidence.

Use the approved Phase 1.1 prototype as the visual reference. Do not undertake another prototype exercise.

## 1. Phase 2A functional follow-up

The current QA shortcuts use free-text activity searches.

The PPM shortcut searches for `PPM`, but the configured activity is named `SIZE SET / PRE-PRODUCTION REPORT`.

The existing quality-work search matches activity name, Job Order number and factory information, not the quality form code.

Reproduce and correct this navigation mismatch before proceeding.

Verify actual returned activities rather than merely successful route navigation.

Use a verified supported search or general QA Work discovery as an interim solution. Defer a durable form/activity-code filtering contract to Phase 2C.

Do not broaden QA permissions.

## 2. Factory assigned-work list

Enhance the actual Factory Job Order list using the approved mobile transaction-card design.

Implement:

- Cursor pagination using the existing `/job-orders/assigned-tasks` contract.
- Server-side Job Order number search.
- Active work as the default view.
- Convenient access to jobs awaiting confirmation.
- Separate access to completed and cancelled history.
- Style thumbnail and style number.
- Ordered and prepared quantities.
- Current production or quality state.
- Accurate next-action indicators.
- Loading, empty, refresh, pagination and retry states.

Verify the available server-side status filters. Do not filter only the currently loaded page and present it as a complete result.

If combined active/history filtering requires an API enhancement, implement only a narrow, backward-compatible contract after establishing its necessity.

The existing AssignedFactoryTaskSummary does not contain Style metadata. Assess a minimal additive summary projection for authorized Style identities and thumbnail references.

Do not introduce per-row Job Order detail requests or expose Order Sheet, Distributor or other restricted planning information.

Preserve mapped-factory access, live-workflow restrictions and existing image authorization.

Include API contract and authorization tests for any such narrowly scoped enhancement.

No broader backend or schema changes are in scope.

## 3. Factory Job Order detail

Refine the existing detail page using the approved prototype.

Prioritize:

- Job Order number.
- Actual style image and style number.
- Ordered and prepared quantities.
- Current operational state.
- Next permitted Factory action.
- Production and QA gate status.

Keep secondary information expandable where appropriate.

Preserve access to commercial terms, disclaimers, quality history and other existing authorized information.

Do not remove existing functionality merely to simplify the layout.

Use contextual navigation for Production, Prepared Quantities and Quality Status shortcuts.

## 4. Factory confirmation

Polish the existing confirmation interaction.

Retain the accepted commercial-terms review pattern.

Preserve:

- Existing commercial terms and disclaimer content.
- Required acknowledgement.
- Expected disclaimer revision.
- Job Order version checking.
- Existing idempotency and confirmation handling.
- Existing role and factory restrictions.

Handle stale versions, changed commercial terms, repeated taps and API failures.

Never report successful confirmation until the backend confirms it.

## 5. Production-stage execution

Present production stages using the approved compact visual hierarchy.

Clearly distinguish:

- Not available.
- Ready to start.
- In progress.
- Completed.
- Locked by outstanding prerequisites.

Use authoritative eligibility rather than deriving permission solely from Job Order status.

Preserve all existing supported stage actions, including start, complete and undo where permitted.

Preserve required remarks, undo reasons, confirmation controls, stage dependencies and QA gates.

PP Sample and PPM remain independent gates.

Do not modify production eligibility or quality business rules.

## 6. Prepared quantity entry

Implement the approved compact, size-wise quantity editor.

Display each style once, followed by its actual applicable sizes.

For each size, clearly distinguish:

- Ordered quantity.
- Previously saved prepared quantity.
- New cumulative prepared quantity.
- Existing Final QA commitments where authoritative data is available.

Include:

- Direct integer entry with numeric keyboard.
- Convenient plus/minus adjustments.
- Set all sizes.
- Running cumulative total.
- Change from the saved quantity.
- Remaining quantity to plan.
- Sticky save/review actions where appropriate.

Bulk entry must operate on the actual selected style and Job Order line-size identifiers.

Do not impose equal prepared quantities across sizes.

Preserve the existing backend cap and Final QA commitment floor.

Do not invent reservation values. If an authoritative per-size commitment is unavailable in the existing response, document the contract gap and avoid misleading client-side estimates.

Preserve input when a request fails. On stale-version conflicts, explain the issue and provide safe recovery using refreshed authoritative values.

Use the existing expectedVersion and idempotency contracts.

Do not silently clamp invalid quantities or automatically overwrite concurrent changes.

## 7. Focused transaction safety

Retain Phase 2A's focused layout and navigation protection.

Refine dirty-state handling for the Factory forms migrated in this phase.

After a successful save, update the saved baseline so that a genuinely unchanged form does not trigger an unnecessary unsaved-change warning.

Do not clear dirty state for unrelated unsaved fields.

Verify pending writes, repeated submission, failed saves, stale versions, navigation, retries and OTA activation protection.

## 8. Documentation database coordination

Use the existing verified local documentation environment.

Refresh the shared scenario manifest before testing.

Preserve:

- Job Order 0008 as the protected confirmation example.
- Job Order 0004 as the documentation progression scenario.
- Other documentation records and reservations.

Do not automatically confirm 0008, advance 0004 or create additional business transactions.

Reuse populated scenarios generated by the parallel documentation workstream.

Use isolated automated fixtures and mocked responses for unavailable write-path states.

Actual business transaction execution requires separate approval and record-owner coordination.

No reset, reseed, master changes or direct SQL writes.

## 9. OTA and native boundaries

Maintain OTA-first implementation.

No changes to native dependencies, permissions, templates, Capacitor configuration or signing configuration.

Record the native fingerprint before and after implementation.

Retain the verified local 0.3.0 APK compatibility evidence.

Production distribution identity remains pending confirmation.

Respect local execution restrictions. Do not retry blocked ADB operations through alternate commands intended to bypass policy.

Where native testing cannot be performed, provide a manual device acceptance checklist and report the limitation.

## 10. Verification

Cover:

- Pagination beyond 50 assigned Job Orders using isolated fixtures.
- Active/history filters and search across paginated results.
- Factory isolation and restricted field exposure.
- Authorized style thumbnails and missing-image fallback.
- Correct contextual navigation.
- Confirmation and disclaimer revision handling.
- Production-stage eligibility and supported actions.
- Prepared quantity caps, QA commitment floors and unequal size plans.
- Bulk entry, numeric input and cumulative totals.
- Stale-version and duplicate-request recovery.
- Successful-save and unsaved-change behaviour.
- Light/dark themes at 320, 360 and 412px.
- Mobile build and relevant regression suites.
- Backend contract tests if summary/filter contracts are enhanced.
- Existing OTA safety tests.

Distinguish actual documentation-environment checks from automated fixture-based transaction tests.

Retain the known biometric timing flake in the limitations register. Do not weaken tests or change unrelated authentication functionality.

## 11. Deliverables

Provide:

- Implementation and changed-file inventory.
- Before/after screenshots of actual operational screens.
- Factory workflow coverage matrix.
- API changes and compatibility assessment.
- Verification and regression results.
- Documentation-data preservation evidence.
- Native fingerprint comparison.
- Remaining blockers and recommended Phase 2C scope.

Prepare a compact review ZIP containing representative evidence rather than the entire test output.

## Stop point

No merge to main, deployment, OTA publication or APK distribution.

Do not implement QA execution redesign, Distributor transactions or financial/management dashboards in this phase.

Stop after Phase 2B implementation and local verification for review.