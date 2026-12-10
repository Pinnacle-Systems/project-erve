# Phase 2B manual device acceptance

The new bundle has browser and automated coverage; native execution is not certified. Use an approved local device and isolated fixture/test environment. Documentation business actions require separate owner coordination and approval; do not confirm 0008 or advance 0004.

- Identify the actual production-distributed APK, version/code, signing identity and embedded native fingerprint. Compare with the retained local 0.3.0 candidate evidence.
- Load the reviewed bundle through the permitted local test workflow. Do not publish OTA or distribute an APK as part of this review.
- Check 320/360/412px equivalents, light/dark, display scaling, rotation and safe-area/OTA-banner clearance. Confirm one content scroller, readable Style fallback and reachable review/save controls.
- Confirm the integer keyboard, direct entry, plus/minus, unequal per-size plans, Set all sizes, totals, caps and commitment validation. Check the review panel after opening/closing the keyboard.
- With fixtures, exercise confirmation acknowledgement/revision conflicts, start/completion remarks, independent Sample/PPM gates and Inline QA locks. Verify Factory has no Undo and authorized Undo requires a reason.
- Test repeated taps, slow/failed responses, ambiguous retries, failed refreshes, equal-version QA updates and stale-version recovery. Ensure the visible draft is the body being reviewed/retried.
- Test Android Back, header Back, browser history and app background/foreground with dirty fields and pending writes. Stay retains input; one successful form save does not clear another form's draft.
- Confirm OTA activation remains blocked on protected routes, pending writes and unsaved data. After leaving safely, check the existing update/rollback workflow in an approved isolated environment.
- Recheck login, biometric enrollment/prompt cancellation and trusted-device session behavior without changing authentication settings. Record the known timing-flake limitation separately from an actual device result.
- Record device/OS/APK/bundle identity, scenario provenance, expected/result, screenshots and any remaining failures. Leave documentation records, reservations, native configuration and distribution state unchanged.
