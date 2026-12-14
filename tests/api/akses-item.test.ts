import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));

import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { DELETE as deleteItemById } from "@/app/api/v1/items/[id]/route";
import { GET as getPengguna } from "@/app/api/v1/pengguna/route";
import {
  ADMIN_UJI,
  PENGGUNA_A,
  PENGGUNA_B,
  buatDataUji,
} from "../data-uji";

const mockAmbilSesi = vi.mocked(ambilSesi);

describe("Modul 10 — Matriks Akses Route Handler & Anti-IDOR", () => {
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
    { nama: "tanpa sesi -> 401", sesi: null, expectedStatus: 401 },
    { nama: "pengguna lain B (IDOR) -> 404", sesi: PENGGUNA_B, expectedStatus: 404 },
    { nama: "pemilik sah A -> 204", sesi: PENGGUNA_A, expectedStatus: 204 },
    { nama: "ADMIN bypass kepemilikan -> 204", sesi: ADMIN_UJI, expectedStatus: 204 },
  ])("DELETE /api/v1/items/[id]: $nama", async ({ sesi, expectedStatus }) => {
    mockAmbilSesi.mockResolvedValueOnce(sesi);

    const res = await deleteItemById(
      new Request(`http://localhost:3000/api/v1/items/${itemAId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: String(itemAId) }) }
    );

    expect(res.status).toBe(expectedStatus);
  });

  it.each([
    { nama: "tanpa sesi -> 401", sesi: null, expectedStatus: 401 },
    { nama: "PENGGUNA A -> 403", sesi: PENGGUNA_A, expectedStatus: 403 },
    { nama: "ADMIN -> 200", sesi: ADMIN_UJI, expectedStatus: 200 },
  ])("GET /api/v1/pengguna: $nama", async ({ sesi, expectedStatus }) => {
    mockAmbilSesi.mockResolvedValueOnce(sesi);

    const res = await getPengguna(
      new Request("http://localhost:3000/api/v1/pengguna")
    );

    expect(res.status).toBe(expectedStatus);
    if (expectedStatus === 200) {
      const json = (await res.json()) as {
        data: Array<{ id: string; email: string; role: string }>;
      };
      expect(json.data.length).toBeGreaterThanOrEqual(3);
    }
  });
});
