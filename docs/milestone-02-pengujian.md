# Dokumentasi Pengujian Milestone 2 (`v0.2`) — Integrasi Server Actions, Zod, dan PostgreSQL

**Produk:** Robot Fleet Black Box & Inventory (`PutraUp/WEB-ROBOT_FLEET_BLACKBOX`)  
**Tag Rilis:** `v0.2`  
**Skrip Uji Otomatis:** `npm run test:milestone02` (`scripts/test-milestone02.ts`)  

---

## 1. Pemodelan Data & Relasi (`prisma/schema.prisma`)

Database PostgreSQL 18 dikelola menggunakan **Prisma ORM 7.10.1** (`@prisma/adapter-pg`) dengan dua entitas utama yang saling berelasi **1:N** (plus entitas pendukung `Item`, `IncidentRecord`, `AuditLog`):

* **Entitas Induk — `Robot` (`robots`)**: `id` (`String` PK, format `AGV-XX`), `name`, `model`, `status`, `battery`, `zone`, `speed`, `hmacKey` (`@unique`), `currentTask`, `payloadWeight`, `checkpointHead`, `totalLogsCount`.
* **Entitas Anak — `BlackBoxLog` (`black_box_logs`)**: `id` (`Int` PK autoincrement), `robotId` (FK merujuk `Robot.id` dengan aturan **`onDelete: Restrict`**), `seq` (`@@unique([robotId, seq])`), `ts`, `prevMac`, `payload` (`Json`), `mac` (`@unique`).
* **Entitas Katalog — `Item` (`items`)**: `id` (`Int` PK), `judul` (`@unique`), `kategori`, `deskripsi`, `tersedia`.

---

## 2. Daftar Skenario Pengujian (12 Skenario — 8+ CRUD, 2 Relasi, 3 Validasi Server)

Seluruh pengujian dijalankan menggunakan data sintetis terhadap database PostgreSQL lokal (`fleet_blackbox_db`) melalui skrip `scripts/test-milestone02.ts` dan antarmuka `/katalog` + `/katalog/[id]`.

| No | Kategori | Tujuan Pengujian | Langkah Pengujian | Hasil yang Diharapkan | Hasil Aktual | Status |
|:--:|---|---|---|---|---|:---:|
| 1 | **CRUD Create (Robot)** | Memastikan pendaftaran unit robot baru tersimpan persisten di PostgreSQL | Mengisi form registrasi Robot di `/katalog` (atau `skemaRobotPost` + `prisma.robot.create` dengan `id: "AGV-98"`) | Unit `AGV-98` tersimpan di tabel `robots` dan tetap ada saat halaman dimuat ulang | Tersimpan di PostgreSQL (`createdRobot.id === 'AGV-98'`) | **LULUS** |
| 2 | **CRUD Read (Robot)** | Memastikan halaman katalog dan detail membaca data dari PostgreSQL | Membuka `/katalog` (`getRobotsAsync`) dan `/katalog/AGV-98` (`getRobotByIdAsync`) | Data unit tampil lengkap sesuai baris PostgreSQL tanpa *mock* statis | Data terbaca kembali (`name === 'Test-Runner-M2'`) | **LULUS** |
| 3 | **CRUD Update (Robot)** | Memastikan perubahan status, zona, dan baterai tersimpan persisten | Mengubah status menjadi `ACTIVE`, baterai `75`, zona `Zone B` via form `ubahRobot` di `/katalog/AGV-98` | Baris `AGV-98` di tabel `robots` terbarui dan bertahan setelah reload | Terbarui (`status === 'ACTIVE' && battery === 75`) | **LULUS** |
| 4 | **Relasi 1 & CRUD Create (BlackBoxLog)** | Memastikan entri log anak terhubung ke unit robot induk melalui FK `robotId` | Mengisi form `tambahLog` (`seq: 1`, koordinat `(12, 18)`) pada `/katalog/AGV-98` | Entri log dibuat di `black_box_logs` dengan `robotId = "AGV-98"` dan MAC HMAC-SHA256 | Tersimpan dan terhubung (`createdLog.robotId === 'AGV-98'`) | **LULUS** |
| 5 | **CRUD Read (BlackBoxLog)** | Memastikan daftar log anak tampil di halaman detail unit induknya | Memuat ulang `/katalog/AGV-98` (`getLogsByRobotIdAsync`) | Daftar `logs` milik `AGV-98` terbaca terurut berdasarkan `seq` | Relasi 1:N terbaca (`logs.length === 1`) | **LULUS** |
| 6 | **CRUD Update (BlackBoxLog)** | Memastikan pembaruan catatan aktivitas dan status pada log tersimpan | Mengklik tombol **Ubah** pada entri log `Seq #1`, mengganti catatan menjadi `"Update catatan uji Milestone 2"` lalu simpan | Payload JSON dan tanda tangan MAC pada tabel `black_box_logs` terbarui | Payload terbarui (`task === 'Update catatan uji Milestone 2'`) | **LULUS** |
| 7 | **Relasi 2 (`onDelete: Restrict`)** | Membuktikan aturan integritas relasi menolak penghapusan robot yang masih memiliki log | Menekan tombol **Hapus Unit** (atau `prisma.robot.delete`) pada `AGV-98` saat masih memiliki 1 `BlackBoxLog` | Penghapusan ditolak PostgreSQL dengan kode galat FK **`P2003`** dan pesan error di UI | Ditolak PostgreSQL (`code === 'P2003'`) | **LULUS** |
| 8 | **CRUD Delete (BlackBoxLog & Robot)** | Memastikan penghapusan log anak memungkinkan penghapusan unit induk | Menghapus entri `BlackBoxLog` `Seq #1` terlebih dahulu, lalu menghapus unit `AGV-98` | Kedua baris terhapus bersih dari PostgreSQL dan `findUnique` mengembalikan `null` | Terhapus bersih (`afterDelete === null`) | **LULUS** |
| 9 | **CRUD Item (Create/Update/Delete)** | Memastikan entitas `Item` mendukung siklus CRUD penuh persisten | Membuat `"Sensor Uji Milestone 02"`, mengubah `tersedia` menjadi `false` via `ubahItem`, lalu menghapus via `hapusItem` | Seluruh mutasi tersimpan dan setelah dihapus item tidak lagi muncul | Berhasil (`tersedia: true` → `false` → `null`) | **LULUS** |
| 10 | **Validasi Server 1 (Zod `Robot` Create)** | Memastikan masukan tidak sah pada registrasi robot ditolak sebelum menyentuh DB | Mengirim `id: "ROBOT-SALAH"` (bukan `AGV-XX`) dan `hmacKey: "12345"` (< 16 karakter) | Ditolak Zod dengan pesan kesalahan spesifik pada field `id` dan `hmacKey` | Ditolak (`Format id robot harus berupa AGV-XX`, `Kunci HMAC minimal 16 karakter`) | **LULUS** |
| 11 | **Validasi Server 2 (Zod `Robot` Update)** | Memastikan batas nilai numerik & panjang nama ditolak pada pembaruan robot | Mengirim `name: "A"` (< 2 karakter), `battery: 150` (> 100), dan `speed: -2` (< 0) | Ditolak Zod dengan galat pada field `name`, `battery`, dan `speed` | Ditolak dengan pesan error pada masing-masing field | **LULUS** |
| 12 | **Validasi Server 3 (Zod `BlackBoxLog` Create)** | Memastikan batas koordinat gudang dan nomor sekuens divalidasi di server | Mengirim `seq: 0` (< 1), `x: 55` (> 40m), dan `task: "ab"` (< 3 karakter) | Ditolak Zod dengan galat pada field `seq`, `x`, dan `task` | Ditolak (`Nomor urut minimal 1`, `Koordinat X maksimal 40 m`, `Deskripsi minimal 3 karakter`) | **LULUS** |

**Persentase Kelulusan:** **12 dari 12 skenario lulus (100%)** (memenuhi batas minimal 90%).

---

## 3. Bukti Penolakan Validasi Server (Zod 4)

1. **Penolakan Field Registrasi Robot (`skemaRobotPost`)**:
   * Input tidak sah: `id: "ROBOT-SALAH"`, `hmacKey: "12345"`
   * Galat field yang dikembalikan:
     * `id`: `"Format id robot harus berupa AGV-XX (misal AGV-01)"`
     * `hmacKey`: `"Kunci HMAC minimal 16 karakter"`
2. **Penolakan Field Pembaruan Robot (`skemaRobotUpdateForm`)**:
   * Input tidak sah: `name: "A"`, `battery: 150`, `speed: -2`
   * Galat field yang dikembalikan:
     * `name`: `"Nama robot minimal 2 karakter"`
     * `battery`: `"Battery maksimal 100"`
     * `speed`: `"Speed minimal 0"`
3. **Penolakan Field Tambah Log (`skemaLogCreateForm`)**:
   * Input tidak sah: `seq: 0`, `x: 55`, `task: "ab"`
   * Galat field yang dikembalikan:
     * `seq`: `"Nomor urut (seq) minimal 1"`
     * `x`: `"Koordinat X maksimal 40 m"`
     * `task`: `"Deskripsi aktivitas minimal 3 karakter"`
