import { beforeEach, describe, expect, it } from "vitest";
import {
  buatItemMilik,
  cariItemMilik,
  daftarItemMilik,
  hapusItemMilik,
  ubahItemMilik,
} from "@/lib/layanan/item";
import type { SesiPengguna } from "@/lib/dal";
import { bersihkanDb, buatAkunUji, buatItemUji } from "../fixture";

describe("Integration Test DAL — src/lib/layanan/item.ts (produk_uji)", () => {
  let penggunaA: SesiPengguna;
  let penggunaB: SesiPengguna;
  let admin: SesiPengguna;

  beforeEach(async () => {
    await bersihkanDb();
    penggunaA = await buatAkunUji({
      name: "Pengguna Satu Uji",
      email: "pengguna1@uji.local",
      peran: "PENGGUNA",
    });
    penggunaB = await buatAkunUji({
      name: "Pengguna Dua Uji",
      email: "pengguna2@uji.local",
      peran: "PENGGUNA",
    });
    admin = await buatAkunUji({
      name: "Admin Uji",
      email: "admin@uji.local",
      peran: "ADMIN",
    });
  });

  it("daftarItemMilik hanya mengembalikan item milik pemanggil (untuk PENGGUNA)", async () => {
    const itemA = await buatItemUji(penggunaA.id, { judul: "Sensor Milik Satu" });
    await buatItemUji(penggunaB.id, { judul: "Sensor Milik Dua" });

    const milikA = await daftarItemMilik(penggunaA);
    expect(milikA.map((i) => i.id)).toEqual([itemA.id]);

    const semuaUntukAdmin = await daftarItemMilik(admin);
    expect(semuaUntukAdmin.length).toBe(2);
  });

  it("cariItemMilik terhadap item milik orang lain mengembalikan null, namun ADMIN dapat mengakses", async () => {
    const itemA = await buatItemUji(penggunaA.id, { judul: "Modul Khusus A" });

    const dibacaB = await cariItemMilik(penggunaB, itemA.id);
    expect(dibacaB).toBeNull();

    const dibacaA = await cariItemMilik(penggunaA, itemA.id);
    expect(dibacaA?.id).toBe(itemA.id);

    const dibacaAdmin = await cariItemMilik(admin, itemA.id);
    expect(dibacaAdmin?.id).toBe(itemA.id);
  });

  it("hapusItemMilik dan ubahItemMilik milik orang lain tidak mengubah/menghapus data", async () => {
    const itemA = await buatItemUji(penggunaA.id, { judul: "Baterai Utama A" });

    const ubahOlehB = await ubahItemMilik(penggunaB, itemA.id, {
      judul: "Diubah B",
    });
    expect(ubahOlehB).toBe(false);

    const hapusOlehB = await hapusItemMilik(penggunaB, itemA.id);
    expect(hapusOlehB).toBe(false);

    const masihAda = await cariItemMilik(penggunaA, itemA.id);
    expect(masihAda?.judul).toBe("Baterai Utama A");

    const hapusOlehA = await hapusItemMilik(penggunaA, itemA.id);
    expect(hapusOlehA).toBe(true);
    expect(await cariItemMilik(penggunaA, itemA.id)).toBeNull();
  });

  it("buatItemMilik mengikat pemilikId ke sesi pemanggil", async () => {
    const baru = await buatItemMilik(penggunaA, {
      judul: "Lidar Uji Baru",
      kategori: "kampus",
      deskripsi: "Lidar uji milik Pengguna A yang disimpan lewat DAL",
      tersedia: false,
    });
    expect(baru.pemilikId).toBe(penggunaA.id);
  });
});
