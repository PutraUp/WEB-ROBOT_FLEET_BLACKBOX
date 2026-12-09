# Dokumen Teknis Modul 9 — Konsumsi Layanan dan Pengujian API

**Nama / NIM**   : Alwisyah Putra / 105224052  
**Repositori**   : `https://github.com/PutraUp/WEB-ROBOT_FLEET_BLACKBOX.git`  
**Branch Kerja** : `praktikum/modul-09`  
**Mata Kuliah**  : Praktikum Pengembangan Aplikasi Web (Pekan 9)

---

## 1. Layanan Eksternal

* **Nama Layanan:** Open-Meteo Forecast Weather API
* **URL Dokumentasi:** `https://open-meteo.com/en/docs`
* **Data yang Diambil:** Suhu udara permukaan terkini (`current=temperature_2m`) beserta stempel waktu (`time`) untuk koordinat default kawasan kampus/gudang (`lat = -6.23`, `lon = 106.78`, `timezone = Asia/Jakarta`).
* **Ketentuan Pemakaian:** Gratis untuk penggunaan non-komersial dan riset/pendidikan tanpa kewajiban kunci API (*rate limit* wajar sekitar 10.000 permintaan/hari; batas pemakaian komersial memerlukan langganan berbayar).
* **Environment Variables (Tanpa Nilai Rahasia):**
  * `DATABASE_URL` — string koneksi PostgreSQL (Prisma ORM 7)
  * `CUACA_API_URL` — endpoint dasar Open-Meteo Weather API (hanya dibaca di server, tanpa awalan `NEXT_PUBLIC_`)
  * `CUACA_API_KEY` — disiapkan sebagai komentar opsional jika kelak beralih ke layanan berkunci

**Isi Berkas `.env.example`:**
```dotenv
# Koneksi Database PostgreSQL (Prisma ORM 7)
DATABASE_URL=

# Integrasi Layanan Eksternal Cuaca (Modul 9 - Open-Meteo, tanpa API key)
CUACA_API_URL=
CUACA_API_KEY=
```
*(Template lengkap juga menyimpan deklarasi `AEAD_MASTER_KEY_HEX`, `DEMO_EMAIL`, `DEMO_KATA_SANDI`, `SYNTHETIC_*_PASSWORD`, `SESSION_SECRET`, dan konfigurasi Open-Meteo Air Quality tanpa nilai rahasia; `.gitignore` menyertakan baris `!.env.example` di bawah `.env*` serta mengabaikan `.env.local` dan `.env.test`.)*

* **Timeout, Validasi, & Fallback (`src/lib/eksternal/cuaca.ts`):**
  * Baris pertama memakai `import "server-only";` sehingga build gagal bila modul terimpor ke Client Component.
  * Pemanggilan `fetch(url, { signal: AbortSignal.timeout(3000), cache: "no-store" })` dibatasi 3 detik (`TimeoutError`).
  * Memeriksa `res.ok` secara eksplisit (karena `fetch` tidak melempar pengecualian untuk status HTTP 429/5xx).
  * Memvalidasi respons JSON dengan Zod `skemaOpenMeteoCuaca.safeParse(raw)` (`{ current: { time: string, temperature_2m: number } }`).
  * Setiap kegagalan (`!res.ok`, `safeParse` gagal, atau error `catch` seperti `TimeoutError` / `TypeError`) dicatat via `console.error(...)` lalu mengembalikan `null` tanpa melempar galat.
  * Route Handler `GET /api/v1/cuaca` (`src/app/api/v1/cuaca/route.ts`) mengembalikan `Response.json(cuaca, { headers: { "Cache-Control": "no-store" } })` saat berhasil, atau `503 Service Unavailable` (`application/problem+json`) memakai helper `problemResponse()` saat `null`.

**Keluaran Nyata `curl -i GET /api/v1/cuaca` (Status 200 OK):**
```http
HTTP/1.1 200 OK
Vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding
cache-control: no-store
content-type: application/json
Date: Fri, 04 Dec 2026 08:59:41 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"suhuC":31.7,"waktu":"2026-12-04T15:45"}
```

**Keluaran Nyata `curl -i GET /api/v1/cuaca` (Status 503 dengan `CUACA_API_URL=https://api.open-meteo.invalid/v1/forecast`):**
```http
HTTP/1.1 503 Service Unavailable
Vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding
content-type: application/problem+json; charset=utf-8
Date: Fri, 04 Dec 2026 09:00:24 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"https://robot-fleet.local/problems/service-unavailable","title":"Service Unavailable","status":503,"detail":"Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat.","instance":"/api/v1/cuaca"}
```

---

## 2. Strategi Cache

**Konfigurasi `next.config.ts`:**
```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
```

**Klasifikasi Data Bersama vs Data Per Pengguna & Dinamis:**

| Jenis Data | Sumber / Fungsi | Di-cache? | Direktif & Profil `cacheLife` | `cacheTag` | Fungsi Pembatalan | Alasan Keamanan & Kesegaran |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| Daftar Robot AGV & Item Katalog Publik | `daftarKatalogPublik()` (`src/lib/layanan/katalog.ts`) | **Ya** | `"use cache"`, `cacheLife("hours")` | `"item"`, `"robot"` | `revalidateTag("item", "max")` & `revalidateTag("robot", "max")` pada handler `POST`/`PATCH`/`DELETE` dan Server Actions | Data bersama non-sensitif (`hmacKey` tidak diseleksi); mengurangi query DB berulang namun tetap invalidasi setelah mutasi |
| Data Sesi Pengguna & Otorisasi | `bacaSesi()` (`src/lib/sesi.ts`) | **Tidak** | Dibaca per permintaan di dalam `<Suspense>` | — | — | Data privat per pengguna (`cookies()` tidak boleh dibagikan lintas pengguna via cache bersama) |
| Suhu Sekitar Kampus (`Open-Meteo`) | `ambilCuaca()` (`src/lib/eksternal/cuaca.ts`) & `KartuCuaca` | **Tidak** | `cache: "no-store"` di dalam `<Suspense>` | — | — | Data eksternal *real-time* yang dapat gagal atau berubah setiap saat sehingga dialirkan terpisah |

**Hasil Pengamatan Empat Waktu `"Data diambil pukul"` (`/katalog`):**
1. Muat awal / muat ulang ke-1: `Data diambil pukul 13.53.28 WIB`
2. Muat ulang ke-2 dan ke-3 (tanpa mutasi): tetap `Data diambil pukul 13.53.28 WIB` (konsisten melayani dari `"use cache"`)
3. Muat ulang pertama setelah `PATCH /api/v1/items/1` (stale-while-revalidate): tetap `Data diambil pukul 13.53.28 WIB` (masih menampilkan entri lama sembari revalidasi latar belakang berjalan)
4. Muat ulang kedua setelah `PATCH /api/v1/items/1`: berubah menjadi `Data diambil pukul 13.53.34 WIB` (entri cache terbaru aktif)

---

## 3. Kondisi Antarmuka

Implementasi pada segmen `/katalog`:
* **`src/app/katalog/loading.tsx`:** Kerangka *skeleton* dengan `<main aria-busy="true">`, teks `<span className="sr-only">Memuat katalog…</span>`, serta blok header dan grid kartu `animate-pulse`.
* **`src/components/KartuCuaca.tsx` + `<Suspense>`:** Dibungkus `<Suspense fallback={<p ...>Memuat suhu kampus…</p>}>` tepat di bawah paragraf `"Data diambil pukul"` pada `src/app/katalog/page.tsx`. Jika `ambilCuaca()` mengembalikan `null`, komponen merender `<p role="status">` berbingkai amber berisi `"Data suhu kampus belum tersedia. Katalog tetap dapat digunakan."` sementara daftar armada dan item tetap berfungsi penuh.
* **`src/app/katalog/error.tsx`:** Client Component (`"use client"`) menerima `error: Error & { digest?: string }` dan `reset: retry`, mencatat `console.error("galat katalog", error.digest)`, merender `<main role="alert">` berjudul `"Katalog gagal dimuat"`, pesan `"Periksa koneksi Anda, lalu coba lagi."`, serta tombol `"Coba lagi"`.

**Tangkapan Layar Tiga Kondisi Antarmuka:**
* **Kondisi Memuat (`loading.tsx` / fallback `<Suspense>`):**
  ![Kondisi Memuat Katalog](./09-kondisi-memuat.jpg)
* **Kondisi Sebagian (`CUACA_API_URL` diarahkan ke `.invalid`, katalog tetap tampil dengan pesan `role="status"`):**
  ![Kondisi Sebagian Kartu Cuaca](./09-kondisi-sebagian.jpg)
* **Kondisi Galat (`error.tsx` saat halaman melempar error uji, sebelum menekan tombol "Coba lagi"):**
  ![Kondisi Galat Katalog](./09-kondisi-galat.jpg)

---

## 4. Pengujian API

Konfigurasi Vitest disimpan pada `vitest.config.mts` menggunakan `loadEnv(mode, process.cwd(), "")`, `fileParallelism: false`, dan `unstubGlobals: true` sehingga seluruh pengujian API terisolasi ke basis data **`produk_test`** (`.env.test`), sedangkan basis data pengembangan (`fleet_blackbox_db`: 4 robot, 3 item, 2 log) tetap utuh sebelum dan sesudah pengujian.

### Tabel Rencana & Hasil Uji API (Nilai Harapan dari `docs/api/openapi.yaml`)

| Endpoint (`docs/api/openapi.yaml`) | Skenario Uji | Status Harapan (OpenAPI) | Hasil Aktual | Berkas Uji |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/items` | Mengambil daftar 1 item sintetis | `200 OK` | `200`, panjang `data = 1` (**PASS**) | `tests/api/items.test.ts` |
| `GET /api/v1/items?kategori=...` | Filter query `kategori=tidak-valid` | `400 Bad Request` (`application/problem+json`) | `400 Problem Details` (**PASS**) | `tests/api/items.test.ts` |
| `POST /api/v1/items` | Input valid + token peran `OPERATOR` | `201 Created`, header `Location: /api/v1/items/{id}` | `201`, `Location` cocok, `revalidateTag("item", "max")` dipanggil (**PASS**) | `tests/api/items.test.ts` |
| `POST /api/v1/items` | JSON rusak (`{bukan-json`) | `400 Bad Request` (`application/problem+json`) | `400 Problem Details`, `revalidateTag` tidak dipanggil (**PASS**) | `tests/api/items.test.ts` |
| `POST /api/v1/items` | Field wajib kosong & kategori di luar enum | `422 Unprocessable Content` (`application/problem+json`) | `422 Problem Details`, `revalidateTag` tidak dipanggil (**PASS**) | `tests/api/items.test.ts` |
| `GET /api/v1/items/{id}` | ID ada vs ID tidak ada (`999999`) | `200 OK` / `404 Not Found` | `200` / `404` (**PASS**) | `tests/api/items-id.test.ts` |
| `PATCH /api/v1/items/{id}` | Update valid vs body kosong `{}` | `200 OK` / `422 Unprocessable Content` | `200` (+ `revalidateTag`) / `422` (**PASS**) | `tests/api/items-id.test.ts` |
| `DELETE /api/v1/items/{id}` | Hapus lalu GET ulang, serta hapus ID hilang | `204 No Content` → `404` / `404 Not Found` | `204` (+ `revalidateTag`) → `404` / `404` (**PASS**) | `tests/api/items-id.test.ts` |
| `GET /api/v1/cuaca` | Nilai tiruan valid vs `ambilCuaca()` mengembalikan `null` | `200` (`Cache-Control: no-store`) / `503` (`application/problem+json`) | `200` (`no-store`) / `503 Problem Details` (**PASS**) | `tests/api/cuaca.test.ts` |
| `GET/POST/PATCH/DELETE /api/v1/robots*`, `/environment`, `/incidents*`, `/auth/login`, `/security/siem` | CRUD robot, relasi `onDelete: Restrict` (`409`), logs, login (`200`/`401`), RBAC (`403`), & anti-IDOR (`403`) | `200`/`201`/`204`/`400`/`401`/`403`/`404`/`409`/`422`/`502`/`504` | Seluruh 15 skenario **PASS** | `tests/api-and-security.test.ts` |

**Keluaran `npm run test:run` (33 dari 33 Uji Lulus):**
```text
 ✓ tests/api-and-security.test.ts (15 tests) 509ms
 ✓ tests/api/items-id.test.ts (6 tests) 198ms
 ✓ tests/api/items.test.ts (6 tests) 195ms
 ✓ tests/eksternal/cuaca.test.ts (4 tests) 30ms
 ✓ tests/api/cuaca.test.ts (2 tests) 27ms

 Test Files  5 passed (5)
      Tests  33 passed (33)
```

**Keluaran `npx @redocly/cli lint docs/api/openapi.yaml` & `npm run lint`:**
* Redocly CLI (`npx --yes @redocly/cli lint docs/api/openapi.yaml`): `docs\api\openapi.yaml: validated in 63ms — Woohoo! Your API description is valid.` (0 error, 0 warning).
* ESLint (`npm run lint`): `0 errors` (10 warning pada berkas lama pra-Next 16).
* TypeScript (`npx tsc --noEmit`): 0 error (`exit code 0`).

**Ekspor Koleksi Postman (Format Collection v2.1 JSON):**  
[`docs/api/postman-modul-09.json`](../api/postman-modul-09.json) *(berisi 8 request: `POST /auth/login` dengan script penyimpan token otomatis, `GET /cuaca`, `GET/POST /items`, `GET/PATCH/DELETE /items/{id}`, dan `GET /robots/{id}`)*.

**Bukti Uji Mutasi (Sebelum vs Sesudah):**
* **Mutasi yang diterapkan:** Mengubah sementara `status: 422` menjadi `status: 400` pada helper `unprocessableProblem()` di `src/lib/api/problem.ts`.
* **Hasil saat mutasi aktif (`npm run test:run` — Gagal sesuai harapan):**
  ```text
  FAIL tests/api/items.test.ts > POST /api/v1/items kasus galat (field wajib kosong -> 422)
  AssertionError: expected 400 to be 422 // Object.is equality
  - Expected: 422
  + Received: 400

  Test Files  3 failed | 2 passed (5)
       Tests  5 failed | 28 passed (33)
  ```
* **Setelah mutasi dikembalikan (`status: 422` & `git diff src/lib/api/problem.ts` kosong):** Seluruh 5 berkas uji (`33/33` test) kembali lulus `100%`.

---

## 5. Keputusan Teknis

1. **Pemilihan Profil `cacheLife("hours")` pada Katalog Bersama:**
   Data inventaris `Item` dan daftar armada `Robot` dibaca jauh lebih sering daripada frekuensi perubahannya, namun tidak boleh kedaluwarsa terlalu lama bila ada mutasi. Profil `"hours"` memberi keseimbangan kinerja baca yang stabil di CDN/server cache sambil tetap langsung dapat diinvalidasi lewat tag saat mutasi terjadi.
2. **Pemilihan `revalidateTag(tag, "max")` dibanding `revalidateTag(tag, { expire: 0 })` atau `updateTag`:**
   Bentuk dua argumen `revalidateTag(tag, "max")` memakai semantik *stale-while-revalidate* (pengunjung tetap mendapat respons instan sementara cache diperbarui di latar belakang), dapat dipanggil dari Route Handler (`POST`/`PATCH`/`DELETE`), dan tidak memblokir respons API eksternal; sedangkan `revalidateTag(tag)` satu argumen sudah usang dan `updateTag` hanya tersedia untuk Server Actions.
3. **Teknik Tiruan (*Mocking* & *Stubbing*) pada Vitest:**
   * `vi.mock("server-only", () => ({}))` menonaktifkan penjaga runtime Next.js agar modul server (`cuaca.ts`, `prisma.ts`) dapat diimpor di Vitest Node.
   * `vi.stubGlobal("fetch", vi.fn(...))` mengganti `fetch` global agar unit test `ambilCuaca` berjalan deterministik tanpa ketergantungan jaringan nyata maupun kuota Open-Meteo.
   * `vi.mock("@/lib/eksternal/cuaca", ...)` mengisolasi Route Handler `GET /api/v1/cuaca` untuk memverifikasi kontrak `200` (`Cache-Control: no-store`) dan `503` secara terpisah.
   * `vi.mock("next/cache", ...)` menyediakan tiruan `revalidateTag`, `cacheLife`, dan `cacheTag` sekaligus membuktikan `revalidateTag("item", "max")` hanya dipanggil pada jalur sukses dan tidak pernah dipanggil pada cabang galat (`400`/`422`).

---

## 6. Kendala dan Penyelesaian

1. **Peningkatan ke Next.js 16.5.0 & Kebijakan `Cache Components`:** Proyek sebelumnya memakai Next.js `15.5.28` (`next.config.mjs`) dan `export const dynamic = "force-dynamic"` pada `/katalog` dan `/katalog/[id]`, yang tidak kompatibel dengan `cacheComponents: true` di Next.js 16. Diselesaikan dengan meningkatkan `next` & `eslint-config-next` ke `^16.5.0`, bermigrasi ke `next.config.ts` dengan `cacheComponents: true` serta `partialPrefetching: true`, menghapus `force-dynamic`, memindahkan pembacaan `cookies()` (`bacaSesi()`) dan `await params` ke dalam `<Suspense>`, serta mengganti `next lint` dengan flat config `eslint.config.mjs`.
2. **Isolasi Basis Data Uji `produk_test`:** Berkas pengujian Milestone 3 sebelumnya mengimpor `dotenv/config` secara langsung sehingga berisiko membaca `.env` pengembangan. Diselesaikan dengan memindahkan konfigurasi test ke `.env.test` (diabaikan `.gitignore`), menghapus `import "dotenv/config"` dari berkas uji agar `vitest.config.mts` (`loadEnv(mode, ...)`) mengarah penuh ke `produk_test`, dan memverifikasi baris tabel `fleet_blackbox_db` tetap tidak berubah (`4 robots, 3 items, 2 logs`).
3. **Kendala Pengujian Antarmuka & Autentikasi `PATCH`:** Saat mengambil tangkapan layar kondisi memuat di browser, throttling `3G` dan opsi `Disable cache` pada Chrome DevTools hanya memperlambat unduhan skrip klien sehingga *skeleton* `loading.tsx` tidak sempat tertangkap; hal ini diselesaikan dengan merender sementara `KatalogLoading` langsung di `src/app/katalog/page.tsx` lalu mengembalikannya (`git diff` bersih). Selain itu, karena endpoint mutasi `PATCH /api/v1/items/1` terproteksi autentikasi sesi, pengujian `PATCH` untuk memicu `revalidateTag("item", "max")` terlebih dahulu mengambil token Bearer dari `POST /api/v1/auth/login`.

---

## 7. Catatan Pemanfaatan AI

* **Alat AI:** Antigravity AI Agent
* **Ringkasan Perintah / Prompt yang Digunakan per Bagian:**
  1. *Konteks & Persiapan (Prompt 0–1):* Memeriksa struktur proyek, membuat branch `praktikum/modul-09`, meningkatkan Next.js 16 (`cacheComponents`), membuat database `produk_test`, `.env.test`, serta skrip `db:test`.
  2. *Layanan Eksternal (Prompt 2):* Mengimplementasikan `src/lib/eksternal/cuaca.ts` (`import "server-only"`, `AbortSignal.timeout(3000)`, validasi Zod, fallback `null`), endpoint `GET /api/v1/cuaca`, pembaruan `docs/api/openapi.yaml`, `.env.example`, dan verifikasi `curl -i` `200`/`503`.
  3. *Cache Components & Kondisi UI (Prompt 3–4):* Mengonfigurasi `next.config.ts`, membuat `src/lib/layanan/katalog.ts` (`"use cache"`, `cacheLife("hours")`, `cacheTag("item", "robot")`), memasang `revalidateTag(..., "max")` di handler & actions, serta membuat `KartuCuaca.tsx`, `loading.tsx`, dan `error.tsx`.
  4. *Pengujian Vitest, Uji Mutasi, & Dokumen Teknis (Prompt 5–8):* Menyusun `vitest.config.mts`, suite uji API (`items`, `items-id`, `cuaca`), suite uji layanan eksternal (`cuaca.test.ts`), menjalankan uji mutasi `422 -> 400`, serta menyusun `docs/praktikum/modul-09.md`.
* **Bagian yang Digunakan:** Kerangka kode layanan eksternal `cuaca.ts`, handler `/api/v1/cuaca`, konfigurasi `next.config.ts` & fungsi cache `katalog.ts`, komponen kondisi UI (`KartuCuaca.tsx`, `loading.tsx`, `error.tsx`), berkas uji Vitest, serta draf struktur dokumen teknis.
* **Cara Verifikasi:** Menjalankan langsung seluruh pemeriksaan dan mengamati keluarannya di terminal: `npx tsc --noEmit` (0 error), `npm run lint` (0 error), `npm run test:run` (33/33 lulus), `npx --yes @redocly/cli lint docs/api/openapi.yaml` (valid, 0 warning), `npm run build` (berhasil, `/katalog` bertanda `◐ Partial Prerender`), `curl -i` status `200` dan `503`, uji mutasi `422 -> 400`, pengecekan integritas `fleet_blackbox_db`, serta menjalankan kembali seluruh test regresi proyek (`test:crypto`, `test:modul05`, `test:milestone02`, `test:tugas3`, `test:sec03`).
