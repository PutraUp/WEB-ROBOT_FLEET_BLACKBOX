# Dokumentasi Pengumpulan Tugas 3 (`v0.3`) — Kriptografi Kunci Publik & Manajemen Kunci

**Produk Digital:** Robot Fleet Black Box & Inventory (`PutraUp/WEB-ROBOT_FLEET_BLACKBOX`)  
**Tag GitHub:** `v0.3`  

---

## 1. Penunjuk Berkas Bagian A & Bagian B (Untuk Kolom Teks Daring)

* **Bagian A (Integrasi Kunci Publik Ed25519 pada Alur Utama Penandatanganan & Verifikasi Laporan Forensik AGV):**
  * Mesin Tanda Tangan & Verifikasi Ed25519 + Registri Sidik Jari SHA-256: [`src/lib/crypto/public-key.ts`](../src/lib/crypto/public-key.ts)
  * API Route Handler Terintegrasi PostgreSQL (`AGV-01`..`AGV-04`): [`src/app/api/v1/crypto/public-key/route.ts`](../src/app/api/v1/crypto/public-key/route.ts)
  * Antarmuka UI Alur Utama (`/kunci`): [`src/components/crypto/PublicKeyVaultStudio.tsx`](../src/components/crypto/PublicKeyVaultStudio.tsx) & [`src/app/kunci/page.tsx`](../src/app/kunci/page.tsx)
  * Tabel Peran Kunci & Diagram Alur Data (A2): [`KEPUTUSAN.md`](../KEPUTUSAN.md) (Bagian 6)
  * Uji Otomatis Bagian A (7 Skenario: 4 Positif + 3 Negatif): [`scripts/test-tugas3.ts`](../scripts/test-tugas3.ts) (`npm run test:tugas3`)

* **Bagian B (Fitur Manajemen Siklus Hidup Kunci & Penanganan Kompromi):**
  * Rancangan Fitur, Analisis Alternatif, Konsekuensi, Pemicu Peninjauan Ulang, & Bukti Ukuran/Benchmark (B1–B3): [`KEPUTUSAN.md`](../KEPUTUSAN.md) (Bagian 7)
  * Implementasi Key Vault Terenkripsi AES-256-GCM (*Generate, Store Encrypted, Rotate, Revoke, Compromise Lockdown*): [`src/lib/crypto/public-key.ts`](../src/lib/crypto/public-key.ts) & [`src/lib/crypto/vault-store.ts`](../src/lib/crypto/vault-store.ts)
  * Uji Fitur Bagian B (Penyimpanan Terenkripsi, Rotasi, Pencabutan, & Bukti Sebelum/Sesudah Penanganan Kompromi): [`scripts/test-tugas3.ts`](../scripts/test-tugas3.ts) (`npm run test:tugas3`)

* **Log AI & Keamanan Rahasia:**
  * Catatan Pemanfaatan AI: [`AI_LOG.md`](../AI_LOG.md)
  * Konfigurasi Anti-Secret: `.gitignore` mengabaikan `.env`, `.env.local`, dan `.runtime-keystore.local.json`.

---

## 2. Keluaran Pengujian Otomatis (`npm run test:tugas3`)

```text
=== PENGUJIAN TUGAS 3 (v0.3): KUNCI PUBLIK Ed25519 & MANAJEMEN KUNCI ===

[PASS] Bagian A1 (Positif 1): Pembangkitan kunci Ed25519 & verifikasi sidik jari SHA-256 registri
[PASS] Bagian A2 (Positif 2): Sign & Verify laporan forensik AGV-01 via Ed25519 berhasil
[PASS] Bagian A3 (Positif 3): Tanda tangan unit berbeda (AGV-01) terverifikasi terpisah
[PASS] Bagian A4 (Positif 4): Registri publik tidak membocorkan kunci privat / amplop enkripsi
[PASS] Bagian A5 (Negatif 1): Manipulasi isi laporan ditolak fail-closed (INVALID_SIGNATURE)
[PASS] Bagian A6 (Negatif 2): Verifikasi memakai keyId/kunci publik lain ditolak fail-closed
[PASS] Bagian A7 (Negatif 3): Signature acak & sidik jari tidak cocok ditolak fail-closed
[PASS] Bagian B1 (Penyimpanan At-Rest): Private key terenkripsi AES-256-GCM & menolak master key salah
[PASS] Bagian B2 (Rotasi Kunci): Kunci lama ROTATED ditolak untuk sign, kunci baru v2 ACTIVE valid
[PASS] Bagian B3 (Pencabutan Kunci - Negatif): Dokumen dari kunci REVOKED ditolak (REVOKED_KEY_REJECTED)
[PASS] Bagian B4 (Penanganan Kompromi Sebelum vs Sesudah): Sebelumnya lolos, sesudah ditolak COMPROMISED_KEY_REJECTED & kunci v3 terbit

--- METRIK PENGUKURAN NYATA (UNTUK KEPUTUSAN.md) ---
Ukuran Kunci Publik SPKI (Ed25519) : 44 bytes (raw key 32 bytes)
Ukuran Tanda Tangan Ed25519        : 64 bytes (88 char Base64)
Waktu Penandatanganan + Dekripsi   : 1.364 ms
Waktu Verifikasi + Cek Registri    : 0.610 ms
Total Event Audit Tercatat         : 22 peristiwa

RINGKASAN TUGAS 3: 11 LULUS, 0 GAGAL (Total: 11)
```
