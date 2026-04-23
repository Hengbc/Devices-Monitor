# DeviceMonitor Backend

The backend now uses ScyllaDB only.

## Stack

- FastAPI
- ScyllaDB
- `scylla-driver`
- JWT auth
- passlib bcrypt

## Local Run Without Docker

1. Create a virtual environment:

```powershell
python -m venv .venv
```

2. Activate it:

```powershell
.\.venv\Scripts\Activate.ps1
```

3. Install dependencies:

```powershell
pip install -r requirements.txt
```

4. Start ScyllaDB locally or with the root `docker compose`.

5. Start the API:

```powershell
uvicorn app.main:app --reload
```

## Environment Variables

```powershell
$env:SCYLLA_CONTACT_POINTS="127.0.0.1"
$env:SCYLLA_PORT="9042"
$env:SCYLLA_KEYSPACE="device_monitor"
$env:JWT_SECRET_KEY="change-this"
$env:ACCESS_TOKEN_EXPIRE_HOURS="8"
$env:HEARTBEAT_TTL_SECONDS="1209600"
$env:OPERATION_LOG_TTL_SECONDS="0"
```

## Default Users

- `admin / admin123`
- `operator / operator123`

The backend creates the keyspace and tables automatically on startup.
