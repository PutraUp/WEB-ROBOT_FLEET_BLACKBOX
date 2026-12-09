import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { createSignedSessionToken } from "@/lib/auth/session";
import { GET, POST } from "@/app/api/v1/items/route";

const mockRevalidateTag = vi.mocked(revalidateTag);

function tokenOperator() {
  return createSignedSessionToken({
    userId: "usr-operator-a",
    email: "operator-a@fleet.local",
    name: "Operator Gudang A",
    role: "OPERATOR",
  });
}

describe("API Route Handler — /api/v1/items (produk_test)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await prisma.item.deleteMany();
    await prisma.item.create({
      data: {
        judul: "Sensor Debu Gudang A",
        kategori: "lingkungan",
        deskripsi: "Sensor pemantau partikel PM2.5 pada koridor rak A",
        tersedia: true,
      },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("GET /api/v1/items mengembalikan 200 dengan 1 data sintetis", async () => {
    const res = await GET(new Request("http://localhost:3000/api/v1/items"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: Array<{ id: number; judul: string }>;
      meta: { total: number };
    };
    expect(body.data).toHaveLength(1);
    expect(body.data[0]?.judul).toBe("Sensor Debu Gudang A");
    expect(body.meta.total).toBe(1);
  });

  it("GET /api/v1/items menolak filter kategori tidak sah dengan 400 Problem Details", async () => {
    const res = await GET(
      new Request("http://localhost:3000/api/v1/items?kategori=tidak-valid")
    );
    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
  });

  it("POST /api/v1/items mengembalikan 201, header Location, dan memanggil revalidateTag('item', 'max')", async () => {
    const res = await POST(
      new Request("http://localhost:3000/api/v1/items", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenOperator()}`,
        },
        body: JSON.stringify({
          judul: "Baterai Cadangan AGV 48V",
          kategori: "energi",
          deskripsi: "Modul baterai lithium cadangan untuk stasiun pengisian daya",
          tersedia: true,
        }),
      })
    );

    expect(res.status).toBe(201);
    expect(res.headers.get("location")).toMatch(/^\/api\/v1\/items\/\d+$/);
    expect(mockRevalidateTag).toHaveBeenCalledWith("item", "max");
  });

  it.each([
    {
      nama: "JSON rusak -> 400",
      rawBody: "{bukan-json",
      expectedStatus: 400,
    },
    {
      nama: "field wajib kosong -> 422",
      rawBody: JSON.stringify({ judul: "", kategori: "energi", deskripsi: "" }),
      expectedStatus: 422,
    },
    {
      nama: "kategori di luar pilihan enum -> 422",
      rawBody: JSON.stringify({
        judul: "Sensor Uji Invalid",
        kategori: "otomotif",
        deskripsi: "Deskripsi valid lebih dari sepuluh karakter",
      }),
      expectedStatus: 422,
    },
  ])(
    "POST /api/v1/items kasus galat ($nama) tidak memanggil revalidateTag",
    async ({ rawBody, expectedStatus }) => {
      const res = await POST(
        new Request("http://localhost:3000/api/v1/items", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokenOperator()}`,
          },
          body: rawBody,
        })
      );

      expect(res.status).toBe(expectedStatus);
      expect(res.headers.get("content-type")).toContain(
        "application/problem+json"
      );
      expect(mockRevalidateTag).not.toHaveBeenCalled();
    }
  );
});
