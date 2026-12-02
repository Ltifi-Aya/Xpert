
## Meetings, security and guides

- Links and system commands are checked in the main process: the interface could be tricked, the main is the only one allowed to open a website or launch a program.
- Camera test: to really turn the camera off, every media track must be stopped, otherwise the light stays on.
- Password check: zxcvbn gives an offline estimate, not a guarantee. The password is never stored or sent.
- Guides are stored as data files: adding a guide doesn't require touching the code.

## WebRTC and remote assistance

- Signaling: the backend (WebSocket) only helps the two computers find each other: it exchanges the session code, the offer, the answer and the ICE candidates. It never sees the video.
- NAT / STUN / TURN: home routers hide computers behind one public address. STUN lets each computer discover its public address. When a direct connection is impossible, a TURN server relays the encrypted traffic.
- Why the server can't see the video: WebRTC encrypts the media end to end between the two computers.
- Lesson: Docker was missing on my PC, so the backend could not be tested in containers until I installed Docker Desktop.
