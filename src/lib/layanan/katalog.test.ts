import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { mockRobotFindMany, mockItemFindMany } = vi.hoisted(() => ({
  mockRobotFindMany: vi.fn(),
  mockItemFindMany: vi.fn(),
}));

vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    robot: { findMany: mockRobotFindMany },
    item: { findMany: mockItemFindMany },
  },
}));

import { cacheLife, cacheTag } from "next/cache";
import { daftarKatalogPublik } from "./katalog";

describe("Unit Test — Katalog Publik Cache (src/lib/layanan/katalog.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mengembalikan robots dan items dari PostgreSQL serta mendaftarkan cache tag", async () => {
    mockRobotFindMany.mockResolvedValueOnce([
      {
        id: "AGV-01",
        name: "Titan",
        model: "AGV-500",
        status: "ACTIVE",
        battery: 90,
        zone: "Zone A",
        speed: 1.5,
        lastPing: new Date("2026-12-20T00:00:00Z"),
        currentTask: "Transfer",
        payloadWeight: 200,
        checkpointHead: "abc",
        totalLogsCount: 2,
      },
    ]);
    mockItemFindMany.mockResolvedValueOnce([
      {
        id: 1,
        judul: "Sensor Uji",
        kategori: "energi",
        deskripsi: "Deskripsi valid sensor uji",
        tersedia: true,
      },
    ]);

    const res = await daftarKatalogPublik();
    expect(cacheLife).toHaveBeenCalledWith("hours");
    expect(cacheTag).toHaveBeenCalledWith("item", "robot");
    expect(res.robots[0]?.id).toBe("AGV-01");
    expect(res.items[0]?.judul).toBe("Sensor Uji");
  });

  it("fallback ke data memori saat query Prisma gagal", async () => {
    mockRobotFindMany.mockRejectedValueOnce(new Error("DB mati"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const res = await daftarKatalogPublik();
    expect(res.robots.length).toBeGreaterThan(0);
    expect(res.items.length).toBeGreaterThan(0);
    warnSpy.mockRestore();
  });
});
