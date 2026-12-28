import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));
vi.mock("@/lib/layanan/item", () => ({
  buatItemMilik: vi.fn(),
  hapusItemMilik: vi.fn(),
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

import { ambilSesi } from "@/lib/dal";
import { buatItemMilik, hapusItemMilik } from "@/lib/layanan/item";
import { revalidatePath, revalidateTag } from "next/cache";
import { buatItem, hapusItem } from "./actions";

const mockAmbilSesi = vi.mocked(ambilSesi);
const mockBuatItemMilik = vi.mocked(buatItemMilik);
const mockHapusItemMilik = vi.mocked(hapusItemMilik);

function buatFormDataItem(extra?: Record<string, string>): FormData {
  const fd = new FormData();
  fd.set("judul", "Baterai Cadangan 48V");
  fd.set("kategori", "energi");
  fd.set("deskripsi", "Modul baterai lithium untuk stasiun dok AGV");
  fd.set("tersedia", "on");
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      fd.set(k, v);
    }
  }
  return fd;
}

describe("Unit Test — Server Actions /dasbor/actions.ts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("tanpa sesi: buatItem ditolak dan DAL tidak pernah dipanggil", async () => {
    mockAmbilSesi.mockResolvedValueOnce(null);

    const hasil = await buatItem({}, buatFormDataItem());

    expect(hasil).toEqual({ pesan: "Silakan masuk terlebih dahulu." });
    expect(mockBuatItemMilik).not.toHaveBeenCalled();
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("tanpa sesi: hapusItem ditolak dan DAL hapus tidak dipanggil", async () => {
    mockAmbilSesi.mockResolvedValueOnce(null);
    const fd = new FormData();
    fd.set("id", "16");

    const hasil = await hapusItem({}, fd);

    expect(hasil).toEqual({ pesan: "Silakan masuk terlebih dahulu." });
    expect(mockHapusItemMilik).not.toHaveBeenCalled();
  });

  it("pemilik selalu diambil dari sesi walaupun formData menyisipkan pemilikId lain", async () => {
    const sesiAsli = {
      id: "u-sesi-asli",
      email: "ani@uji.local",
      name: "Ani",
      peran: "PENGGUNA" as const,
    };
    mockAmbilSesi.mockResolvedValueOnce(sesiAsli);
    mockBuatItemMilik.mockResolvedValueOnce({
      id: 1,
      judul: "Baterai Cadangan 48V",
      kategori: "energi",
      deskripsi: "Modul baterai lithium untuk stasiun dok AGV",
      tersedia: true,
      pemilikId: sesiAsli.id,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const hasil = await buatItem(
      {},
      buatFormDataItem({ pemilikId: "u-penyerang-spoof" })
    );

    expect(hasil).toEqual({ pesan: "Item berhasil disimpan." });
    expect(mockBuatItemMilik).toHaveBeenCalledWith(sesiAsli, {
      judul: "Baterai Cadangan 48V",
      kategori: "energi",
      deskripsi: "Modul baterai lithium untuk stasiun dok AGV",
      tersedia: true,
    });
    expect(revalidateTag).toHaveBeenCalledWith("item", "max");
    expect(revalidatePath).toHaveBeenCalledWith("/dasbor");
  });
});
