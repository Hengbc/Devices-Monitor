from __future__ import annotations

import logging
import os
import threading
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import close_db, get_store
from app.routers import agent, alerts, auth, devices, ipmi, logs, monitoring, realtime, remote, settings, users
from app.seed_admin import seed_default_users

logger = logging.getLogger(__name__)
OFFLINE_REFRESH_INTERVAL_SECONDS = max(
    1.0,
    float(os.getenv("OFFLINE_REFRESH_INTERVAL_SECONDS", "3")),
)
_offline_monitor_stop = threading.Event()
_offline_monitor_thread: threading.Thread | None = None


app = FastAPI(
    title="Server Device Management System",
    version="0.1.0",
    description="MVP backend for managing and monitoring server room devices.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _offline_monitor_worker() -> None:
    while not _offline_monitor_stop.wait(OFFLINE_REFRESH_INTERVAL_SECONDS):
        try:
            get_store().refresh_offline_devices()
        except Exception:  # noqa: BLE001
            logger.exception("Offline monitor refresh failed.")


@app.on_event("startup")
def on_startup() -> None:
    global _offline_monitor_thread

    seed_default_users()
    get_store().refresh_offline_devices()

    if _offline_monitor_thread and _offline_monitor_thread.is_alive():
        return

    _offline_monitor_stop.clear()
    _offline_monitor_thread = threading.Thread(
        target=_offline_monitor_worker,
        name="offline-monitor",
        daemon=True,
    )
    _offline_monitor_thread.start()


@app.on_event("shutdown")
def on_shutdown() -> None:
    _offline_monitor_stop.set()
    if _offline_monitor_thread and _offline_monitor_thread.is_alive():
        _offline_monitor_thread.join(timeout=5)
    close_db()


@app.get("/", tags=["Health"])
def root() -> dict[str, str]:
    return {"message": "Server Device Management System backend is running."}


app.include_router(auth.router)
app.include_router(users.router)
app.include_router(devices.router)
app.include_router(monitoring.router)
app.include_router(agent.router)
app.include_router(alerts.router)
app.include_router(logs.router)
app.include_router(remote.router)
app.include_router(ipmi.router)
app.include_router(settings.router)
app.include_router(realtime.router)
