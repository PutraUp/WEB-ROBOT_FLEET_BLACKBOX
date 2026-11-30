import { cookies } from "next/headers";

export async function POST() {
  try {
    (await cookies()).delete("sesi");
  } catch {
    // Aman di luar konteks request Next.js
  }
  return Response.json({
    data: { loggedOut: true },
  });
}
