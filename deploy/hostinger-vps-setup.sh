#!/usr/bin/env bash
# Okoboji Paper Studio — Hostinger Ubuntu 22.04 / 24.04 VPS Setup Script
# Run as a sudo-enabled user on your fresh Hostinger Ubuntu VPS:
#   chmod +x deploy/hostinger-vps-setup.sh
#   DOMAIN="shop.okoboji.in" DB_PASS="YourStrongPass123!" ./deploy/hostinger-vps-setup.sh

set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/okoboji}"
DB_NAME="${DB_NAME:-okoboji_studio}"
DB_USER="${DB_USER:-okoboji_app}"
DB_PASS="${DB_PASS:-}"
DOMAIN="${DOMAIN:-}"

if [[ -z "$DB_PASS" ]]; then
  echo "ERROR: Please pass DB_PASS (e.g. DB_PASS='StrongPassword!' ./deploy/hostinger-vps-setup.sh)" >&2
  exit 1
fi

echo "==> [1/7] Installing system packages (MySQL 8, Nginx, Certbot, UFW, Node.js 22, pnpm, PM2)..."
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git build-essential python3 python3-pil mysql-server nginx certbot python3-certbot-nginx ufw openssl

if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | cut -d. -f1 | tr -d v)" -lt 20 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt install -y nodejs
fi

sudo npm install -g pnpm@10.18.0 pm2

echo "==> [2/7] Configuring UFW Firewall..."
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable

echo "==> [3/7] Creating MySQL database '${DB_NAME}' and user '${DB_USER}'..."
sudo systemctl enable --now mysql
sudo mysql <<SQL
CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost'
  IDENTIFIED BY '${DB_PASS}';

GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost';
FLUSH PRIVILEGES;
SQL

echo "==> [4/7] Writing .env in ${APP_DIR}..."
cd "$APP_DIR"
if [[ ! -f .env ]]; then
  JWT_SECRET_GEN="$(openssl rand -hex 32)"
  cat > .env <<ENV
NODE_ENV=production
PORT=3000
DATABASE_URL="mysql://${DB_USER}:${DB_PASS}@127.0.0.1:3306/${DB_NAME}"
JWT_SECRET="${JWT_SECRET_GEN}"
VITE_APP_TITLE="Okoboji Paper Studio"
VITE_APP_LOGO="https://okoboji.in/wp-content/uploads/2025/09/okoboji-R-2.png"
ENV
  chmod 600 .env
  echo "Created ${APP_DIR}/.env"
else
  echo "Keeping existing ${APP_DIR}/.env"
fi

echo "==> [5/7] Installing dependencies, migrating MySQL schema, syncing PNG images & importing CSV..."
pnpm install --frozen-lockfile
pnpm db:push
pnpm sync:png
pnpm import:csv
pnpm build

echo "==> [6/7] Starting production server with PM2..."
pm2 delete okoboji-paper-studio >/dev/null 2>&1 || true
NODE_ENV=production PORT=3000 pm2 start dist/index.js --name okoboji-paper-studio --max-memory-restart 1G
pm2 save
echo "NOTE: Run the command printed below once to enable PM2 auto-start on VPS reboot:"
pm2 startup systemd || true

echo "==> [7/7] Configuring Nginx reverse proxy..."
if [[ -n "$DOMAIN" ]]; then
  sudo cp "${APP_DIR}/deploy/nginx-okoboji.conf" /etc/nginx/sites-available/okoboji
  sudo sed -i "s/yourdomain.com/${DOMAIN}/g" /etc/nginx/sites-available/okoboji
  sudo ln -sf /etc/nginx/sites-available/okoboji /etc/nginx/sites-enabled/okoboji
  sudo rm -f /etc/nginx/sites-enabled/default
  sudo nginx -t && sudo systemctl reload nginx
  echo "Nginx configured for ${DOMAIN}. To enable HTTPS once DNS A record points here, run:"
  echo "  sudo certbot --nginx -d ${DOMAIN} -d www.${DOMAIN}"
else
  echo "Skipping Nginx domain config because DOMAIN was not provided."
fi

echo "==> Health check:"
sleep 2
curl -fsS http://127.0.0.1:3000/api/health
echo ""
echo "Okoboji Paper Studio setup complete!"
