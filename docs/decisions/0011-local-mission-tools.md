# ADR 0011 — Local meeting readiness, time zones, reminders, and progress

- **Date:** December 15, 2026
- **Status:** accepted
- **Author:** Aya Ltifi

## Context

International consulting missions require meeting preparation, cross-time-zone
coordination, and a private way to reflect on work completed in Xpert. These
features should be useful without an online service and must not expose meeting
content or usage history.

## Decision

- Meeting-readiness checks run only through fixed, read-only PowerShell commands
  in the main process. They inspect Windows network profiles and adapter speed,
  present microphone and camera devices, battery and charging status, and the
  Windows Update restart-required registry key. They do not change system state
  or send diagnostic data. Hardware presence is not a guarantee that a meeting
  provider can use a device; the existing user-triggered local media test remains
  the way to check actual microphone and camera access.
- The only automatic system-setting actions use a fixed allowlist of Windows
  Settings URIs. In particular, Xpert opens Windows Update for the user to
  choose a restart time; it does not defer a restart itself.
- Time-zone conversion uses the IANA time-zone database exposed by the runtime's
  built-in `Intl` APIs. Saved client names and time-zone identifiers remain in
  local application storage. No geocoding or time-zone service is contacted.
- Meeting reminders and their recognized meeting URL are stored locally and
  scheduled by the main process. A Windows notification appears while Xpert is
  running; Xpert does not promise reminders after the application exits.
- Progress is recorded as coarse activity categories and dates only. Invitation
  text, file names, document contents, questions, URLs, and device results are
  never part of progress records. Records remain on the computer and can be
  deleted from the progress screen.

## Consequences

- Checks and time-zone tools work without an Xpert backend or external API.
- Adapter link speed is an estimate, not a measurement of end-to-end meeting
  quality. Windows can hide devices or restart state from an unprivileged user.
- Notifications require Xpert to remain running and Windows notifications to be
  enabled.
- Activity totals are voluntary product feedback, not scores or comparisons.
