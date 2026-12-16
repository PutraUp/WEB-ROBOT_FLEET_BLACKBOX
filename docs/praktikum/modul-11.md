# Dokumen Teknis Modul 11 — Laboratorium Keamanan Aplikasi Web (OWASP Top 10:2025)

**Nama / NIM**   : Alwisyah Putra / 105224052  
**Repositori**   : `https://github.com/PutraUp/WEB-ROBOT_FLEET_BLACKBOX.git`  
**Branch Kerja** : `praktikum/modul-11` *(dibuat dari `modul-10`, lanjutan Modul 10)*  
**Stack**        : Node.js `v24.21.0`, Next.js `16.5.0`, `better-auth@1.7.30`, `@prisma/client@7.10.1`, PostgreSQL 18, Vitest `5.1.2`

---

## 1. Persiapan Lingkungan & Akun Sintetis

1. **Branch & Isolasi Bukti/Cookie:**
   - Branch kerja `praktikum/modul-11` dibuat dari `modul-10` agar seluruh implementasi Better Auth dan kolom kepemilikan `Item.pemilikId` dari Modul 10 tetap tersedia.
   - Direktori `docs/bukti/` disiapkan untuk menyimpan bukti *sebelum* dan *sesudah* audit, sedangkan `.lab/` ditambahkan ke `.gitignore` agar berkas cookie sesi tidak pernah masuk ke repositori Git.
2. **Akun Sintetis Pengujian (`@contoh.test` via `/api/auth/sign-up/email`):**
   - **Ani** (`ani@contoh.test`, peran `PENGGUNA`) — pemilik item `id=16` (`"Sensor Ultrasonik Ani Aktif"`, `tersedia: true`) dan item `id=17` (`"Modul Radio Ani Cadangan"`, `tersedia: false`).
   - **Budi** (`budi@contoh.test`, peran `PENGGUNA`) — pengguna uji lintas pemilik untuk simulasi IDOR.
   - **Admin** (`admin@contoh.test`, dipromosikan ke `ADMIN` melalui `prisma/jadikan-admin.ts`) — penguji bypass cakupan admin.

---

## 2. Bagian 1 — A01:2025 Broken Access Control (IDOR + Bypass Admin)

### Reproduksi Sebelum Mitigasi (`docs/bukti/a01-sebelum.txt`)
* Pada simulasi kerentanan di `PATCH /api/v1/items/[id]` (`src/app/api/v1/items/[id]/route.ts`), endpoint hanya memanggil `ambilSesi()` lalu mengeksekusi `prisma.item.update({ where: { id }, data })` tanpa menyaring `pemilikId`.
* Ketika Budi (`.lab/budi.txt`) mengirim `PATCH /api/v1/items/16` (`{"judul":"Diubah Budi IDOR Test"}`), server membalas **`HTTP/1.1 200 OK`** dan mengubah judul item milik Ani (tersimpan di [`docs/bukti/a01-sebelum.txt`](../bukti/a01-sebelum.txt)). Judul kemudian segera dipulihkan sebelum mitigasi.

### Mitigasi & Pencatatan Kejadian Keamanan
1. **Validasi Ketat Zod (`src/app/api/v1/items/[id]/route.ts` & `src/lib/skema.ts`):**
   - Parameter `id` divalidasi dengan `z.coerce.number().int().positive()` (mengembalikan **`422`** `application/problem+json` bila tidak valid).
   - Body request divalidasi memakai **`z.strictObject(...)`** pada `skemaItemPatch` sehingga field asing seperti `pemilikId` ditolak dengan status **`422`**.
2. **Cakupan Dinamis & `updateMany`:**
   - `const cakupan = p.peran === "ADMIN" ? {} : { pemilikId: p.id };`
   - Mutasi memakai `prisma.item.updateMany({ where: { id: id.data, ...cakupan }, data: data.data })`.
   - Jika `hasilUpdate.count === 0`, server memanggil `catatKejadian("akses_ditolak", { userId: p.id, itemId: id.data, rute: "PATCH /api/v1/items/[id]" })` pada [`src/lib/security/kejadian.ts`](../../src/lib/security/kejadian.ts) lalu mengembalikan **`404 Not Found`** agar eksistensi ID milik pengguna lain tidak bocor.
3. **Verifikasi Sesudah Mitigasi (`docs/bukti/a01-sesudah.txt` & `tests/api/item-idor.test.ts`):**
   - `curl` Budi (`PATCH /api/v1/items/16`) sekarang ditolak **`HTTP/1.1 404 Not Found`** ([`docs/bukti/a01-sesudah.txt`](../bukti/a01-sesudah.txt)), sedangkan Ani dan Admin tetap mendapat **`200 OK`**.
   - Unit test Vitest [`tests/api/item-idor.test.ts`](../../tests/api/item-idor.test.ts) (mock `server-only`, `@/lib/dal`, `@/lib/prisma`) memverifikasi 4 skenario (`401`, Budi `404` dengan `pemilikId: "u-budi"`, Admin `200` tanpa `pemilikId`, dan penolakan `422` `z.strictObject` + `id` negatif) dan seluruhnya **LULUS**.

![Perbandingan bukti A01 IDOR sebelum (200 OK) dan sesudah mitigasi (404 Not Found)](11-a01-idor-sebelum-sesudah.jpg)

---

## 3. Bagian 2 — A05:2025 Injection (SQL Injection & Stored XSS)

### A. SQL Injection pada `GET /api/v1/items?q=` (`src/lib/dal/item.ts`)
1. **Sebelum Mitigasi (`docs/bukti/a05-sql-sebelum.txt`):**
   - Fungsi `cariItemPublik(q)` sempat dibuat memakai `prisma.$queryRawUnsafe` dengan interpolasi `'%${q}%'` dan filter `tersedia = true`.
   - Pengujian `curl -s -G --data-urlencode "q=%' OR 1=1-- " http://localhost:3000/api/v1/items` membocorkan **5 item sekaligus**, termasuk item **`tersedia: false`** (`id=3` dan `id=17` `"Modul Radio Ani Cadangan"` milik Ani) pada [`docs/bukti/a05-sql-sebelum.txt`](../bukti/a05-sql-sebelum.txt).
2. **Sesudah Mitigasi (`docs/bukti/a05-sql-sesudah.txt`):**
   - Diganti menjadi `prisma.item.findMany` berparameter dengan `tersedia: true`, filter `contains: q, mode: "insensitive"`, `take: 50`, serta validasi `q: z.string().trim().max(50).optional()` pada `skemaQueryItem`.
   - Pengujian payload yang sama menghasilkan array kosong **`"data": []`** (`total: 0`) pada [`docs/bukti/a05-sql-sesudah.txt`](../bukti/a05-sql-sesudah.txt).

![Perbandingan SQL Injection sebelum (item tersedia=false bocor) dan sesudah mitigasi (array kosong)](11-a05-sql-sebelum-sesudah.jpg)

### B. Stored XSS pada `/katalog/[id]` (`src/app/katalog/[id]/page.tsx`)
1. **Sebelum Mitigasi (`docs/bukti/a05-xss-sebelum.txt`):**
   - Payload `<img src=x onerror="alert('XSS-Modul11-A05')">` disimpan ke deskripsi item `16` milik Ani dan dirender sementara melalui `dangerouslySetInnerHTML={{ __html: item.deskripsi }}`.
   - Respons server memancarkan elemen mentah `"dangerouslySetInnerHTML":{"__html":"Sensor jarak ultrasonik aktif \u003cimg src=x onerror=\"alert('XSS-Modul11-A05')\"\u003e"}` ([`docs/bukti/a05-xss-sebelum.txt`](../bukti/a05-xss-sebelum.txt)).

![Bukti Stored XSS sebelum mitigasi memicu dialog alert pada /katalog/16](11-a05-xss-sebelum.jpg)
2. **Sesudah Mitigasi (`docs/bukti/a05-xss-sesudah.txt`):**
   - `dangerouslySetInnerHTML` dihapus dan dikembalikan ke rendering JSX standar `{item.deskripsi}`.
   - Respons halaman `/katalog/16` merender payload sebagai string teks biasa (`"children":"Sensor jarak ultrasonik aktif \u003cimg src=x onerror=\"alert('XSS-Modul11-A05')\"\u003e"`) tanpa eksekusi skrip ([`docs/bukti/a05-xss-sesudah.txt`](../bukti/a05-xss-sesudah.txt)).
   - Pemeriksaan `git grep -n -E "dangerouslySetInnerHTML|queryRawUnsafe"` menghasilkan **0 temuan**.

![Bukti Stored XSS sesudah mitigasi menampilkan payload sebagai teks biasa tanpa alert](11-a05-xss-sesudah.jpg)

---

## 4. Hasil Verifikasi Akhir

| Pemeriksaan | Hasil |
| :--- | :--- |
| `npx vitest run` | **8 berkas uji lulus, 48 dari 48 tes LULUS** (termasuk `tests/api/item-idor.test.ts` dan skenario SQLi di `tests/api/items.test.ts`) |
| `npx tsc --noEmit` | **0 error** |
| `npm run lint` | **0 error** (10 warning pra-Next 16 pada berkas lama) |
| `git grep -n -E "dangerouslySetInnerHTML\|queryRawUnsafe" -- src/` | **0 baris rentan tersisa** (`0` di seluruh `src/`) |
| `npm run build` | **Berhasil (`35/35` halaman statis/PPR + `ƒ Proxy (Middleware)`)** |

![Hasil eksekusi npx vitest run (8 file, 48 dari 48 tes lulus)](11-vitest-dan-grep.jpg)
