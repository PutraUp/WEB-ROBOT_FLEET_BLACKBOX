# Dokumentasi Keamanan Aplikasi — Robot Fleet Black Box (`v0.3`)

Dokumen ini memetakan arsitektur autentikasi, otorisasi berbasis peran (RBAC), kontrol kepemilikan objek (*anti-IDOR*), analisis risiko berbasis **OWASP Top 10:2025**, bukti hasil pengujian keamanan otomatis, serta keterbatasan dan risiko residual untuk **Milestone 3 (`v0.3`)**.

---

## 1. Mekanisme Autentikasi & Pengelolaan Sesi

1. **Verifikasi Kredensial (`src/lib/auth/session.ts`):**
   - Kata sandi akun sintetis laboratorium (`SYNTHETIC_OPERATOR_PASSWORD`, `SYNTHETIC_FORENSIC_PASSWORD`, `SYNTHETIC_ADMIN_PASSWORD`, `DEMO_KATA_SANDI`) dibaca dari *environment variables* (`.env.local`, tidak dikomit ke Git) dan diturunkan menggunakan **`scryptSync`** dengan salt acak per-pengguna (16 byte).
   - Perbandingan digest dilakukan memakai **`timingSafeEqual`** untuk mencegah *timing side-channel attack*.
2. **Cookie Sesi & Token Bertanda Tangan (`src/lib/sesi.ts`):**
   - Token sesi berisi muatan JSON (`userId`, `email`, `name`, `role`, `kedaluwarsa`) yang diserialisasi Base64URL dan ditandatangani dengan **HMAC-SHA256** menggunakan `SESSION_SECRET` (atau kunci ephemeral CSPRNG jika variabel belum disetel pada mode pengujian).
   - Disimpan di cookie **`sesi`** dengan atribut `HttpOnly: true`, `SameSite: "lax"`, `Secure: true` pada mode produksi, `path: "/"`, dan masa berlaku 8 jam (`maxAge: 28800`).
   - API v1 menerima cookie `sesi` maupun header `Authorization: Bearer <token>` agar kompatibel dengan peramban dan pengujian otomatis Vitest.
3. **Pembaruan Middleware & Page Guard:**
   - `proxy.ts` dan `src/middleware.ts` melakukan pemeriksaan optimistik cookie `sesi` pada rute `/katalog/tambah`, `/kunci`, dan `/keamanan`.
   - Verifikasi kriptografis penuh (`bacaSesi()` / `wajibSesi()`) tetap dijalankan secara otoritatif di Server Components (`page.tsx`), Server Actions (`actions.ts`), dan Route Handlers (`/api/v1/**`).

---

## 2. Otorisasi Berbasis Peran (RBAC)

Sistem menerapkan 3 peran dengan prinsip *least privilege*:

| Peran (`AuthRole`) | Akun Sintetis Uji | Wewenang Utama | Pembatasan |
| :--- | :--- | :--- | :--- |
| **`OPERATOR`** | `operator-a@fleet.local`, `operator-b@fleet.local` | Membaca katalog, membuat/memperbarui item & robot, mencatat log, membuat & mengelola laporan insiden **milik sendiri** | Ditolak `403` untuk akses `/kunci`, `/keamanan`, `POST /api/v1/crypto/public-key`, `/api/v1/security/siem`, `DELETE` item/robot/log, serta laporan insiden milik operator lain |
| **`FORENSIC`** | `forensic@fleet.local` | Membaca rantai `BlackBoxLog`, mengakses `/kunci` (Ed25519 Key Vault), mengakses `/keamanan` (SIEM & IR), mengelola kunci & skenario keamanan, melihat daftar insiden investigasi | Ditolak `403` untuk membuat/mengubah/menghapus inventaris item/robot dan tidak dapat mengubah laporan insiden milik operator lain |
| **`ADMIN`** | `admin@fleet.local` | Akses penuh lintas operasional, penghapusan resource (`DELETE`), manajemen kunci Ed25519, SIEM SOC, serta tata kelola seluruh `IncidentRecord` | Penghapusan `Robot` yang masih memiliki `BlackBoxLog` tetap ditolak `409 Conflict` (`onDelete: Restrict`) |

### Matriks Akses Modul 10 (Better Auth 1.x & Kepemilikan `Item.pemilikId`)

| Izin (`resource:aksi`) | Tamu | `PENGGUNA` | `ADMIN` | Penegakan di Server |
| :--- | :---: | :---: | :---: | :--- |
| `item:baca-publik` (`GET /api/v1/items`, `/katalog`) | Ya | Ya | Ya | Kueri katalog publik non-sensitif (`daftarKatalogPublik`) |
| `item:buat` (`buatItem` di `/dasbor`) | `401` / Redirect | Ya | Ya | `ambilSesi()` + `boleh(p, "item:buat")` + `pemilikId: p.id` |
| `item:hapus-milik` (`hapusItem`, `DELETE /api/v1/items/[id]`) | `401` | Ya (milik sendiri) / `404` (milik lain) | Ya (`204`) | `ambilSesi()` + `hapusItemMilik(p, id)` (`cakupanItem(p)`) |
| `item:kelola-semua` (`cakupanItem(p)` = `{}`) | `401` | `404` / `"Item tidak ditemukan."` | Ya | `boleh(p, "item:kelola-semua")` |
| `pengguna:lihat` (`GET /api/v1/pengguna`) | `401` | `403` | Ya (`200`) | `ambilSesi()` + `boleh(p, "pengguna:lihat")` |
| `pengguna:ubah-peran` (`prisma/jadikan-admin.ts`, `role` signup `input: false`) | Ditolak | Ditolak (`role` dipaksa `"PENGGUNA"`) | Skrip CLI server | Better Auth `additionalFields.role.input: false` + skrip DB |

### Matriks Kontrol Akses Rute, API, dan Server Actions (Keseluruhan Produk)

| Target / Endpoint / Action | Tanpa Sesi | `OPERATOR` | `FORENSIC` | `ADMIN` |
| :--- | :---: | :---: | :---: | :---: |
| `GET /katalog/tambah`, `simpanItem`, `ubahItem`, `tambahRobot`, `ubahRobot` | Redirect / Ditolak | Diizinkan | Ditolak (`403` / pesan) | Diizinkan |
| `GET /kunci`, `GET /keamanan` | Redirect `/masuk` | Ditolak `403` UI | Diizinkan | Diizinkan |
| `POST /api/v1/items`, `POST /api/v1/robots`, `PATCH .../items/[id]`, `PATCH .../robots/[id]` | `401 Unauthorized` | `200`/`201` | `403 Forbidden` | `200`/`201` |
| `DELETE /api/v1/items/[id]`, `DELETE /api/v1/robots/[id]`, `hapusItem`, `hapusRobot`, `hapusLog` | `401 Unauthorized` | `403 Forbidden` | `403 Forbidden` | `204` (`409` jika ada log) |
| `GET /api/v1/robots/[id]/logs` | `401 Unauthorized` | `200 OK` | `200 OK` | `200 OK` |
| `POST /api/v1/crypto/public-key`, `GET/POST /api/v1/security/siem` | `401 Unauthorized` | `403 Forbidden` | `200 OK` | `200 OK` |
| `GET /api/v1/incidents` | `401 Unauthorized` | Milik sendiri saja | Semua | Semua |
| `GET/PATCH/DELETE /api/v1/incidents/[id]` | `401 Unauthorized` | Pemilik = `200`/`204`, Lainnya = **`403`** | Pemilik = `200`/`204`, Lainnya = **`403`** | `200`/`204` |

---

## 3. Kontrol Kepemilikan Data (`IncidentRecord` — Anti-IDOR)

1. **Penetapan Pemilik di Sisi Server (`POST /api/v1/incidents`):**
   - Kolom `investigatorName` selalu diisi langsung dari `auth.session.email` di server. Nilai yang coba disisipkan klien di JSON body (misalnya `"investigatorName": "operator-b@fleet.local"`) diabaikan sepenuhnya (*anti-mass-assignment*).
2. **Isolasi Query & Validasi Kepemilikan (`src/app/api/v1/incidents/[id]/route.ts`):**
   - Saat `OPERATOR` memanggil `GET /api/v1/incidents`, Prisma memfilter `where: { investigatorName: session.email }`.
   - Saat pengguna memanggil `GET`, `PATCH`, atau `DELETE` pada `/api/v1/incidents/{id}`, server memeriksa `incident.investigatorName === session.email || session.role === "ADMIN"`. Jika tidak cocok, server langsung membalas **`403 Forbidden`** dengan format RFC 9457 `application/problem+json` tanpa membocorkan detail kepemilikan.

---

## 4. Pemetaan Risiko Keamanan (OWASP Top 10:2025)

| Kategori OWASP Top 10:2025 | Ancaman pada Produk Robot Fleet | Kontrol Mitigasi yang Diterapkan | Bukti Implementasi |
| :--- | :--- | :--- | :--- |
| **A01:2025 — Broken Access Control (termasuk IDOR)** | Pengguna tanpa login atau `OPERATOR`/`PENGGUNA` mengakses konsol forensik/SIEM, menghapus armada, atau membaca/mengubah item & laporan insiden milik pengguna lain dengan mengganti ID | Pemeriksaan otoritatif sesi & RBAC (`requireApiAuth`, `wajibSesi`, `ambilSesi`), cakupan kepemilikan `pemilikId` + bypass `ADMIN`, validasi `z.strictObject`, serta audit log `catatKejadian("akses_ditolak", ...)` | `src/lib/auth/session.ts`, `src/lib/otorisasi.ts`, `src/app/api/v1/items/[id]/route.ts`, `src/lib/security/kejadian.ts`, `tests/api/item-idor.test.ts` |
| **A02:2025 — Security Misconfiguration** | Kredensial, `SESSION_SECRET`, atau `AEAD_MASTER_KEY_HEX` tersimpan di Git; pesan stack trace server/DB bocor ke respons API | Seluruh rahasia hanya dimuat dari env runtime (`.env.local` di-gitignore); `.env.example` kosong dari nilai rahasia; error internal dibungkus RFC 9457 `ProblemDetails` generik | `.env.example`, `.gitignore`, `src/lib/api/problem.ts`, pemindai Git pada `scripts/test-sec03.ts` |
| **A04:2025 — Cryptographic Failures** | Cookie sesi mudah dipalsukan (`sesi=admin`) atau private key Ed25519/log robot dimanipulasi tanpa terdeteksi | Penandatanganan sesi HMAC-SHA256 + `timingSafeEqual`; hashing sandi dengan `scryptSync` + salt acak; Key Vault Ed25519 dienkripsi AES-256-GCM; rantai hash log `prevMac` → `mac` | `src/lib/auth/session.ts`, `src/lib/crypto/public-key.ts`, `src/lib/aead.ts` |
| **A05:2025 — Injection (SQLi & Stored XSS)** | SQL injection melalui parameter pencarian `?q=` pada `/api/v1/items` untuk membocorkan item `tersedia = false`, atau Stored XSS melalui `dangerouslySetInnerHTML` pada deskripsi item | Parameterisasi Prisma query builder (`prisma.item.findMany` dengan `contains` + `mode: "insensitive"`), validasi Zod `q` maks 50 karakter, serta rendering teks standar React `{item.deskripsi}` tanpa `dangerouslySetInnerHTML` / `$queryRawUnsafe` | `src/lib/dal/item.ts`, `src/lib/skema.ts`, `src/app/api/v1/items/route.ts`, `src/app/katalog/[id]/page.tsx`, `tests/api/items.test.ts` |
| **A07:2025 — Authentication Failures** | Cookie kedaluwarsa, token yang diubah bit-nya, atau serangan brute-force terhadap halaman `/masuk` | Penandatanganan HMAC-SHA256 dengan `kedaluwarsa` terverifikasi di server, flag cookie `HttpOnly` + `SameSite=Lax` + `Secure` (prod), serta deteksi brute-force pada mesin SIEM | `src/lib/sesi.ts`, `src/app/masuk/actions.ts`, `src/lib/security/siem-engine.ts` |
| **A09:2025 — Security Logging and Alerting Failures** | Serangan API fuzzing, brute-force, atau tampering log tidak menghasilkan peringatan terpusat | Logging keamanan terpusat UTC (`siem-engine.ts`) dengan deteksi brute-force, API fuzzing, tampering kriptografis, serta pemilahan *True Positive / False Positive* | `src/app/api/v1/security/siem/route.ts`, `src/lib/security/siem-engine.ts` |
| **A10:2025 — Mishandling of Exceptional Conditions** | API eksternal Open-Meteo timeout, mengembalikan HTTP `5xx`, putus jaringan, atau berubah struktur JSON sehingga membuat aplikasi crash | Batas waktu `AbortSignal.timeout(4500)`, pengecekan `!res.ok`, validasi skema respons Zod, serta pemetaan eksplisit ke Problem Details `502`/`504` dan banner error + tombol *Muat Ulang* di UI | `src/lib/external/open-meteo.ts`, `src/app/api/v1/environment/route.ts`, `src/components/fleet/WarehouseEnvironmentWidget.tsx` |

---

## 5. Hasil Pengujian Keamanan & API Otomatis (`Vitest`)

Pengujian dijalankan melalui `npm run test:vitest` menggunakan berkas [`tests/api-and-security.test.ts`](../tests/api-and-security.test.ts) terhadap handler `/api/v1/*`, PostgreSQL nyata (data sintetis uji yang dibersihkan otomatis di `afterAll`), dan *stubbing* jaringan eksternal `vi.stubGlobal("fetch", ...)`.

| # | Skenario Pengujian | Hasil yang Diharapkan | Hasil Aktual | Status |
| :---: | :--- | :--- | :--- | :---: |
| 1 | `POST /api/v1/auth/login` dengan akun sintetis `operator-a@fleet.local` & sandi valid | HTTP `200`, mengembalikan profil peran `OPERATOR` & token HMAC-SHA256 terverifikasi | HTTP `200`, peran `OPERATOR` & token lolos `verifySessionToken` | **LULUS** |
| 2 | `POST /api/v1/auth/login` dengan kata sandi salah + verifikasi token hasil tampering | HTTP `401 Problem Details`, `verifySessionToken` mengembalikan `null` | HTTP `401` (`application/problem+json`), token tampering ditolak (`null`) | **LULUS** |
| 3 | Akses tanpa sesi ke `POST /api/v1/items`, `GET /api/v1/robots/AGV-01/logs`, `GET /api/v1/security/siem`, `GET /api/v1/incidents` | HTTP `401 Unauthorized` tanpa kebocoran data/stack trace | Keempat endpoint mengembalikan HTTP `401` Problem Details | **LULUS** |
| 4 | `OPERATOR` mengakses `GET /api/v1/security/siem`, `POST /api/v1/crypto/public-key`, dan `DELETE /api/v1/items/1` | HTTP `403 Forbidden` (RBAC menolak hak di luar peran) | Ketiganya ditolak HTTP `403 Forbidden` | **LULUS** |
| 5 | `FORENSIC` mencoba `POST /api/v1/items` vs mengakses `GET /api/v1/security/siem` | `POST /items` ditolak `403`, `GET /security/siem` berhasil `200` | `POST /items` = `403`, `GET /security/siem` = `200` | **LULUS** |
| 6 | **Uji Anti-IDOR (`IncidentRecord`)**: `operator-a` membuat insiden (sambil coba spoof `investigatorName`), lalu `operator-b` mencoba `GET`/`PATCH`/`DELETE` `/api/v1/incidents/{id}` | Pemilik dipaksa `operator-a`; daftar `operator-b` kosong; `GET`/`PATCH`/`DELETE` oleh `operator-b` ditolak `403`; pemilik `200`; `ADMIN` `204` | `investigatorName = operator-a@fleet.local`; `operator-b` ditolak `403` pada GET/PATCH/DELETE; `operator-a` = `200`; `ADMIN` delete = `204` | **LULUS** |
| 7 | Integrasi eksternal `GET /api/v1/environment` (sukses, upstream `503`, `TimeoutError`, skema rusak, network error) | Sukses `200`, upstream `503` → `502`, timeout → `504`, bad-schema → `502`, network error → `502` | Semua 5 kondisi mengembalikan status & `Problem Details` sesuai spesifikasi | **LULUS** |
| 8 | CRUD & error handling `/api/v1/robots`, `/robots/[id]`, `/robots/[id]/logs`, `/items`, `/items/[id]` | `200`/`201`/`204`, validasi query `400`, Zod gagal `422`, tidak ada `404`, relasi `Restrict` `AGV-01` → `409` | Seluruh status sukses & error sesuai spesifikasi | **LULUS** |

---

## 6. Keterbatasan & Risiko Residual

1. **Penyimpanan Akun Pengguna Sintetis:** Saat ini daftar pengguna masih dimuat secara deterministik dari *environment variables* (`src/lib/auth/session.ts`) bukan dari tabel `User` di PostgreSQL. Ini memadai untuk tahap laboratorium `v0.3`, tetapi pada lingkungan produksi perlu dipindahkan ke tabel basis data pengguna lengkap dengan fitur *password reset*, *account lockout* persisten, dan rotasi kunci penandatangan sesi.
2. **Pembatasan Laju (*Rate Limiting*) Global:** Brute-force dicatat pada mesin SIEM simulasi, namun belum ada *rate limiter* terdistribusi berbasis Redis/WAF di depan endpoint `/api/v1/auth/login`.
3. **Stateless Token Revocation:** Token sesi HMAC-SHA256 berumur maksimal 8 jam dan dihapus dari cookie saat logout (`POST /api/v1/auth/logout`), tetapi Bearer token yang masih berlaku sebelum masa kedaluwarsa belum memakai daftar blokir (*denylist*) di sisi server.
4. **Ketergantungan Layanan Eksternal Open-Meteo:** Jika Open-Meteo mengalami gangguan berkepanjangan, aplikasi tetap aman (*fail-gracefully* dengan pesan `502`/`504` dan tombol coba lagi), namun rekomendasi cuaca operasional gudang sementara tidak tersedia hingga koneksi pulih atau ditambah lapisan *cache* cadangan.

---

## 7. Audit Dependensi & Otomasi Pembaruan (Modul 12)

Hasil pemeriksaan `npm audit --omit=dev --audit-level=high` (tersimpan pada [`docs/bukti/audit-modul-12.txt`](bukti/audit-modul-12.txt), exit code `1`) menemukan **4 kerentanan tingkat *high*** pada dependensi transitif **`prisma@7.10.1`**:
1. **`effect <=3.22.0`** (*ReDoS in Schema.TemplateLiteral*, melalui `@prisma/config` -> `prisma`).
2. **`mysql2 <=3.24.6`** (*SQL injection under NO_BACKSLASH_ESCAPES mode*, melalui `prisma`).

**Alasan & Mitigasi Risiko:**
* Pembaruan otomatis `npm audit fix --force` menyarankan peningkatan mayor ke `prisma@8.0.1` (*breaking change*) sehingga **tidak dijalankan paksa** sesuai kebijakan stabilitas skema.
* Aplikasi ini hanya menggunakan basis data **PostgreSQL** (`@prisma/adapter-pg` + `pg`) dan tidak pernah memakai konektor `mysql2` pada runtime produksi; sementara `effect` dan `@prisma/config` hanya dijalankan di mesin pengembang untuk CLI migrasi/generasi Prisma.
* Pemantauan pembaruan dependensi mingguan dikonfigurasi pada [`.github/dependabot.yml`](../.github/dependabot.yml) (`package-ecosystem: "npm"`, `weekly`, batas 5 PR).
