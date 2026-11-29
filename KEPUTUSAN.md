# DOKUMEN KEPUTUSAN ARSITEKTUR KRIPTOGRAFI (KEPUTUSAN.md)

**Judul Tugas:** Tugas 2 — Enkripsi Terautentikasi dan Integritas Data  
**Sub-CPMK:** 3 — Melindungi kerahasiaan dan integritas data produk dengan enkripsi terautentikasi (AEAD) atau MAC melalui pustaka yang terpelihara  
**Repositori Produk Digital:** Robot Fleet Black Box (`PutraUp/WEB-ROBOT_FLEET_BLACKBOX`)  
**Integrasi Mata Kuliah:** Kriptografi, Pengembangan Aplikasi Web, dan Keamanan Komputasi & Siber  
**Git Tag Rilis:** `v0.2`  

---

## 1. Format Inti: Kebutuhan $\rightarrow$ Mekanisme $\rightarrow$ Alasan

```mermaid
graph LR
    A["KEBUTUHAN<br/>Kerahasiaan + Integritas + Metadata Misi AGV"] --> B["MEKANISME<br/>AEAD AES-256-GCM (NIST SP 800-38D)"]
    B --> C["ALASAN<br/>Atomik, Kebal Bit-Flipping, Efisiensi GHASH, Pustaka Terpelihara"]
```

### 1.1 Kebutuhan (*Requirements*)
Pada sistem pemantauan armada robot logistik otonom (*Automated Guided Vehicle* / AGV) di *smart warehouse*, terdapat instruksi misi operasional berkategori kritis dan rahasia (*High-Value Mission Dispatch & Secret Cargo Manifest*), seperti:
1. **Perintah Kargo Bernilai Tinggi / Berbahaya:** Evakuasi vaksin sensitif suhu dingin (-80°C), material kimia mudah terbakar, atau dokumen berharga.
2. **Kode Otorisasi Gerbang Fisik / Vault:** PIN dinamis pembuka pintu sekat otomatis gudang dan brankas penyimpanan.
3. **Koordinat Navigasi Terbatas:** Rute lintasan presisi yang tidak boleh disadap oleh kompetitor atau peretas internal.

**Ancaman Nyata Tanpa AEAD:**
* **Bila hanya dienkripsi biasa (mis. AES-CBC tanpa MAC):** Rentan terhadap *Padding Oracle Attack* dan manipulasi *bit-flipping*. Penyerang di jaringan nirkabel dapat membalik bit ciphertext koordinat atau kuantitas kargo tanpa terdeteksi!
* **Bila hanya di-MAC (mis. HMAC-SHA256 saja tanpa enkripsi):** Data terbaca telanjang (*plaintext*), sehingga membocorkan kerahasiaan kargo dan PIN otorisasi ke perantara jaringan.
* **Bila metadata tidak diikat:** Penyerang dapat melakukan *replay attack* atau menukar paket misi antar robot (misal misi untuk `AGV-01` dialihkan ke `AGV-04`) jika identitas robot penerima tidak terikat secara kriptografis ke paket data.

---

### 1.2 Mekanisme Terpilih (*Mechanism*)
Mekanisme yang dipilih adalah **AEAD (Authenticated Encryption with Associated Data)** dengan standar industri **AES-256-GCM (Galois/Counter Mode)** sesuai spesifikasi **NIST SP 800-38D** dan **RFC 5116**, diimplementasikan menggunakan pustaka resmi W3C **Web Crypto API** (`crypto.subtle`) dan Node.js `node:crypto`.

Komponen arsitektur kriptografi:
1. **Cipher:** AES (*Advanced Encryption Standard*) dengan panjang kunci 256-bit (mode GCM).
2. **Kerahasiaan (*Confidentiality*):** Plaintext dienkripsi menggunakan mode CTR (*Counter*) di dalam AES-GCM.
3. **Integritas & Keaslian (*Authenticity*):** Dihasilkan *Authentication Tag* 128-bit melalui fungsi universal hash berbasis medan Galois $GF(2^{128})$ (**GHASH**).
4. **Associated Data (AAD):** Metadata routing publik (`robotId`, `missionSeq`, `zone`, `dispatchTimestamp`, `organization`) disertakan dalam perhitungan GHASH tanpa dienkripsi, sehingga switch/router gudang dapat membaca tujuan paket tanpa membongkar isi rahasia, namun perubahan 1 karakter pada metadata akan menggagalkan verifikasi tag.

---

### 1.3 Alasan Teknis Pemilihan (*Rationale & Comparative Analysis*)

Tabel perbandingan mekanisme kriptografi (Rubrik K1):

| Kriteria / Pertimbangan | AES-256-GCM (Terpilih) | ChaCha20-Poly1305 | AES-CBC + HMAC-SHA256 (EtM) | Plain AES-CBC |
|---|---|---|---|---|
| **Kategori** | AEAD Standar NIST (Hardware Accelerated) | AEAD Standar RFC 8439 (Software Friendly) | Komposisi Manual Encrypt-then-MAC | Enkripsi Simetris Tradisional |
| **Jaminan Kerahasiaan** | Ya (AES-256 CTR) | Ya (ChaCha20 256-bit) | Ya (AES-256 CBC) | Ya (AES-256) |
| **Jaminan Integritas** | Ya (Tag 128-bit GHASH) | Ya (Tag 128-bit Poly1305) | Ya (HMAC-SHA256) | **TIDAK ADA** |
| **Kebal Bit-Flipping** | **Sangat Kebal** (Tag menolak) | **Sangat Kebal** (Tag menolak) | Kebal bila EtM benar | **RENTAN** (Manipulasi lolos) |
| **Dukungan Metadata AAD** | **Bawaan & Atomik** (NIST SP 800-38D) | Bawaan & Atomik | Rumit (harus diserialisasi manual) | Tidak Mendukung |
| **Performa & Akselerasi** | Sangat Cepat (Instruksi AES-NI pada CPU modern) | Cepat di prosesor seluler non-AES-NI | Lebih Lambat (Dua lintasan terpisah) | Cepat tapi tidak aman |
| **Pustaka Terpelihara** | **Standar Resmi W3C Web Crypto API** | Memerlukan polyfill pihak ketiga di beberapa peramban | Berisiko kesalahan implementasi (*Cryptographic Doom Principle*) | Rawan *Padding Oracle* |

**Kesimpulan Pemilihan:**
AES-256-GCM dipilih karena merupakan standar de facto global (NIST, TLS 1.3, IPsec), didukung secara native oleh W3C Web Crypto API di semua peramban modern tanpa pustaka eksternal yang rentan, memiliki akselerasi hardware AES-NI, dan menyediakan antarmuka atomik yang meminimalisir kesalahan perancangan.

---

## 2. Parameter Kriptografi Terdokumentasi (Rubrik K2)

Sesuai ketentuan penugasan, seluruh parameter didokumentasikan dan diimplementasikan secara ketat:

| Parameter | Ukuran / Format | Nilai / Sumber Pembangkitan | Alasan & Standar Keamanan |
|---|---|---|---|
| **Panjang Kunci Simetris** | 256-bit (32 bytes = 64 karakter hex) | Dibangkitkan dengan **CSPRNG** (`crypto.getRandomValues`) | Standar perlindungan tingkat militer (Top-Secret grade), kebal terhadap brute force kuantum jangka pendek (*Grover's algorithm safety*). |
| **Nonce / Initialization Vector (IV)** | **96-bit** (12 bytes = 24 karakter hex) | **Unik per enkripsi** via CSPRNG (`crypto.getRandomValues`) | Sesuai **NIST SP 800-38D Bab 8.2**, IV 96-bit adalah panjang optimal yang langsung diproses oleh GCM tanpa operasi hashing tambahan, serta mencegah risiko tabrakan IV (*IV reuse*). |
| **Authentication Tag** | **128-bit** (16 bytes = 32 karakter hex) | Dihasilkan secara atomik oleh fungsi perkalian GMAC di $GF(2^{128})$ | Panjang tag maksimum yang diizinkan NIST; memberikan probabilitas pemalsuan acak yang hampir nol ($2^{-128}$). |
| **Additional Authenticated Data (AAD)** | String UTF-8 / JSON Canonical | Metadata pengiriman: `{ robotId, missionSeq, zone, timestamp }` | Mengikat identitas robot target ke ciphertext. Mencegah serangan *Packet Replay* dan *Cross-Robot Hijacking*. |
| **Perilaku Kegagalan** | Status Galat | **Gagal Tertutup (*Fail-Closed*)** | Jika tag tidak cocok atau parameter rusak, sistem langsung melempar `AeadIntegrityError` dan menghentikan proses tanpa mengembalikan sedikit pun plaintext. |

---

## 3. Penanganan Masukan dan Kunci Simetris (Rubrik K3)

### 3.1 Pembangkitan Kunci CSPRNG
Kunci simetris dibangkitkan secara eksklusif menggunakan CSPRNG (*Cryptographically Secure Pseudo-Random Number Generator*):
* Browser: `window.crypto.getRandomValues(new Uint8Array(32))`
* Node.js: `crypto.randomBytes(32)`
* **Bukan** `Math.random()`, sehingga nilai kunci memiliki entropi kriptografis penuh dan tidak dapat diprediksi oleh penyerang.

### 3.2 Penyimpanan Kunci di Luar Repositori
* **Prinsip Utama:** Kunci master rahasia **TIDAK PERNAH** disimpan atau dikomit ke Git repositori publik!
* **Berkas Lingkungan Lokal:** Kunci disimpan di `.env.local` pada variabel `AEAD_MASTER_KEY_HEX`.
* **Konfigurasi Git:** Berkas `.gitignore` telah dikonfigurasi untuk mengabaikan `.env`, `.env.local`, dan `.env*.local`.
* **Berkas Contoh:** Repositori hanya menyertakan `.env.example` sebagai template dokumentasi tanpa nilai kunci asli.

### 3.3 Validasi Masukan Ketat
Setiap masukan divalidasi sebelum diproses oleh pustaka kriptografi:
* Kunci wajib berupa string heksadesimal tepat 64 karakter (256-bit). Karakter non-hex atau panjang yang salah ditolak seketika.
* IV wajib tepat 24 karakter hex (12 bytes / 96-bit).
* Tag wajib tepat 32 karakter hex (16 bytes / 128-bit).
* Masukan kosong atau null langsung memicu penolakan dengan kode status HTTP 400.

---

## 4. Hasil Pengujian dan Respons Kondisi Tidak Sah (Rubrik K4)

Pengujian diimplementasikan melalui **5 Skenario Uji Terautomasi** (melebihi batas minimum 4 skenario penugasan, dengan 4 skenario membuktikan penolakan terhadap kondisi tidak sah):

| ID | Nama Skenario Uji | Kategori | Kondisi yang Diuji | Respon Sistem | Status |
|---|---|---|---|---|---|
| **TC-01** | Dekripsi Valid Parameter Sah | Kondisi Sah | Kunci, IV, AAD, Tag, dan Ciphertext valid. | Dekripsi sukses, plaintext dipulihkan 100% identik. | **✔ PASS** |
| **TC-02** | Manipulasi Ciphertext (*Bit-Flipping*) | Kondisi Tidak Sah | 1 byte data ciphertext diubah penyerang di tengah jalan. | **Ditolak Seketika (Fail-Closed)**. GMAC mendeteksi ketidaksesuaian tag. | **✔ PASS** (Ditolak) |
| **TC-03** | Pemalsuan Tag Otentikasi (*Forged Tag*) | Kondisi Tidak Sah | 1 karakter hex pada tag otentikasi dimodifikasi. | **Ditolak Seketika (Fail-Closed)**. Web Crypto API melempar eksepsi verifikasi tag. | **✔ PASS** (Ditolak) |
| **TC-04** | Dekripsi dengan Kunci Salah (*Wrong Key*) | Kondisi Tidak Sah | Paket didekripsi dengan kunci simetris 256-bit lain yang tidak sah. | **Ditolak Seketika (Fail-Closed)**. Kunci ditolak, tidak ada plaintext yang bocor. | **✔ PASS** (Ditolak) |
| **TC-05** | Manipulasi Metadata AAD (*Replay Attack*) | Kondisi Tidak Sah | Metadata AAD diubah (misal `robotId` ditukar dari AGV-01 ke AGV-04). | **Ditolak Seketika (Fail-Closed)**. Perubahan AAD merusak nilai GHASH, tag tidak cocok. | **✔ PASS** (Ditolak) |

### 4.1 Eksekusi Uji Mandiri Melalui CLI
Seluruh skenario dapat diverifikasi secara mandiri menggunakan perintah npm:
```bash
npm run test:crypto
# atau
node scripts/test-aead.mjs
```

---

## 5. Rencana Demonstrasi (±3 Menit, Rubrik K5)

| Waktu | Durasi | Agenda Demonstrasi | Lokasi / Aksi yang Ditunjukkan |
|---|---|---|---|
| 00:00 - 01:00 | 1 Menit | 1. Menunjukkan letak dokumen `KEPUTUSAN.md`<br/>2. Membuka `.gitignore` dan membuktikan bahwa `.env.local` diabaikan Git<br/>3. Membuka `.env.example` (template) vs `.env.local` (kunci CSPRNG nyata) | File Explorer / VS Code / Terminal |
| 01:00 - 02:00 | 1 Menit | 1. Membuka halaman web `/aead` (Studio AEAD)<br/>2. Menunjukkan 4 parameter: Kunci 256-bit, IV 96-bit CSPRNG, AAD, Tag 128-bit<br/>3. Melakukan enkripsi paket data misi sensitif AGV | Peramban web pada rute `/aead` (Tab Lab Interaktif) |
| 02:00 - 03:00 | 1 Menit | 1. Mendemonstrasikan tombol tamper (Rusak Ciphertext / Palsukan Tag)<br/>2. Membuktikan respons **Fail-Closed** saat didekripsi<br/>3. Menjalankan Suite Uji Otomatis di UI atau menjalankan `npm test` di terminal (100% Pass) | Tab Suite Pengujian & Terminal CLI |

---

---

# DOKUMEN KEPUTUSAN ARSITEKTUR TUGAS 3 (`v0.3`)
## Integrasi Kriptografi Kunci Publik dan Manajemen Kunci

**Judul Tugas:** Tugas 3 — Integrasi Kriptografi Kunci Publik dan Manajemen Kunci  
**Sub-CPMK:** 4 (Bagian A — Kriptografi Kunci Publik) & 5 (Bagian B — Fitur Kriptografi & Pengelolaan Kunci)  
**Git Tag Rilis:** `v0.3`  
**Berkas Implementasi:**
* Mesin & Siklus Hidup Kunci: [`src/lib/crypto/public-key.ts`](src/lib/crypto/public-key.ts) & [`src/lib/crypto/vault-store.ts`](src/lib/crypto/vault-store.ts)
* API Route Handler: [`src/app/api/v1/crypto/public-key/route.ts`](src/app/api/v1/crypto/public-key/route.ts)
* Antarmuka Studio Kunci Publik: [`src/components/crypto/PublicKeyVaultStudio.tsx`](src/components/crypto/PublicKeyVaultStudio.tsx) & [`src/app/kunci/page.tsx`](src/app/kunci/page.tsx)
* Pengujian Otomatis: [`scripts/test-tugas3.ts`](scripts/test-tugas3.ts) (`npm run test:tugas3`)

---

## 6. Bagian A — Integrasi Kunci Publik pada Alur Utama (Rubrik A1 & A2)

### 6.1 Kebutuhan & Integrasi Alur Utama (A1)
Pada versi `v0.1`–`v0.2`, pencatatan rantai log `BlackBoxLog` menggunakan **HMAC-SHA256 simetris**. Kelemahan mendasar kunci simetris adalah tidak adanya jaminan **anti-sangkal (*non-repudiation*)**: siapa pun yang memegang `hmacKey` (baik administrator server maupun unit AGV) secara matematis mampu menandatangani laporan forensik yang sama. Untuk itu, pada alur utama **Penandatanganan & Verifikasi Berita Acara / Telemetry Checkpoint Forensik AGV** (`/kunci` & `/api/v1/crypto/public-key`), diintegrasikan **Tanda Tangan Digital Asimetris Ed25519 (RFC 8032 / FIPS 186-5)** menggunakan pustaka standar Node.js `node:crypto` (`generateKeyPairSync('ed25519')`, `sign(null, ...)`, `verify(null, ...)`).

* **Alur Lengkap dari Masukan ke Keluaran**: Operator/Penyelidik memilih unit robot dari PostgreSQL (`AGV-01`, dst.) dan kunci `ACTIVE` pada Key Vault $\to$ server mendekripsi kunci privat Ed25519 hanya di memori $\to$ menyusun JSON kanonikal (`robotId`, `seq`, `checkpointHead`, `reportSummary`, `keyId`, `fingerprintSha256`, `signedAt`) $\to$ menandatangani menghasilkan `signatureBase64` (64 byte) $\to$ verifikator memeriksa status registri, kecocokan sidik jari SHA-256, dan keaslian tanda tangan Ed25519.
* **Penanganan Gagal Tertutup (*Fail-Closed*)**: Apabila tanda tangan diubah 1 bit, isi laporan dimanipulasi, kunci publik berbeda, sidik jari SHA-256 tidak cocok, atau kunci berstatus `REVOKED`/`COMPROMISED`/`ROTATED`, sistem langsung menolak dengan `valid: false` dan kode status terstruktur (`INVALID_SIGNATURE`, `FINGERPRINT_MISMATCH`, `COMPROMISED_KEY_REJECTED`, `REVOKED_KEY_REJECTED`).

### 6.2 Tabel Peran Kunci, Alur Data, & Kepastian Keaslian Kunci Publik (A2)

| Nama Kunci / Elemen | Pembuat (*Generator*) | Pemegang (*Holder*) | Tujuan Kriptografis | Tempat Penyimpanan |
|---|---|---|---|---|
| **Ed25519 Private Key** (`PKCS#8` PEM terenkripsi) | Modul `generateAndStoreKeyPair` (`node:crypto`) | Stasiun/Penyelidik (`FORENSIC-HUB-01`) atau Unit (`AGV-01`) | Menandatangani Berita Acara / Checkpoint Log agar memiliki sifat *non-repudiation* | Disimpan **terenkripsi AES-256-GCM** di `.runtime-keystore.local.json` (diabaikan `.gitignore`), didekripsi sesaat di memori server |
| **Ed25519 Public Key** (`SPKI` PEM) | Modul `generateAndStoreKeyPair` | Server Verifikator & Klien Publik (`/api/v1/crypto/public-key`) | Memverifikasi tanda tangan Ed25519 tanpa memerlukan rahasia privat | Registri Kunci Publik terpercaya di server (dikirim tanpa kunci privat) |
| **SHA-256 Public Key Fingerprint** (`64 hex`) | `computePublicKeyFingerprint(publicKeyPem)` | Registri Terpercaya & Penyelidik | **Memastikan keaslian kunci publik** dan mencegah *key substitution attack* | Tercatat bersama `keyId` di Registri Kunci Publik dan disematkan di payload bertanda tangan |
| **Vault Master Key (`AEAD_MASTER_KEY_HEX`)** | Admin via CSPRNG (`crypto.randomBytes(32)`) | Server Backend (*Environment*) | Melindungi kerahasiaan & integritas *at-rest* seluruh Ed25519 Private Key dengan AAD `keyId\|ownerId\|vN` | Variabel lingkungan `.env.local` di luar repositori Git |

```mermaid
flowchart LR
    A[Admin / Sistem] -->|1. Generate Ed25519 + SHA-256 Fingerprint| B[(Key Vault Terenkripsi AES-256-GCM)]
    A -->|2. Daftarkan Public Key + Fingerprint| C[(Registri Kunci Publik)]
    D[Penyelidik / AGV] -->|3. Pilih Unit AGV dari PostgreSQL + Ringkasan| E[Sign Handler Ed25519]
    B -->|4. Dekripsi Private Key di Memori via Master Key| E
    E -->|5. Keluaran: SignedForensicDispatch 64B Sig| F[Verifikator]
    C -->|6. Cek Status ACTIVE/REVOKED/COMPROMISED & Fingerprint SHA-256| F
    F -->|7a. Sah & Aktif| G[VERIFIED 200 OK]
    F -->|7b. Tamper / Dicabut / Kompromi| H[Ditolak FAIL-CLOSED 422]
```

---

## 7. Bagian B — Rancangan Fitur, Keputusan Desain, & Manajemen Kunci (Rubrik B1, B2, B3)

### 7.1 Rancangan Fitur Berbasis Kebutuhan Pengguna (B1)
* **Masalah:** Dalam audit forensik armada robot logistik, kunci penandatangan yang bocor dari laptop operator atau perangkat AGV lama dapat dipakai pihak tak berwenang untuk memalsukan sertifikat audit/telemetri masa depan jika tidak ada mekanisme rotasi, pencabutan, dan penguncian kompromi.
* **Pengguna Sasaran:** Administrator Sistem (`ADMIN`) dan Penyelidik Forensik (`FORENSIC`) yang mengelola identitas kriptografis stasiun audit dan armada robot.
* **Ancaman yang Ditangani:** (1) Kebocoran *keystore* dari disk (*data-at-rest theft*); (2) Pemalsuan atau substitusi kunci publik (*MITM / key substitution*); (3) Penyalahgunaan kunci privat yang bocor (*compromised key abuse*); (4) *Key fatigue* akibat pemakaian satu kunci tanpa rotasi.
* **Cara Kerja & Pemaduan Mekanisme:** Fitur **Key Vault & Siklus Hidup Kunci** memadukan tanda tangan asimetris **Ed25519** dengan perlindungan penyimpanan *at-rest* **AES-256-GCM** (IV 96-bit CSPRNG + AAD mengikat `keyId|ownerId|version`), registri sidik jari SHA-256, serta operasi siklus hidup (`generate`, `rotate`, `revoke`, `handleKeyCompromise`) dan log audit peristiwa kunci.
* **Asumsi & Batas Keamanan:** Diasumsikan *environment* `.env.local` server aman dari pembacaan root ilegal; apabila `AEAD_MASTER_KEY_HEX` sendiri ikut bocor bersama berkas keystore lokal, seluruh kunci privat harus dianggap terkompromi dan seluruh kunci di registri wajib dicabut.

### 7.2 Analisis Alternatif, Konsekuensi, & Pemicu Peninjauan Ulang (B2)

#### Perbandingan Alternatif Algoritma Tanda Tangan Digital
| Kriteria Pembanding | **Ed25519 — RFC 8032 (Terpilih)** | **ECDSA P-256 (NIST P-256 / SHA-256)** | **RSA-PSS 3072-bit (SHA-256)** |
|---|---|---|---|
| **Keamanan & Ketahanan Parameter** | Sangat tinggi (~128-bit security), deterministik (tidak butuh RNG saat *signing*, kebal serangan *nonce reuse* ala Sony PS3) | Tinggi (~128-bit), namun bergantung penuh pada RNG unik tiap penandatanganan | Tinggi (~128-bit), butuh minimal 3072-bit |
| **Ukuran Kunci Publik (SPKI / Raw)** | **44 bytes (SPKI) / 32 bytes (raw)** *(terukur nyata)* | 91 bytes (SPKI) / 64 bytes | ~422 bytes (SPKI) / 384 bytes |
| **Ukuran Tanda Tangan** | **64 bytes (88 char Base64)** *(terukur nyata)* | ~70–72 bytes (DER) | **384 bytes** (6x lebih besar) |
| **Kecepatan Eksekusi Nyata** | **Sign 1.364 ms** (termasuk dekripsi vault AES-GCM), **Verify 0.610 ms** *(hasil uji `test:tugas3`)* | Cepat, tetapi verifikasi umumnya 2–3x lebih lambat dari Ed25519 | Penandatanganan jauh lebih lambat dibanding kurva eliptik |

#### Perbandingan Alternatif Penyimpanan & Manajemen Kunci
| Kriteria Pembanding | **AES-256-GCM Encrypted Vault + Registry (Terpilih)** | **Plaintext JSON / Env File** | **Cloud KMS / Hardware HSM** |
|---|---|---|---|
| **Keamanan At-Rest** | Kunci privat terenkripsi 256-bit dengan Auth Tag 128-bit dan AAD versi | **Rendah** (langsung terbaca bila disk/repo diakses) | Sangat tinggi (kunci privat tak pernah keluar dari hardware) |
| **Kompleksitas & Biaya** | Nol biaya eksternal, berjalan lokal via pustaka standar `node:crypto` | Sederhana tetapi tidak aman | Memerlukan infrastruktur/akun cloud berbayar & koneksi eksternal |

* **Konsekuensi Desain Terpilih:** Karena `status` registri disimpan terpusat di server, verifikator wajib mengakses registri terpercaya agar pencabutan/kompromi langsung berlaku seketika (*real-time revocation check*).
* **Pemicu Peninjauan Ulang (*Review Triggers*):** Arsitektur ini wajib ditinjau ulang apabila: (1) jumlah entitas AGV melebihi **500 unit** atau tersebar di multi-cluster (perlu migrasi dari berkas lokal ke tabel database terenkripsi + **Cloud KMS / HashiCorp Vault**); (2) muncul mandat kepatuhan **Post-Quantum Cryptography (NIST FIPS 204 ML-DSA)**; atau (3) ditemukan indikasi kompromi master key `AEAD_MASTER_KEY_HEX`.

### 7.3 Siklus Hidup Kunci & Penanganan Kompromi (B3)
1. **Pembangkitan (`GENERATE`)**: Membentuk pasangan Ed25519, menghitung sidik jari SHA-256, mengenkripsi PKCS#8 PEM privat dengan AES-256-GCM + AAD, menyimpannya sebagai `ACTIVE` versi 1.
2. **Penyimpanan**: Kunci privat tidak pernah meninggalkan server atau tersimpan sebagai plaintext (terbukti di uji `B1` bahwa ciphertext tidak memuat header `PRIVATE KEY`).
3. **Rotasi (`ROTATE`)**: Menandai kunci lama sebagai `ROTATED` (memblokir penandatanganan baru memakai kunci lama) dan menerbitkan kunci `ACTIVE` `v+1` tertaut via `previousKeyId`.
4. **Pencabutan (`REVOKE`)**: Mencabut kunci secara administratif (`REVOKED`), menolak penandatanganan maupun verifikasi baru secara *fail-closed* (`REVOKED_KEY_REJECTED`).
5. **Penanganan Kompromi (`COMPROMISE`)**: Ketika terdeteksi kebocoran kunci privat, fungsi `handleKeyCompromise()` segera mengubah status kunci menjadi `COMPROMISED`, memblokir **seluruh** verifikasi yang memakai kunci bocor itu (`COMPROMISED_KEY_REJECTED`), mencatat jejak audit insiden, dan otomatis menerbitkan kunci pengganti baru `ACTIVE` ber-versi lanjut.

---

## 8. Hasil Pengujian Terautomasi Tugas 3 (`npm run test:tugas3`)

| Skenario | Bagian | Kondisi yang Diuji | Hasil Aktual | Status |
|---|---|---|---|---|
| **A1** | Bagian A | Generate Ed25519 & validasi sidik jari SHA-256 (`64 hex`) | Sidik jari SPKI cocok 100% | **✔ PASS** |
| **A2** | Bagian A | Sign & Verify Laporan Forensik `AGV-01` | `VERIFIED`, signature 64 byte (`1.364 ms` / `0.610 ms`) | **✔ PASS** |
| **A3** | Bagian A | Penandatanganan & verifikasi entitas berbeda (`AGV-01`) | `VERIFIED` terisolasi | **✔ PASS** |
| **A4** | Bagian A | Output registri publik bebas kunci privat | Tidak ada `encryptedPrivateKey` yang bocor | **✔ PASS** |
| **A5** *(Negatif)* | Bagian A | Manipulasi isi `reportSummary` 1 kata | **Ditolak Fail-Closed** (`INVALID_SIGNATURE`) | **✔ PASS** |
| **A6** *(Negatif)* | Bagian A | Pemalsuan `keyId` / memakai kunci publik entitas lain | **Ditolak Fail-Closed** (`INVALID_SIGNATURE`) | **✔ PASS** |
| **A7** *(Negatif)* | Bagian A | Signature acak & manipulasi `fingerprintSha256` | **Ditolak Fail-Closed** (`INVALID_SIGNATURE` & `FINGERPRINT_MISMATCH`) | **✔ PASS** |
| **B1** | Bagian B | Penyimpanan at-rest terenkripsi AES-256-GCM & uji master key salah | Tidak ada plaintext PEM; master key salah ditolak (`PRIVATE_KEY_DECRYPT_FAILED`) | **✔ PASS** |
| **B2** | Bagian B | Rotasi kunci `v1` $\to$ `v2` | Kunci lama `ROTATED` ditolak untuk sign; `v2` `ACTIVE` sah | **✔ PASS** |
| **B3** *(Negatif)* | Bagian B | Pencabutan kunci (`REVOKE`) | Verifikasi kunci dicabut ditolak (`REVOKED_KEY_REJECTED`) | **✔ PASS** |
| **B4** *(Kompromi)* | Bagian B | Penanganan kompromi (Sebelum vs Sesudah `handleKeyCompromise`) | Sebelumnya kunci bocor lolos; sesudahnya seketika ditolak (`COMPROMISED_KEY_REJECTED`) & `v3` `ACTIVE` terbit | **✔ PASS** |
