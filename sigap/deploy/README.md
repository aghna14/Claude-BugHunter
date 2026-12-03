# Deploy LINMAS Ciamis (Ubuntu + Proxmox + Pangolin)

Panduan operasional singkat. Semua perintah dijalankan di VM Ubuntu.

```
Internet --HTTPS--> Pangolin (edge/TLS) --tunnel--> Newt (VM)
                                                       |
                                                       v
                                       nginx 127.0.0.1:8080 (X-Real-IP)
                                                       |
                                                       v
                                     Next.js `next start` 127.0.0.1:3000
                                                       |
                                   MySQL . Nuclei . Python . Playwright
```

Aplikasi **tidak** diekspos langsung ke internet. Yang publik hanya domain
HTTPS Pangolin. Aplikasi bind ke `127.0.0.1:3000`; nginx lokal meneruskan dari
Newt dan menyetel `X-Real-IP` (dipakai `src/lib/request-ip.ts`). Cookie sesi
memakai `Secure`, jadi jalur publik wajib HTTPS.

## Berkas di folder ini

| Berkas | Fungsi |
| --- | --- |
| `linmas.service` | Unit systemd untuk menjalankan aplikasi. |
| `nginx/linmas.conf` | Reverse proxy lokal (set `X-Real-IP`, WebSocket, batas unggah 16 MB). |
| `deploy.sh` | Skrip update rilis: pull, `npm ci`, `prisma db push`, build, restart, health-check. |

Template lingkungan ada di `../.env.example` (salin ke `../.env`).

## Setup awal (sekali)

1. **Prasyarat OS**
   ```bash
   sudo apt update && sudo apt install -y curl git build-essential nginx mysql-server
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt install -y nodejs   # butuh Node >= 20.9
   ```

2. **Database**
   ```sql
   CREATE DATABASE sigap_ciamis CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'sigap'@'localhost' IDENTIFIED BY 'PASSWORD_DB';
   GRANT ALL PRIVILEGES ON sigap_ciamis.* TO 'sigap'@'localhost';
   FLUSH PRIVILEGES;
   ```

3. **User layanan + kode**
   ```bash
   sudo useradd -r -m -d /opt/linmas -s /usr/sbin/nologin linmas
   sudo mkdir -p /opt/linmas && sudo chown linmas:linmas /opt/linmas
   sudo -u linmas git clone <URL_REPO> /opt/linmas/repo
   cd /opt/linmas/repo/sigap
   sudo -u linmas npm ci
   sudo -u linmas cp .env.example .env      # lalu edit .env
   openssl rand -hex 32                     # isi SESSION_SECRET
   sudo -u linmas npx prisma db push
   sudo -u linmas npm run db:seed
   ```

4. **Komponen scanner** (agar modul DEEP tidak dilewati)
   ```bash
   # a. Nuclei (binary Linux + template) → tools/nuclei/ (tidak ikut git)
   sudo -u linmas mkdir -p /opt/linmas/repo/sigap/tools/nuclei
   #   taruh `nuclei` (chmod +x) dan folder `templates/` di dalamnya
   # b. Python bridge
   sudo -u linmas python3 -c "import urllib.request; print('ok')"
   # c. Playwright Chromium — pasang sebagai USER YANG SAMA dengan service
   cd /opt/linmas/repo/sigap
   sudo npx playwright install-deps chromium
   sudo -u linmas npx playwright install chromium
   ```
   Nyalakan modul yang diinginkan dari UI `/settings/scanner` (login SUPER_ADMIN).
   Isi **nuclei binary** dengan path absolut: `/opt/linmas/repo/sigap/tools/nuclei/nuclei`.

5. **systemd + nginx**
   ```bash
   sudo cp deploy/linmas.service /etc/systemd/system/linmas.service
   sudo systemctl daemon-reload
   sudo systemctl enable --now linmas
   sudo cp deploy/nginx/linmas.conf /etc/nginx/sites-available/linmas
   sudo ln -s /etc/nginx/sites-available/linmas /etc/nginx/sites-enabled/linmas
   sudo nginx -t && sudo systemctl reload nginx
   ```
   Pastikan file dapat dibaca service user:
   ```bash
   sudo chown -R linmas:linmas /opt/linmas/repo
   sudo chmod +x /opt/linmas/repo/sigap/deploy/deploy.sh
   ```

6. **Pangolin**
   - Daftarkan/atur **Site (Newt)** untuk VM ini: <https://docs.pangolin.net/manage/sites/install-newt>.
   - Buat **Public Resource** HTTP dengan target `127.0.0.1:8080` (ke nginx) dan
     domain publik, mis. `linmas.domain-anda.go.id`.
   - Samakan `NEXT_PUBLIC_APP_URL` di `.env` dengan domain itu, lalu build ulang.

## Update rilis berikutnya

```bash
cd /opt/linmas/repo/sigap/deploy
./deploy.sh
```

## Verifikasi

```bash
curl -I http://127.0.0.1:3000/login          # aplikasi
curl -sI http://127.0.0.1:8080/login | head  # nginx
curl -I https://linmas.domain-anda.go.id/login  # publik via Pangolin
journalctl -u linmas -n 100 --no-pager       # log
```

## Catatan penting

- `NEXT_PUBLIC_*` dibekukan saat `npm run build`; ganti domain ⇒ build ulang.
- Jangan menjalankan `npm ci`/`npm run build` sebagai root (merusak izin `node_modules`).
- `tools/nuclei/` dan `.env` **tidak** ikut git — siapkan manual di tiap server.
- Scheduler in-process berjalan di dalam aplikasi; cukup **satu** instance
  systemd. Untuk banyak instance, matikan `enableSchedule` dan pakai cron ke
  `/api/scanner/tick` dengan header `x-scanner-cron` (lihat `SCANNER_CRON_SECRET`).
- Backup: `mysqldump sigap_ciamis | gzip > backup-$(date +%F).sql.gz`, plus `.env`
  dan folder `public/reports`.
