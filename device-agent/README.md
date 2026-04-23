# Device Agent

This folder is the Ubuntu/LAN rollout package for the monitoring agent.

## What the agent sends

Each Ubuntu device sends data to your backend server, not to other LAN devices.

- heartbeat metrics to `/agent/heartbeat`
- command polling to `/agent/commands/next`
- CPU, memory, disk, uptime, network, and process snapshots
- recent Ubuntu auth activity like SSH logins, sudo usage, and session changes
- full Ubuntu activity when `auditd` is available: executed commands and file changes in `/home`, `/etc`, and `/opt`

## Your server address

For this project on your LAN, use your real server IP. Example:

```text
http://100.100.0.140:8000
```

Do not use `http://localhost:8000` for remote Ubuntu devices.

## Files

- `device_agent.py`: the agent
- `requirements.txt`: Python dependencies
- `device-monitor-agent.service`: systemd service
- `install-agent.sh`: local installer for a user package or copied folder
- `device-agent.env.example`: per-device env template
- `hosts-template.txt`: plain host list for parallel Ubuntu enrollment
- `rollout-template.csv`: small example
- `rollout.csv`: ready-to-fill LAN rollout sheet
- `deploy_ubuntu_agents.py`: one-command SSH deploy
- `bulk_enroll_ubuntu.py`: fast parallel SSH enrollment with one shared token
- `generate_ubuntu_packages.py`: build per-device Ubuntu install folders
- `generate_env_files.py`: generate per-device env files without SSH
- `install-systemd.sh`: manual single-device install helper

## Rollout CSV

Fill these columns:

```text
host,ssh_user,device_name,device_id,agent_token,device_type,server_room,rack_number,rack_position
```

Get `device_id` and `agent_token` from the dashboard after importing devices with token generation enabled.

## One-command deploy for Ubuntu

Dry run first:

```bash
python3 deploy_ubuntu_agents.py rollout.csv --backend-url http://100.100.0.140:8000 --dry-run
```

Real deploy:

```bash
python3 deploy_ubuntu_agents.py rollout.csv --backend-url http://100.100.0.140:8000
```

For many devices, best results are:

- SSH key login from the server to each Ubuntu device
- the SSH user can run `sudo`
- ideally passwordless `sudo` for the install commands

If `sudo` still asks for a password, the script now allocates a TTY so the remote prompt can work, but for 10-80 devices SSH keys plus passwordless sudo is much smoother.

This command will:

- copy the latest agent files to each Ubuntu device
- write `/etc/device-monitor-agent/device-agent.env`
- create `/opt/device-monitor-agent/.venv`
- install `psutil`
- enable and restart `device-monitor-agent.service`

## Fast 80-device Ubuntu rollout

If you do not want per-device CSV/token files anymore, use the Ubuntu self-enrollment token from the dashboard and push the same installer to many hosts in parallel.

1. Open the dashboard.
2. Go to `Settings`.
3. Find `Ubuntu enrollment`.
4. Enable it.
5. Generate a new token.
6. Copy the token.
7. Create a plain host list from `hosts-template.txt`.

Example `hosts.txt`:

```text
100.100.0.108
100.100.0.109
100.100.0.110
```

Then run:

```bash
python3 bulk_enroll_ubuntu.py hosts.txt --server-url http://100.100.0.140:8000 --enroll-token YOUR_TOKEN --ssh-user s07-14 --workers 20
```

Optional shared rack metadata:

```bash
python3 bulk_enroll_ubuntu.py hosts.txt --server-url http://100.100.0.140:8000 --enroll-token YOUR_TOKEN --ssh-user s07-14 --workers 20 --server-room A1 --rack-number R1
```

This mode is the fastest path for 80 Ubuntu devices, but it expects:

- SSH key login from your server to the target devices
- passwordless `sudo` on the target devices

It uses SSH batch mode on purpose so it fails fast instead of hanging on password prompts across 80 hosts.

## Per-device packages for end users

If you want users to install the agent themselves instead of using SSH rollout:

```bash
python3 generate_ubuntu_packages.py rollout.csv --backend-url http://100.100.0.140:8000
```

This creates `ubuntu-agent-packages/<device-name>/` folders.
Each folder includes:

- `device-agent.env`
- `install-agent.sh`
- the agent code

The end user only needs to open their folder and run:

```bash
chmod +x install-agent.sh
./install-agent.sh
```

That is the production-friendly Ubuntu flow if you do not want to manage SSH or sudo centrally.

## Single Ubuntu machine

1. Copy this folder to the Ubuntu device.
2. Copy `device-agent.env.example` to `/etc/device-monitor-agent/device-agent.env`.
3. Fill in `DEVICE_ID` and `DEVICE_TOKEN`.
4. Run:

```bash
chmod +x install-systemd.sh
./install-systemd.sh
sudo systemctl restart device-monitor-agent.service
sudo systemctl status device-monitor-agent.service
```

## Network checks

From an Ubuntu device, make sure this works:

```bash
curl http://100.100.0.140:8000/
```

It should return the backend running message.
