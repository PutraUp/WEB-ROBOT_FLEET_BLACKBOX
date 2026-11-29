# Ringkasan Pengumpulan `sec-0.3` (Pekan 13 — Bagian A & B)

**Repository:** `https://github.com/PutraUp/WEB-ROBOT_FLEET_BLACKBOX`  
**Penanda Rilis (Tag):** `sec-0.3`  

---

## Daftar Berkas Utama Bagian A (Pertahanan Jaringan, TLS, Secrets, Backup, Risiko)
* Konfigurasi Firewall & Segmentasi Host: [`security/ufw-segmentasi.sh`](../security/ufw-segmentasi.sh)
* Konfigurasi Reverse Proxy TLS 1.2/1.3 Tanpa Protokol Usang: [`security/nginx-tls.conf`](../security/nginx-tls.conf)
* Orkestrasi Kontainer Terisolasi 3 Segmen Jaringan (`db-isolated-net` internal-only, no hardcoded secrets): [`docker-compose.yml`](../docker-compose.yml)
* Laporan Bagian A (Klasifikasi Data, Uji Backup/Restore `1241.9 ms`, Analisis Risiko Sebelum–Sesudah & Residual Risk): [`security/sec-03-network-and-backup.md`](../security/sec-03-network-and-backup.md)

## Daftar Berkas Utama Bagian B (Security Logging, Deteksi, Playbook IR, & Simulasi)
* Engine Logging Terpusat UTC, 3 Aturan Deteksi (`RULE-01`..`RULE-03`), Rule Tuning, & Playbook Containment/Recovery: [`src/lib/security/siem-engine.ts`](../src/lib/security/siem-engine.ts) & [`src/lib/security/siem-store.ts`](../src/lib/security/siem-store.ts)
* API Pemicu Demo & Respon Insiden: [`src/app/api/v1/security/siem/route.ts`](../src/app/api/v1/security/siem/route.ts)
* Dashboard Demo Live (`/keamanan`): [`src/components/security/SecuritySocStudio.tsx`](../src/components/security/SecuritySocStudio.tsx) & [`src/app/keamanan/page.tsx`](../src/app/keamanan/page.tsx)
* Laporan Bagian B (Bukti Log, Pemilahan True Positive vs False Positive, Playbook RTO/RPO, & Evaluasi Pascainsiden): [`security/sec-03-logging-and-ir.md`](../security/sec-03-logging-and-ir.md)
* Suite Uji Otomatis Bagian A & B: [`scripts/test-sec03.ts`](../scripts/test-sec03.ts) (`npm run test:sec03`)
