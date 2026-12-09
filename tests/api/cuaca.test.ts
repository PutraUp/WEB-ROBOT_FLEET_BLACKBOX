import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/eksternal/cuaca", () => ({
  ambilCuaca: vi.fn(),
}));

import { ambilCuaca } from "@/lib/eksternal/cuaca";
import { GET } from "@/app/api/v1/cuaca/route";

const mockAmbilCuaca = vi.mocked(ambilCuaca);

describe("API Route Handler — GET /api/v1/cuaca", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mengembalikan 200 dengan Cache-Control: no-store dan body sesuai nilai tiruan", async () => {
    const nilaiTiruan = { suhuC: 31.2, waktu: "2026-10-16T15:30" };
    mockAmbilCuaca.mockResolvedValueOnce(nilaiTiruan);

    const res = await GET(new Request("http://localhost:3000/api/v1/cuaca"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual(nilaiTiruan);
  });

  it("mengembalikan 503 Problem Details saat ambilCuaca() mengembalikan null", async () => {
    mockAmbilCuaca.mockResolvedValueOnce(null);

    const res = await GET(new Request("http://localhost:3000/api/v1/cuaca"));
    expect(res.status).toBe(503);
    expect(res.headers.get("content-type")).toContain("application/problem+json");

    const problem = (await res.json()) as {
      status: number;
      title: string;
      detail: string;
    };
    expect(problem.status).toBe(503);
    expect(problem.title).toBe("Service Unavailable");
    expect(problem.detail).toContain("Layanan cuaca belum dapat dihubungi");
  });
});
