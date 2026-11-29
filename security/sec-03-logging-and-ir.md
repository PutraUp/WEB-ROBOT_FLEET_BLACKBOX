# Laporan Bagian B (`sec-0.3`) — Security Logging, Deteksi Serangan, Playbook IR, & Simulasi Insiden

**Produk Digital:** Robot Fleet Black Box (`PutraUp/WEB-ROBOT_FLEET_BLACKBOX`)  
**Penanda Rilis:** `sec-0.3`  
**Mata Kuliah:** Keamanan Komputasi dan Siber (Pekan 13 — Bagian B, 50 Poin)  

---

## 1. Security Logging Terpusat & Aturan Deteksi

Seluruh aktivitas keamanan dicatat oleh [`src/lib/security/siem-engine.ts`](../src/lib/security/siem-engine.ts) dan [`src/lib/security/siem-store.ts`](../src/lib/security/siem-store.ts) ke format JSON terpusat dengan **waktu tersinkron UTC ISO-8601 (`SYNCED_UTC`, NTP via `timedatectl set-ntp true`)** dan dapat dipicu ulang secara interaktif di halaman **`/keamanan`** ([`SecuritySocStudio.tsx`](../src/components/security/SecuritySocStudio.tsx)) maupun endpoint `/api/v1/security/siem`.

### Tiga Aturan Deteksi Serangan (Dapat Dipicu Ulang Saat Demonstrasi)

| ID Aturan | Skenario Serangan | Logika & Parameter Deteksi | Severity | Cara Memicu Ulang saat Demo |
|---|---|---|---|---|
| **`RULE-01`** | **Brute-Force Autentikasi (`/masuk`)** | `>= 5` peristiwa `AUTH_FAILED` dari `sourceIp` sama dalam jendela `60 detik` | `HIGH` | Klik **"1. Picu Brute-Force (RULE-01)"** di `/keamanan` (atau `POST /api/v1/security/siem` `action: "trigger_bruteforce"`) |
| **`RULE-02`** | **API Fuzzing & Traversal / SQLi Probe** | `>= 4` permintaan `HTTP_PROBE_4XX` mencurigakan (`../`, SQLi, XSS, ID ekstrem) dalam `60 detik` | `HIGH` | Klik **"2. Picu API Fuzzing / Probe (RULE-02)"** di `/keamanan` |
| **`RULE-03`** | **Manipulasi Kriptografi & Penyalahgunaan Kunci Kompromi** | `>= 1` peristiwa `CRYPTO_TAMPER` / `KEY_COMPROMISE` (`INVALID_SIGNATURE`, `AEAD_AUTH_FAILED`, `COMPROMISED_KEY_REJECTED`) | `CRITICAL` | Klik **"3. Picu Crypto Tamper (RULE-03)"** di `/keamanan`, atau klik **Tamper** di `/kunci` |

---

## 2. Analisis Peringatan: True Positive vs False Positive & Penyetelan Aturan

| Kasus Log yang Diobservasi | Bukti Log (Timestamp UTC, IP, Event) | Klasifikasi | Penyetelan Aturan (*Rule Tuning*) |
|---|---|---|---|
| 5 kali percobaan login gagal dalam 1 detik dari `203.0.113.45` ke `/masuk` | `AUTH_FAILED` 5x berurutan dengan email target sama tanpa jeda normal manusia | **TRUE POSITIVE** | Dipertahankan; memicu `RULE-01` dan meneruskan ke tahap penahanan (blokir IP). |
| 4 kali permintaan probe `/api/v1/items/../../etc/passwd`, `' OR '1'='1`, `-99999999999`, `<script>` dari `198.51.100.88` | `HTTP_PROBE_4XX` status `400` berturut-turut dalam < 5 detik | **TRUE POSITIVE** | Dipertahankan; memicu `RULE-02`. |
| Kegagalan verifikasi Ed25519 (`INVALID_SIGNATURE`) pada berita acara `AGV-01` dari `192.0.2.77` | `CRYPTO_TAMPER` status `422` tercatat otomatis di SIEM & `public-key` | **TRUE POSITIVE** | Zero-tolerance (`threshold = 1`); langsung memicu `RULE-03 CRITICAL`. |
| Operator salah ketik password 1 kali (`10.10.20.15`), lalu berhasil login (`AUTH_SUCCESS`), disertai `404` `/favicon.ico` | 1x `AUTH_FAILED` diikuti 1x `AUTH_SUCCESS` + `BENIGN_404 /favicon.ico` | **FALSE POSITIVE** *(sebelum tuning)* | **Disetel:** (1) Ambang `RULE-01` dinaikkan dari `2` menjadi **`5` kegagalan / 60s**; (2) `RULE-02` mengecualikan aset statis (`/favicon.ico`, `robots.txt`). Teruji di `test:sec03`: lalu lintas wajar menghasilkan **0 alert**. |

---

## 3. Playbook Incident Response (IR)

### 3.1 Peran & Tanggung Jawab
* **Incident Commander (ADMIN):** Mengoordinasikan respons, menyetujui penghentian layanan sementara atau pencabutan massal kunci, dan meninjau laporan pascainsiden.
* **SOC Analyst / Penyelidik (`FORENSIC`):** Memilah peringatan (TP vs FP), menganalisis bukti log UTC & sidik jari kunci, serta mendokumentasikan kronologi.
* **System / Infrastructure Operator (`OPERATOR`):** Menjalankan perintah penahanan jaringan (blokir IP di UFW/Nginx), pemulihan backup database, dan verifikasi layanan aktif kembali.

### 3.2 Target Ketercapaian
* **RTO (*Recovery Time Objective*):** **≤ 5 menit (`300.000 ms`)** untuk penahanan insiden kritis & pemulihan kunci/layanan.
* **RPO (*Recovery Point Objective*):** **≤ 15 menit (`900 detik`)** untuk pemulihan database (target `0 detik` dengan WAL PostgreSQL & transaksi atomik).

### 3.3 Decision Point, Penahanan (*Containment*), & Pemulihan (*Recovery*)

```mermaid
flowchart TD
    A[Peringatan Masuk di /keamanan] --> B{Decision Point 1:<br/>True Positive?}
    B -->|False Positive| C[Tutup Alert & Setel Threshold Rule]
    B -->|True Positive| D{Decision Point 2:<br/>Apakah Kunci/DB Kompromi?}
    D -->|Brute-Force / Fuzzing IP| E[Containment: Blokir sourceIp di Firewall/SIEM]
    D -->|Crypto Tamper / Key Compromise| F[Containment: Blokir IP + handleKeyCompromise COMPROMISED]
    E --> G[Recovery: Reset Sesi Aktif & Pantau Log]
    F --> H[Recovery: Terbitkan Kunci Ed25519 Baru ACTIVE + Restore Backup Jika DB Terdampak]
    G --> I[Evaluasi Pascainsiden & Hitung RTO/RPO]
    H --> I
```

---

## 4. Simulasi Insiden End-to-End & Evaluasi Pascainsiden

### 4.1 Kronologi Simulasi Nyata (`npm run test:sec03` — Skenario `RULE-03` Crypto Tamper / Compromised Key)
1. **Deteksi (`T0`):** Penyerang (`192.0.2.77`) mengirimkan dokumen forensik `AGV-01` termanipulasi ke `/api/v1/crypto/public-key`. Server menolak secara *fail-closed* (`422`) dan mencatat event `CRYPTO_TAMPER`, seketika memicu alert `RULE-03` berstatus `OPEN` (`TRUE_POSITIVE`).
2. **Decision Point & Penahanan (`Containment`):** SOC Analyst memverifikasi bukti log (`INVALID_SIGNATURE` pada `AGV-01`), lalu mengeksekusi `containIncident()` yang memblokir IP `192.0.2.77` dan (bila kunci bocor) menjalankan `handleKeyCompromise()` untuk mengunci kunci sebagai `COMPROMISED`.
3. **Pemulihan (`Recovery`):** Operator menjalankan `recoverIncident()` (menerbitkan kunci pengganti `ACTIVE` v+1 dan memverifikasi keutuhan tabel PostgreSQL `robots`, `items`, `black_box_logs`).
4. **Pengukuran Ketercapaian RTO & RPO (Aktual dari `npm run test:sec03`):**
   * **RTO Aktual Simulasi IR:** **`1 ms`** (otomatisasi melalui `/keamanan` & `siem-engine.ts`), jauh di bawah target **≤ 5 menit**.
   * **RTO Aktual Pemulihan Backup Penuh DB:** **`1241.9 ms`** (~1,24 detik dari uji nyata `pg_dump` AES-256-GCM $\to$ `psql` restore), tetap jauh di bawah target **≤ 5 menit**.
   * **RPO Aktual:** **`0 detik`** (target ≤ 15 menit; seluruh 4 robot, 3 item, dan 2 log terpulihkan tanpa kehilangan data).

### 4.2 Evaluasi Pascainsiden & Perbaikan Konkrit yang Sudah Diterapkan
1. **Perbaikan Konkrit 1 (Integrasi Otomatis Verifikasi Kriptografi ke SIEM):** Menambahkan pencatatan otomatis pada [`src/app/api/v1/crypto/public-key/route.ts`](../src/app/api/v1/crypto/public-key/route.ts) setiap kali `verifyForensicDispatch()` gagal, sehingga kegagalan integritas di fitur Kunci Publik langsung memicu peringatan `RULE-03` di dashboard `/keamanan`.
2. **Perbaikan Konkrit 2 (Penyetelan Ambang Deteksi untuk False Positive):** Menyetel `RULE-01` menjadi `>= 5` percobaan/60s dan mengecualikan `/favicon.ico` pada `RULE-02`, yang telah teruji menurunkan False Positive menjadi **0 alert** pada skenario lalu lintas normal.
3. **Perbaikan Konkrit 3 (Pembersihan Hardcoded Dev Credentials):** Menghapus seluruh string password/key statis dari `docker-compose.yml`, `src/app/api/crypto/aead/route.ts`, dan `src/lib/data.ts`.
