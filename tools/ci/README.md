# Regression CI

The CI workflow runs the full mobile package test script and a separate browser job. Mobile Vitest discovery includes authentication, biometrics, Factory, QA, Distributor, branding, and both OTA directories. The API integration gate still requires all four disposable PostgreSQL shards.

## First run

After approval, push the stacked branches in order, with feature/mobile-polishing-phase2d last. That branch has a push trigger in CI, so the tip can run before a pull request is opened. In GitHub Actions, open **CI** and select the push run for the CI commit SHA. A pull request targeting main also triggers CI. The production deployment check still requires a successful push run on main for the exact deployed SHA.

Reports and failure logs are in the SHA-labelled mobile-tests, web-tests, and api-shard artifacts. The mobile-browser artifact contains synthetic PNGs and case evidence. Artifacts expire after 14 days. A missing Vitest report produces a diagnostic artifact pointing to the job log.

## Fixture harness

- tools/mobile-browser/run.mjs starts fresh Chrome sessions and uses the existing CDP driver to record assertions and capture PNGs.
- tools/mobile-browser/scenarios.mjs covers Factory task filters, pagination, confirmation and prepared-quantity recovery, QA queues, sample context, forms and read-only visibility, and Distributor home, Store inventory, sales, return entry, history and logout protection.
- tools/mobile-browser/server.mjs serves the built mobile app and synthetic HTTP responses on an ephemeral loopback port. Browser requests outside that origin are blocked, and unhandled fixture requests fail the scenario. Write scenarios affect only in-memory fixture state.
- tools/mobile-browser/factory-qa-fixtures.mjs, quality-forms.json and distributor-fixtures.mjs contain the synthetic payloads and state transitions.

For a targeted browser check from the repository root, build with VITE_API_URL set to /__fixture_api using pnpm --filter @erve/mobile build. Set CHROME_BINARY to a local Chrome executable and run node tools/mobile-browser/run.mjs factory, qa, merchandiser or distributor. Omit the role to run all four. Evidence defaults to a temporary directory outside the checkout.

## Open failures from Phase 2D

- Branding repository scan in branding/branding-assets.test.ts timed out during the broad mobile run and passed in the focused rerun. Compare its duration and result in the mobile CI report.
- The two v0.2.0 upgrade tests in src/auth/AuthContext.biometric.test.tsx failed on timing. One observed no refresh or /auth/me requests when both were expected. The other observed loading when unauthenticated was expected. Compare their CI results and state transitions separately.
- Broad API integration acceptance is open. Inspect the shard reports for the retail-store-inventory setup timeout, the failing Distributor Return cases, and the Prisma P2003 on DistributorSalesReportLine at distributor_sales_report_lines_erve_dispatch_id_fkey. Compare the earliest setup or fixture failure with later assertion failures before attributing causality.

Use the CI evidence to choose individual reproductions. Local checks normally cover changed and adjacent tests, affected package typecheck, lint and build, targeted browser scenarios, documentation-data preservation and native fingerprint comparison.
