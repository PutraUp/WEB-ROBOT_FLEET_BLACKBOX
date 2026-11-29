#!/usr/bin/env bash
# Firewall & Segmentasi Host Server (sec-0.3)
# Tujuan: Hanya port 22 (SSH) dan 443 (HTTPS Nginx TLS) yang dibuka; port internal 3000 & 5432 tertutup total.

set -euo pipefail

echo "[1/4] Mengaktifkan kebijakan Default Deny pada UFW..."
sudo ufw --force reset
sudo ufw default deny incoming
sudo ufw default allow outgoing

echo "[2/4] Membuka hanya layanan yang diperlukan..."
sudo ufw allow 22/tcp comment 'SSH key-only admin'
sudo ufw allow 443/tcp comment 'HTTPS Nginx Reverse Proxy (TLS 1.2/1.3)'

echo "[3/4] Memastikan port internal 3000 (Next.js) & 5432 (PostgreSQL) ditolak dari luar..."
sudo ufw deny in 3000/tcp comment 'Blokir akses langsung app Next.js'
sudo ufw deny in 5432/tcp comment 'Blokir akses langsung PostgreSQL'

echo "[4/4] Mengaktifkan UFW & menyinkronkan waktu NTP (chrony/timesyncd)..."
sudo ufw --force enable
sudo timedatectl set-ntp true
sudo ufw status numbered
