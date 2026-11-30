import { prisma } from "@/lib/prisma";
import { skemaIncidentPost } from "@/lib/skema";
import { requireApiAuth } from "@/lib/auth/session";
import {
  internalServerProblem,
  notFoundProblem,
  parseJsonBody,
  unprocessableProblem,
} from "@/lib/api/problem";

export async function GET(req: Request) {
  const auth = requireApiAuth(req, {
    allowedRoles: ["OPERATOR", "FORENSIC", "ADMIN"],
  });
  if (!auth.ok) return auth.response;

  const { pathname } = new URL(req.url);
  const { session } = auth;

  try {
    // Kontrol kepemilikan objek: OPERATOR hanya melihat insiden miliknya sendiri; FORENSIC & ADMIN melihat daftar investigasi
    const where =
      session.role === "OPERATOR"
        ? { investigatorName: session.email }
        : {};

    const incidents = await prisma.incidentRecord.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    return Response.json({
      data: incidents,
      meta: {
        total: incidents.length,
        scopedToOwner: session.role === "OPERATOR" ? session.email : "ALL",
      },
    });
  } catch (err) {
    console.error("GET /api/v1/incidents gagal:", err);
    return internalServerProblem(pathname);
  }
}

export async function POST(req: Request) {
  const auth = requireApiAuth(req, {
    allowedRoles: ["OPERATOR", "FORENSIC", "ADMIN"],
  });
  if (!auth.ok) return auth.response;

  const { pathname } = new URL(req.url);
  const parsed = await parseJsonBody(req, pathname);
  if (!parsed.ok) return parsed.response;

  const hasil = skemaIncidentPost.safeParse(parsed.data);
  if (!hasil.success) {
    return unprocessableProblem(hasil.error, pathname);
  }

  try {
    const robot = await prisma.robot.findUnique({
      where: { id: hasil.data.robotId },
      select: { id: true },
    });
    if (!robot) {
      return notFoundProblem(
        `Robot dengan id "${hasil.data.robotId}" tidak ditemukan.`,
        pathname
      );
    }

    // Kepemilikan ditetapkan server-side dari sesi aktif (anti-spoofing)
    const created = await prisma.incidentRecord.create({
      data: {
        ...hasil.data,
        investigatorName: auth.session.email,
      },
    });

    return Response.json(
      { data: created },
      {
        status: 201,
        headers: {
          Location: `/api/v1/incidents/${encodeURIComponent(created.id)}`,
        },
      }
    );
  } catch (err) {
    console.error("POST /api/v1/incidents gagal:", err);
    return internalServerProblem(pathname);
  }
}
