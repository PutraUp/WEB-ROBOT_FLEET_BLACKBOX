import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockHeaders, mockRedirect, mockSignUpEmail, mockSignInEmail, mockSignOut } =
  vi.hoisted(() => ({
    mockHeaders: vi.fn(async () => new Headers()),
    mockRedirect: vi.fn((url: string) => {
      throw new Error(`REDIRECT:${url}`);
    }),
    mockSignUpEmail: vi.fn(),
    mockSignInEmail: vi.fn(),
    mockSignOut: vi.fn(),
  }));

vi.mock("next/headers", () => ({
  headers: mockHeaders,
}));
vi.mock("next/navigation", () => ({
  redirect: mockRedirect,
}));
vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      signUpEmail: mockSignUpEmail,
      signInEmail: mockSignInEmail,
      signOut: mockSignOut,
    },
  },
}));

import { daftar, keluar, masuk } from "./actions";

function fd(entries: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

describe("Unit Test — Auth Actions (src/app/(auth)/actions.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("daftar menolak masukan tidak sah dan mengembalikan pesan netral saat gagal", async () => {
    const invalid = await daftar({}, fd({ name: "A", email: "x", password: "123" }));
    expect(invalid.pesan).toBe("Periksa kembali isian formulir pendaftaran.");
    expect(mockSignUpEmail).not.toHaveBeenCalled();

    mockSignUpEmail.mockRejectedValueOnce(new Error("Email duplikat"));
    const gagal = await daftar(
      {},
      fd({ name: "Ani Uji", email: "ani@uji.local", password: "Password123!" })
    );
    expect(gagal).toEqual({ pesan: "Pendaftaran gagal. Gunakan email lain." });
  });

  it("daftar dan masuk berhasil mengarahkan ke /dasbor", async () => {
    mockSignUpEmail.mockResolvedValueOnce({});
    await expect(
      daftar(
        {},
        fd({ name: "Ani Uji", email: "ani@uji.local", password: "Password123!" })
      )
    ).rejects.toThrow("REDIRECT:/dasbor");

    mockSignInEmail.mockResolvedValueOnce({});
    await expect(
      masuk({}, fd({ email: "ani@uji.local", password: "Password123!" }))
    ).rejects.toThrow("REDIRECT:/dasbor");
  });

  it("masuk gagal memberi pesan netral dan keluar memanggil signOut lalu redirect /masuk", async () => {
    const invalid = await masuk({}, fd({ email: "bukan-email", password: "12" }));
    expect(invalid).toEqual({ pesan: "Email atau kata sandi salah." });

    mockSignInEmail.mockRejectedValueOnce(new Error("Salah sandi"));
    const gagal = await masuk(
      {},
      fd({ email: "ani@uji.local", password: "PasswordSalah!" })
    );
    expect(gagal).toEqual({ pesan: "Email atau kata sandi salah." });

    mockSignOut.mockResolvedValueOnce({});
    await expect(keluar()).rejects.toThrow("REDIRECT:/masuk");
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});
