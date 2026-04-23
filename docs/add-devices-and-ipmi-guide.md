# Add Devices And IPMI Guide

Use this guide when you want a device to:

- appear in the monitoring dashboard
- send heartbeats to the backend
- support IPMI power actions from the admin page

## 1. Set Global IPMI Defaults

If most servers use the same BMC login, put the shared values in `.env` before starting the stack:

```env
IPMI_USER=albert
IPMI_PASS=Test1234
IPMI_PORT=623
```

Notes:

- `623` is the standard IPMI LAN port.
- A device can still override the port, username, or password later.
- Device CSV import does not include `ipmi_pass` on purpose. Keep the shared password in `.env`, or enter a device-specific password in the dashboard.

## 2. Add Devices For Monitoring

You have two normal ways to add devices.

### Option A: Add One Device In The Dashboard

1. Open the admin dashboard.
2. Go to `Devices`.
3. Add a device name.
4. Save the device.
5. Open the device and use `Edit info` to fill metadata such as:
   - `Server room`
   - `Rack`
   - `Remarks`
   - `Tags`

### Option B: Import Many Devices By CSV

1. Prepare a CSV file from [`frontend/public/device-import-template.csv`](../frontend/public/device-import-template.csv).
2. Keep the header names exactly the same.
3. Import the file from the device management page.

Supported inventory/IPMI columns:

```text
device_name,device_type,model,cpu_info,memory_info,disk_info,storage_info,ip_address,mac_address,operating_system,server_room,rack_number,rack_position,ipmi_host,ipmi_port,ipmi_user,status,remarks,tags
```

Important:

- `device_name` is required.
- `ipmi_port` must be a whole number from `1` to `65535`.
- `ipmi_pass` is not part of CSV import/export.
- If you enable agent token generation during import, the backend returns a `device_id` and `agent_token` for each created device.

## 3. Make The Device Report To Monitoring

Adding a device record only creates inventory. The machine starts showing live monitoring data after the agent is installed and sending heartbeats.

For Ubuntu devices, you can use either:

- the quick install command from the dashboard for a single device
- Ubuntu self-enrollment from `Settings`
- the rollout tools in [`device-agent/README.md`](../device-agent/README.md)

The agent must point to your real backend URL, for example:

```text
http://YOUR_SERVER_IP:8000
```

Do not use `localhost` on remote machines.

## 4. Configure IPMI On A Device

After the device exists:

1. Open the device details in the dashboard.
2. Click `Edit info`.
3. Fill these fields as needed:
   - `IPMI Host`: BMC/IPMI address, for example `10.0.10.11`
   - `IPMI Port`: usually `623`
   - `IPMI Username`: leave blank to use the global `.env` value
   - `IPMI Password`: leave blank to keep the current saved password or use the global `.env` value
4. Save the device.

Behavior:

- If `IPMI Host` is empty, IPMI power buttons stay disabled.
- If `IPMI Port` is empty, the backend uses global `IPMI_PORT`, then falls back to `623`.
- If `IPMI Username` or `IPMI Password` is empty, the backend uses `IPMI_USER` and `IPMI_PASS`.

## 5. Test IPMI

From the device detail page, use:

- `IPMI Status`
- `IPMI On`
- `IPMI Off`
- `IPMI Cycle`
- `IPMI Reset`

If the action fails:

- verify `ipmi_host` is reachable from the backend container/host
- confirm the BMC port is correct
- confirm the username/password is correct
- if the device-specific password is old, clear it and rely on the shared `.env` password or save the new password

## 6. Recommended Workflow

For many similar servers:

1. Set shared `IPMI_USER`, `IPMI_PASS`, and `IPMI_PORT` in `.env`.
2. Import devices by CSV with `ipmi_host`, `ipmi_port`, and `ipmi_user`.
3. Install the monitoring agent on each machine.
4. Open one device and test `IPMI Status`.

For one-off devices with unique credentials:

1. Add or import the device.
2. Open `Edit info`.
3. Save the device-specific `IPMI Host`, `IPMI Port`, `IPMI Username`, and `IPMI Password`.
4. Test the IPMI actions from the device page.
