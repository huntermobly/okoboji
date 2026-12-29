# Okoboji Paper Studio — Hostinger Ubuntu VPS & MySQL Deployment Guide

This guide provides complete, owner-controlled commands to provision MySQL 8, synchronize all 452 product images locally as transparent PNGs, import all 224 Okoboji machines from `data/wordpress_data.csv`, and run **Okoboji Paper Studio** behind Nginx + HTTPS on a Hostinger Ubuntu 22.04 or 24.04 VPS.

---

## 1. Prerequisites on Hostinger

1. Create an Ubuntu 22.04 LTS or Ubuntu 24.04 LTS VPS in Hostinger hPanel (recommended minimum: KVM 2 — 2 vCPU, 8 GB RAM, 100 GB NVMe).
2. In Hostinger DNS Zone Editor, point an `A` record for your domain (e.g., `shop.okoboji.in` and `www.shop.okoboji.in`) to your VPS IPv4 address.
3. SSH into your VPS:
   ```bash
   ssh root@YOUR_VPS_IP
   ```

---

## 2. One-Command Automated Setup (or Manual Step-by-Step Below)

If you upload or clone this project into `/var/www/okoboji`, you can run the included setup script:

```bash
chmod +x /var/www/okoboji/deploy/hostinger-vps-setup.sh
DOMAIN="shop.okoboji.in" DB_PASS="YourStrongDbPassword123!" /var/www/okoboji/deploy/hostinger-vps-setup.sh
```

Or follow the exact manual commands below.

---

## 3. Manual Step-by-Step Commands

### Step A — Install Node.js 22, pnpm, PM2, MySQL 8, Nginx & Certbot

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git build-essential python3 python3-pil mysql-server nginx certbot python3-certbot-nginx ufw openssl

# Node.js 22 LTS
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# pnpm (pinned version) + PM2 process manager
sudo npm install -g pnpm@10.18.0 pm2

# Firewall: allow SSH + HTTP/HTTPS only
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable
```

### Step B — Set Up the MySQL 8 Database & User

```bash
sudo systemctl enable --now mysql

sudo mysql <<'SQL'
CREATE DATABASE IF NOT EXISTS okoboji_studio
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'okoboji_app'@'localhost'
  IDENTIFIED BY 'CHANGE_THIS_STRONG_PASSWORD';

GRANT ALL PRIVILEGES ON okoboji_studio.* TO 'okoboji_app'@'localhost';
FLUSH PRIVILEGES;
SQL
```

### Step C — Upload Code & Configure `.env`

From your local computer (or via Git):

```bash
# On VPS:
sudo mkdir -p /var/www/okoboji && sudo chown -R $USER:$USER /var/www/okoboji

# Option 1: From local machine, sync project via rsync:
rsync -avz --exclude node_modules --exclude dist --exclude .env ./okoboji/ user@YOUR_VPS_IP:/var/www/okoboji/

# Option 2: On VPS, clone your private Git repository:
git clone https://github.com/YOUR_ORG/okoboji.git /var/www/okoboji
```

Create `/var/www/okoboji/.env`:

```bash
cd /var/www/okoboji
cp .env.example .env
nano .env
```

Set at minimum:

```env
NODE_ENV=production
PORT=3000
DATABASE_URL="mysql://okoboji_app:CHANGE_THIS_STRONG_PASSWORD@127.0.0.1:3306/okoboji_studio"
JWT_SECRET="PASTE_OUTPUT_OF_openssl_rand_-hex_32"
VITE_APP_TITLE="Okoboji Paper Studio"
VITE_APP_LOGO="https://okoboji.in/wp-content/uploads/2025/09/okoboji-R-2.png"
```

### Step D — Push Database Schema, Sync All Images as PNG & Import `wordpress_data.csv`

```bash
cd /var/www/okoboji

# 1. Install dependencies from pnpm-lock.yaml
pnpm install --frozen-lockfile

# 2. Apply Drizzle MySQL migrations (creates products, users, saved_items, cart_items, orders, order_items, quote_draft_items, quote_requests, user_sync_state)
pnpm db:push

# 3. Download all 452 product images from wordpress_data.csv and convert any non-PNG files to local PNGs
#    Outputs to client/public/images/products/*.png and writes data/png-image-manifest.json
pnpm sync:png

# 4. Idempotently import all 224 Okoboji machines into MySQL using local PNG paths when present
pnpm import:csv

# 5. Build optimized client bundle + Node production server
pnpm build
```

Verify database row count:

```bash
mysql -u okoboji_app -p okoboji_studio -e "SELECT COUNT(*) AS total_products, primaryProcess FROM products GROUP BY primaryProcess;"
```

### Step E — Start the Application With PM2

```bash
cd /var/www/okoboji
NODE_ENV=production PORT=3000 pm2 start dist/index.js --name okoboji-paper-studio --max-memory-restart 1G
pm2 save
pm2 startup systemd
# Copy and run the sudo command printed by `pm2 startup systemd`

# Verify health & versioned REST API
curl -fsS http://127.0.0.1:3000/api/health
curl -fsS http://127.0.0.1:3000/api/v1/products?limit=2
```

### Step F — Configure Nginx Reverse Proxy & Free Let's Encrypt HTTPS

```bash
sudo cp /var/www/okoboji/deploy/nginx-okoboji.conf /etc/nginx/sites-available/okoboji
sudo sed -i 's/yourdomain.com/shop.okoboji.in/g' /etc/nginx/sites-available/okoboji

sudo ln -sf /etc/nginx/sites-available/okoboji /etc/nginx/sites-enabled/okoboji
sudo rm -f /etc/nginx/sites-enabled/default

sudo nginx -t
sudo systemctl reload nginx

# Issue and auto-renew SSL certificate
sudo certbot --nginx -d shop.okoboji.in -d www.shop.okoboji.in
sudo certbot renew --dry-run
```

---

## 4. Updating the Catalog Later (Idempotent CSV Re-Import)

Whenever you export an updated `wordpress_data.csv` from WooCommerce:

```bash
cp /path/to/new/wordpress_data.csv /var/www/okoboji/data/wordpress_data.csv
cd /var/www/okoboji
pnpm sync:png
pnpm import:csv
pnpm build
pm2 reload okoboji-paper-studio
```

The importer upserts by `wpId`, preserving existing orders, quotes, saved items, and cart references. Running `pnpm build` copies newly synced PNGs into `dist/public/images/products/` for both Express and Nginx.

---

## 4b. Optional Docker Compose Deployment

If you prefer containers instead of bare-metal MySQL + PM2:

```bash
cd /var/www/okoboji/deploy
export MYSQL_ROOT_PASSWORD="StrongRootPassword!"
export MYSQL_PASSWORD="StrongAppPassword!"
export JWT_SECRET="$(openssl rand -hex 32)"

docker compose up -d --build
docker compose exec web pnpm db:push
docker compose exec web pnpm import:csv
```

---

## 5. Backups & Rollback Notes

### Automated Daily MySQL Backup (Cron)

```bash
sudo mkdir -p /var/backups/okoboji && sudo chown "$USER:$USER" /var/backups/okoboji
(crontab -l 2>/dev/null; echo "0 3 * * * mysqldump -u okoboji_app -p'CHANGE_THIS_STRONG_PASSWORD' --single-transaction okoboji_studio | gzip > /var/backups/okoboji/okoboji_\$(date +\%F).sql.gz && find /var/backups/okoboji -mtime +14 -delete") | crontab -
```

### Safe Rollback Procedure

1. **Application code rollback**:
   ```bash
   cd /var/www/okoboji
   git log --oneline -n 10
   git checkout <PREVIOUS_KNOWN_GOOD_COMMIT_SHA>
   pnpm install --frozen-lockfile && pnpm build
   pm2 reload okoboji-paper-studio
   ```
2. **Database restore (if needed)**:
   ```bash
   gunzip -c /var/backups/okoboji/okoboji_YYYY-MM-DD.sql.gz | mysql -u okoboji_app -p okoboji_studio
   ```
3. **API Contract & Design Tokens**:
   - OpenAPI 3.1 schema: `GET /api/v1/openapi.json`
   - Platform-neutral Paper Studio tokens: `GET /api/v1/design-tokens` (sourced from `shared/design-tokens.json`)
