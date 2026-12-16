import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    item: {
      updateMany: vi.fn(),
    },
  },
}));

import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { PATCH } from "@/app/api/v1/items/[id]/route";

const mockAmbilSesi = vi.mocked(ambilSesi);
const mockUpdateMany = vi.mocked(prisma.item.updateMany);

function buatPatchRequest(id: string | number, body: unknown): Request {
  return new Request(`http://localhost:3000/api/v1/items/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Modul 11 (A01) — Uji Regresi IDOR & Bypass Admin pada PATCH /api/v1/items/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("tanpa sesi menghasilkan 401 dan tidak menyentuh updateMany", async () => {
    mockAmbilSesi.mockResolvedValueOnce(null);

    const res = await PATCH(
      buatPatchRequest(16, { judul: "Diubah Tanpa Sesi" }),
      { params: Promise.resolve({ id: "16" }) }
    );

    expect(res.status).toBe(401);
    expect(mockUpdateMany).not.toHaveBeenCalled();
  });

  it("PENGGUNA Budi mengubah item milik Ani menghasilkan 404 dengan filter pemilikId: 'u-budi'", async () => {
    mockAmbilSesi.mockResolvedValueOnce({
      id: "u-budi",
      email: "budi@contoh.test",
      name: "Budi Pengguna",
      peran: "PENGGUNA",
    });
    mockUpdateMany.mockResolvedValueOnce({ count: 0 });

    const res = await PATCH(
      buatPatchRequest(16, { judul: "Coba IDOR Budi" }),
      { params: Promise.resolve({ id: "16" }) }
    );

    expect(res.status).toBe(404);
    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: { id: 16, pemilikId: "u-budi" },
      data: { judul: "Coba IDOR Budi" },
    });
  });

  it("ADMIN mengubah item milik Ani berhasil (200) dengan updateMany tanpa pembatasan pemilikId", async () => {
    mockAmbilSesi.mockResolvedValueOnce({
      id: "u-admin",
      email: "admin@contoh.test",
      name: "Admin Sistem",
      peran: "ADMIN",
    });
    mockUpdateMany.mockResolvedValueOnce({ count: 1 });

    const res = await PATCH(
      buatPatchRequest(16, { judul: "Judul Diperbarui Admin" }),
      { params: Promise.resolve({ id: "16" }) }
    );

    expect(res.status).toBe(200);
    expect(mockUpdateMany).toHaveBeenCalledWith({
      where: { id: 16 },
      data: { judul: "Judul Diperbarui Admin" },
    });
  });

  it("menolak field tambahan tidak dikenal (z.strictObject) dan ID non-positif dengan 422", async () => {
    mockAmbilSesi.mockResolvedValueOnce({
      id: "u-budi",
      email: "budi@contoh.test",
      name: "Budi Pengguna",
      peran: "PENGGUNA",
    });

    const badBody = await PATCH(
      buatPatchRequest(16, { judul: "Valid Judul", pemilikId: "u-ani" }),
      { params: Promise.resolve({ id: "16" }) }
    );
    expect(badBody.status).toBe(422);

    mockAmbilSesi.mockResolvedValueOnce({
      id: "u-budi",
      email: "budi@contoh.test",
      name: "Budi Pengguna",
      peran: "PENGGUNA",
    });
    const badId = await PATCH(
      buatPatchRequest(-5, { tersedia: true }),
      { params: Promise.resolve({ id: "-5" }) }
    );
    expect(badId.status).toBe(422);
  });
});
