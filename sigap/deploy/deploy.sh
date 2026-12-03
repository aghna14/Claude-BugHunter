#!/usr/bin/env bash
#
# LINMAS Ciamis — deploy / update di VM produksi.
# ---------------------------------------------------------------------------
# Jalankan sebagai user PEMILIK KODE (mis. `linmas`), BUKAN root. Skrip hanya
# memakai `sudo` untuk me-restart layanan. Menjalankan `npm ci` sebagai root
# akan membuat node_modules milik root dan merusak akses service.
#
#   cd /opt/linmas/repo/sigap/deploy && ./deploy.sh
#
# Override lewat env bila perlu:
#   APP_DIR=/opt/linmas/repo/sigap BRANCH=main SERVICE=linmas HEALTH_URL=http://127.0.0.1:3000/login ./deploy.sh
#
# Prasyarat sekali di awal (lihat README): `.env` sudah dibuat, database sudah
# dibuat, dan service systemd bernama $SERVICE sudah terpasang.
# ---------------------------------------------------------------------------
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/linmas/repo/sigap}"
BRANCH="${BRANCH:-main}"
SERVICE="${SERVICE:-linmas}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/login}"
REPO_DIR="$(cd "$APP_DIR/.." && pwd)"

log() { printf '\n\033[1;34m==>\033[0m %s\n' "$*"; }
fail() { printf '\n\033[1;31mGAGAL:\033[0m %s\n' "$*" >&2; exit 1; }

[ -f "$APP_DIR/.env" ] || fail "File .env tidak ditemukan di $APP_DIR (salin dari .env.example)."

log "1/7 Sinkronisasi kode (${REPO_DIR} @ ${BRANCH})"
git -C "$REPO_DIR" fetch --all --prune
git -C "$REPO_DIR" checkout "$BRANCH"
git -C "$REPO_DIR" pull --ff-only

log "2/7 Memasang dependensi (npm ci)"
cd "$APP_DIR"
npm ci

log "3/7 Menyinkronkan skema database (prisma db push)"
npx prisma db push

log "4/7 Build produksi"
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=2048}"
npm run build

log "5/7 Menyiapkan direktori tulis"
mkdir -p "$APP_DIR/public/reports"

log "6/7 Me-restart layanan ($SERVICE)"
sudo systemctl restart "$SERVICE"

log "7/7 Pemeriksaan kesehatan"
sleep 3
if curl -fsS "$HEALTH_URL" -o /dev/null; then
  echo "OK: $HEALTH_URL merespons."
else
  fail "$HEALTH_URL tidak merespons. Cek: journalctl -u $SERVICE -n 100 --no-pager"
fi

log "Selesai."
