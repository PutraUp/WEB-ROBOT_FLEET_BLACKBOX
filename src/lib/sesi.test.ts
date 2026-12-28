import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetCookie, mockSetCookie, mockDeleteCookie } = vi.hoisted(() => ({
  mockGetCookie: vi.fn(),
  mockSetCookie: vi.fn(),
  mockDeleteCookie: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: mockGetCookie,
    set: mockSetCookie,
    delete: mockDeleteCookie,
  })),
}));

import { createSignedSessionToken } from "@/lib/auth/session";
import { bacaSesi, buatSesi, hapusSesi, wajibSesi } from "./sesi";

describe("Unit Test — Helper Cookie Sesi (src/lib/sesi.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("buatSesi menulis cookie HttpOnly, bacaSesi/wajibSesi memverifikasi peran, dan hapusSesi menghapus", async () => {
    await buatSesi("op@uji.local");
    expect(mockSetCookie).toHaveBeenCalledWith(
      "sesi",
      expect.any(String),
      expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/" })
    );

    const token = createSignedSessionToken({
      userId: "u-op",
      email: "op@uji.local",
      name: "Operator",
      role: "OPERATOR",
    });
    mockGetCookie.mockReturnValue({ value: token });
    expect((await bacaSesi())?.role).toBe("OPERATOR");
    expect((await wajibSesi(["OPERATOR", "ADMIN"])).ok).toBe(true);
    expect((await wajibSesi(["ADMIN"])).ok).toBe(false);

    mockGetCookie.mockReturnValue(undefined);
    expect((await wajibSesi()).ok).toBe(false);

    await hapusSesi();
    expect(mockDeleteCookie).toHaveBeenCalledWith("sesi");
  });
});
