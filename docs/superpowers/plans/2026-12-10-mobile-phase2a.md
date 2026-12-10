# Mobile Phase 2A Implementation Plan

> Use superpowers:executing-plans to implement this plan in this session.

**Goal:** Integrate the approved Phase 1.1 mobile foundation with existing operational routes.

**Architecture:** Mobile-only shell, reusable navigation policy and compact tiles. Existing pages, API client, role guards, mutation handling and OTA infrastructure remain authoritative. Navigation composes current workflows rather than copying prototype transactions.

**Tech Stack:** React 19, React Router, TanStack Query, existing theme tokens and Capacitor.

**Spec:** User-supplied “ERVE Mobile Polishing — Phase 2A: Operational Design Foundation”; approved `.artifacts/mobile-phase1-1-prototype/` in the original checkout.

## Constraints and baseline

- Start at fetched main `1fbf9ec`; original documentation checkout remains at `77808d9` with its unrelated changes intact.
- No business writes, fixtures, reseeding, master changes, production access, publishing, deployment or merge.
- Read existing scenario manifest before local documentation access; protect all records including 0008 and 0004.
- No native/dependency/configuration changes; compare native fingerprints before/after.
- No incomplete-page counts. No Merchandiser QA discovery links or execution grants.
- No AGENTS.md or standalone implementation SOP/UI patterns document found in checkout or ancestors. Existing scope, theme/components, prototype mapping and OTA docs supply the available guidance.

## Review focus

- Multi-role identities: union of supported links, no duplicated actions or expanded permissions.
- Merchandiser-only: Job Orders and their authorized detail visibility; no forbidden QA work request.
- Deep transaction links: bottom navigation hidden, meaningful parent Back, existing mutations and OTA guards preserved.
- QA search/status scope: URL changes update controls and server query; never filter a partial page by activity.
- Narrow layouts and OTA banner: controls remain visible and reachable at 320/360/412px.

## Tasks

- [x] Baseline: install frozen offline dependencies; run mobile tests and fingerprint; retain source/prototype evidence.
- [x] Navigation policy: test role union, secondary labels, deferred-role scope and focused route matching; implement `shell/mobile-navigation.ts`.
- [x] Shell: adapt `AuthenticatedShell.tsx`, canonical logo, compact title/Back, minimal bottom navigation and focused transaction wrapper. Keep account, biometric enrollment and OTA behavior.
- [x] Home: replace truncated counts/recent feed with authorized compact action tiles. Add `components/mobile/MobileNavigationTile.tsx` and state/attention composition only as consumed.
- [x] Destinations: QA tiles use supported server search/status; Factory tiles carry production/quantity/quality section context through assigned list to actual detail. Admin operations navigator uses supported jobs/QA/reinspection destinations; no invented exception aggregate.
- [x] Verify focused and list regressions, themes, roles, responsive layouts, mobile build/OTA tests and web regression/build. Capture actual documentation screens with business writes blocked.
- [x] Independently inspect local APK candidates and Android runtime availability; report provenance/version/fingerprint without treating an unidentified APK as production proof.
- [x] Deliver compact external review ZIP, report, source/component inventory, role matrix, before/after images, limitations and Phase 2B recommendation. Stop for review.

## Execution ledger

2026-12-10: Design is already accepted explicitly; no discovery/design approval round. Isolated feature worktree created at `C:/Users/kalay/workspace/erve-mobile-phase2a`. Main fetch contains only unrelated web thumbnails. Existing documentation manifest read; no business writes authorized.

2026-12-10 completion ledger: Native fingerprint before/after `ce6e76529ba38c4759b5971f4b042173`. New navigation/focus tests observed red then green. Independent review reproduced missing role union and link-only unsaved guard; corrected with independent role composition and data-router transition blocking. Reviewer cleared re-review. Router instance is module-scoped to avoid duplicate history listeners under StrictMode. Browser captures: 141 main checks plus 10 focused-flow checks, no app console errors or business write requests; all 108 compared business-table hashes unchanged. APK 0.3.0 candidate matches; 0.2.0 differs; actual production distribution identity unconfirmed. Native forwarding/launch auto-review rejected as blocked by policy; new bundle not run on Android. Tests/build evidence and final review package recorded in assessment. Existing baseline biometric timing flake documented and verified in isolation; no unrelated authentication change. Stop for review; no merge/publish/Phase 2B.
