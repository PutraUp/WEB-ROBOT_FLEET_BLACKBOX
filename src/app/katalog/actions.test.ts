import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { mockWajibSesi, mockRedirect, mockRevalidatePath, mockRevalidateTag, mockPrisma } =
  vi.hoisted(() => ({
    mockWajibSesi: vi.fn(),
    mockRedirect: vi.fn((url: string) => {
      throw new Error(`REDIRECT:${url}`);
    }),
    mockRevalidatePath: vi.fn(),
    mockRevalidateTag: vi.fn(),
    mockPrisma: {
      item: {
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      robot: {
        create: vi.fn(),
        update: vi.fn(),
        findUnique: vi.fn(),
        delete: vi.fn(),
      },
    },
  }));

vi.mock("@/lib/sesi", () => ({
  bacaSesi: vi.fn(),
  wajibSesi: mockWajibSesi,
}));
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
  revalidateTag: mockRevalidateTag,
}));
vi.mock("next/navigation", () => ({ redirect: mockRedirect }));

import {
  hapusItem,
  hapusRobot,
  simpanItem,
  tambahRobot,
  ubahItem,
  ubahRobot,
} from "./actions";

function fd(entries: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

const SESI_OK = {
  ok: true,
  sesi: { userId: "u-1", email: "op@uji.local", name: "Op", role: "OPERATOR" },
};

describe("Unit Test — Katalog Actions (src/app/katalog/actions.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("simpanItem memeriksa sesi, validasi Zod, duplikat, dan menyimpan ke Prisma", async () => {
    mockWajibSesi.mockResolvedValueOnce({ ok: false, alasan: "Ditolak" });
    expect((await simpanItem({}, fd({}))).pesan).toBe("Ditolak");

    mockWajibSesi.mockResolvedValue(SESI_OK);
    expect((await simpanItem({}, fd({ judul: "A" }))).pesan).toBe(
      "Periksa kembali isian formulir."
    );

    mockPrisma.item.findFirst.mockResolvedValueOnce({ id: 1 });
    const dup = await simpanItem(
      {},
      fd({
        judul: "Sensor Sama",
        kategori: "energi",
        deskripsi: "Deskripsi valid sepuluh karakter",
        tersedia: "on",
      })
    );
    expect(dup.galat?.judul?.[0]).toBe("Judul sudah dipakai item lain");

    mockPrisma.item.findFirst.mockResolvedValueOnce(null);
    mockPrisma.item.create.mockResolvedValueOnce({ id: 77 });
    await expect(
      simpanItem(
        {},
        fd({
          judul: "Sensor Baru Katalog",
          kategori: "energi",
          deskripsi: "Deskripsi valid sepuluh karakter",
          tersedia: "on",
        })
      )
    ).rejects.toThrow("REDIRECT:/katalog/77");
    expect(mockRevalidateTag).toHaveBeenCalledWith("item", "max");
  });

  it("ubahItem dan hapusItem menangani sesi, P2025, dan sukses", async () => {
    mockWajibSesi.mockResolvedValueOnce({ ok: false, alasan: "No auth" });
    expect((await ubahItem(1, {}, fd({}))).pesan).toBe("No auth");

    mockWajibSesi.mockResolvedValue(SESI_OK);
    mockPrisma.item.update.mockResolvedValueOnce({});
    const ok = await ubahItem(
      1,
      {},
      fd({
        judul: "Sensor Update",
        kategori: "kampus",
        deskripsi: "Deskripsi baru yang cukup panjang",
      })
    );
    expect(ok.pesan).toBe("Perubahan item berhasil disimpan ke PostgreSQL.");

    mockPrisma.item.update.mockRejectedValueOnce({ code: "P2025" });
    const notFound = await ubahItem(
      99,
      {},
      fd({
        judul: "Sensor Update",
        kategori: "kampus",
        deskripsi: "Deskripsi baru yang cukup panjang",
      })
    );
    expect(notFound.pesan).toBe("Item tidak ditemukan atau sudah dihapus.");

    mockWajibSesi.mockResolvedValueOnce({ ok: false, alasan: "Admin only" });
    await expect(hapusItem(1)).rejects.toThrow("Admin only");

    mockWajibSesi.mockResolvedValueOnce({
      ok: true,
      sesi: { userId: "adm", email: "adm@uji.local", name: "Adm", role: "ADMIN" },
    });
    mockPrisma.item.delete.mockResolvedValueOnce({});
    await expect(hapusItem(1)).rejects.toThrow("REDIRECT:/katalog");
  });

  it("tambahRobot, ubahRobot, dan hapusRobot menegakkan Restrict & validasi", async () => {
    mockWajibSesi.mockResolvedValue(SESI_OK);
    const badRobot = await tambahRobot({}, fd({ id: "SALAH" }));
    expect(badRobot.pesan).toBe("Periksa kembali data registrasi robot.");

    mockPrisma.robot.create.mockResolvedValueOnce({ id: "AGV-77" });
    await expect(
      tambahRobot(
        {},
        fd({
          id: "AGV-77",
          name: "Bot Tujuh",
          model: "AGV-500",
          zone: "Zone A",
          status: "IDLE",
          battery: "95",
          speed: "1.2",
          payloadWeight: "120",
          currentTask: "Patroli koridor",
          hmacKey: "kunci-rahasia-agv77-minimal-16",
        })
      )
    ).rejects.toThrow("REDIRECT:/katalog/AGV-77");

    mockPrisma.robot.update.mockResolvedValueOnce({});
    const updated = await ubahRobot(
      "AGV-77",
      {},
      fd({
        name: "Bot Tujuh Update",
        model: "AGV-500",
        zone: "Zone B",
        status: "ACTIVE",
        battery: "85",
        speed: "1.5",
        payloadWeight: "150",
        currentTask: "Angkut palet",
      })
    );
    expect(updated.pesan).toBe("Data unit robot berhasil diperbarui di PostgreSQL.");

    mockWajibSesi.mockResolvedValue({
      ok: true,
      sesi: { userId: "adm", email: "adm@uji.local", name: "Adm", role: "ADMIN" },
    });
    mockPrisma.robot.findUnique.mockResolvedValueOnce({ _count: { logs: 2 } });
    const restricted = await hapusRobot("AGV-01", {}, fd({}));
    expect(restricted.pesan).toContain("onDelete: Restrict");

    mockPrisma.robot.findUnique.mockResolvedValueOnce({ _count: { logs: 0 } });
    mockPrisma.robot.delete.mockResolvedValueOnce({});
    await expect(hapusRobot("AGV-77", {}, fd({}))).rejects.toThrow(
      "REDIRECT:/katalog"
    );
  });
});
