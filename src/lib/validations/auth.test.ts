import { describe, expect, it } from "vitest";
import { loginSchema } from "./auth";

describe("Unit Test — Validasi Login (src/lib/validations/auth.ts)", () => {
  it("menerima kredensial sah dan menolak email/role tidak valid", () => {
    const ok = loginSchema.safeParse({
      email: "operator@fleet.id",
      password: "Password123!",
      role: "OPERATOR",
      rememberMe: true,
    });
    expect(ok.success).toBe(true);

    const bad = loginSchema.safeParse({
      email: "bukan-email",
      password: "123",
      role: "UNKNOWN",
    });
    expect(bad.success).toBe(false);
  });
});
