#!/usr/bin/env bash
# Lightweight OS-level RAM, Disk, CPU & server/app log reporter for AWS EC2 (e.g. 15.206.246.11)
# Usage: SWANIKI_API_URL=https://your-backend/api/agent/ingest SWANIKI_AGENT_KEY=secret ./ec2-metrics-agent.sh

set -euo pipefail

API_URL="${SWANIKI_API_URL:-https://swaniki-dashboards-1020875564461.europe-west1.run.app/api/agent/ingest}"
AGENT_KEY="${SWANIKI_AGENT_KEY:-dev-agent-key}"
HOST_ID="${SWANIKI_HOST_ID:-15.206.246.11}"

# Read RAM in MB using free -m (Linux)
RAM_TOTAL_MB=$(free -m | awk '/^Mem:/ {print $2}')
RAM_USED_MB=$(free -m | awk '/^Mem:/ {print $3}')

# Read Root Disk in GB using df -BG (Linux)
DISK_TOTAL_GB=$(df -BG / | awk 'NR==2 {gsub("G","",$2); print $2}')
DISK_USED_GB=$(df -BG / | awk 'NR==2 {gsub("G","",$3); print $3}')

# Read 1-min CPU load
CPU_LOAD=$(awk '{print $1}' /proc/loadavg)

# Collect real recent server/app logs (pm2, docker, nginx, journalctl) as JSON array
LOGS_JSON=$(python3 - <<'PY' 2>/dev/null || echo "[]"
import json, subprocess, glob, os
from datetime import datetime, timezone

entries = []
now_iso = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

def add_lines(source, text, max_lines=12):
    for line in text.strip().splitlines()[-max_lines:]:
        line = line.strip()
        if not line:
            continue
        low = line.lower()
        level = "ERROR" if any(k in low for k in ("error", "exception", "fatal", "err ")) else (
            "WARN" if "warn" in low else "INFO"
        )
        entries.append({
            "source": source,
            "level": level,
            "message": line[:900],
            "timestamp": now_iso,
        })

# 1. PM2 logs if present
for path in sorted(glob.glob(os.path.expanduser("~/.pm2/logs/*.log")))[:4]:
    try:
        out = subprocess.check_output(["tail", "-n", "10", path], text=True, stderr=subprocess.DEVNULL)
        src = "EC2_ERR" if path.endswith("error.log") else "EC2_APP"
        add_lines(src, out, 10)
    except Exception:
        pass

# 2. Docker logs for running containers if docker exists
try:
    cids = subprocess.check_output(["docker", "ps", "-q"], text=True, stderr=subprocess.DEVNULL).split()
    for cid in cids[:3]:
        cname = subprocess.check_output(["docker", "inspect", "--format", "{{.Name}}", cid], text=True).strip().lstrip("/")
        out = subprocess.check_output(["docker", "logs", "--tail", "10", cid], text=True, stderr=subprocess.STDOUT)
        add_lines("EC2_DOCKER", f"[{cname}] " + out.replace("\n", f"\n[{cname}] "), 10)
except Exception:
    pass

# 3. Nginx error log if readable
for nginx_log in ("/var/log/nginx/error.log",):
    if os.access(nginx_log, os.R_OK):
        try:
            out = subprocess.check_output(["tail", "-n", "10", nginx_log], text=True, stderr=subprocess.DEVNULL)
            add_lines("EC2_NGINX", out, 10)
        except Exception:
            pass

# 4. Systemd journal if no app logs were captured yet
if not entries:
    try:
        out = subprocess.check_output(["journalctl", "-n", "10", "--no-pager", "-o", "short-iso"], text=True, stderr=subprocess.DEVNULL)
        add_lines("EC2_SYSTEM", out, 10)
    except Exception:
        pass

print(json.dumps(entries[:30]))
PY
)

PAYLOAD=$(cat <<EOF
{
  "hostId": "${HOST_ID}",
  "ramUsedMb": ${RAM_USED_MB},
  "ramTotalMb": ${RAM_TOTAL_MB},
  "diskUsedGb": ${DISK_USED_GB},
  "diskTotalGb": ${DISK_TOTAL_GB},
  "cpuPercent": ${CPU_LOAD},
  "logs": ${LOGS_JSON}
}
EOF
)

curl -sS -X POST "${API_URL}" \
  -H "Content-Type: application/json" \
  -H "X-Swaniki-Agent-Key: ${AGENT_KEY}" \
  -d "${PAYLOAD}"
echo ""
