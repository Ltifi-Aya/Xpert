# Xpert

> The digital assistant for senior experts on international missions: it does the task for them, or shows them how.

**Status:** phase 0 — needs research and architecture decisions. No installable build yet; first release targeted mid-December 2026.

## The problem

Every year, thousands of engineers and executives retire with decades of expertise. International companies and organizations hire them for consulting missions, but expect them to be fully autonomous with tools they never had to learn: converting or compressing a document, joining a video call, sharing their screen, managing storage, switching keyboard languages…

Their knowledge is in high demand. Their toolbox, not so much. Today, their IT support is their children.

**My first user** is a senior engineer in the energy sector, working on international consulting missions that depend on digital tools. I build Xpert around the problems they actually run into.

## What already exists, and what's missing

Digital support for older adults already exists (digital mediators, simplified apps, AI assistants), but it targets everyday life: health, banking, paperwork. Nothing clearly targets **senior experts who are still working**: professional tools, confidential client documents, international missions, multiple languages.

## Core principle: two buttons for every action

- **"Do it for me"**: Xpert performs the action right away, then explains in one sentence what it did.
- **"Show me how"**: Xpert guides the user step by step, so they can do it on their own next time.

When Xpert can't handle something (file too large, unsupported format), it points to an alternative **and explains the risks** for the user's data.

## Features, in build order

1. **Local documents**: convert (Word ↔ PDF), compress, merge. Files never leave the computer.
2. **"Help me" button**: end-to-end encrypted remote assistance. A relative sees the screen and shows where to click.
3. **My computer**: device detection, then personalized help (keyboard and accents, shortcuts, taskbar, storage).

**Later:** AI assistant, automatic translation, Excel and PowerPoint, diagrams from hand-drawn sketches, meetings, files and cloud.
**Out of scope:** industry-specific software (ERP, CRM…), password storage (a guide to a trusted password manager instead).

## Architecture

| Component | Technologies | Role |
|---|---|---|
| Desktop app | Electron, React, TypeScript | User interface, local document processing, device detection and settings, screen sharing |
| Cloud backend | Python (FastAPI), PostgreSQL | Accounts, remote-assistance matchmaking, updates, online document option |
| Remote assistance | WebRTC, STUN/TURN server | Peer-to-peer screen sharing, NAT traversal, relay when needed |
| Infrastructure | Docker, AWS, Terraform, GitHub Actions | Automated deployment, HTTPS, firewall, monitoring |

**Why a desktop app and not a website?** The tasks Xpert handles happen on the computer, not on the web: keyboard and language settings, storage cleanup, documents processed without ever being uploaded anywhere. A browser is sandboxed away from all of that by design, so a web app could only ever explain those tasks — never do them.

Key decisions are documented in [`docs/decisions/`](docs/decisions/).

*(Architecture diagram coming soon.)*

---

## Roadmap (November 2026 → March 2027)

### Phase 0 — Understand and prepare (Nov 2 → Nov 15)
- [ ] Needs log (`docs/needs.md`): observe the first user for two weeks — **in progress**
- [ ] Interview 2–3 other experts to validate assumptions
- [ ] Write user stories for the three features
- [ ] Sketch screens on paper and test them with the user
- [ ] Technical basics: Electron tutorial, first React window, minimal FastAPI app
- [ ] Organize the repo: issues, project board

### Phase 1 — Local documents (Nov 15 → mid-December)
- [ ] Electron + React app skeleton
- [ ] Word ↔ PDF conversion
- [ ] PDF compression
- [ ] PDF merging
- [ ] "Do it for me" / "Show me how" buttons
- [ ] Clear message when a file exceeds limits, with alternatives and risks
- [ ] Windows installer, test with the user

### Phase 2 — "Help me" button (mid-December → end of February, slower pace during exams)
- [ ] FastAPI backend in Docker, user accounts
- [ ] Signaling server (WebSocket)
- [ ] WebRTC screen sharing between two computers
- [ ] STUN/TURN server for NAT traversal
- [ ] Security: consent for every session, session code, end-to-end encryption
- [ ] AWS deployment: DNS, HTTPS, firewall, admin access over VPN
- [ ] CI/CD with GitHub Actions
- [ ] Pointer to show where to click
- [ ] Online document option (see ADR 0001)
- [ ] Real-world test between two countries

### Phase 3 — My computer (March)
- [ ] Detect OS, version, storage and keyboard
- [ ] Keyboard and accents
- [ ] Storage analysis and cleanup
- [ ] Shortcuts and taskbar
- [ ] Both buttons for every action

### Throughout the project
- [ ] Infrastructure as code with Terraform
- [ ] Monitoring and alerts
- [ ] Metrics: requests solved without help, active users, uptime
- [ ] One-minute demo video

---

## How I work

- One **GitHub issue** per task, one **branch** per feature.
- Open a **pull request** from the feature branch to `main`; merge only after the tests pass.
- Small, frequent commits: `feat:`, `fix:`, `docs:`, `test:`, `infra:`.
- `NOTES.md`: every problem I run into and how I solved it.
- I write the code myself first; AI reviews and explains, it doesn't do the work for me.

## Lessons learned

- PDF.js and `.slice()`.
- Why Maximum mode makes your CV grow.

## Current status

| Feature | Status |
|---|---|
| Merge PDFs | ✅ Complete; processed locally |
| Compress PDFs: guided (iLovePDF), Maximum, Standard | ✅ Complete |
| Convert Word to PDF (Microsoft Word, iLovePDF fallback) | ✅ Complete on Windows |
| Translation guidance (DeepL; user uploads manually after warning) | ✅ Complete |
| Trusted contacts (one-time pairing, help requests, caregiver notifications) | 🛠️ Local development ready; production service configuration remains |
| CI (typecheck and lint on pull requests and pushes to `main`) | ✅ Active |
| Windows x64 installer | ✅ Built: `app/dist/xpert-0.1.0-setup.exe` (unsigned) |
| v0.1.0 release | ⏳ Candidate prepared; manual acceptance tests and publication remain |

Trusted contacts use the PostgreSQL service in local Compose; the backend waits
for its healthcheck and runs the Alembic migrations before starting. The
development desktop allows a loopback HTTP/WebSocket service. A packaged
production app accepts only an HTTPS/WSS origin configured through
`XPERT_BACKEND_URL`. The Compose database uses a development-only password and
is attached to an internal network without a published port; do not reuse that
credential outside local development.

For backend integration tests against PostgreSQL, set
`XPERT_TEST_DATABASE_URL` to a disposable, locally reachable database named
`xpert_test`. Set `DATABASE_URL` to the same URL and run
`alembic upgrade head` before `pytest` in `backend/`. The test fixture checks
that a migration has been applied and clears the trusted-contact tables before
each test. The Compose database is intentionally not published to the host.

### Test trusted contacts locally with two app profiles

From the repository root, copy the example settings and start the backend and
database:

```powershell
Copy-Item backend\.env.example backend\.env
docker compose up --build -d
docker compose logs -f backend
```

Wait for the backend healthcheck and the Alembic upgrade to complete. Build the
desktop app once:

```powershell
Push-Location app
npm.cmd run build
Pop-Location
```

Open two PowerShell terminals. In the first, start the assisted-person profile:

```powershell
$env:XPERT_BACKEND_URL = 'http://localhost:8000'
$env:XPERT_USER_DATA_DIR = "$env:TEMP\Xpert-assisted"
Set-Location app
.\node_modules\.bin\electron.cmd .
```

In the second, start a separate caregiver profile:

```powershell
$env:XPERT_BACKEND_URL = 'http://localhost:8000'
$env:XPERT_USER_DATA_DIR = "$env:TEMP\Xpert-caregiver"
Set-Location app
.\node_modules\.bin\electron.cmd .
```

The separate development profiles keep the encrypted caregiver and device
credentials, and their WebSocket connections, independent. Then:

1. In the caregiver window, open **Mes proches → Comme aidant**, register, and
   create an invitation.
2. In the assisted window, open **Mes proches → Sur cet appareil**, enter the
   invitation, and pair the device.
3. In the assisted window, choose **Aide-moi → Prévenir mes proches** and
   approve the native transmission warning.
4. Accept the Windows notification in the caregiver window. Approve the
   separate native screen-sharing confirmation in the assisted window.
5. Stop sharing and verify the request ends. Also try cancelling a request and
   revoking the device.

`docker compose down` stops the services but preserves the database volume.
Only use `docker compose down -v` when you intentionally want to erase local
development data.

## License

MIT — see [`LICENSE`](LICENSE).

## Author

Aya Ltifi — Engineering student in Systems, Networks and Telecommunications, UPSSITECH (Toulouse, France).
