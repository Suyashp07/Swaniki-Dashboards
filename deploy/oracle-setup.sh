#!/usr/bin/env bash
# One-command setup for Swaniki Dashboard Backend on an Oracle Cloud Ubuntu VM
set -euo pipefail

echo "1. Updating system & installing Java 17 + Git..."
sudo apt-get update -y
sudo apt-get install -y openjdk-17-jre-headless git ufw

echo "2. Opening port 8080 in firewall..."
sudo ufw allow 8080/tcp || true

echo "3. Cloning or updating Swaniki-Dashboards..."
APP_DIR="/opt/swaniki-dashboard"
if [ ! -d "$APP_DIR" ]; then
  sudo mkdir -p "$APP_DIR"
  sudo chown "$USER:$USER" "$APP_DIR"
  git clone https://github.com/Suyashp07/Swaniki-Dashboards.git "$APP_DIR"
else
  cd "$APP_DIR" && git pull
fi

echo "4. Building Spring Boot jar..."
cd "$APP_DIR/backend"
chmod +x mvnw
./mvnw clean package -DskipTests

echo "5. Creating systemd service (runs 24/7 & auto-restarts on reboot)..."
sudo tee /etc/systemd/system/swaniki-backend.service >/dev/null <<EOF
[Unit]
Description=Swaniki Dashboard Spring Boot Backend
After=network.target

[Service]
User=$USER
WorkingDirectory=$APP_DIR/backend
EnvironmentFile=$APP_DIR/backend/.env
ExecStart=/usr/bin/java -Xmx384m -jar $APP_DIR/backend/target/dashboard-0.0.1-SNAPSHOT.jar
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

echo "Done! Next:"
echo "  1. Create $APP_DIR/backend/.env with your RENDER_API_KEY, VERCEL_TOKEN, and SWANIKI_AGENT_KEY"
echo "  2. Run: sudo systemctl daemon-reload && sudo systemctl enable --now swaniki-backend"
