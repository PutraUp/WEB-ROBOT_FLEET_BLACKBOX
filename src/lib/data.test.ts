import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    item: { findMany: vi.fn(), findUnique: vi.fn() },
    robot: { findMany: vi.fn(), findUnique: vi.fn() },
    blackBoxLog: { findMany: vi.fn() },
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

import {
  ambilDaftarItem,
  cariItem,
  cariItemAsync,
  getAllRobotIds,
  getAllRobots,
  getLogsByRobotId,
  getLogsByRobotIdAsync,
  getRobotById,
  getRobotByIdAsync,
  getRobotsAsync,
  judulSudahAda,
  tambahItem,
} from "./data";

describe("Unit Test — Helper Data & Fallback (src/lib/data.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fungsi sinkron robot dan item memori berjalan deterministik", () => {
    expect(getAllRobots().length).toBeGreaterThan(0);
    expect(getAllRobotIds()).toContain("AGV-01");
    expect(getRobotById("AGV-01")?.id).toBe("AGV-01");
    expect(getRobotById("AGV-999")).toBeUndefined();
    expect(getLogsByRobotId("AGV-01").length).toBeGreaterThan(0);
    expect(getLogsByRobotId("AGV-999")).toEqual([]);
    expect(judulSudahAda("sensor getaran turbin")).toBe(true);
    expect(cariItem(1)?.id).toBe(1);

    const baru = tambahItem({
      judul: "Unit Uji Memori Unik",
      kategori: "kampus",
      deskripsi: "Deskripsi item memori uji baru.",
      tersedia: true,
    });
    expect(cariItem(baru.id)?.judul).toBe("Unit Uji Memori Unik");
  });

  it("fungsi async mengambil data dari Prisma dan fallback saat DB gagal", async () => {
    mockPrisma.item.findMany.mockResolvedValueOnce([
      { id: 10, judul: "DB Item", kategori: "energi", deskripsi: "Desc DB Item", tersedia: true },
    ]);
    expect((await ambilDaftarItem())[0]?.judul).toBe("DB Item");
    mockPrisma.item.findMany.mockRejectedValueOnce(new Error("fail"));
    expect((await ambilDaftarItem()).length).toBeGreaterThan(0);

    mockPrisma.item.findUnique.mockResolvedValueOnce({
      id: 10,
      judul: "DB Item",
      kategori: "energi",
      deskripsi: "Desc",
      tersedia: false,
    });
    expect((await cariItemAsync(10))?.id).toBe(10);
    mockPrisma.item.findUnique.mockResolvedValueOnce(null);
    expect(await cariItemAsync(9999)).toBeUndefined();
    mockPrisma.item.findUnique.mockRejectedValueOnce(new Error("fail"));
    expect((await cariItemAsync(1))?.id).toBe(1);

    mockPrisma.robot.findMany.mockResolvedValueOnce([
      {
        id: "AGV-01",
        name: "Titan",
        model: "M1",
        status: "ACTIVE",
        battery: 80,
        zone: "Z1",
        speed: 1.1,
        lastPing: new Date("2026-12-20T00:00:00Z"),
        currentTask: "Task",
        payloadWeight: 100,
        checkpointHead: null,
        _count: { logs: 3 },
      },
    ]);
    expect((await getRobotsAsync())[0]?.totalLogsCount).toBe(3);
    mockPrisma.robot.findMany.mockRejectedValueOnce(new Error("fail"));
    expect((await getRobotsAsync()).length).toBeGreaterThan(0);

    mockPrisma.robot.findUnique.mockResolvedValueOnce({
      id: "AGV-01",
      name: "Titan",
      model: "M1",
      status: "ALERT",
      battery: 15,
      zone: "Z1",
      speed: 0,
      lastPing: new Date("2026-12-20T00:00:00Z"),
      currentTask: "Stop",
      payloadWeight: 0,
      checkpointHead: "h",
      _count: { logs: 1 },
    });
    expect((await getRobotByIdAsync("AGV-01"))?.status).toBe("ALERT");
    mockPrisma.robot.findUnique.mockResolvedValueOnce(null);
    expect(await getRobotByIdAsync("AGV-999")).toBeUndefined();
    mockPrisma.robot.findUnique.mockRejectedValueOnce(new Error("fail"));
    expect((await getRobotByIdAsync("AGV-01"))?.id).toBe("AGV-01");

    mockPrisma.blackBoxLog.findMany.mockResolvedValueOnce([
      {
        id: 1,
        seq: 1,
        ts: new Date("2026-12-20T00:00:00Z"),
        prevMac: "0".repeat(64),
        payload: { x: 1, y: 2, speed: 1, battery: 90, status: "ACTIVE", task: "Ok" },
        mac: "m".repeat(64),
      },
    ]);
    expect((await getLogsByRobotIdAsync("AGV-01"))[0]?.seq).toBe(1);
    mockPrisma.blackBoxLog.findMany.mockRejectedValueOnce(new Error("fail"));
    expect((await getLogsByRobotIdAsync("AGV-01")).length).toBeGreaterThan(0);
  });
});
