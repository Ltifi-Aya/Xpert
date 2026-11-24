# ADR 0007 — Backend foundation for health and one-time help codes

- **Date:** November 24, 2026
- **Status:** accepted

## Context

Xpert needs a small Python backend foundation before it can build the “Aide-moi”
flow and, later, an AI assistant. This step must not imply that remote assistance,
screen sharing, accounts, or AI processing already exist. The first server is
for local development; no cloud deployment is part of this decision.

Session codes are short enough to read over the phone, so they need a bounded
lifetime, one-time redemption, cryptographically secure generation, and an
attempt limit. The current backend has no database, cache, authentication
system, or trusted reverse proxy.

## Decision

- Use Python 3.12, FastAPI, and Pydantic Settings. Keep HTTP routes, settings,
  and session-code logic in separate modules.
- Expose `GET /health`, `POST /api/v1/sessions`, and
  `POST /api/v1/sessions/claim`. Creating a session returns a six-digit code,
  an opaque session ID, and its expiry. Claiming a valid code consumes it once
  and returns the session ID; this is only a rendezvous-code primitive, not a
  working remote-assistance session.
- Generate codes with Python's `secrets` module. Codes expire after 600 seconds
  by default and cannot be redeemed twice. Permit at most five failed claims
  per client address in a ten-minute window by default; return HTTP 429 and a
  `Retry-After` header once the limit is reached. The TTL and attempt count are
  configurable through environment variables.
- Bound in-memory storage to 10,000 active codes and 10,000 tracked client
  attempt windows; reject new work rather than allowing unbounded growth.
- Keep active codes and attempt windows in process memory for this foundation.
  Expired entries are purged during operations. The container runs one worker
  so this state is consistent in local development.
- Do not add credentials, AI-provider keys, database passwords, or other real
  secrets. Local overrides live in an ignored `.env`; `.env.example` contains
  only safe defaults.
- Provide a non-root Python 3.12 slim image and a local-only Compose service
  bound to `127.0.0.1`. CI runs Ruff and pytest for `backend/`; it does not
  build or deploy the service.

## Consequences

- Restarting the process loses outstanding codes and attempt windows. The
  in-memory store is not suitable for multiple workers or multiple server
  instances.
- Client-address limiting is a basic local safeguard, not an identity system.
  It uses the direct connection address and does not trust forwarded headers.
  Before public deployment, choose and test a shared store, authentication,
  proxy trust rules, abuse controls, and a stronger overall threat model.
- Claiming a code does not establish a WebRTC connection, transfer a screen,
  or notify another peer. There are no account or AI endpoints yet; future
  services must be added explicitly rather than represented as available.
- The local Compose configuration is for development only. No deployment
  configuration or deployment command is included.
