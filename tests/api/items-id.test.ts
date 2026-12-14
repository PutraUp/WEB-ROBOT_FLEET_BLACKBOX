import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(async () => ({
    id: "usr-admin-01",
    email: "admin@fleet.local",
    name: "Administrator Sistem",
    peran: "ADMIN" as const,
  })),
}));

import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { createSignedSessionToken } from "@/lib/auth/session";
import { DELETE, GET, PATCH } from "@/app/api/v1/items/[id]/route";

const mockRevalidateTag = vi.mocked(revalidateTag);

function tokenAdmin() {
  return createSignedSessionToken({
    userId: "usr-admin-01",
    email: "admin@fleet.local",
    name: "Administrator Sistem",
    role: "ADMIN",
  });
}

describe("API Route Handler — /api/v1/items/[id] (produk_test)", () => {
  let itemId = 0;

  beforeEach(async () => {
    vi.clearAllMocks();
    await prisma.item.deleteMany();
    const created = await prisma.item.create({
      data: {
        judul: "Lidar Calibrator Sektor B",
        kategori: "kampus",
        deskripsi: "Alat kalibrasi sensor lidar untuk lintasan logistik",
        tersedia: true,
      },
    });
    itemId = created.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("GET /api/v1/items/[id] mengembalikan 200 untuk ID yang ada", async () => {
    const res = await GET(
      new Request(`http://localhost:3000/api/v1/items/${itemId}`),
      { params: Promise.resolve({ id: String(itemId) }) }
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { id: number; judul: string } };
    expect(body.data.id).toBe(itemId);
  });

  it("GET /api/v1/items/[id] mengembalikan 404 untuk ID yang tidak ada", async () => {
    const res = await GET(
      new Request("http://localhost:3000/api/v1/items/999999"),
      { params: Promise.resolve({ id: "999999" }) }
    );
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
  });

  it("PATCH /api/v1/items/[id] mengembalikan 200 dan memanggil revalidateTag('item', 'max')", async () => {
    const res = await PATCH(
      new Request(`http://localhost:3000/api/v1/items/${itemId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenAdmin()}`,
        },
        body: JSON.stringify({ tersedia: false }),
      }),
      { params: Promise.resolve({ id: String(itemId) }) }
    );
    expect(res.status).toBe(200);
    expect(mockRevalidateTag).toHaveBeenCalledWith("item", "max");
  });

  it("PATCH /api/v1/items/[id] mengembalikan 422 bila body kosong/tidak valid tanpa memanggil revalidateTag", async () => {
    const res = await PATCH(
      new Request(`http://localhost:3000/api/v1/items/${itemId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenAdmin()}`,
        },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: String(itemId) }) }
    );
    expect(res.status).toBe(422);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("DELETE /api/v1/items/[id] mengembalikan 204, memanggil revalidateTag, lalu GET kembali 404", async () => {
    const delRes = await DELETE(
      new Request(`http://localhost:3000/api/v1/items/${itemId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${tokenAdmin()}` },
      }),
      { params: Promise.resolve({ id: String(itemId) }) }
    );
    expect(delRes.status).toBe(204);
    expect(mockRevalidateTag).toHaveBeenCalledWith("item", "max");

    const getAfter = await GET(
      new Request(`http://localhost:3000/api/v1/items/${itemId}`),
      { params: Promise.resolve({ id: String(itemId) }) }
    );
    expect(getAfter.status).toBe(404);
  });

  it("DELETE /api/v1/items/[id] mengembalikan 404 untuk ID yang tidak ada", async () => {
    const res = await DELETE(
      new Request("http://localhost:3000/api/v1/items/999999", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${tokenAdmin()}` },
      }),
      { params: Promise.resolve({ id: "999999" }) }
    );
    expect(res.status).toBe(404);
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });
});
