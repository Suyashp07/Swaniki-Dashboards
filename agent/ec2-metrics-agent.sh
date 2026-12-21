#!/usr/bin/env bash
# Lightweight OS-level RAM & Disk telemetry reporter for AWS EC2 (e.g. 15.206.246.11)
# Usage: SWANIKI_API_URL=https://your-backend/api/agent/ingest SWANIKI_AGENT_KEY=secret ./ec2-metrics-agent.sh

set -euo pipefail

API_URL="${SWANIKI_API_URL:-"https://swaniki-dashboards-1020875564461.europe-west1.run.app/api/agent/ingest"}"
AGENT_KEY="${SWANIKI_AGENT_KEY:-"SWt24d53-l9i5-7z63-m70k-9q4b9v24f8e2"
HOST_ID="${SWANIKI_HOST_ID:-15.206.246.11}"

# Read RAM in MB using free -m (Linux)
RAM_TOTAL_MB=$(free -m | awk '/^Mem:/ {print $2}')
RAM_USED_MB=$(free -m | awk '/^Mem:/ {print $3}')

# Read Root Disk in GB using df -BG (Linux)
DISK_TOTAL_GB=$(df -BG / | awk 'NR==2 {gsub("G","",$2); print $2}')
DISK_USED_GB=$(df -BG / | awk 'NR==2 {gsub("G","",$3); print $3}')

# Read 1-min CPU load
CPU_LOAD=$(awk '{print $1}' /proc/loadavg)

PAYLOAD=$(cat <<EOF
{
  "hostId": "${HOST_ID}",
  "ramUsedMb": ${RAM_USED_MB},
  "ramTotalMb": ${RAM_TOTAL_MB},
  "diskUsedGb": ${DISK_USED_GB},
  "diskTotalGb": ${DISK_TOTAL_GB},
  "cpuPercent": ${CPU_LOAD}
}
EOF
)

curl -sS -X POST "${API_URL}" \
  -H "Content-Type: application/json" \
  -H "X-Swaniki-Agent-Key: ${AGENT_KEY}" \
  -d "${PAYLOAD}"
echo ""
