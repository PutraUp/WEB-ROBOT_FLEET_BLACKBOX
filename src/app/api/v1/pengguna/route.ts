import { ambilSesi } from "@/lib/dal";
import { boleh } from "@/lib/otorisasi";
import { prisma } from "@/lib/prisma";
import { forbiddenProblem, unauthorizedProblem } from "@/lib/auth/session";
import { internalServerProblem } from "@/lib/api/problem";

export async function GET(req: Request) {
  const { pathname } = new URL(req.url);
  const p = await ambilSesi();
  if (!p) {
    return unauthorizedProblem(pathname);
  }

  if (!boleh(p, "pengguna:lihat")) {
    return forbiddenProblem(
      "Akses ditolak: hanya peran ADMIN yang dapat melihat daftar pengguna.",
      pathname
    );
  }

  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    });

    return Response.json({
      data: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role === "ADMIN" ? "ADMIN" : "PENGGUNA",
      })),
    });
  } catch (err) {
    console.error("GET /api/v1/pengguna gagal:", err);
    return internalServerProblem(pathname);
  }
}
