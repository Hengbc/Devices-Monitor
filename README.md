# DeviceMonitor

This repo now runs as a ScyllaDB-only stack for the backend, plus FastAPI and Next.js containers from the repo root.

## Run With Docker

1. Copy `.env.example` to `.env` if you want to override defaults.
2. From the repo root, run:

```powershell
docker compose up --build
```

3. Open:

- Frontend: `http://localhost:3000`
- Backend: `http://localhost:8000`
- Backend docs: `http://localhost:8000/docs`

Default seeded users:

- `admin / admin123`
- `operator / operator123`

## Ubuntu Server 100.100.0.140

If this stack will run on your Ubuntu server at `100.100.0.140`, use the ready server env file:

```bash
cp .env.ubuntu.example .env
docker compose up --build -d
```

Then open:

- Frontend: `http://100.100.0.140:3000`
- Backend: `http://100.100.0.140:8000`
- Backend docs: `http://100.100.0.140:8000/docs`

If Scylla fails on Ubuntu because of AIO limits, run once before `docker compose up`:

```bash
sudo sysctl -w fs.aio-max-nr=1048576
```

## Same Setup On Another Computer

Your boss can run the exact same root command:

```powershell
docker compose up --build
```

As long as Docker Desktop is installed, the stack will build the same services:

- `scylla`
- `backend`
- `frontend`

## Run In Dev Mode With Hot Reload

The default `docker-compose.yml` is production-style. To run the backend and frontend in development mode with live reload, use:

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

What this changes:

- frontend runs `next dev`
- backend runs `uvicorn --reload`
- your local `frontend/` and `backend/app/` folders are mounted into the containers

Open the same URLs:

- Frontend: `http://localhost:3000`
- Backend: `http://localhost:8000`
- Backend docs: `http://localhost:8000/docs`

Notes for dev mode:

- Source edits in `frontend/` and `backend/app/` should reload automatically.
- The polling environment variables in `docker-compose.dev.yml` help file watching work on Docker Desktop bind mounts.
- Scylla still runs from the main compose file the same way as before.

## Dev Helper Script

From the repo root, you can also use the helper script:

```powershell
.\dev.ps1 up
```

Useful commands:

- `.\dev.ps1 up`
  Starts the dev stack in the background with hot reload for normal source-code saves.
- `.\dev.ps1 watch`
  Starts the dev stack and watches dependency files like `package.json`, `package-lock.json`, `requirements.txt`, and the Dockerfiles. When those change, Docker Compose rebuilds the right service automatically.
- `.\dev.ps1 logs`
  Shows cleaner dev logs with timestamps and only the latest lines.
- `.\dev.ps1 logs-backend`
  Follows only backend logs.
- `.\dev.ps1 logs-frontend`
  Follows only frontend logs.
- `.\dev.ps1 logs-scylla`
  Follows only Scylla logs.
- `.\dev.ps1 ps`
  Shows container status.
- `.\dev.ps1 down`
  Stops the dev stack.
- `.\dev.ps1 restart`
  Rebuilds and restarts the dev stack.

Examples:

```powershell
.\dev.ps1 watch
.\dev.ps1 logs-frontend
.\dev.ps1 logs-backend -Tail 200
```

## Device Guide

- Add monitored devices and configure IPMI: [`docs/add-devices-and-ipmi-guide.md`](docs/add-devices-and-ipmi-guide.md)

## Notes

- The backend creates the Scylla keyspace and tables automatically on startup.
- Device agents should point to the backend URL, for example `http://YOUR_PC_IP:8000`.
- Global IPMI defaults come from `IPMI_USER`, `IPMI_PASS`, and `IPMI_PORT` in `.env`. Each device can also override host, port, username, and password from the dashboard.
- The frontend API base URL is baked at build time from `NEXT_PUBLIC_API_BASE_URL`, so if you want a different public backend URL, set it in `.env` before running `docker compose up --build`.
- If you already have another Scylla container running on the same Docker Desktop host, stop it first before starting this stack. Docker Desktop shares the host AIO budget, and two Scylla nodes on the same machine can make the second one fail during startup.
