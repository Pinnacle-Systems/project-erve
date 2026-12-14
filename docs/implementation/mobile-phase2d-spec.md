# ERVE Mobile Polishing — Phase 2D: Distributor Operational Workflows

## Review decision

Phase 2C is accepted for continued development, with outstanding regression, populated workflow and native acceptance items retained in the limitations register.

Continue from `fd0952a` on `feature/mobile-polishing-phase2c`.

Create a stacked Phase 2D feature branch and preserve all earlier worktrees and the documentation checkout.

Use the accepted Phase 1.1 prototype and the operational mobile components established in Phases 2A–2C.

Do not undertake another prototype or general discovery exercise.

## 1. Approved functional scope

Implement Distributor mobile functionality for:

- Retail Store inventory.
- Actual Sales reporting.
- Return Request submission.
- Sales and Return transaction history.
- Authorized transaction status and detail visibility.
- Existing Distributor cancellation functionality, where permitted.

Dispatch acknowledgement/receipt, packing, return approval, physical return receipt, credit-note creation, financial mutations and new inventory workflows are outside this phase.

Do not broaden Distributor permissions.

## 2. Existing contract verification

Inspect and reuse the current implementations in:

- `retail-store-inventory.routes.ts`
- `retail-store-fifo.service.ts`
- `retail-store-inventory.service.ts`
- `sale-or-return-stock.routes.ts`
- Existing Actual Sales and Distributor Returns modules.
- Existing shared types and authorization definitions.
- Existing web `StoreFifoActionDialog` and `StyleInventoryCard`.

Verify actual current contracts before implementation.

Prefer existing endpoints over new APIs.

Where an additive contract enhancement is necessary, document its justification, compatibility and authorization implications.

Do not introduce a new stock ledger or alternate FIFO engine.

## 3. Distributor home and navigation

Activate the approved compact Distributor workspace with:

- Report Sales.
- Request Return.
- Store Inventory.
- Transaction History.

Use Home and History as the persistent navigation destinations.

Do not duplicate generic activity feeds.

Hide persistent navigation during focused transaction entry.

Use the existing branded shell, account interaction, themes, transaction cards and focused-navigation safety.

## 4. Retail Store inventory

Implement a style-oriented inventory experience.

Include:

- Authorized Retail Store selection.
- Style search and actual style thumbnails.
- Style number and description.
- Actual native size assortment.
- Received, sold, returned and remaining quantities where available.
- Separate available-for-sale and available-for-return quantities.
- Cursor pagination, loading, empty, refresh and retry states.
- Authorized stock source details where supported.

Do not display OUTRIGHT inventory as authoritative Sale-or-Return stock.

Do not infer availability from total stock or subtract pending returns incorrectly.

Maintain existing Distributor mapping and Store isolation.

No per-row detail-request fanout.

## 5. Actual Sales entry

Use the existing Store FIFO sales-reporting contract.

Provide:

- Store and Style context.
- Actual applicable size selection.
- Transaction date.
- Direct whole-number quantity entry.
- Authoritative availability for the selected date, Store, Style and size.
- Optional remarks where supported.
- Explicit review and submission.
- Successful transaction result and history access.

Preserve all existing date, quantity, eligibility, version and idempotency rules.

Keep one size per API submission.

After a successful sale, offer:

- Report another size.
- Choose another style.
- View transaction history.

Preserve Store, Style and date when continuing with another size.

Refresh authoritative availability before allowing the next submission.

Do not reuse an earlier successful submission's idempotency key for a different transaction.

Do not introduce a batch sales API or simulate multiple successful submissions from a single request.

## 6. Return Request entry

Reuse the existing Store FIFO return contract.

Include:

- Store, Style and size context.
- Return date.
- Authoritative available-for-new-return quantity.
- Whole-number quantity entry.
- Mandatory Return Reason.
- Explicit review and submission.
- Resulting document identity and status.

Clearly communicate that submission of a return request is not physical receipt or credit-note completion.

Retain existing approval, rejection, receipt and cancellation lifecycle semantics.

Allow Distributor cancellation only when the existing backend contract permits it, with the required version and confirmation controls.

Do not expose internal approval, receipt or credit-note actions.

Support repeated size entry without unnecessary reselection.

## 7. FIFO and inventory integrity

The backend remains authoritative for FIFO allocation and stock availability.

Preserve:

- Existing receipt-backed stock eligibility.
- Date restrictions.
- Distributor and Store ownership.
- Existing approved-return reservations.
- Existing pending-return reservations.
- Server-side concurrency and transactional validation.
- Deterministic allocation.
- Existing idempotency replay and conflicting-payload rejection.

Show a FIFO breakdown only when supplied by an authoritative existing API response.

If allocation is determined only at submission, describe any pre-submission information as indicative rather than confirmed allocation.

Never create a separate client-side allocation or stock-accounting mechanism.

## 8. Transaction history

Provide appropriate Sales and Returns tabs or filters using authorized existing endpoints.

Display:

- Transaction document number.
- Store and Style identity.
- Date.
- Size-wise quantities where available.
- Current return status.
- Authorized detail and source-allocation information.

Clearly distinguish submitted, approved, rejected, received and cancelled returns using existing statuses.

Apply filters on the server before pagination where supported.

Do not present loaded-page counts as complete transaction totals.

## 9. Transaction and account safety

Reuse the established focused layout, dirty-state tracking, HTTP write protection and OTA guards.

Cover:

- Double taps.
- Failed requests.
- Ambiguous successful submission followed by network loss.
- Exact-request idempotent retry.
- Changed input after a failed request.
- Concurrent stock consumption.
- Stale return cancellation.
- Refreshed availability.
- Navigation away from unsaved entry.
- Account switching and private cache isolation.

Do not silently clamp quantities, discard entered values or report success before server confirmation.

Scope all retained drafts and private query data to the authenticated account.

Verify that rapid repeated entry cannot accidentally resubmit the previous size or quantity.

## 10. Documentation database coordination

Refresh the shared scenario manifest and check whether documentation has progressed.

Use the verified local documentation environment only.

The Phase 2C snapshot still contains no Distributor sales, returns or receipt-backed inventory. The existing documentation Distributor's mapping may not provide populated Store inventory.

Do not change existing Distributor accounts, Store mappings or master records to accommodate testing.

Use isolated test fixtures and browser mocks for unavailable scenarios.

Include representative fixtures for:

- Multiple Stores and Styles.
- Unequal size availability.
- Multiple eligible FIFO sources.
- Insufficient and zero stock.
- OUTRIGHT versus Sale-or-Return inventory.
- Approved and pending return reservations.
- Date-ineligible stock.
- Concurrent consumption.
- Idempotent retry.
- Cross-Distributor and cross-Store access denial.

Clearly label fixture evidence.

Do not generate downstream documentation transactions separately or consume shared stock without explicit owner coordination and approval.

## 11. Phase 2C follow-up and regression control

Retain the outstanding biometric timing failures with their precise baseline evidence. Do not classify an unproven failure as definitively pre-existing.

Complete the interrupted independent Phase 2C form and transaction-safety review before integrated acceptance. Fix only reproduced or otherwise established defects.

During routine polishing, address the 320px QA status wrapping, PPM action wording and dark-theme text contrast.

Preserve existing Factory and QA regression coverage.

Do not alter unrelated authentication logic or weaken regression assertions.

## 12. API compatibility and OTA

Reuse and extend the existing capability-check pattern only where Distributor functionality requires enhanced API contracts.

Avoid unnecessary new API dependencies.

Maintain the existing native fingerprint:

`ce6e76529ba38c4759b5971f4b042173`

No native dependencies, permissions, templates, Capacitor configuration, signing or OTA key changes.

Retain server-first rollout and mobile-first rollback requirements for enhanced contracts.

Do not operate mixed incompatible API instances.

Respect the existing ADB execution restrictions.

Production APK identity and actual Android acceptance remain outstanding.

## 13. Verification

Verify:

- Distributor role navigation.
- Account and Store isolation.
- Inventory and size-wise availability.
- Existing FIFO allocation contracts.
- Sale and Return quantity validation.
- Return lifecycle visibility and permitted cancellation.
- Repeated size entry.
- Concurrent consumption and duplicate submission recovery.
- Idempotency and network failure handling.
- History filtering and pagination.
- Unsaved-entry and account-switch protection.
- Light/dark themes at 320, 360 and 412px.
- Relevant API, mobile, shared and web regression tests.
- Existing Factory, QA and OTA safety tests.
- Documentation-data preservation.
- Native fingerprint preservation.

Distinguish real application reads, isolated API test transactions, browser fixtures and actual populated operational acceptance.

## 14. Deliverables

Provide:

- Implementation assessment.
- Changed-file inventory.
- Distributor workflow and permission coverage matrix.
- API contract and compatibility report.
- Representative actual operational screenshots.
- Separately labelled populated fixture screenshots.
- Implementation patch.
- Regression and build results.
- Documentation preservation evidence.
- Native fingerprint comparison.
- Remaining blockers.
- Recommended Phase 2E dashboard scope.

Produce a compact external review ZIP.

## Stop point

Do not implement Accountant or Senior Management dashboards.

No merge to main, deployment, OTA publication or APK distribution.

Stop after Phase 2D implementation and local verification for review.