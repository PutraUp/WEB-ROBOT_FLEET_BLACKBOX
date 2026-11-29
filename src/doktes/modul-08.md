# Dokumen Teknis Modul 8 — RESTful API, OpenAPI, dan Problem Details

**Nama / NIM**   : Alwisyah Putra / [ISI NIM ANDA]  
**Repositori**   : `https://github.com/PutraUp/WEB-ROBOT_FLEET_BLACKBOX`  
**Branch Kerja** : `praktikum/modul-08`  
**Mata Kuliah**  : Praktikum Pengembangan Aplikasi Web (Pekan 8)  

---

## 1. Ringkasan Endpoint `/api/v1`

Mengacu pada skema aktual di `prisma/schema.prisma`, entitas berelasi 1:N dengan aturan `onDelete: Restrict` yang digunakan sebagai resource utama RESTful API adalah **`Robot`** (`prisma.robot`) beserta entitas anaknya **`BlackBoxLog`** (`prisma.blackBoxLog`). Selain itu, endpoint untuk entitas katalog **`Item`** (`prisma.item`, ID integer) turut disediakan agar konsisten dengan fitur Modul 5. Metode `PUT` sengaja tidak diimplementasikan (mengembalikan `405 Method Not Allowed`).

| No | Operasi | Metode & Path | Delegate Prisma | Kode Status | Berkas Handler |
|:--:|---|---|---|---|---|
| 1 | GET koleksi robot | `GET /api/v1/robots` | `prisma.robot.findMany` + `count` (`$transaction`) | `200`, `400`, `500` | `src/app/api/v1/robots/route.ts` |
| 2 | POST robot baru | `POST /api/v1/robots` | `prisma.robot.create` | `201` (`Location`), `400`, `409`, `422`, `500` | `src/app/api/v1/robots/route.ts` |
| 3 | GET detail robot | `GET /api/v1/robots/[id]` | `prisma.robot.findUnique` | `200`, `400`, `404`, `500` | `src/app/api/v1/robots/[id]/route.ts` |
| 4 | PATCH parsial robot | `PATCH /api/v1/robots/[id]` | `prisma.robot.update` | `200`, `400`, `404`, `409`, `422`, `500` | `src/app/api/v1/robots/[id]/route.ts` |
| 5 | DELETE robot | `DELETE /api/v1/robots/[id]` | `findUnique` (`_count.logs`) + `delete` | `204` (tanpa body), `400`, `404`, `409`, `500` | `src/app/api/v1/robots/[id]/route.ts` |
| 6 | GET relasi log robot | `GET /api/v1/robots/[id]/logs` | `prisma.robot.findUnique` + `select` `logs` | `200`, `400`, `404`, `500` | `src/app/api/v1/robots/[id]/logs/route.ts` |
| 7 | CRUD Item (koleksi & detail) | `GET/POST /api/v1/items`, `GET/PATCH/DELETE /api/v1/items/[id]` | `prisma.item.*` | `200`, `201`, `204`, `400`, `404`, `409`, `422`, `500` | `src/app/api/v1/items/...` |

---

## 2. Handler, Validasi Zod, dan Problem Details (RFC 9457)

* **Skema Zod (`src/lib/skema.ts`)**:
  * Skema form lama (`skemaItem`, `skemaMasuk`) dipertahankan utuh agar Server Action Modul 5 (`FormItem.tsx`) tetap bekerja normal.
  * Ditambahkan skema khusus API JSON: `skemaRobotPost`, `skemaRobotPatch` (menolak `{}` via `.refine()`), `skemaQueryRobot` (`halaman >= 1`, `batas` maksimal `50`), `skemaRobotId` (regex `^AGV-\d{2,4}$`), serta `skemaItemPost`, `skemaItemPatch`, `skemaQueryItem`, dan `skemaIdInt` (validasi integer 32-bit positif `1..2147483647`).
* **Helper Problem Details (`src/lib/api/problem.ts`)**:
  * Seluruh respons galat menggunakan header `Content-Type: application/problem+json; charset=utf-8` dan memuat `type`, `title`, `status`, `detail`, serta `instance` (dan `errors` untuk `422`).
  * `parseJsonBody()` memastikan JSON rusak/bukan objek mengembalikan `400 Bad Request`.
  * `parsePositiveIntId()` dan `parseRobotId()` memvalidasi `await context.params` sebelum menyentuh Prisma.

### Contoh Respons Galat Problem Details

**Kasus `400 Bad Request` (Body bukan JSON / `batas=500`):**
```http
HTTP/1.1 400 Bad Request
Content-Type: application/problem+json; charset=utf-8

{
  "type": "https://robot-fleet.local/problems/bad-request",
  "title": "Permintaan tidak valid",
  "status": 400,
  "detail": "Parameter batas maksimal 50",
  "instance": "/api/v1/robots"
}
```

**Kasus `422 Unprocessable Content` (Validasi Zod gagal, misal status robot/kategori tidak dikenal atau body PATCH `{}`):**
```http
HTTP/1.1 422 Unprocessable Content
Content-Type: application/problem+json; charset=utf-8

{
  "type": "https://robot-fleet.local/problems/validation-error",
  "title": "Validasi data gagal",
  "status": 422,
  "detail": "Muatan permintaan gagal melewati validasi skema.",
  "instance": "/api/v1/items",
  "errors": {
    "kategori": [
      "Kategori harus salah satu dari: energi, lingkungan, kampus"
    ]
  }
}
```

**Kasus `404 Not Found` (`id` tidak ditemukan / Prisma `P2025`):**
```http
HTTP/1.1 404 Not Found
Content-Type: application/problem+json; charset=utf-8

{
  "type": "https://robot-fleet.local/problems/not-found",
  "title": "Resource tidak ditemukan",
  "status": 404,
  "detail": "Robot dengan id \"AGV-99\" tidak ditemukan.",
  "instance": "/api/v1/robots/AGV-99"
}
```

**Kasus `409 Conflict` (Menghapus `Robot` yang masih memiliki `BlackBoxLog` dengan `onDelete: Restrict`):**
```http
HTTP/1.1 409 Conflict
Content-Type: application/problem+json; charset=utf-8

{
  "type": "https://robot-fleet.local/problems/conflict",
  "title": "Konflik integritas data",
  "status": 409,
  "detail": "Robot \"AGV-01\" tidak dapat dihapus karena masih memiliki 1 entri log black box (onDelete: Restrict).",
  "instance": "/api/v1/robots/AGV-01"
}
```

---

## 3. Spesifikasi OpenAPI 3.1.0

Kontrak API terdokumentasi di [`docs/api/openapi.yaml`](../../docs/api/openapi.yaml) beserta aturan linter di `redocly.yaml`:
* Menggunakan versi **OpenAPI 3.1.0**, `servers: [{ url: /api/v1 }]`, dan `security: []`.
* Memuat `operationId` unik dan `summary` pada setiap operasi, penggunaan `components` dan `$ref` (`RobotPublic`, `RobotDetail`, `BlackBoxLog`, `Item`, `PaginationMeta`, `ProblemDetails`), header `Location` pada respons `201`, dan `204` tanpa body.
* Validasi menggunakan `@redocly/cli` (`lint`) selesai dalam `67ms` tanpa error maupun warning (`Woohoo! Your API description is valid.`), dan dokumentasi HTML statis berhasil dibundel ke [`docs/api/index.html`](../../docs/api/index.html) (`305 KiB`).

![Hasil Redocly Lint dan Build Docs OpenAPI](08-redocly-lint-build.jpg)

---

## 4. Pengujian Manual, Prisma Studio, dan Verifikasi Tipe

Pengujian dijalankan langsung terhadap server lokal Next.js (`http://localhost:3000`) dan database PostgreSQL 18 (`fleet_blackbox_db`) setelah migrasi `20261127093351_init` dan `npx prisma db seed` dijalankan (`3 item, 4 robot, 2 log`).

### 4.1 Bukti Pengujian Live `curl.exe`

1. **Pengambilan Detail Item (`GET /api/v1/items/1` → `200 OK`)**

![Tangkapan Layar curl GET item 200 OK](08-curl-get-item-200.jpg)

2. **Pengambilan Data Relasi Black Box Log (`GET /api/v1/robots/AGV-01/logs` → `200 OK`)**

![Tangkapan Layar curl GET relasi logs 200 OK](08-curl-get-logs-200.jpg)

3. **Penanganan Galat Problem Details (`DELETE` berelasi → `409 Conflict` & ID invalid → `400 Bad Request`)**

![Tangkapan Layar curl Problem Details 409 dan 400](08-curl-problem-409-400.jpg)

### 4.2 Bukti Basis Data di Prisma Studio (`localhost:51212`)

1. **Tabel `robots` (`AGV-01` s.d. `AGV-04`)**

![Tangkapan Layar Prisma Studio Tabel robots](08-prisma-studio-robots.jpg)

2. **Tabel `items` (`id` `1` s.d. `3`)**

![Tangkapan Layar Prisma Studio Tabel items](08-prisma-studio-items.jpg)

### 4.3 Daftar 15 Skenario Uji `curl.exe`

| No | Skenario | Perintah `curl.exe` | Expected | Actual | Pass/Fail |
|:--:|---|---|---:|---:|:---:|
| 1 | `GET /robots?batas=2` | `curl.exe -i "http://localhost:3000/api/v1/robots?batas=2"` | `200` | `200` | **PASS** |
| 2 | `GET /robots?batas=500` | `curl.exe -i "http://localhost:3000/api/v1/robots?batas=500"` | `400` | `400` | **PASS** |
| 3 | `GET` detail valid | `curl.exe -i "http://localhost:3000/api/v1/robots/AGV-01"` | `200` | `200` | **PASS** |
| 4 | `GET` detail ID invalid (`abc`) | `curl.exe -i "http://localhost:3000/api/v1/robots/abc"` | `400` | `400` | **PASS** |
| 5 | `GET` detail ID tidak ada | `curl.exe -i "http://localhost:3000/api/v1/robots/AGV-99"` | `404` | `404` | **PASS** |
| 6 | `POST` valid (`AGV-05`) | `POST /api/v1/robots` (payload JSON valid `AGV-05`) | `201` + `Location` | `201` | **PASS** |
| 7 | `POST` JSON rusak | `POST /api/v1/robots` (body `"{rusak"`) | `400` | `400` | **PASS** |
| 8 | `POST` isi invalid | `POST /api/v1/robots` (field `name`, `hmacKey` terlalu pendek) | `422` | `422` | **PASS** |
| 9 | `PATCH` valid (`AGV-05`) | `PATCH /api/v1/robots/AGV-05` (`{"status":"ACTIVE","battery":90}`) | `200` | `200` | **PASS** |
| 10 | `PATCH {}` (body kosong) | `PATCH /api/v1/robots/AGV-05` (`{}`) & `PATCH /api/v1/items/1` (`{}`) | `422` | `422` | **PASS** |
| 11 | `DELETE` tanpa relasi (`AGV-05`) | `curl.exe -i -X DELETE "http://localhost:3000/api/v1/robots/AGV-05"` | `204` | `204` | **PASS** |
| 12 | `DELETE` ulang ID tersebut (`AGV-05`) | `curl.exe -i -X DELETE "http://localhost:3000/api/v1/robots/AGV-05"` | `404` | `404` | **PASS** |
| 13 | `DELETE` dengan relasi (`AGV-01`) | `curl.exe -i -X DELETE "http://localhost:3000/api/v1/robots/AGV-01"` | `409` | `409` | **PASS** |
| 14 | `GET` relasi log (`AGV-01`) | `curl.exe -i "http://localhost:3000/api/v1/robots/AGV-01/logs"` | `200` | `200` | **PASS** |
| 15 | `PUT` detail (method tidak diizinkan) & `OPTIONS` | `PUT` & `OPTIONS` ke `/api/v1/robots/AGV-01` | `405` / `Allow` | `405` / `Allow: DELETE, GET, HEAD, OPTIONS, PATCH` | **PASS** |

*Tambahan uji `/api/v1/items/1`*: `GET /api/v1/items/1` mengembalikan `200 OK` dengan data item `"Sensor Getaran Turbin"`.

**Ringkasan Hasil Uji:** **15 dari 15 skenario lulus (100%)**.

### 4.4 Verifikasi TypeScript (`tsc --noEmit`) & ESLint (`npm run lint`)

Pemeriksaan tipe statis dan linter selesai tanpa galat maupun peringatan (`No ESLint warnings or errors`):

![Hasil Verifikasi TypeScript dan ESLint](08-tsc-dan-eslint.jpg)

### 4.5 Rancangan Assertion Bruno / Thunder Client (Minimal 6 Kasus)
1. **GET Koleksi (`batas=2`)**: Assertion `res.status === 200` dan `res.body.data.length <= 2` serta `res.body.meta.batas === 2`.
2. **GET Koleksi (`batas=500`)**: Assertion `res.status === 400` dan `res.headers['content-type']` mengandung `application/problem+json`.
3. **POST Robot Valid (`AGV-05`)**: Assertion `res.status === 201` dan header `res.headers['location'] === '/api/v1/robots/AGV-05'`.
4. **PATCH Body Kosong (`{}`)**: Assertion `res.status === 422` dan `res.body.errors._form` ada.
5. **DELETE Robot Berelasi (`AGV-01`)**: Assertion `res.status === 409` dan `res.body.status === 409`.
6. **DELETE Robot Tanpa Relasi (`AGV-05`) + Ulang**: Assertion panggilan 1 `res.status === 204` (body kosong), panggilan 2 `res.status === 404`.

---

## 5. Keputusan Teknis

1. **Pemilihan `Robot` + `BlackBoxLog` dan `Item` pada `/api/v1`**: Pada `prisma/schema.prisma`, entitas `Robot` memiliki relasi 1:N dengan `BlackBoxLog` dengan aturan `onDelete: Restrict`, sehingga memenuhi seluruh kontrak relasi Modul 8 (termasuk `409 Conflict` saat `DELETE` dan `GET /robots/{id}/logs`). Sementara itu, `Item` tetap diekspos di `/api/v1/items` dengan validasi integer positif `1..2147483647`.
2. **Keamanan Respons API (`hmacKey` tidak diekspos)**: Pada seluruh kueri Prisma di `/api/v1/robots`, digunakan `select` eksplisit (`ROBOT_PUBLIC_SELECT`) agar field sensitif `hmacKey` tidak pernah bocor keluar lewat respons JSON API.
3. **Pemisahan `400` vs `422` vs `409`**: Sintaks JSON rusak, query di luar batas (`batas=500`), dan format ID salah mengembalikan `400 Bad Request`; JSON valid yang gagal di aturan bisnis Zod mengembalikan `422 Unprocessable Content`; pelanggaran `@unique` (`P2002`) dan relasi `onDelete: Restrict` (`P2003` / `_count.logs > 0`) mengembalikan `409 Conflict`.
4. **`params` Promise dan `PUT` 405**: Setiap Route Handler dinamis mendefinisikan `context: { params: Promise<{ id: string }> }` dan melakukan `await context.params` sebelum memvalidasi parameter. Handler `PUT` tidak diekspor sehingga Next.js otomatis merespons `405 Method Not Allowed` dan mengisi header `Allow` pada permintaan `OPTIONS`.

---

## 6. Catatan Pemanfaatan AI

* **Alat AI**: Antigravity Assistant.
* **Perintah Utama**: *"Terapkan Modul 8 RESTful API (Zod, Problem Details RFC 9457, endpoint koleksi, detail, relasi, OpenAPI 3.1, serta dokumentasi teknis) pada proyek tanpa merusak fitur/form lama dan tanpa mengubah schema Prisma."*
* **Bagian yang Dihasilkan / Dibantu**:
  * Penambahan skema Zod API di `src/lib/skema.ts` dan helper `src/lib/api/problem.ts`.
  * Pembuatan 5 berkas Route Handler di `src/app/api/v1/robots/...` dan `src/app/api/v1/items/...`.
  * Penyusunan spesifikasi OpenAPI 3.1.0 di `docs/api/openapi.yaml`, `redocly.yaml`, dan dokumen `docs/praktikum/modul-08.md`.
* **Galat yang Ditemukan dan Diperbaiki**:
  * Pemanggilan `.partial()` pada `skemaRobotPost` dan `skemaItemPost` mewarisi nilai `.default(...)` sehingga `PATCH {}` sempat lolos validasi dengan status `200`; diperbaiki dengan memisahkan `itemFields` dan `robotMutableFields` tanpa nilai default pada skema `PATCH` agar `{}` ditolak sebagai `422`.
  * Aturan Redocly `info-license` dan `info-license-strict` memicu peringatan pada draf awal `openapi.yaml`; diperbaiki dengan menambahkan `license: { name: MIT, identifier: MIT }`.
* **Cara Memverifikasi**:
  * Menjalankan `npx tsc --noEmit` dan `npm run lint` (`No ESLint warnings or errors`).
  * Menjalankan `npx @redocly/cli lint docs/api/openapi.yaml` (`validated in 67ms`, valid tanpa peringatan) dan `build-docs` ke `docs/api/index.html` (`305 KiB`).
  * Menjalankan 15 skenario live `curl.exe` + `GET /api/v1/items/1` terhadap PostgreSQL 18 (`fleet_blackbox_db`) serta memeriksa isi tabel `robots` dan `items` di Prisma Studio (`localhost:51212`).
