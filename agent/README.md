# Swaniki EC2 Metrics Agent

Lightweight bash script for Linux/EC2 hosts (such as `15.206.246.11`) to report exact OS-level RAM (`free -m`), root disk (`df -BG /`), and CPU load to the Swaniki Dashboard Spring Boot backend.

## Cron Setup (Every 2 Minutes)
```bash
chmod +x ec2-metrics-agent.sh
crontab -e
```
Add:
```cron
*/2 * * * * SWANIKI_API_URL=https://your-swaniki-api/api/agent/ingest SWANIKI_AGENT_KEY=your-secret /opt/swaniki/ec2-metrics-agent.sh >/dev/null 2>&1dffgfg
```
