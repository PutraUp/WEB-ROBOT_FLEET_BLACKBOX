# Bukti Eksekusi Modul 9 — Layanan Eksternal, Vitest, & Uji Mutasi

## 1. Keluaran `curl -i` GET `/api/v1/cuaca` (200 OK)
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

## 2. Keluaran `curl -i` GET `/api/v1/cuaca` (503 Service Unavailable dengan `CUACA_API_URL=https://api.open-meteo.invalid/v1/forecast`)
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

## 3. Bukti Uji Mutasi (Status `422` pada `unprocessableProblem` diubah sementara menjadi `400`)
```text
 ❯ tests/api/items.test.ts (6 tests | 2 failed) 201ms
   ✓ GET /api/v1/items mengembalikan 200 dengan 1 data sintetis 174ms
   ✓ GET /api/v1/items menolak filter kategori tidak sah dengan 400 Problem Details 4ms
   ✓ POST /api/v1/items mengembalikan 201, header Location, dan memanggil revalidateTag('item', 'max') 7ms
   ✓ POST /api/v1/items kasus galat (JSON rusak -> 400) tidak memanggil revalidateTag 3ms
   × POST /api/v1/items kasus galat (field wajib kosong -> 422) tidak memanggil revalidateTag 7ms
   × POST /api/v1/items kasus galat (kategori di luar pilihan enum -> 422) tidak memanggil revalidateTag 3ms

FAIL tests/api/items.test.ts > POST /api/v1/items kasus galat (field wajib kosong -> 422)
AssertionError: expected 400 to be 422 // Object.is equality
- Expected: 422
+ Received: 400

Test Files  3 failed | 2 passed (5)
     Tests  5 failed | 28 passed (33)
```

## 4. Verifikasi Basis Data Pengembangan (`fleet_blackbox_db`) Tetap Utuh
```text
 robots | items | logs
--------+-------+------
      4 |     3 |    2
(1 row)
```
