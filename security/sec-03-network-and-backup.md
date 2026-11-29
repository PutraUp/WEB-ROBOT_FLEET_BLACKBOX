# Laporan Bagian A (`sec-0.3`) — Pertahanan Jaringan, TLS, Perlindungan Data, Backup, & Analisis Risiko

**Produk Digital:** Robot Fleet Black Box (`PutraUp/WEB-ROBOT_FLEET_BLACKBOX`)  
**Penanda Rilis:** `sec-0.3`  
**Mata Kuliah:** Keamanan Komputasi dan Siber (Pekan 13 — Bagian A, 50 Poin)  

---

## 1. Firewall, Segmentasi Jaringan, TLS, dan Pemeriksaan Secrets

### 1.1 Firewall Host & Segmentasi Layanan
Konfigurasi firewall dan segmentasi jaringan diterapkan melalui [`security/ufw-segmentasi.sh`](ufw-segmentasi.sh) dan [`docker-compose.yml`](../docker-compose.yml):

* **Kebijakan UFW (*Default Deny Incoming*):** Hanya mengizinkan port **`22/tcp`** (SSH *key-only*) dan **`443/tcp`** (HTTPS melalui Nginx Reverse Proxy). Port **`3000/tcp`** (Next.js) dan **`5432/tcp`** (PostgreSQL) ditolak secara eksplisit (`ufw deny in 3000/tcp`, `ufw deny in 5432/tcp`).
* **Segmentasi 3 Jaringan Docker (`docker-compose.yml`):**
  1. `edge-public-net`: hanya menghubungkan container `proxy` (Nginx) ke publik (`80`, `443`).
  2. `internal-fleet-net` (`internal: true`): menghubungkan `proxy` dengan `app` (Next.js hanya menggunakan `expose: "3000"`, tidak pernah `ports`).
  3. `db-isolated-net` (`internal: true`): menghubungkan `app` dengan `db` (PostgreSQL hanya `expose: "5432"`, terisolasi total tanpa akses keluar/internet).
* **Verifikasi `nmap` target (ketika dideploy ke VM Linux/Docker):**
  ```bash
  nmap -Pn -p 22,80,443,3000,5432 <IP_VM_SERVER>
  # Target hasil: 22/tcp open, 443/tcp open, 3000/tcp filtered/closed, 5432/tcp filtered/closed
  ```

### 1.2 Konfigurasi TLS Tanpa Protokol Usang
Berkas [`security/nginx-tls.conf`](nginx-tls.conf) memaksa seluruh trafik HTTP (port `80`) dialihkan ke HTTPS (`301` ke `443`) dengan kebijakan TLS ketat:
* `ssl_protocols TLSv1.2 TLSv1.3;` — Protokol usang (**SSLv2, SSLv3, TLS 1.0, TLS 1.1**) dinonaktifkan penuh.
* Cipher suites modern (ECDHE AES-GCM / CHACHA20-POLY1305) dengan `ssl_prefer_server_ciphers on`.
* Header keamanan aktif: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`.

### 1.3 Pemeriksaan Secrets pada Repositori (`scripts/test-sec03.ts` & `gitleaks`)
* Kredensial yang sebelumnya bersifat hardcoded placeholder di `docker-compose.yml`, `src/app/api/crypto/aead/route.ts`, dan `src/lib/data.ts` telah dihapus/dipindahkan ke environment variables (`${DATABASE_URL}`, `${AEAD_MASTER_KEY_HEX}`, `${ROBOT_HMAC_SECRET_KEY}`).
* Seluruh berkas runtime sensitif (`.env`, `.env.local`, `.runtime-keystore.local.json`, `.runtime-siem-logs.local.json`, `security/backups/`, `security/secrets/`, `security/certs/`) diabaikan oleh [`.gitignore`](../.gitignore).
* **Hasil uji pemindaian berkas terlacak Git saat ini (`npm run test:sec03`):** `[PASS] Bagian A1 (Secrets Scan): Tidak ada secrets/kunci privat pada berkas terlacak Git`.
* **Perintah `gitleaks` penuh (untuk verifikasi di mesin host/VM):**
  ```bash
  gitleaks detect --source . --verbose
  ```
  *(Catatan transparansi: `gitleaks` dan `nmap` belum terpasang pada OS Windows ini saat penyusunan dokumen; jalankan ulang kedua perintah pada lingkungan audit sebelum demonstrasi. Bila `gitleaks` mendeteksi string dev sintetis dari commit historis lama sebelum `sec-0.3`, bersihkan riwayat sesuai prosedur rotasi).*

---

## 2. Klasifikasi Data, Perlindungan, Backup Terenkripsi, & Uji Pemulihan

### 2.1 Klasifikasi Data Produk & Kontrol Perlindungan

| Kelas Data | Contoh Data pada Produk | Dampak Kebocoran | Kontrol Perlindungan yang Diterapkan |
|---|---|---|---|
| **Kelas 1 — Publik** | Halaman beranda (`/`), informasi umum (`/tentang`), daftar katalog publik (`/katalog`) | Rendah | Transport terenkripsi TLS 1.2/1.3 (`nginx-tls.conf`), header keamanan HTTP. |
| **Kelas 2 — Internal Operasional** | Data unit AGV (`robots`), log telemetri rantai hash (`black_box_logs`), insiden (`incident_records`), log SIEM | Sedang–Tinggi | Isolasi jaringan `db-isolated-net` (port 5432 tertutup), RBAC per peran, validasi Zod 4, integritas HMAC-SHA256 & Ed25519. |
| **Kelas 3 — Rahasia / Kritis** | `AEAD_MASTER_KEY_HEX`, `Ed25519 Private Key`, `hmacKey` unit robot, `DATABASE_URL`, cookie sesi `HttpOnly`, hash password Argon2id | **Sangat Tinggi / Kritis** | Disimpan di luar Git (`.env.local` & `.runtime-keystore.local.json`), enkripsi *at-rest* **AES-256-GCM**, isolasi modul `import "server-only"`, tidak pernah diekspos di API publik. |

### 2.2 Uji Pemulihan Backup Nyata (Terukur dari `npm run test:sec03`)
Pengujian backup dan pemulihan nyata dijalankan menggunakan `pg_dump.exe` terhadap database PostgreSQL 18 (`fleet_blackbox_db`), dienkripsi dengan **AES-256-GCM** (IV 96-bit + Auth Tag 128-bit), didekripsi ulang, lalu dipulihkan ke database uji terpisah `fleet_blackbox_restore_test` via `psql.exe`:

* **Waktu Backup + Enkripsi AES-256-GCM:** **`1520.4 ms`** (~1,52 detik)
* **Waktu Pemulihan (*Dekripsi + Restore ke DB Uji*):** **`1241.9 ms`** (**~1,24 detik**)
* **Verifikasi Baris Data Terpulihkan:** **`4 robots, 3 items, 2 logs`** (100% utuh, **RPO = 0** pada snapshot konsisten).

---

## 3. Analisis Hasil Uji Terhadap Risiko Prioritas (Sebelum vs Sesudah `sec-0.3`)

| ID Risiko | Deskripsi Risiko Prioritas | Tingkat Risiko Sebelum (`sec-0.1`/`sec-0.2`) | Kontrol Tambahan pada `sec-0.3` & Hasil Uji | Tingkat Risiko Sesudah (`sec-0.3`) | Risiko yang Tersisa (*Residual Risk*) & Alasannya |
|---|---|---|---|---|---|
| **RSK-INFRA-01** | Eksposur port aplikasi (`3000`) & database (`5432`) ke jaringan luar | **Tinggi** (port 3000 sempat di-bind loopback tanpa TLS proxy; `docker-compose.yml` tidak punya segmentasi network internal terpisah untuk DB) | Pemisahan 3 network Docker (`edge-public-net`, `internal-fleet-net`, `db-isolated-net`), `app` hanya `expose: 3000`, `nginx` TLS proxy di 443, aturan UFW `deny 3000/5432` | **Rendah** | **Misconfiguration firewall manual / akses fisik host**: jika operator mematikan UFW di VM saat pemeliharaan, port internal bisa terbuka sementara. Perlu audit UFW berkala. |
| **RSK-TLS-01** | Penyadapan sesi & data misi di jaringan oleh protokol TLS usang | **Tinggi** (belum ada konfigurasi reverse proxy TLS terstandar di repo) | Konfigurasi `nginx-tls.conf` memaksa `TLSv1.2 TLSv1.3`, redirect HTTP→HTTPS, HSTS, cipher AEAD modern | **Rendah** | **Kedaluwarsa sertifikat atau pencurian private key TLS**: jika sertifikat tidak diperbarui otomatis (Certbot/ACME), layanan dapat gagal verifikasi atau rentan sementara. |
| **RSK-SEC-01** | Kebocoran kredensial / secret pada source code & container config | **Tinggi** (ditemukan string password fallback di `docker-compose.yml` & dev key fallback di `aead/route.ts` & `data.ts`) | Seluruh hardcoded credential dihapus, diganti env vars & runtime CSPRNG; `test:sec03` memverifikasi 0 secrets pada berkas terlacak Git | **Rendah–Sedang** | **Riwayat Git sebelum `sec-0.3` & endpoint developer**: commit lama sebelum `sec-0.3` masih berada di history kecuali di-squash/dibersihkan, serta `.env.local` tetap bergantung pada keamanan OS host. |
| **RSK-DATA-01** | Kehilangan permanen atau korupsi data `robots` & `black_box_logs` saat insiden | **Tinggi** (belum ada prosedur backup terenkripsi & uji pemulihan terukur) | Implementasi backup terenkripsi AES-256-GCM + uji restore nyata (`fleet_blackbox_restore_test`) berhasil dalam **`1241.9 ms`** dengan keutuhan data 100% | **Rendah** | **Jeda antar jadwal backup (*backup interval*)**: transaksi yang terjadi tepat setelah snapshot terakhir namun sebelum kegagalan disk total berisiko hilang bila WAL shipping off-site belum diaktifkan. |
