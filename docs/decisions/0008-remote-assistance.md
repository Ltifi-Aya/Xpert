# ADR 0008 — Remote assistance: WebRTC screen sharing with explicit consent

- **Date:** November 25, 2026
- **Status:** accepted
- **Author:** Aya Ltifi

## Context

The **Aide-moi** feature lets a relative see the user's screen and point out where to click. The user must remain in control: there is no remote mouse or keyboard control. The screen may contain confidential professional information, so sharing must be deliberate, visible, and stoppable at any time.

The feature must work locally before it is deployed. A backend is needed to introduce the two peers, but it must not receive the screen video.

## Decision

Use **WebRTC** for an encrypted, peer-to-peer screen stream, and a small **FastAPI WebSocket signalling service** to match the peers and exchange WebRTC setup messages. The first local build uses a public STUN server; TURN is deferred until deployment.

### Connection flow

1. The person needing help opens **Aide-moi**. The backend creates a cryptographically random six-digit code, valid for ten minutes and for one successful pairing only.
2. The helper enters the code in **J'aide un proche**. Invalid or expired codes return the same French error. Attempts are rate-limited per client address to slow guessing.
3. Before any screen capture starts, the assisted person sees a **native confirmation** naming the helper. Refusal consumes and closes the session; acceptance is required before signalling or media can proceed.
4. The peers exchange the WebRTC offer, answer, and ICE candidates over the WebSocket. The backend validates and forwards signalling messages but does not terminate the WebRTC connection.
5. After the peer connection is established, the helper's clicks send normalized pointer coordinates. The assisted app draws a temporary pointer at that location. No input event is injected into the assisted computer.
6. Either peer can end the session. The assisted app stops every capture track and keeps a red, persistent **Votre écran est partagé — Arrêter** banner visible for the full duration of sharing.

### Security and session lifecycle

- A code expires after ten minutes, cannot be reused, and is invalidated on refusal, successful pairing, disconnect, or explicit stop.
- Repeated join attempts are rate-limited. Error responses do not reveal whether a guessed code was valid.
- The screen capture API is not called before explicit, native consent. A refusal never starts capture.
- WebRTC encrypts media in transit with DTLS-SRTP. The backend only sees the short-lived code, peer roles/names, offer/answer/candidate setup data, and pointer coordinates; it never receives or records video.
- Signalling data is transient in memory, not persisted. Production deployment must use HTTPS/WSS. Authentication, durable multi-instance coordination, and TURN are later deployment concerns, not part of local testing.
- The public STUN server helps peers discover network routes; it does not relay media. A TURN relay may be needed on restrictive networks and would relay encrypted packets without decrypting them.

## Consequences

- Local development requires the FastAPI backend and two app instances, but no account or deployment.
- The in-memory session registry is appropriate only for a single local backend process. A deployed, multi-instance service will need shared state and stronger abuse controls.
- Peer-to-peer connectivity is not guaranteed on every network without TURN. Failure must be visible and must not silently fall back to sending video through the signalling backend.
- The helper can see anything visible on the selected screen. The user must close confidential material before accepting and can stop sharing immediately at any time.
- This feature only points; remote control, file transfer, audio, recording, and hidden/background sharing are explicitly out of scope.
