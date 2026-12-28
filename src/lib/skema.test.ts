import { describe, expect, it } from "vitest";
import { skemaItem } from "./skema";

describe("Unit Test — skemaItem (Zod strictObject)", () => {
  const dasarSah = {
    judul: "Sensor Debu Optik",
    kategori: "lingkungan",
    deskripsi: "Sensor partikulat PM2.5 dan PM10 untuk koridor gudang.",
    tersedia: "true",
  };

  it.each([
    {
      nama: "data sah lengkap",
      masukan: dasarSah,
      lulus: true,
    },
    {
      nama: "nilai batas bawah judul tepat 3 karakter (dengan spasi tepi)",
      masukan: { ...dasarSah, judul: "  AGV  " },
      lulus: true,
    },
    {
      nama: "ditolak saat judul 2 karakter",
      masukan: { ...dasarSah, judul: "AB" },
      lulus: false,
    },
    {
      nama: "ditolak saat judul hanya spasi (setelah trim menjadi kosong)",
      masukan: { ...dasarSah, judul: "     " },
      lulus: false,
    },
    {
      nama: "ditolak saat kategori di luar pilihan enum",
      masukan: { ...dasarSah, kategori: "otomotif" },
      lulus: false,
    },
    {
      nama: "ditolak saat menyisipkan field tambahan pemilikId (z.strictObject)",
      masukan: { ...dasarSah, pemilikId: "usr-lain" },
      lulus: false,
    },
  ])("$nama", ({ masukan, lulus }) => {
    const hasil = skemaItem.safeParse(masukan);
    expect(hasil.success).toBe(lulus);
  });
});
