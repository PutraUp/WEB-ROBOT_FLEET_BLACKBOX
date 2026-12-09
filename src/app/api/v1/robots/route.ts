import type { Prisma } from "@prisma/client";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { skemaQueryRobot, skemaRobotPost } from "@/lib/skema";
import { requireApiAuth } from "@/lib/auth/session";
import {
  badRequestProblem,
  conflictProblem,
  internalServerProblem,
  isPrismaErrorCode,
  parseJsonBody,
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

export async function GET(req: Request) {
  const { searchParams, pathname } = new URL(req.url);
  const queryHasil = skemaQueryRobot.safeParse(Object.fromEntries(searchParams.entries()));

  if (!queryHasil.success) {
    const pesan = queryHasil.error.issues.map((i) => i.message).join("; ");
    return badRequestProblem(pesan || "Parameter query tidak valid.", pathname);
  }

  const { halaman, batas, status, zone } = queryHasil.data;
  const where: Prisma.RobotWhereInput = {
    ...(status ? { status } : {}),
    ...(zone ? { zone: { contains: zone, mode: "insensitive" } } : {}),
  };

  try {
    const [data, total] = await prisma.$transaction([
      prisma.robot.findMany({
        where,
        select: ROBOT_PUBLIC_SELECT,
        orderBy: { id: "asc" },
        skip: (halaman - 1) * batas,
        take: batas,
      }),
      prisma.robot.count({ where }),
    ]);

    return Response.json({
      data,
      meta: {
        halaman,
        batas,
        total,
        totalHalaman: Math.ceil(total / batas),
      },
    });
  } catch (err) {
    console.error("GET /api/v1/robots gagal:", err);
    return internalServerProblem(pathname);
  }
}

export async function POST(req: Request) {
  const auth = requireApiAuth(req, { allowedRoles: ["OPERATOR", "ADMIN"] });
  if (!auth.ok) return auth.response;

  const { pathname } = new URL(req.url);
  const parsedBody = await parseJsonBody(req, pathname);
  if (!parsedBody.ok) {
    return parsedBody.response;
  }

  const hasil = skemaRobotPost.safeParse(parsedBody.data);
  if (!hasil.success) {
    return unprocessableProblem(hasil.error, pathname);
  }

  try {
    const created = await prisma.robot.create({
      data: hasil.data,
      select: ROBOT_PUBLIC_SELECT,
    });

    revalidateTag("robot", "max");

    return Response.json(
      { data: created },
      {
        status: 201,
        headers: {
          Location: `/api/v1/robots/${encodeURIComponent(created.id)}`,
        },
      }
    );
  } catch (err) {
    if (isPrismaErrorCode(err, "P2002")) {
      return conflictProblem(
        `Robot dengan id "${hasil.data.id}" atau hmacKey tersebut sudah terdaftar.`,
        pathname
      );
    }
    console.error("POST /api/v1/robots gagal:", err);
    return internalServerProblem(pathname);
  }
}
