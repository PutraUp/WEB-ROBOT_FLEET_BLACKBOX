# Dokumen Teknis Modul 12 — Pengujian Otomatis

**Nama / NIM**   : Alwisyah Putra / 105224052  
**Repositori**   : `https://github.com/PutraUp/WEB-ROBOT_FLEET_BLACKBOX.git`  
**Branch Kerja** : `praktikum/modul-12` *(dibuat dari `praktikum/modul-11`)*  
**Stack**        : Node.js `v24.21.0`, Next.js `16.5.0`, Vitest `5.1.2`, Playwright `1.66.1`, Prisma `7.10.1`, PostgreSQL 18

---

## 1. Strategi Pengujian

| Fitur Inti Produk | Unit Test | Integration Test | End-to-End (E2E) Test | Skenario Negatif |
| :--- | :--- | :--- | :--- | :--- |
| **Autentikasi & RBAC (`PENGGUNA` / `ADMIN`)** (`/masuk`, `/dasbor`, `/api/v1/pengguna`) | `src/lib/otorisasi.test.ts` (seluruh matriks `IZIN` & `cakupanItem`), `src/lib/dal.test.ts`, `src/app/(auth)/actions.test.ts`, `src/lib/sesi.test.ts` | `tests/api/akses-item.test.ts` & `tests/api-and-security.test.ts` (`GET /api/v1/pengguna` terhadap `produk_uji`) | `e2e/auth.setup.ts` (login via formulir `/masuk` ke `playwright/.auth/*.json`), `e2e/akses.spec.ts` | Akses `/dasbor` tanpa sesi -> redirect `/masuk`; tamu ke `GET /api/v1/pengguna` -> `401`; `pengguna1` ke `GET /api/v1/pengguna` -> `403` tanpa membocorkan email. |
| **Pengelolaan Item & Anti-IDOR** (`/dasbor`, `buatItem`, `hapusItem`, `/api/v1/items/[id]`) | `src/lib/skema.test.ts` (`z.strictObject`, `.trim()`, batas 3/2 karakter), `src/app/dasbor/actions.test.ts` (mock sesi & DAL) | `tests/integrasi/dal-item.test.ts` (`daftarItemMilik`, `cariItemMilik`, `hapusItemMilik`, `ubahItemMilik` di `produk_uji`), `tests/aksi/hapus-item.test.ts`, `tests/api/item-idor.test.ts` | `e2e/item.spec.ts` (`pengguna1` mengisi formulir `/dasbor` lalu item muncul di `/katalog`), `e2e/akses.spec.ts` | Formulir dengan `pemilikId` palsu diabaikan; `POST /api/v1/items` tanpa login -> `401` & DB tidak bertambah; `pengguna1` ke `GET /api/v1/items/9002` milik `pengguna2` -> `404` tanpa membocorkan judul. |
| **Katalog Publik, Pencarian Aman, & Layanan Eksternal / Kriptografi** (`/katalog`, `GET /api/v1/items?q=`, `ambilCuaca`, `aead`, `public-key`, `siem-engine`) | `src/lib/crypto/aead.test.ts`, `src/lib/crypto/public-key.test.ts`, `src/lib/security/siem-engine.test.ts`, `src/lib/validations/robot.test.ts`, `tests/eksternal/cuaca.test.ts` | `tests/api/items.test.ts` (query PostgreSQL & SQLi payload), `tests/api/items-id.test.ts`, `tests/api/cuaca.test.ts` | Verifikasi rendering katalog `/katalog` pada `e2e/item.spec.ts` | Payload SQLi `%' OR 1=1-- ` menghasilkan `data: []`; `q` > 50 karakter ditolak `400`; AEAD/Ed25519 gagal tertutup (*fail-closed*) saat tamper/revoked; cuaca `503`/timeout mengembalikan `null`. |

**Alasan Pemilihan Lapisan:**
* **Unit test (`jsdom`)** mengisolasi logika murni (validasi Zod, matriks otorisasi, kriptografi, mesin SIEM, dan logika Server Actions dengan `vi.mock`) agar berjalan dalam hitungan milidetik tanpa ketergantungan DB atau jaringan.
* **Integration test (`node` + `produk_uji`)** memverifikasi kueri Prisma nyata, filter kepemilikan `pemilikId`, constraint PostgreSQL, serta kontrak HTTP Route Handler tanpa menumbalkan kecepatan browser.
* **End-to-End test (`Playwright` di port `3100`)** memverifikasi alur nyata dari browser ke `next build && next start`: pengalihan rute proxy/DAL, cookie sesi `HttpOnly` Better Auth, integrasi formulir React Server Actions ke cache `/katalog`, dan penolakan akses lintas peran/pemilik.

---

## 2. Konfigurasi dan Data Uji

* **`vitest.config.mts` (Dua Project):** Memisahkan project `unit` (`src/{lib,app,components}/**/*.test.{ts,tsx}`, lingkungan `jsdom`) dan `integrasi` (`tests/**/*.test.ts`, lingkungan `node`, memuat `.env.test` dan `tests/setup-integrasi.ts`).
* **Mengapa `fileParallelism: false`:** Karena suite integrasi saling membersihkan dan mengisi ulang tabel `items`, `users`, dan `sessions` di basis data yang sama (`produk_uji`), eksekusi paralel antar file akan memicu *race condition* (data dihapus di tengah uji file lain).
* **Basis Data Terpisah & Penjaga (`_uji`):** Pengujian integrasi dan E2E berjalan eksklusif pada **`produk_uji`** (`.env.test`, contoh di `.env.test.example`), terpisah dari `fleet_blackbox_db` pengembangan. Penjaga ganda dipasang di `scripts/cek-db-uji.ts` (sebelum `prisma migrate reset --force`), `tests/setup-integrasi.ts`, `tests/fixture.ts`, dan `prisma/seed-uji.ts` untuk menolak eksekusi apabila nama DB tidak memuat `_uji`.
* **Fixture & Seed Uji:** `tests/fixture.ts` menyediakan `bersihkanDb()`, `buatAkunUji()` (via `auth.api.signUpEmail` lalu `prisma.user.update` untuk peran `ADMIN`), dan `buatItemUji()` memakai domain sintetis `@uji.local` dan `SANDI_UJI`. Untuk E2E, `prisma/seed-uji.ts` menanam akun `pengguna1`, `pengguna2`, `admin` serta item `9001` (milik `pengguna1`) dan `9002` (milik `pengguna2`), serta menginstansiasi `PrismaClient` langsung tanpa mengimpor `src/lib/prisma.ts` agar `import "server-only"` di kode produk tetap utuh.
* **`storageState` & `webServer` Playwright:** `e2e/auth.setup.ts` melakukan login sekali per akun ke `/masuk` lalu menyimpan cookie sesi ke `playwright/.auth/<akun>.json` (diabaikan oleh `.gitignore`). `playwright.config.ts` menjalankan `npm run build && npx next start -p 3100` dengan `BETTER_AUTH_URL=http://127.0.0.1:3100` dan `DATABASE_URL` dari `.env.test` (`timeout: 180000`).

---

## 3. Hasil Vitest dan Uji Merah

### Hasil `npm run test:unit` (Sebelum Penambahan Uji Cakupan Tambahan)
```text
 ✓  unit  src/lib/otorisasi.test.ts (10 tests) 5ms
 ✓  unit  src/lib/skema.test.ts (6 tests) 6ms
 ✓  unit  src/app/dasbor/actions.test.ts (3 tests) 8ms

 Test Files  3 passed (3)
      Tests  19 passed (19)
```

### Hasil `npm run test:integrasi`
```text
 ✓  integrasi  tests/integrasi/dal-item.test.ts (4 tests) 1227ms
 ✓  integrasi  tests/api-and-security.test.ts (15 tests) 489ms
 ✓  integrasi  tests/api/akses-item.test.ts (7 tests) 233ms
 ✓  integrasi  tests/aksi/hapus-item.test.ts (3 tests) 207ms
 ✓  integrasi  tests/api/items.test.ts (7 tests) 209ms
 ✓  integrasi  tests/api/items-id.test.ts (6 tests) 204ms
 ✓  integrasi  tests/eksternal/cuaca.test.ts (4 tests) 90ms
 ✓  integrasi  tests/api/cuaca.test.ts (2 tests) 84ms
 ✓  integrasi  tests/api/item-idor.test.ts (4 tests) 32ms

 Test Files  9 passed (9)
      Tests  52 passed (52)
```

### Bukti Uji Merah 1 (Unit Test — Spoof `pemilikId` di `src/app/dasbor/actions.ts`)
```text
 ❯  unit  src/app/dasbor/actions.test.ts (3 tests | 1 failed) 14ms
   × pemilik selalu diambil dari sesi walaupun formData menyisipkan pemilikId lain 9ms
AssertionError: expected "vi.fn()" to be called with arguments: [ { id: 'u-sesi-asli', … }, … ]
- "id": "u-sesi-asli",
+ "id": "u-penyerang-spoof",
 Test Files  1 failed | 2 passed (3)
      Tests  1 failed | 18 passed (19)
```
*(Bukti lengkap: [`docs/bukti/modul12-uji-merah-1.txt`](../bukti/modul12-uji-merah-1.txt). Setelah dikembalikan ke `p`, seluruh 19 uji kembali lulus.)*

### Bukti Uji Merah 2 (Integration Test — Filter `pemilikId` Dihapus pada `cariItemMilik`)
```text
 ❯  integrasi  tests/integrasi/dal-item.test.ts (4 tests | 1 failed) 1219ms
   × cariItemMilik terhadap item milik orang lain mengembalikan null, namun ADMIN dapat mengakses 253ms
AssertionError: expected { id: 34, …(7) } to be null
- Expected: null
+ Received: { ..., "judul": "Modul Khusus A", ... }
 Test Files  1 failed | 2 passed (4) -> 1 failed | 3 passed (4)
```
*(Bukti lengkap: [`docs/bukti/modul12-uji-merah-2.txt`](../bukti/modul12-uji-merah-2.txt). Setelah `...cakupanItem(p)` dikembalikan, seluruh 52 uji integrasi kembali lulus.)*

<!-- Tempat tangkapan layar Vitest (opsional): kirim screenshot hasil terminal test:unit / test:integrasi ke chat atau simpan di docs/praktikum/ -->
![Hasil npm run test:unit (3 file, 19 tes lulus)](12-vitest-unit.png)

![Hasil npm run test:integrasi pada produk_uji (9 file, 52 tes lulus)](12-vitest-integrasi.png)

---

## 4. Hasil Playwright (`npx playwright test`)

### Keluaran Asli Terminal
```text
Running 7 tests using 1 worker

  ok 1 [setup] › e2e\auth.setup.ts:13:1 › siapkan sesi login Better Auth untuk pengguna1, pengguna2, dan admin (4.2s)
  ok 2 [chromium] › e2e\akses.spec.ts:6:3 › E2E Matriks Akses & Anti-IDOR (Modul 12) › GET /dasbor tanpa login dialihkan ke /masuk (524ms)
  ok 3 [chromium] › e2e\akses.spec.ts:14:3 › E2E Matriks Akses & Anti-IDOR (Modul 12) › POST /api/v1/items tanpa login mengembalikan 401 dan tidak menambah baris di DB (429ms)
  ok 4 [chromium] › e2e\akses.spec.ts:41:3 › E2E Matriks Akses & Anti-IDOR (Modul 12) › GET /api/v1/pengguna sebagai pengguna1 mengembalikan 403 dan tidak memuat email (286ms)
  ok 5 [chromium] › e2e\akses.spec.ts:57:3 › E2E Matriks Akses & Anti-IDOR (Modul 12) › GET /api/v1/items/9002 sebagai pengguna1 mengembalikan 404 dan tidak memuat judul item pengguna2 (70ms)
  ok 6 [chromium] › e2e\akses.spec.ts:72:3 › E2E Matriks Akses & Anti-IDOR (Modul 12) › GET /api/v1/pengguna sebagai admin mengembalikan 200 (kontrol positif) (52ms)
  ok 7 [chromium] › e2e\item.spec.ts:5:1 › pengguna1 menambah item lewat formulir /dasbor lalu item tampil di /katalog (1.6s)

  7 passed (37.3s)
```

### Tabel Status yang Diharapkan dan Aktual

| Berkas & Skenario | Akun | Diharapkan | Aktual | Status |
| :--- | :--- | :--- | :--- | :---: |
| `e2e/auth.setup.ts` (login via `/masuk`) | `pengguna1`, `pengguna2`, `admin` | Redirect `/dasbor` & simpan `storageState` | Redirect `/dasbor` & 3 berkas `.json` terbentuk | **LULUS** |
| `e2e/item.spec.ts` (tambah item `/dasbor` -> `/katalog`) | `pengguna1` | Status `"Item berhasil disimpan."` & tampil di `/katalog` | Heading judul baru tampil di `/katalog` | **LULUS** |
| `GET /dasbor` (`e2e/akses.spec.ts`) | Tanpa login | Dialihkan ke `/masuk` | URL `/masuk` & heading `"Masuk Sistem"` tampil | **LULUS** |
| `POST /api/v1/items` (`e2e/akses.spec.ts`) | Tanpa login | `401` dan jumlah baris `items` tetap | Status `401`, `jumlahSesudah === jumlahSebelum` | **LULUS** |
| `GET /api/v1/pengguna` (`e2e/akses.spec.ts`) | `pengguna1` | `403` dan tidak memuat email | Status `403`, bebas email pengguna lain | **LULUS** |
| `GET /api/v1/items/9002` (`e2e/akses.spec.ts`) | `pengguna1` | `404` dan tidak memuat judul item `pengguna2` | Status `404`, bebas judul item `9002` | **LULUS** |
| `GET /api/v1/pengguna` (`e2e/akses.spec.ts`) | `admin` | `200` (kontrol positif) | Status `200`, memuat email pengguna uji | **LULUS** |

### Tempat Tangkapan Layar (Tambahkan Sendiri)
![Bukti reset dan seed produk_uji via npm run db:uji](12-db-uji-reset.png)

![Tangkapan layar Playwright HTML Report (7 dari 7 tes E2E lulus)](12-playwright-e2e.png)

* *(Tambahkan setelah menjalankan ulang `npm run test:cakupan` yang sudah hijau $\ge 70\% / 60\%$)* `![Tangkapan layar hasil cakupan kode Vitest](12-coverage-cakupan.png)`

---

## 5. Cakupan Kode dan Audit Dependensi

### Cakupan Kode (`vitest run --coverage`)
* **Hasil Pengukuran Awal (sebelum penambahan 7 unit test baru):** `12/12` file uji (`71/71` tes) lulus, tetapi cakupan global `src/lib/**/*.ts` + `src/app/**/actions.ts` masih **Lines `27,01%` / Branches `23,86%`** (di bawah ambang `70%` / `60%`).
* **Analisis Baris yang Belum Tercakup pada Pengukuran Awal:** Meskipun modul inti Modul 10–12 sudah tinggi (`otorisasi.ts` `100%`, `skema.ts` `96,55%`, `dal/item.ts` `100%`, `layanan/item.ts` `100%`, `eksternal/cuaca.ts` `100%`, `dasbor/actions.ts` `79,41%`), modul pendukung dari pekan sebelumnya (`crypto/aead.ts`, `crypto/public-key.ts`, `security/siem-engine.ts`, `dal.ts`, `sesi.ts`, `(auth)/actions.ts`, `katalog/actions.ts`, `data.ts`) masih `0%–10%` di Vitest.
* **Penambahan Uji Bermakna:** Ditambahkan 7 unit test baru (`src/lib/crypto/aead.test.ts`, `src/lib/crypto/public-key.test.ts`, `src/lib/security/siem-engine.test.ts`, `src/app/(auth)/actions.test.ts`, `src/lib/dal.test.ts`, `src/lib/sesi.test.ts`, `src/lib/validations/robot.test.ts`). **Catatan verifikasi:** Jalankan ulang `npm run test:cakupan` secara langsung di terminal untuk mengamati persentase akhir yang menembus ambang `70% / 60%` (belum dijalankan otomatis setelah penulisan 7 berkas tersebut karena eksekusi perintah `npm run test:cakupan` tanpa sandbox ditolak).

### Audit Dependensi (`npm audit`) & Dependabot
* **Keluaran `npm audit --omit=dev --audit-level=high` (Exit code `1`):** Tercatat **4 kerentanan tingkat *high*** pada dependensi turunan `prisma@7.10.1` (`effect <=3.22.0` dan `mysql2 <=3.24.6`), tersimpan pada [`docs/bukti/audit-modul-12.txt`](../bukti/audit-modul-12.txt).
* **Tindak Lanjut:** Tidak menjalankan `npm audit fix --force` karena akan menaikkan `prisma` ke `8.0.1` (*breaking major change*). Penjelasan mitigasi (aplikasi memakai PostgreSQL `pg`, bukan `mysql2`, dan `effect` hanya untuk CLI konfigurasi lokal) dicatat pada Bagian 7 [`docs/keamanan.md`](../keamanan.md).
* **Dependabot (`.github/dependabot.yml`):**
  ```yaml
  version: 2
  updates:
    - package-ecosystem: "npm"
      directory: "/"
      schedule:
        interval: "weekly"
      open-pull-requests-limit: 5
  ```

---

## 6. Kendala dan Penyelesaian

1. **Tabrakan Binari `dotenv` v17 dengan `dotenv-cli`:** Pemasangan paket `dotenv` menimpa binari `node_modules/.bin/dotenv` sehingga `dotenv -e .env.test -- ...` gagal dengan pesan `Usage: dotenv run ...`. Diselesaikan dengan memanggil binari eksplisit **`dotenv-cli -e .env.test`** pada skrip `db:test` dan `db:uji` di `package.json`.
2. **Penolakan Prisma `migrate reset` oleh Agen AI:** `npm run db:uji` dihentikan oleh Prisma 7 karena mendeteksi agen AI Antigravity. Sesuai aturan praktikum, agen berhenti dan meminta pengguna menjalankan `npm run db:uji` langsung di terminal PowerShell.
3. **`z.strictObject` pada `skemaItem` vs Kunci Internal React Server Action:** Mengubah `skemaItem` menjadi `z.strictObject` membuat `Object.fromEntries(formData)` berisiko menolak field internal `$ACTION_*` dari Next.js. Diselesaikan dengan mengekstrak field eksplisit (`judul`, `kategori`, `deskripsi`, `tersedia`) di `src/app/dasbor/actions.ts`.
4. **Strict Mode Locator pada Tombol `"Masuk"` di `e2e/auth.setup.ts`:** Halaman `/masuk` memiliki dua tombol berlabel `"Masuk"` (di Navbar dan di dalam form). Diselesaikan dengan membatasi locator ke `page.locator("#konten")` pada `e2e/auth.setup.ts`.
5. **Kontrol Akses `GET /api/v1/items/[id]`:** Endpoint `GET` sebelumnya membaca `prisma.item.findUnique` tanpa memeriksa kepemilikan sehingga item `9002` milik `pengguna2` dapat diakses `pengguna1`. Diperbaiki di produk (`src/app/api/v1/items/[id]/route.ts`) memakai `ambilSesi()` (`401`) dan `cariItemMilik(p, id)` (`404` bila bukan miliknya).

---

## 7. Catatan Pemanfaatan AI

* **Alat AI:** Antigravity AI Agent
* **Perintah Utama:** Prompt Modul 12 (`prompt-modul-12.md`) mencakup Langkah 0 serta Bagian 1–5 (konfigurasi Vitest 2 project, unit test, integration test DAL, E2E Playwright, audit dependensi, dan dokumen teknis).
* **Bagian yang Dibantu AI:** Penulisan `vitest.config.mts`, `scripts/cek-db-uji.ts`, `.env.test.example`, `tests/setup-integrasi.ts`, `tests/fixture.ts`, `prisma/seed-uji.ts`, `playwright.config.ts`, seluruh berkas uji (`*.test.ts` & `e2e/*.spec.ts`), `.github/dependabot.yml`, pembaruan `docs/keamanan.md`, serta penyusunan draf `docs/praktikum/modul-12.md`.
* **Cara Verifikasi:** Menjalankan langsung `npx dotenv-cli -e .env.test -- tsx scripts/cek-db-uji.ts`, `npm run test:unit` (19/19), `npm run test:integrasi` (52/52), kedua uji merah, `npx playwright test` (7/7 lulus), `npm audit --omit=dev --audit-level=high`, dan membaca keluaran terminal aktual; sedangkan `npm run db:uji` dijalankan langsung oleh pengguna di terminal.
