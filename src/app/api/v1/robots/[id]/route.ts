import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { skemaRobotPatch } from "@/lib/skema";
import { requireApiAuth } from "@/lib/auth/session";
import {
  conflictProblem,
  internalServerProblem,
  isPrismaErrorCode,
  notFoundProblem,
  parseJsonBody,
  parseRobotId,
  unprocessableProblem,
} from "@/lib/api/problem";

const ROBOT_PUBLIC_SELECT = {
  id: true,
  name: true,
  model: true,
  status: true,
  battery: true,
  zone: true,
  speed: true,
  lastPing: true,
  currentTask: true,
  payloadWeight: true,
  checkpointHead: true,
  totalLogsCount: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { pathname } = new URL(req.url);
  const { id: rawId } = await context.params;
  const cekId = parseRobotId(rawId, pathname);
  if (!cekId.ok) {
    return cekId.response;
  }

  try {
    const robot = await prisma.robot.findUnique({
      where: { id: cekId.id },
      select: {
        ...ROBOT_PUBLIC_SELECT,
        _count: { select: { logs: true } },
      },
    });

    if (!robot) {
      return notFoundProblem(`Robot dengan id "${cekId.id}" tidak ditemukan.`, pathname);
    }

    return Response.json({ data: robot });
  } catch (err) {
    console.error("GET /api/v1/robots/[id] gagal:", err);
    return internalServerProblem(pathname);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireApiAuth(req, { allowedRoles: ["OPERATOR", "ADMIN"] });
  if (!auth.ok) return auth.response;

  const { pathname } = new URL(req.url);
  const { id: rawId } = await context.params;
  const cekId = parseRobotId(rawId, pathname);
  if (!cekId.ok) {
    return cekId.response;
  }

  const parsedBody = await parseJsonBody(req, pathname);
  if (!parsedBody.ok) {
    return parsedBody.response;
  }

  const hasil = skemaRobotPatch.safeParse(parsedBody.data);
  if (!hasil.success) {
    return unprocessableProblem(hasil.error, pathname);
  }

  try {
    const updated = await prisma.robot.update({
      where: { id: cekId.id },
      data: hasil.data,
      select: ROBOT_PUBLIC_SELECT,
    });

    revalidateTag("robot", "max");

    return Response.json({ data: updated });
  } catch (err) {
    if (isPrismaErrorCode(err, "P2025")) {
      return notFoundProblem(`Robot dengan id "${cekId.id}" tidak ditemukan.`, pathname);
    }
    if (isPrismaErrorCode(err, "P2002")) {
      return conflictProblem("Nilai hmacKey sudah digunakan oleh unit robot lain.", pathname);
    }
    console.error("PATCH /api/v1/robots/[id] gagal:", err);
    return internalServerProblem(pathname);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireApiAuth(req, { allowedRoles: ["ADMIN"] });
  if (!auth.ok) return auth.response;

  const { pathname } = new URL(req.url);
  const { id: rawId } = await context.params;
  const cekId = parseRobotId(rawId, pathname);
  if (!cekId.ok) {
    return cekId.response;
  }

  try {
    const robot = await prisma.robot.findUnique({
      where: { id: cekId.id },
      select: {
        id: true,
        _count: { select: { logs: true } },
      },
    });

    if (!robot) {
      return notFoundProblem(`Robot dengan id "${cekId.id}" tidak ditemukan.`, pathname);
    }

    if (robot._count.logs > 0) {
      return conflictProblem(
        `Robot "${cekId.id}" tidak dapat dihapus karena masih memiliki ${robot._count.logs} entri log black box (onDelete: Restrict).`,
        pathname
      );
    }

    await prisma.robot.delete({ where: { id: cekId.id } });
    revalidateTag("robot", "max");
    return new Response(null, { status: 204 });
  } catch (err) {
    if (isPrismaErrorCode(err, "P2025")) {
      return notFoundProblem(`Robot dengan id "${cekId.id}" tidak ditemukan.`, pathname);
    }
    if (isPrismaErrorCode(err, "P2003")) {
      return conflictProblem(
        `Robot "${cekId.id}" tidak dapat dihapus karena masih dirujuk oleh data log terkait.`,
        pathname
      );
    }
    console.error("DELETE /api/v1/robots/[id] gagal:", err);
    return internalServerProblem(pathname);
  }
}
