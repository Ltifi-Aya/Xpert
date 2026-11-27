# ADR 0009 — Local meeting, security, and software guide spaces

- **Date:** November 27, 2026
- **Status:** accepted
- **Author:** Aya Ltifi

## Context

Xpert needs useful meeting, security, and software guidance before any backend or
deployment exists. These spaces handle potentially confidential invitation text
and passwords, and must be honest about the limits of local checks and automation.

## Decision

Implement all three spaces as local desktop features. User-facing instructions and
messages live in the renderer copy modules; software task guides are data files,
one per supported application.

### Meetings

- Accept a pasted URL or invitation text, extract a web URL, and recognize Teams,
  Zoom, Google Meet, and Webex using an explicit hostname allowlist.
- **Fais-le pour moi** opens only an extracted HTTPS meeting URL on that allowlist.
  A native confirmation explains that the conferencing service will receive the
  connection; an unrecognized or malformed address is never opened.
- **Montre-moi comment** shows service-specific joining steps and concise controls
  for screen sharing, muting, and raising a hand.
- Camera preview and microphone level use browser media devices in the renderer.
  Capture is started only after the user presses the test button, is never recorded
  or transmitted by Xpert, and is stopped when the test ends or the view unmounts.
- Xpert does not join a meeting, authenticate, control a conferencing client, or
  verify that an invitation is genuine.

### Security

- Link checks inspect the supplied string only: HTTPS, IP-literal hosts,
  lookalike domains, deceptive characters, and known URL shorteners are reported
  with a plain-language verdict. The check makes no network request and cannot
  establish that a site is safe.
- Password strength is estimated locally using `@zxcvbn-ts/core`,
  `@zxcvbn-ts/language-common`, and `@zxcvbn-ts/language-fr`, all licensed under
  MIT. The input is masked, evaluated in memory only, never persisted, logged, or
  transmitted, and its plaintext is not shown by default.
- Short reference cards cover suspicious email, password practices and neutral
  password-manager choices, and client-document handling. The guidance does not
  certify a message, password, device, or document as secure.

### Software guides

- Store five step-by-step tasks per application as local JSON data for Word,
  Excel, PowerPoint, Teams, and Outlook. Search filters this data locally.
- **Fais-le pour moi** asks the main process to detect an installed application
  and open it using fixed, platform-specific executable candidates. No command or
  path comes from renderer input. A native confirmation warns that the application
  may connect to its provider before it is opened. Detection does not inspect or
  change documents.
- If an application is not detected, Xpert says so and shows manual steps instead.
  Xpert does not automate actions inside applications.
- The tools section describes Canva and the handling of documents uploaded to it;
  it does not endorse a vendor or include sponsored links.

## Security and privacy

- Invitation parsing, link analysis, password evaluation, and guide search are
  local. Only the explicit meeting-opening action hands the validated URL to the
  system browser; joining a meeting necessarily connects to the conferencing
  provider.
- Media capture is explicitly user-triggered and confined to the active preview.
  No Xpert feature records or sends camera or microphone data.
- The main process validates every IPC argument and uses fixed commands. These
  spaces do not read user files, require accounts, or contact a backend.

## Consequences

- Features are available for local use without accounts, backend services, or
  deployment.
- Allowlisted hosts and application detection candidates are intentionally
  conservative. Unrecognized invitations and applications require manual review.
- Offline link and password checks are educational signals, not security
  guarantees. A site may still be malicious even when a link appears safe.
