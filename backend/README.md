# Xpert backend

This is a local-development foundation, not a deployed service. It provides
`GET /health` and a one-time session-code primitive for the future “Aide-moi”
flow. Claiming a code does not connect two users or share a screen. There is no
account system, database, WebRTC signaling, or AI integration yet.

## Run locally with Docker Compose

From this directory, copy the safe defaults and start the local container:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

The API is bound to `127.0.0.1:8000`. Check it in PowerShell:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
```

Stop it with `Ctrl+C`, then remove the stopped container with:

```powershell
docker compose down
```

`.env` is ignored by Git; `.env.example` contains only non-secret defaults.
The container runs as a non-root user and has no Linux capabilities. Compose
binds the port to loopback, not to the network.

## Development checks

With Python 3.12 installed, from this directory:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
ruff check .
pytest
```

The server reads `XPERT_*` settings from its environment or this directory's
`.env`. Session codes contain six digits, expire after 600 seconds by default,
and are single-use. After five failed claims from one client address, further
claims are temporarily blocked. These values can be changed through the
environment.

Codes and attempt windows live only in process memory. Restarting the server
clears them; this implementation is single-process and is not ready for public
deployment. Read [ADR 0007](../docs/decisions/0007-backend-foundation.md)
before extending the session flow.

## Files

- `pyproject.toml` — package metadata, runtime/development dependencies, Ruff
  and pytest settings.
- `.env.example` — safe local configuration defaults; never put secrets here.
- `.dockerignore` — excludes local environment files, caches and tests from the
  container build context.
- `Dockerfile` — Python 3.12 slim image; installs the app and runs it as the
  non-root `xpert` user.
- `docker-compose.yml` — local-only API container, loopback port binding and
  restricted container privileges.
- `src/xpert_backend/main.py` — FastAPI app factory and `/health` entry point.
- `src/xpert_backend/settings.py` — validated environment configuration.
- `src/xpert_backend/api/` — health and session-code HTTP routes and schemas.
- `src/xpert_backend/services/session_codes.py` — secure code generation,
  expiry, one-time claim and failed-attempt tracking.
- `tests/` — API and session-code behavior tests.
