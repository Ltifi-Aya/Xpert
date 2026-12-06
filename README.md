# Xpert

> The digital assistant for senior experts on international missions: it does the task for them, or shows them how.

**Where it comes from.** Xpert was inspired by my father, an expert with 30 years of experience who now works on international missions. His knowledge is in high demand, but the tools his clients expect him to use were never part of his career. Xpert is built with him, around the problems he actually runs into.

## The problem

Many experienced engineers and executives keep working after retirement, on consulting missions for international companies and organizations. They are hired for their expertise, but expected to be fully autonomous with digital tools they never had to learn: compressing or converting a document, joining a video call, sharing their screen, typing an accented letter, managing storage, using AI…

Their knowledge is in high demand. Their toolbox, not so much. Today, their IT support is their children.

## What already exists, and what's missing

Digital support for older adults already exists (digital mediators, simplified apps, AI assistants), but it targets everyday life: health, banking, paperwork. Nothing clearly targets **senior experts who are still working**: professional tools, confidential client documents, international missions.

## Core principle: two buttons for every action

- **"Fais-le pour moi"** (Do it for me): Xpert performs the action, then explains in one sentence what it did.
- **"Montre-moi comment"** (Show me how): Xpert guides the user step by step, so they can do it alone next time.

When Xpert can't do something, it points to an alternative **and explains the risks** for the user's data. Documents are processed **on the computer by default**: nothing leaves it without explicit consent.

## Features

The interface is in French, designed for senior users: large text, high contrast, simple words, full keyboard navigation.

| Space | What it does | Status |
|---|---|---|
| **Mes documents** | Merge PDFs, make a PDF lighter (3 modes), convert Word to PDF, translation guidance | ✅ |
| **Mon ordinateur** | Accented letters, keyboard language, disk space, useful shortcuts | ✅ |
| **Réunions** | Recognize a Teams / Zoom / Meet / Webex link, join safely, test microphone and camera | ✅ |
| **Sécurité** | Check a suspicious link and a password's strength, offline; advice sheets | ✅ |
| **Guides** | Step-by-step guides for Word, Excel, PowerPoint, Teams and Outlook, with search | ✅ |
| **Assistant IA** | Ask any question in plain French and get a step-by-step answer | 🟡 Works in demo mode, provider being chosen ([ADR 0010](docs/decisions/0010-ai-assistant-provider.md)) |
| **Aide-moi** | A trusted relative sees the screen and shows where to click, end-to-end encrypted | 🟡 Works locally, online version in progress |

Roadmap to v1.0: see the [v1.0 milestone](../../milestone/1).

## Architecture

| Component | Technologies | Role |
|---|---|---|
| Desktop app | Electron, React, TypeScript | Interface, local document processing, system help, screen sharing |
| Backend | Python, FastAPI, Docker | Signaling for remote assistance, AI relay (the API key never leaves the server), daily limits |
| Remote assistance | WebRTC, STUN/TURN | Peer-to-peer encrypted screen sharing; the server never sees the video |
| CI | GitHub Actions | Typecheck, lint and tests on every pull request |

Every important choice is documented as an Architecture Decision Record in [`docs/decisions/`](docs/decisions/), including the ones that were later reversed (for example, PDF compression: [ADR 0003](docs/decisions/0003-pdf-compression.md) was superseded after real measurements).

## Security by design

- **Context isolation** in Electron: the interface never touches files or the system directly. Everything goes through a narrow preload API, and the main process validates every input.
- The app only works on files the user **explicitly chose**. Originals are never modified, outputs never overwrite existing files.
- **Native confirmation dialogs** before anything leaves the computer or changes a system setting.
- System commands are fixed scripts, never built from user input.
- No secrets in the app or in the repository: the AI key stays on the backend.
- Remote assistance requires the user's consent every time, shows a visible sharing banner, and can be stopped at any moment.

## Try it

**Install (Windows):** download the installer from the [latest release](../../releases/latest). The installer is not signed yet, so Windows may show "Windows protected your PC": click *More info* → *Run anyway*.

**Run from source:**
```bash
# Desktop app
cd app
npm install
npm run dev

# Backend (needs Docker)
docker compose up --build
```

## Measured results

- PDF compression on a real 2.95 MB course PDF: qpdf −1 %, online reference −63 %, which led to the three-mode design. Details in [`docs/testing.md`](docs/testing.md).
- Pilot test with my father and other senior experts: results coming in January 2027.

## How I work

- One GitHub issue per task, one branch per feature, one pull request per change, merged only when CI is green.
- Small commits following Conventional Commits.
- Architecture decisions recorded as ADRs.
- Needs observed with real users in [`docs/needs.md`](docs/needs.md).

## License

[MIT](LICENSE)

## Author

Aya Ltifi, engineering student in Systems, Networks and Telecommunications, UPSSITECH (Toulouse, France).