from __future__ import annotations

import os
import re
import time
from typing import TYPE_CHECKING

from cassandra.auth import PlainTextAuthProvider
from cassandra.cluster import Cluster
from cassandra.query import dict_factory

if TYPE_CHECKING:
    from app.store import ScyllaStore


SCYLLA_CONTACT_POINTS = [
    contact_point.strip()
    for contact_point in os.getenv("SCYLLA_CONTACT_POINTS", "127.0.0.1").split(",")
    if contact_point.strip()
]
SCYLLA_PORT = int(os.getenv("SCYLLA_PORT", "9042"))
SCYLLA_KEYSPACE = os.getenv("SCYLLA_KEYSPACE", "device_monitor").strip() or "device_monitor"
SCYLLA_USERNAME = os.getenv("SCYLLA_USERNAME", "").strip() or None
SCYLLA_PASSWORD = os.getenv("SCYLLA_PASSWORD", "").strip() or None
SCYLLA_CONNECT_TIMEOUT_SECONDS = int(os.getenv("SCYLLA_CONNECT_TIMEOUT_SECONDS", "90"))
HEARTBEAT_TTL_SECONDS = int(os.getenv("HEARTBEAT_TTL_SECONDS", str(14 * 24 * 60 * 60)))
OPERATION_LOG_TTL_SECONDS = int(os.getenv("OPERATION_LOG_TTL_SECONDS", "0"))
DEVICE_ACTIVITY_TTL_SECONDS = int(os.getenv("DEVICE_ACTIVITY_TTL_SECONDS", str(30 * 24 * 60 * 60)))

if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]*", SCYLLA_KEYSPACE):
    raise RuntimeError("SCYLLA_KEYSPACE must contain only letters, numbers, and underscores.")

_cluster: Cluster | None = None
_store: ScyllaStore | None = None


def _build_cluster() -> Cluster:
    auth_provider = None
    if SCYLLA_USERNAME and SCYLLA_PASSWORD:
        auth_provider = PlainTextAuthProvider(
            username=SCYLLA_USERNAME,
            password=SCYLLA_PASSWORD,
        )

    return Cluster(
        contact_points=SCYLLA_CONTACT_POINTS,
        port=SCYLLA_PORT,
        auth_provider=auth_provider,
    )


def init_db() -> ScyllaStore:
    global _cluster, _store

    if _store is not None:
        return _store

    from app.store import ScyllaStore

    deadline = time.monotonic() + max(5, SCYLLA_CONNECT_TIMEOUT_SECONDS)
    last_error: Exception | None = None

    while time.monotonic() < deadline:
        cluster: Cluster | None = None
        try:
            cluster = _build_cluster()
            session = cluster.connect()
            session.row_factory = dict_factory
            session.execute(
                f"""
                CREATE KEYSPACE IF NOT EXISTS {SCYLLA_KEYSPACE}
                WITH replication = {{'class': 'SimpleStrategy', 'replication_factor': 1}}
                """
            )
            session.set_keyspace(SCYLLA_KEYSPACE)
            store = ScyllaStore(
                session=session,
                heartbeat_ttl_seconds=max(0, HEARTBEAT_TTL_SECONDS),
                operation_log_ttl_seconds=max(0, OPERATION_LOG_TTL_SECONDS),
                device_activity_ttl_seconds=max(0, DEVICE_ACTIVITY_TTL_SECONDS),
            )
            store.init_schema()

            _cluster = cluster
            _store = store
            return store
        except Exception as error:  # noqa: BLE001
            last_error = error
            if cluster is not None:
                cluster.shutdown()
            time.sleep(2)

    raise RuntimeError(
        "Unable to connect to ScyllaDB after "
        f"{SCYLLA_CONNECT_TIMEOUT_SECONDS} seconds. "
        f"Last error: {last_error}"
    )


def get_store() -> ScyllaStore:
    return init_db()


def close_db() -> None:
    global _cluster, _store

    if _cluster is not None:
        _cluster.shutdown()
    _cluster = None
    _store = None
