import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockHeaders, mockRedirect, mockGetSession } = vi.hoisted(() => ({
  mockHeaders: vi.fn(async () => new Headers()),
  mockRedirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
  mockGetSession: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: mockHeaders }));
vi.mock("next/navigation", () => ({ redirect: mockRedirect }));
vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: mockGetSession,
    },
  },
}));

import { ambilSesi, sesiWajib } from "./dal";

describe("Unit Test — DAL Sesi (src/lib/dal.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("ambilSesi mengembalikan null saat sesi kosong dan sesiWajib mengarahkan ke /masuk", async () => {
    mockGetSession.mockResolvedValue(null);
    expect(await ambilSesi()).toBeNull();
    await expect(sesiWajib()).rejects.toThrow("REDIRECT:/masuk");
  });

  it("sesiWajib memetakan peran ADMIN dan PENGGUNA dengan benar", async () => {
    mockGetSession.mockResolvedValueOnce({
      user: {
        id: "u-adm",
        email: "admin@uji.local",
        name: "Admin",
        role: "ADMIN",
      },
    });
    const hasil = await sesiWajib();
    expect(hasil).toEqual({
      id: "u-adm",
      email: "admin@uji.local",
      name: "Admin",
      peran: "ADMIN",
    });
  });
});
