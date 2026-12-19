# ADR 0012 — Local-first onboarding and anonymous feedback

- **Date:** December 19, 2026
- **Status:** accepted
- **Author:** Aya Ltifi

## Context

Xpert should welcome first-time users accessibly, remember their display
preferences, and collect optional product feedback without silently sending
personal data or files to a service that is not yet available.

## Decision

- On the first launch, show a four-screen introduction: welcome, preferred
  first name, text size, and the two interaction choices with the local-file
  privacy promise. Users can skip it at any time and replay it from Settings.
- Store the first name, text size, and completion state in a main-process-owned
  file under Electron's `userData` directory. The renderer can only access these
  settings through validated preload IPC.
- Keep feedback on the computer by default. Each record contains only the
  selected rating, optional comment, current screen, application version, and
  creation date. The user may create a JSON file using a native confirmation
  and save dialog; Xpert does not send an email or overwrite an existing file.
- Provide a separate `POST /feedback` endpoint for future online submissions.
  The endpoint requires an explicit `consent: true`, forbids unrecognized
  fields, and stores the rating, comment, screen, application version, server
  creation time, and consent time in PostgreSQL. It has no name, file, or
  screenshot fields and does not store an IP address or user agent. Free-text
  comments are user-entered, so the interface warns against including personal
  information.
- Configure PostgreSQL with `FEEDBACK_DATABASE_URL`. Without it, the endpoint
  returns an explicit unavailable response. The desktop application does not
  call this endpoint; sharing requires a future, separately consented flow.

## Consequences

- First-run preferences and feedback work without an account or network.
- The displayed first name is local personalization and is never included in
  feedback.
- A free-text comment may contain information the user chooses to type, so the
  interface asks users not to include names or personal information.
- The backend requires a configured PostgreSQL database before online feedback
  can be accepted. Exporting a file prepares data for the user to attach; it
  does not send it.
