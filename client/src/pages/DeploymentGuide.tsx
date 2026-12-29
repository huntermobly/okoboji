import React, { useState } from "react";
import { Check, Copy, Database, Image, Server, Shield, Terminal } from "lucide-react";

interface CommandBlock {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  code: string;
}

const COMMAND_BLOCKS: CommandBlock[] = [
  {
    id: "server-deps",
    title: "1. Prepare Hostinger Ubuntu 22.04 / 24.04 VPS",
    subtitle: "Install Node.js 22 LTS, pnpm, MySQL 8, Python Pillow (for PNG sync), Nginx, Certbot, and PM2.",
    icon: Server,
    code: `sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git build-essential python3 python3-pil mysql-server nginx certbot python3-certbot-nginx ufw openssl

# Install Node.js 22 LTS & pnpm + PM2
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pnpm pm2

# Enable firewall (SSH + HTTP + HTTPS)
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable`,
  },
  {
    id: "mysql-db",
    title: "2. Create MySQL Database & Dedicated User",
    subtitle: "Provision the okoboji_studio MySQL 8 database with UTF-8mb4 encoding.",
    icon: Database,
    code: `sudo systemctl enable --now mysql

sudo mysql <<'SQL'
CREATE DATABASE IF NOT EXISTS okoboji_studio
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'okoboji_app'@'localhost'
  IDENTIFIED BY 'CHANGE_THIS_STRONG_PASSWORD';

GRANT ALL PRIVILEGES ON okoboji_studio.* TO 'okoboji_app'@'localhost';
FLUSH PRIVILEGES;
SQL`,
  },
  {
    id: "app-setup",
    title: "3. Configure Environment, Schema, PNG Sync & CSV Import",
    subtitle: "Install dependencies, sync all 452 WordPress product images locally as transparent PNGs, and import all 224 machines into MySQL.",
    icon: Image,
    code: `sudo mkdir -p /var/www/okoboji && sudo chown -R $USER:$USER /var/www/okoboji
cd /var/www/okoboji
# Upload or git clone your Okoboji repository into /var/www/okoboji

cp .env.example .env
# Edit .env and set DATABASE_URL="mysql://okoboji_app:CHANGE_THIS_STRONG_PASSWORD@127.0.0.1:3306/okoboji_studio"
# and JWT_SECRET="$(openssl rand -hex 32)"

pnpm install --frozen-lockfile
pnpm db:push

# Download & verify all 452 product images as transparent PNGs in client/public/images/products/
pnpm sync:png

# Import all 224 machines from data/wordpress_data.csv using the local PNG paths
pnpm import:csv

# Build production client & server bundle
pnpm build`,
  },
  {
    id: "pm2-run",
    title: "4. Run Under PM2 With Auto-Restart on Reboot",
    subtitle: "Keep the Express + tRPC + REST API server running persistently on port 3000.",
    icon: Terminal,
    code: `cd /var/www/okoboji
NODE_ENV=production PORT=3000 pm2 start dist/index.js --name okoboji-paper-studio
pm2 save
pm2 startup systemd
# Run the sudo env PATH=... command printed by pm2 startup systemd

# Verify local health check
curl -fsS http://127.0.0.1:3000/api/health`,
  },
  {
    id: "nginx-ssl",
    title: "5. Reverse Proxy With Nginx & Free Let's Encrypt SSL",
    subtitle: "Serve static transparent PNGs with long-term caching and enable HTTPS for your domain.",
    icon: Shield,
    code: `sudo cp /var/www/okoboji/deploy/nginx-okoboji.conf /etc/nginx/sites-available/okoboji
# Replace yourdomain.com inside /etc/nginx/sites-available/okoboji
sudo sed -i 's/yourdomain.com/shop.okoboji.in/g' /etc/nginx/sites-available/okoboji

sudo ln -sf /etc/nginx/sites-available/okoboji /etc/nginx/sites-enabled/okoboji
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

# Provision free HTTPS certificate (point your Hostinger DNS A record to VPS IP first)
sudo certbot --nginx -d shop.okoboji.in -d www.shop.okoboji.in`,
  },
];

export default function DeploymentGuide() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="studio-shell py-8 lg:py-12 space-y-10">
      <div className="max-w-3xl">
        <div className="flex items-center gap-2.5 mb-2">
          <span className="studio-rule" />
          <span className="text-xs uppercase tracking-[0.14em] text-[#62584E] font-semibold">
            Self-Hosted Production Runbook
          </span>
        </div>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#211E1B]">
          Hostinger Ubuntu VPS & MySQL setup
        </h1>
        <p className="text-base text-[#62584E] mt-3 leading-relaxed">
          Complete, owner-controlled commands to provision MySQL 8, convert and store all 224
          Okoboji product cutouts locally as transparent PNGs, and deploy Okoboji Paper Studio on a
          Hostinger Ubuntu VPS with PM2, Nginx, and HTTPS.
        </p>
      </div>

      <div className="space-y-6">
        {COMMAND_BLOCKS.map(block => {
          const Icon = block.icon;
          const isCopied = copiedId === block.id;
          return (
            <section
              key={block.id}
              className="bg-[#FFFCF6] border border-[#D8CABB] overflow-hidden"
            >
              <div className="p-5 sm:p-6 border-b border-[#D8CABB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Icon className="w-5 h-5 text-[#A34F2A] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="font-editorial text-2xl text-[#211E1B]">{block.title}</h2>
                    <p className="text-sm text-[#62584E] mt-0.5">{block.subtitle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(block.id, block.code)}
                  className="studio-btn-outline text-xs shrink-0"
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#2F5E3F]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy commands</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-5 bg-[#211E1B] text-[#F7F2E8] text-xs sm:text-[0.8rem] leading-relaxed overflow-x-auto font-mono">
                <code>{block.code}</code>
              </pre>
            </section>
          );
        })}
      </div>

      <div className="bg-[#EFE7D8]/70 border border-[#D8CABB] p-6 text-sm text-[#211E1B] space-y-2">
        <p className="font-semibold">Included repository deployment files</p>
        <p className="text-[#62584E] leading-relaxed">
          All scripts and templates are also included directly in the repository:
          <code className="mx-1 px-1.5 py-0.5 bg-[#FFFCF6] border border-[#D8CABB]">.env.example</code>,
          <code className="mx-1 px-1.5 py-0.5 bg-[#FFFCF6] border border-[#D8CABB]">deploy/hostinger-vps-setup.sh</code>,
          <code className="mx-1 px-1.5 py-0.5 bg-[#FFFCF6] border border-[#D8CABB]">deploy/nginx-okoboji.conf</code>,
          <code className="mx-1 px-1.5 py-0.5 bg-[#FFFCF6] border border-[#D8CABB]">deploy/docker-compose.yml</code>, and
          <code className="mx-1 px-1.5 py-0.5 bg-[#FFFCF6] border border-[#D8CABB]">HOSTINGER_VPS_DEPLOYMENT.md</code>.
        </p>
      </div>
    </div>
  );
}
