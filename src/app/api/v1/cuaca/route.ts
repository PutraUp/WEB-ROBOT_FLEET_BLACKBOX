import { ambilCuaca } from "@/lib/eksternal/cuaca";
import { problemResponse } from "@/lib/api/problem";

export async function GET(req: Request) {
  const { pathname } = new URL(req.url);
  const cuaca = await ambilCuaca();

  if (!cuaca) {
    return problemResponse({
      type: "https://robot-fleet.local/problems/service-unavailable",
      title: "Service Unavailable",
      status: 503,
      detail: "Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat.",
      instance: pathname,
    });
  }

  return Response.json(cuaca, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
