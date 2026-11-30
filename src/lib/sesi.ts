import "server-only";
import { cookies } from "next/headers";
import {
  createSignedSessionToken,
  verifySessionToken,
  type AuthRole,
  type SessionPayload,
} from "@/lib/auth/session";

const DELAPAN_JAM = 60 * 60 * 8;

export async function buatSesi(
  pengguna: string | Omit<SessionPayload, "kedaluwarsa">
) {
  const payload: Omit<SessionPayload, "kedaluwarsa"> =
    typeof pengguna === "string"
      ? {
          userId: "usr-operator-a",
          email: pengguna,
          name: pengguna,
          role: "OPERATOR",
        }
      : pengguna;

  const token = createSignedSessionToken(payload, DELAPAN_JAM * 1000);
  (await cookies()).set("sesi", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DELAPAN_JAM,
  });
}

export async function bacaSesi(): Promise<SessionPayload | null> {
  const token = (await cookies()).get("sesi")?.value;
  return verifySessionToken(token);
}

export async function wajibSesi(
  allowedRoles?: AuthRole[]
): Promise<{ ok: true; sesi: SessionPayload } | { ok: false; alasan: string }> {
  const sesi = await bacaSesi();
  if (!sesi) {
    return { ok: false, alasan: "Autentikasi diperlukan. Silakan masuk terlebih dahulu." };
  }
  if (allowedRoles && !allowedRoles.includes(sesi.role)) {
    return {
      ok: false,
      alasan: `Akses ditolak: peran ${sesi.role} tidak diizinkan untuk aksi ini.`,
    };
  }
  return { ok: true, sesi };
}

export async function hapusSesi() {
  const toko = await cookies();
  toko.delete("sesi");
}

