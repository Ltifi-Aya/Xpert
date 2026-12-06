# ADR 0011 — Trusted contacts and authenticated assistance requests

- **Date:** December 6, 2026
- **Status:** accepted
- **Author:** Aya Ltifi

## Context

The existing remote-assistance flow creates a short-lived numeric code on a
single FastAPI process. The assisted person must communicate that code to a
helper, and the process keeps all pairings in memory. Trusted contacts replace
that telephone step with an authenticated helper account, a one-time device
pairing, and a real-time help request.

The backend will hold helper account data and pairing metadata. It must never
receive screen video. The existing WebRTC flow remains peer-to-peer, and screen
capture must continue to require explicit native consent on the assisted
computer.

## Decision

### Data model

Use PostgreSQL as the durable source of truth, managed through Alembic
migrations:

- `caregiver_accounts`: UUID, normalized unique email, Argon2id password hash,
  creation and update timestamps, and login lockout state.
- `assisted_devices`: UUID, creation timestamp, optional user-visible device
  label, and revocation timestamp. There is no assisted-person account or
  password.
- `trusted_contacts`: UUID, caregiver account, assisted device, creation
  timestamp, and removal timestamp. A unique active caregiver/device pair
  prevents duplicate links.
- `invitations`: UUID, caregiver account, cryptographic code digest, creation
  and expiry timestamps, and consumption timestamp. Store only a digest of the
  one-time code.
- `device_credentials`: UUID, assisted device, cryptographic token digest,
  creation and last-used timestamps, and revocation timestamp. Store only a
  digest of the opaque device bearer token.
- `caregiver_sessions`: UUID, caregiver account, cryptographic token digest,
  creation and expiry timestamps, and revocation timestamp. Store only a digest
  of the opaque session bearer token.
- `help_requests`: UUID, assisted device, creation and expiry timestamps,
  request state, and the caregiver account that accepted it, if any. This
  record contains no screen content or WebRTC media.

Foreign keys, uniqueness constraints, indexes on lookup and expiry fields, and
transactions enforce single-use invitation consumption, active relationship
uniqueness, and first-accept-wins semantics. Expired and revoked records are
not valid credentials; cleanup is a separate maintenance concern.

### Authentication and sessions

- Helpers sign in with email and password. Passwords are hashed with Argon2id;
  plaintext passwords are never stored or logged.
- Session tokens are random opaque bearer values. Return the raw token only
  once, persist only its digest, enforce a short server-side expiry, and allow
  explicit revocation.
- Apply a shared, time-windowed login attempt limit keyed by normalized account
  and source address: five failed attempts per 15 minutes, followed by a
  15-minute lockout. Use a generic French failure response for unknown emails,
  wrong passwords, and locked accounts.
- Allow self-service caregiver registration without email verification for the
  local development release. Normalize email addresses and rate-limit
  registrations; do not imply that an unverified email proves identity.
- Authenticate caregiver WebSockets before accepting help-request events.
  Tokens must not appear in URLs, logs, or error messages.

### Pairing

1. An authenticated caregiver creates a cryptographically random invitation.
   The raw code is shown once and expires after 24 hours.
2. The assisted person explicitly opens **Mes proches**, enters the code, and
   confirms that it will link this device to the named caregiver.
3. The server atomically verifies and consumes the invitation, creates or
   reuses the assisted-device record for this installation, creates the
   relationship, and returns a random opaque device token once.
4. The Electron main process encrypts the device token with `safeStorage`.
   The renderer never receives or persists the raw token. Revoking the device
   invalidates the server-side token immediately.
5. Removing a trusted contact marks the relationship inactive and prevents new
   help requests and invitations from that relationship. It does not silently
   revoke unrelated caregiver accounts or devices.

Invalid invitation codes are limited to five attempts per source address per
15-minute window, followed by a 15-minute lockout. A successful pairing clears
that source address's failed-attempt counter.

### Help request and screen sharing

1. The assisted person chooses **Prévenir mes proches**. A native warning
   explains that a request and minimal pairing metadata will be sent to Xpert's
   service; sending requires explicit confirmation.
2. The service creates a bounded, expiring request and notifies connected,
   authorized caregivers over WebSocket. The request contains no screen data.
3. A caregiver may accept. The server atomically allows at most one caregiver
   to accept a request and notifies the assisted device.
4. The assisted person must still approve screen sharing through the existing
   native confirmation dialog before display capture or any WebRTC offer,
   answer, or ICE exchange starts. A declined or timed-out request starts no
   capture.
5. WebRTC continues to carry the encrypted screen stream peer-to-peer. The
   service relays only signaling data and request state. The existing numeric
   session-code flow remains available as a fallback.

Enforce a per-device limit of five requests per hour and a single active
request. Rejected and expired requests count toward the limit; the limit is
shared across backend processes and is not silently treated as unlimited.

### Threats and mitigations

| Threat | Mitigation |
|---|---|
| Password database disclosure | Argon2id hashes, no plaintext secrets, least-privilege database access, and no credentials in logs |
| Password guessing or account enumeration | Shared login throttling, generic authentication failures, and bounded password input |
| Invitation guessing, theft, or replay | High-entropy single-use codes, 24-hour expiry, digest-only storage, atomic consumption, and attempt throttling |
| Stolen caregiver session | Opaque short-lived tokens, digest-only storage, authenticated WSS, explicit revocation, and no token in URLs |
| Stolen assisted-device token | `safeStorage` encryption at rest, digest-only server storage, and immediate server-side device revocation |
| Unauthorized help request or acceptance | Device-token and caregiver-session authorization, relationship checks, expiring requests, and transactional first-accept-wins |
| Trusted-contact WebSocket or origin abuse | Explicit allowed-origin checks, TLS in production, authentication before subscription, a 4 KiB message limit, and rate limits |
| Screen capture without consent | Existing native confirmation remains mandatory immediately before capture; refusal never starts media |
| Service compromise or accidental media collection | No video or audio endpoint; WebRTC remains peer-to-peer; only minimal request metadata is persisted |
| Unavailable network or service | Show a clear French error and preserve the existing one-time session-code fallback; never claim that a request was delivered when it was not |

### Infrastructure boundary

The desktop application requires a configured HTTPS/WSS service origin that is
trusted by the release. Local development uses `http://127.0.0.1:8000` and
`ws://127.0.0.1:8000`; this loopback origin is not usable by a caregiver on
another computer. The production origin and the Docker network/database
configuration must be supplied and reviewed separately; no service URL or secret
is invented in this decision.

## Consequences

- Helpers have persistent accounts; assisted people do not need an account or
  password.
- Pairing is explicit and revocable, and one-time codes do not become permanent
  credentials.
- PostgreSQL is required for atomic consumption, durable account state, and
  coordination across backend processes.
- Help requests can be delivered only while an authenticated caregiver client
  is connected. Offline push delivery is not part of this decision.
- Self-service accounts do not verify email ownership; do not use the email
  address as proof of identity or claim that registration emails are verified.
- The screen remains sensitive even with encrypted WebRTC: an accepted helper
  can see visible information, so the assisted person must be able to identify
  the helper and stop sharing at any time.
- Production readiness depends on choosing the service origin and separately
  completing the protected service deployment. The request and login quotas are
  five per hour per device and five failed attempts per 15 minutes per account
  and source address, respectively.
