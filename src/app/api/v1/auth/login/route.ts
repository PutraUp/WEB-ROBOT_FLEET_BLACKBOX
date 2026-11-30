import { cookies } from "next/headers";
import { skemaLoginApi } from "@/lib/skema";
import {
  authenticateSyntheticUser,
  createSignedSessionToken,
  unauthorizedProblem,
} from "@/lib/auth/session";
import { parseJsonBody, unprocessableProblem } from "@/lib/api/problem";

const EIGHT_HOURS_SEC = 60 * 60 * 8;

export async function POST(req: Request) {
  const { pathname } = new URL(req.url);
  const parsed = await parseJsonBody(req, pathname);
  if (!parsed.ok) return parsed.response;

  const hasil = skemaLoginApi.safeParse(parsed.data);
  if (!hasil.success) {
    return unprocessableProblem(hasil.error, pathname);
  }

  const user = authenticateSyntheticUser(hasil.data.email, hasil.data.kataSandi);
  if (!user) {
    return unauthorizedProblem(pathname);
  }

  const token = createSignedSessionToken(user, EIGHT_HOURS_SEC * 1000);
  try {
    (await cookies()).set("sesi", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: EIGHT_HOURS_SEC,
    });
  } catch {
    // Abaikan saat dipanggil di luar Next.js request store (misal Vitest unit call)
  }

  return Response.json({
    data: {
      user,
      token,
    },
  });
}
