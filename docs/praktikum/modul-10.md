# Dokumen Teknis Modul 10 — Autentikasi dan Otorisasi

**Nama / NIM**   : Alwisyah Putra / 105224052  
**Repositori**   : `https://github.com/PutraUp/WEB-ROBOT_FLEET_BLACKBOX.git`  
**Branch Kerja** : `praktikum/modul-10`  
**Pustaka Auth** : `better-auth@1.7.30` (Next.js 16.5.0, Prisma ORM 7.10.1, PostgreSQL 18, Vitest 5.1.2)  
**Mata Kuliah**  : Praktikum Pengembangan Aplikasi Web (Pekan 10)

---

## 1. Rancangan Autentikasi (`Better Auth 1.x` + `Prisma 7`)

* **Konfigurasi Server Auth (`src/lib/auth.ts`):**
  * Menggunakan `betterAuth(...)` dengan `prismaAdapter(prisma, { provider: "postgresql" })`.
  * Metode masuk **Email & Kata Sandi** (`emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128 }`) menggunakan hashing kata sandi bawaan **`scrypt`** dengan salt unik per-pengguna.
  * Sesi disimpan persisten pada tabel PostgreSQL **`session`** (masa berlaku default 7 hari) dan dikirim ke browser melalui cookie **`better-auth.session_token`** berstatus **`HttpOnly`** dan `SameSite=Lax` (ditandatangani menggunakan `BETTER_AUTH_SECRET` sepanjang 44 karakter di `.env` / `.env.local` / `.env.test`).
  * Plugin **`nextCookies()`** dipasang sebagai elemen terakhir array `plugins` agar Server Actions (`daftar`, `masuk`, `keluar`) otomatis menulis dan menghapus cookie sesi Next.js.
  * **Proteksi Injeksi Peran:** Kolom `user.additionalFields.role` bertipe `["PENGGUNA", "ADMIN"]` dengan `defaultValue: "PENGGUNA"`, `required: false`, dan **`input: false`** agar payload klien tidak pernah bisa menentukan peran saat pendaftaran (`/api/auth/sign-up/email` atau Server Action `daftar`).
  * **Route Handler Catch-All (`src/app/api/auth/[...all]/route.ts`):** Mengekspor `GET` dan `POST` melalui `toNextJsHandler(auth)`.
  * **Pembuatan Akun `ADMIN`:** Akun admin hanya dipromosikan dari sisi server/terminal menggunakan skrip **`prisma/jadikan-admin.ts`** (`PrismaPg` + `PrismaClient`), bukan dari formulir publik.
  * **Alur UI & Server Actions (`src/app/(auth)/`):**
    * `actions.ts`: `daftar`, `masuk`, dan `keluar` divalidasi dengan Zod (`SkemaDaftar`, `SkemaMasuk = SkemaDaftar.pick({ email: true, password: true })`), menangkap `isAPIError` dengan pesan netral (`"Pendaftaran gagal. Gunakan email lain."` dan `"Email atau kata sandi salah."`), serta memanggil `redirect("/dasbor")` / `redirect("/masuk")` di luar blok `try...catch`.
    * Halaman `/masuk` (`form-masuk.tsx`), `/daftar` (`form-daftar.tsx` dengan `autoComplete="new-password"`), serta tombol `TombolKeluar` di header aplikasi (`src/components/layout/Navbar.tsx`).

**Bukti Cookie Sesi `better-auth.session_token` (`HttpOnly`, `SameSite=Lax`) & Dasbor Terautentikasi:**

![Cookie sesi better-auth.session_token berstatus HttpOnly di DevTools Application](10-cookie-session.jpg)

---

## 2. Matriks Akses (`PENGGUNA`, `ADMIN`, & Kepemilikan `pemilikId`)

Model `Item` pada `prisma/schema.prisma` memiliki kolom relasi **`pemilikId String?`** (`pemilik User? @relation(fields: [pemilikId], references: [id], onDelete: Cascade)`, `@@index([pemilikId])`), sedangkan `User` memiliki `items Item[]`. Matriks berikut juga disalin ke `docs/keamanan.md`:

| Izin (`resource:aksi`) | Tamu | `PENGGUNA` | `ADMIN` | Penegakan Server |
| :--- | :---: | :---: | :---: | :--- |
| `item:baca-publik` (`GET /api/v1/items`, `/katalog`) | Ya | Ya | Ya | `daftarKatalogPublik()` (data publik non-sensitif) |
| `item:buat` (`buatItem` di `/dasbor`) | `401` / Redirect | Ya | Ya | `ambilSesi()` + `boleh(p, "item:buat")` + `pemilikId: p.id` |
| `item:hapus-milik` (`hapusItem`, `DELETE /api/v1/items/[id]`) | `401` | Ya (milik sendiri) / `404` (milik lain) | Ya (`204`) | `ambilSesi()` + `hapusItemMilik(p, id)` (`cakupanItem(p)`) |
| `item:kelola-semua` (`cakupanItem(p)` = `{}`) | `401` | `404` / `"Item tidak ditemukan."` | Ya | `boleh(p, "item:kelola-semua")` |
| `pengguna:lihat` (`GET /api/v1/pengguna`) | `401` | `403` | Ya (`200`) | `ambilSesi()` + `boleh(p, "pengguna:lihat")` |
| `pengguna:ubah-peran` (`role` signup & skrip admin) | Ditolak | Ditolak (`PENGGUNA`) | CLI server | `input: false` + `prisma/jadikan-admin.ts` |

* **Aturan Kepemilikan (`src/lib/otorisasi.ts` & `src/lib/layanan/item.ts`):** Fungsi `cakupanItem(p)` mengembalikan `{}` hanya bila `boleh(p, "item:kelola-semua")` (`ADMIN`), dan mengembalikan `{ pemilikId: p.id }` untuk `PENGGUNA`. Seluruh query baca/ubah/hapus item di dasbor dan `items/[id]` menggunakan filter tersebut agar mutasi lintas pengguna ditolak (`404 Not Found` / `"Item tidak ditemukan."`).

---

## 3. Penegakan di Server, `src/proxy.ts`, dan Pengujian Cookie Palsu

### Daftar Penegakan Sisi Server

| Komponen / Endpoint | Lapisan Pemeriksaan Sesi | Pemeriksaan Izin & Kepemilikan | Perilaku Penolakan |
| :--- | :--- | :--- | :--- |
| `src/app/dasbor/page.tsx` | `sesiWajib()` (`src/lib/dal.ts`) di dalam `<Suspense>` | `daftarItemMilik(sesi)` (`where: cakupanItem(sesi)`) | Tanpa sesi / cookie palsu $\to$ `redirect("/masuk")` |
| `src/app/dasbor/actions.ts` (`buatItem`) | `ambilSesi()` (`cache()` + `auth.api.getSession`) | `boleh(p, "item:buat")`, `pemilikId` dipaksa `p.id` | `"Silakan masuk terlebih dahulu."` / `"Akses ditolak."` |
| `src/app/dasbor/actions.ts` (`hapusItem`) | `ambilSesi()` + Zod `id > 0` | `hapusItemMilik(p, id)` (`deleteMany` + `cakupanItem(p)`) | Gagal / IDOR $\to$ `{ pesan: "Item tidak ditemukan." }` |
| `DELETE` & `PATCH` `/api/v1/items/[id]` | `ambilSesi()` | `hapusItemMilik(p, id)` / `ubahItemMilik(p, id)` | Tanpa sesi `401`; milik orang lain / tidak ada `404` (`application/problem+json`) |
| `GET /api/v1/pengguna` | `ambilSesi()` | `boleh(p, "pengguna:lihat")` (`ADMIN` saja) | Tanpa sesi `401`; `PENGGUNA` `403`; `ADMIN` `200` |
| `/katalog/tambah`, `/kunci`, `/keamanan` | `bacaSesi()` / `wajibSesi()` (`src/lib/sesi.ts`) | RBAC peran (`OPERATOR`, `FORENSIC`, `ADMIN`) | Redirect `/masuk` atau UI `403` |

### Peran Optimistik Proxy (`src/proxy.ts`) & Pengujian Cookie Palsu
* **Mengapa di `src/proxy.ts`:** Karena proyek ini menggunakan struktur folder `src/` (`src/app/...`), Next.js 16 memuat file proxy di **`src/proxy.ts`** (terverifikasi `ƒ Proxy (Middleware)` pada output `next build`). `config.matcher` mencakup `["/dasbor/:path*", "/admin/:path*", "/katalog/tambah", "/kunci", "/keamanan"]` dan mengecualikan `/masuk`, `/daftar`, serta `/api/auth`.
* **Pengujian Tanpa Cookie vs Cookie Palsu (Merujuk CVE-2025-29927):**
  1. `GET /api/auth/get-session` tanpa cookie mengembalikan `null`.
  2. `GET /dasbor` tanpa cookie dihentikan di lapisan proxy dengan **`HTTP/1.1 307 Temporary Redirect`** (`location: /masuk`).
  3. `GET /dasbor` dengan cookie palsu (`better-auth.session_token=cookie-palsu-tidak-sah`) lolos dari pengecekan optimistik `getSessionCookie(request)` di `src/proxy.ts` (`HTTP/1.1 200 OK` kerangka shell), **namun tetap ditolak oleh DAL `sesiWajib()` di server** karena verifikasi ke tabel `session` gagal sehingga Next.js memancarkan `NEXT_REDIRECT;replace;/masuk;307;`. Hal ini membuktikan `proxy.ts` hanya bersifat optimistik dan pertahanan sesungguhnya berada pada DAL (`src/lib/dal.ts`), sejalan dengan mitigasi **CVE-2025-29927**.

![Pengujian cookie palsu di DevTools Network (dasbor melewati proxy lalu dialihkan ke /masuk oleh DAL)](10-cookie-palsu.jpg)

---

## 4. Bukti Uji Akses Tidak Sah, Regresi IDOR, & `curl`

### Tabel Skenario Pengujian Otomatis (`tests/api/akses-item.test.ts` & `tests/aksi/hapus-item.test.ts`)

| Endpoint / Action | Skenario | Harapan | Hasil Aktual | Status |
| :--- | :--- | :--- | :--- | :---: |
| `DELETE /api/v1/items/[id]` | Tanpa sesi (`null`) | `401 Unauthorized` | `401` (`application/problem+json`) | **LULUS** |
| `DELETE /api/v1/items/[id]` | Pengguna lain B (`PENGGUNA_B`) / IDOR | `404 Not Found` | `404` (`application/problem+json`) | **LULUS** |
| `DELETE /api/v1/items/[id]` | Pemilik sah A (`PENGGUNA_A`) | `204 No Content` | `204` | **LULUS** |
| `DELETE /api/v1/items/[id]` | `ADMIN` (*bypass* kepemilikan) | `204 No Content` | `204` | **LULUS** |
| `GET /api/v1/pengguna` | Tanpa sesi (`null`) | `401 Unauthorized` | `401` | **LULUS** |
| `GET /api/v1/pengguna` | `PENGGUNA_A` | `403 Forbidden` | `403` | **LULUS** |
| `GET /api/v1/pengguna` | `ADMIN_UJI` | `200 OK` (daftar DTO minimal) | `200` (`>=3` akun) | **LULUS** |
| `hapusItem` (`FormData`) | Tanpa sesi (`null`) | Pesan tolak, sisa baris DB = `1` | `"Silakan masuk terlebih dahulu."`, sisa = `1` | **LULUS** |
| `hapusItem` (`FormData`) | Pengguna lain B (`PENGGUNA_B`) / IDOR | `"Item tidak ditemukan."`, sisa = `1` | `"Item tidak ditemukan."`, sisa = `1` | **LULUS** |
| `hapusItem` (`FormData`) | Pemilik sah A (`PENGGUNA_A`) | `"Item berhasil dihapus."`, sisa = `0` | `"Item berhasil dihapus."`, sisa = `0` | **LULUS** |

**Keluaran `npx vitest run` (43 dari 43 Uji Lulus di `produk_test`):**
```text
 ✓ tests/api-and-security.test.ts (15 tests)
 ✓ tests/api/items-id.test.ts (6 tests)
 ✓ tests/api/items.test.ts (6 tests)
 ✓ tests/api/akses-item.test.ts (7 tests)
 ✓ tests/eksternal/cuaca.test.ts (4 tests)
 ✓ tests/aksi/hapus-item.test.ts (3 tests)
 ✓ tests/api/cuaca.test.ts (2 tests)

 Test Files  7 passed (7)
      Tests  43 passed (43)
```

![Hasil eksekusi npx vitest run dan npx tsc --noEmit di terminal](10-vitest-dan-lint.jpg)

**Keluaran Uji Regresi IDOR (`cakupanItem` di `src/lib/otorisasi.ts` diubah sementara menjadi `{}`):**
```text
 FAIL tests/aksi/hapus-item.test.ts > hapusItem: pengguna lain B (IDOR) -> 'Item tidak ditemukan.'
 AssertionError: expected 'Item berhasil dihapus.' to be 'Item tidak ditemukan.'
 - Expected: "Item tidak ditemukan."
 + Received: "Item berhasil dihapus."

 FAIL tests/api/akses-item.test.ts > DELETE /api/v1/items/[id]: pengguna lain B (IDOR) -> 404
 AssertionError: expected 204 to be 404
 - Expected: 404
 + Received: 204

 Test Files  2 failed (2)
      Tests  2 failed | 8 passed (10)
```
*(Setelah `cakupanItem` dikembalikan, seluruh 7 berkas uji dan 43 tes kembali lulus 100%, serta `npx tsc --noEmit` dan `npm run lint` bersih tanpa error.)*

**Keluaran `curl -i GET /api/v1/pengguna` (401, 403, 200) & Uji Injeksi `role=ADMIN` (tanpa secret/cookie asli):**
```http
=== Tanpa Cookie (401) ===
HTTP/1.1 401 Unauthorized
content-type: application/problem+json; charset=utf-8
{"type":"https://robot-fleet.local/problems/unauthorized","title":"Autentikasi diperlukan","status":401,"detail":"Sesi tidak ditemukan atau sudah kedaluwarsa. Silakan masuk terlebih dahulu.","instance":"/api/v1/pengguna"}

=== Cookie Sesi PENGGUNA (403) ===
HTTP/1.1 403 Forbidden
content-type: application/problem+json; charset=utf-8
{"type":"https://robot-fleet.local/problems/forbidden","title":"Akses ditolak","status":403,"detail":"Akses ditolak: hanya peran ADMIN yang dapat melihat daftar pengguna.","instance":"/api/v1/pengguna"}

=== Cookie Sesi ADMIN (200) ===
HTTP/1.1 200 OK
content-type: application/json
{"data":[{"id":"uemKbfk9Mllq2uruLHIhNCWy5mQdu2Ok","name":"Akun A","email":"a@contoh.test","role":"PENGGUNA"},{"id":"kRNDI3GwBl3iCPmm5j8D0qe6lBt5sxka","name":"Akun Admin","email":"admin@contoh.test","role":"ADMIN"}]}

=== Uji Injeksi "role": "ADMIN" saat POST /api/auth/sign-up/email ===
HTTP/1.1 200 OK
{"token":"<TOKEN_DIREDACT>","user":{"name":"Penyerang","email":"injeksi@contoh.test","role":"PENGGUNA","id":"b0rHeTVPYuUTvt6vhWm611hHKWd4tbmC"}}
```
*(Peran pengguna injeksi dipaksa menjadi `"PENGGUNA"`, tidak menjadi `"ADMIN"`, dan akun uji injeksi telah dihapus kembali dari database.)*

![Keluaran curl.exe -i GET /api/v1/pengguna tanpa cookie mengembalikan 401 Problem Details](10-curl-pengguna.jpg)

---

## 5. Keputusan Teknis

1. **Mengapa Memilih Better Auth 1.x dibanding Auth.js v5:**
   Better Auth 1.x mendukung penuh Next.js 16.5 dan Prisma ORM 7 (`prismaAdapter`) secara *TypeScript-first*, langsung menyediakan hashing `scrypt`, sesi berbasis tabel PostgreSQL, `nextCookies()` untuk Server Actions, serta `additionalFields` dengan `input: false` untuk mencegah injeksi peran—tanpa kendala kompatibilitas versi beta atau penyusunan adapter manual seperti pada Auth.js v5.
2. **Mengapa Memilih Status `404` dibanding `403` untuk Akses `Item` Milik Pengguna Lain:**
   Mengembalikan **`404 Not Found`** (atau pesan `"Item tidak ditemukan."` di Server Action) saat pengguna `B` mencoba membaca, mengubah, atau menghapus item milik pengguna `A` mencegah kebocoran informasi mengenai keberadaan ID (*resource enumeration*). Penyerang tidak dapat membedakan apakah `id=42` memang tidak ada atau ada tetapi dimiliki orang lain, sementara untuk endpoint administratif yang tidak berbasis objek per pengguna seperti `GET /api/v1/pengguna`, status **`403 Forbidden`** tetap dipakai untuk menunjukkan kurangnya hak peran `ADMIN`.

---

## 6. Kendala dan Penyelesaian

1. **`import "server-only"` saat Menjalankan `npx auth@latest generate`:** CLI Better Auth gagal membaca `src/lib/auth.ts` karena `src/lib/prisma.ts` mengimpor `server-only`. Diselesaikan dengan melepas sementara baris tersebut selama CLI berjalan, lalu langsung mengembalikannya begitu model Prisma selesai dibuat.
2. **Penempatan `src/proxy.ts` pada Proyek Berstruktur `src/`:** Ketika `proxy.ts` diletakkan di root proyek sementara App Router berada di `src/app/`, Next.js 16 tidak mendaftarkan middleware proxy (`next build` tidak menampilkan `ƒ Proxy`). Diselesaikan dengan menghapus `src/middleware.ts` lama dan memindahkan proxy ke `src/proxy.ts`, sehingga `GET /dasbor` tanpa cookie kembali mengirim `HTTP/1.1 307 -> /masuk`.
3. **Benturan Rute `/masuk` dengan Route Group `(auth)`:** Halaman `/masuk` dari modul sebelumnya (`src/app/masuk/page.tsx`) bentrok dengan `src/app/(auth)/masuk/page.tsx` dan memicu referensi tipe lama `.next/dev/types/validator.ts`. Diselesaikan dengan memindahkan rute ke `src/app/(auth)/masuk/`, menghapus direktori `src/app/masuk/`, memperbarui impor di `FormMasuk.tsx` dan `katalog/tambah/page.tsx`, serta menjalankan `npx next typegen`.

---

## 7. Catatan Pemanfaatan AI

* **Alat AI:** Antigravity AI Agent
* **Bagian yang Dibantu:**
  1. Konfigurasi `better-auth@1.7.30` (`src/lib/auth.ts`), handler `/api/auth/[...all]`, pembaruan skema Prisma (`User`, `Session`, `Account`, `Verification`, serta `Item.pemilikId`), dan skrip `prisma/jadikan-admin.ts`.
  2. Pembuatan Server Actions & antarmuka `(auth)/masuk`, `(auth)/daftar`, `TombolKeluar`, modul `src/lib/otorisasi.ts`, `src/lib/dal.ts`, `src/proxy.ts`, layanan `src/lib/layanan/item.ts`, halaman `/dasbor`, endpoint `/api/v1/pengguna`, dan pembaruan `/api/v1/items/[id]`.
  3. Penyusunan suite uji `tests/data-uji.ts`, `tests/api/akses-item.test.ts`, `tests/aksi/hapus-item.test.ts`, uji regresi IDOR, serta penyusunan `docs/praktikum/modul-10.md` dan pembaruan `docs/keamanan.md`.
* **Cara Verifikasi:** Menjalankan dan mengamati langsung seluruh keluaran di terminal: `npx tsc --noEmit` (0 error), `npm run lint` (0 error), `npx vitest run` (`7/7` file, `43/43` tes lulus), uji regresi `cakupanItem` (`2/2` skenario IDOR gagal sesuai harapan lalu pulih), `npm run build` (`35/35` halaman + `ƒ Proxy (Middleware)`), uji HTTP `curl` (`401`, `403`, `200`, injeksi `role=ADMIN`, cookie palsu), serta verifikasi validitas OpenAPI dan skrip regresi proyek.
