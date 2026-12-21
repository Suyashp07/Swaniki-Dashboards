# Hosting Swaniki Backend on Oracle Cloud (Free & Always On)

## Step 1: Create Your Free Oracle Cloud Server
1. Sign in to **cloud.oracle.com** (Always Free account).
2. Go to **Compute → Instances → Create Instance**.
3. Pick **Ubuntu 22.04** (or 24.04) and an **Always Free Eligible** shape (ARM Ampere or AMD Micro).
4. Save the **Private Key** (`.key` / `.pem`) when Oracle asks you to download it.
5. Under **Networking → Virtual Cloud Network → Subnet → Security List**, add an **Ingress Rule** for **Port `8080`** (Source CIDR `0.0.0.0/0`, Protocol `TCP`).

## Step 2: Run the Setup Script on Oracle
Connect to your Oracle server (using Oracle Cloud Shell or SSH) and run:
```bash
curl -sSL https://raw.githubusercontent.com/Suyashp07/Swaniki-Dashboards/main/deploy/oracle-setup.sh | bash
```

## Step 3: Add Your Keys & Start
```bash
nano /opt/swaniki-dashboard/backend/.env
```
Paste:
```env
RENDER_API_KEY=your_render_key
VERCEL_TOKEN=your_vercel_token
SWANIKI_AGENT_KEY=choose_a_secret_password
```
Start it 24/7:
```bash
sudo systemctl daemon-reload && sudo systemctl enable --now swaniki-backend
```

## Step 4: Connect Your Frontend (Vercel) & Lightsail (`15.206.246.11`)
- In `frontend/vercel.json`, point `/api/:path*` to `http://<YOUR_ORACLE_IP>:8080/api/:path*` and deploy `frontend/` to Vercel.
- On your Lightsail server (`15.206.246.11`), set up `agent/ec2-metrics-agent.sh` to send RAM & Disk every 2 minutes to `http://<YOUR_ORACLE_IP>:8080/api/agent/ingest`.
