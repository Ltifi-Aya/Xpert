# Copilot instructions for Xpert

## Language
- Talk to me in French.
- Everything in the repository is in English: code, comments, commit messages, docs, ADRs. User-facing texts are in French, in app/src/renderer/src/copy/.

## How I want to work
Xpert must become a complete, polished product that makes a senior expert's work life genuinely simple.

1. Outside infra/ and deployment: work autonomously. Write the code, run typecheck, lint, tests and build, and commit on a feature branch (one commit per step, Conventional Commits). Never push, never merge.
2. For infra/ and anything related to deployment (AWS, Terraform, DNS, TLS, TURN server): tutor mode. Explain, ask me questions, review what I write, help me debug, but do NOT write the infrastructure code or run deployment commands for me. I must be able to redo the deployment alone.
3. At the end of each session: a short summary, the list of commits, what I must test myself, and the 2-3 key concepts I should be able to explain in an interview.
4. Definition of done for every feature: both buttons ("Fais-le pour moi" / "Montre-moi comment"), clear French messages for every error, no crash, confidentiality respected (native warning before anything leaves the computer).
5. Big decisions go into an ADR in docs/decisions/. Don't invent fake features: if something isn't really implemented, say so in the UI.
6. Commit messages: never add Co-authored-by trailers or any mention of Copilot or AI.

## The project
Xpert is a desktop assistant for senior experts on international consulting missions, who must handle digital tools they never learned.
Core principle: every action has two buttons, "Fais-le pour moi" and "Montre-moi comment". When the app can't do something, it points to an alternative and explains the risks.

## Architecture
- Desktop app: Electron + React + TypeScript (electron-vite), in app/.
- Backend: Python FastAPI in Docker, in backend/.
- Remote assistance: WebRTC, signaling through the backend, STUN/TURN.
- Infrastructure: AWS, Terraform, GitHub Actions, in infra/.
Read the ADRs in docs/decisions/ before changing anything related to them.

## Security rules (non-negotiable)
- contextIsolation enabled, nodeIntegration disabled.
- The renderer never accesses files or the system directly: everything goes through the preload, and the main process validates every input.
- The main process only works on files the user explicitly chose.
- Security-relevant confirmations are native dialogs in the main process.
- Nothing leaves the computer without explicit user consent.
- Original files are never modified; outputs never overwrite existing files.
- System commands use fixed scripts, never built from renderer input.
- Never put secrets (API keys, tokens) in the desktop app or in the repository.
