import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));

import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { hapusItem } from "@/app/dasbor/actions";
import { PENGGUNA_A, PENGGUNA_B, buatDataUji } from "../data-uji";

const mockAmbilSesi = vi.mocked(ambilSesi);

describe("Modul 10 — Server Action hapusItem & Isolasi Kepemilikan", () => {
  let itemAId = 0;

  beforeEach(async () => {
    vi.clearAllMocks();
    const { itemA } = await buatDataUji();
    itemAId = itemA.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it.each([
    {
      nama: "tanpa sesi -> ditolak & item tetap 1",
      sesi: null,
      expectedPesan: "Silakan masuk terlebih dahulu.",
      expectedSisa: 1,
    },
    {
      nama: "pengguna lain B (IDOR) -> 'Item tidak ditemukan.' & item tetap 1",
      sesi: PENGGUNA_B,
      expectedPesan: "Item tidak ditemukan.",
      expectedSisa: 1,
    },
    {
      nama: "pemilik sah A -> terhapus & item sisa 0",
      sesi: PENGGUNA_A,
      expectedPesan: "Item berhasil dihapus.",
      expectedSisa: 0,
    },
  ])("hapusItem: $nama", async ({ sesi, expectedPesan, expectedSisa }) => {
    mockAmbilSesi.mockResolvedValueOnce(sesi);

    const formData = new FormData();
    formData.set("id", String(itemAId));

    const hasil = await hapusItem({}, formData);
    expect(hasil.pesan).toBe(expectedPesan);

    const sisa = await prisma.item.count({ where: { id: itemAId } });
    expect(sisa).toBe(expectedSisa);
  });
});
