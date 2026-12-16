import type { Prisma } from "@prisma/client";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { skemaItemPost, skemaQueryItem } from "@/lib/skema";
import { requireApiAuth } from "@/lib/auth/session";
import { cariItemPublik } from "@/lib/dal/item";
import {
  badRequestProblem,
  conflictProblem,
  internalServerProblem,
  isPrismaErrorCode,
  parseJsonBody,
  unprocessableProblem,
} from "@/lib/api/problem";

export async function GET(req: Request) {
  const { searchParams, pathname } = new URL(req.url);
  const queryHasil = skemaQueryItem.safeParse(Object.fromEntries(searchParams.entries()));

  if (!queryHasil.success) {
    const pesan = queryHasil.error.issues.map((i) => i.message).join("; ");
    return badRequestProblem(pesan || "Parameter query tidak valid.", pathname);
  }

  const { q, halaman, batas, kategori, tersedia } = queryHasil.data;

  if (q !== undefined && q.length > 0) {
    try {
      const data = await cariItemPublik(q);
      return Response.json({
        data,
        meta: {
          halaman: 1,
          batas: 50,
          total: data.length,
          totalHalaman: data.length > 0 ? 1 : 0,
        },
      });
    } catch (err) {
      console.error("GET /api/v1/items?q= gagal:", err);
      return internalServerProblem(pathname);
    }
  }

  const where: Prisma.ItemWhereInput = {
    ...(kategori ? { kategori } : {}),
    ...(typeof tersedia === "boolean" ? { tersedia } : {}),
  };

  try {
    const [data, total] = await prisma.$transaction([
      prisma.item.findMany({
        where,
        orderBy: { id: "asc" },
        skip: (halaman - 1) * batas,
        take: batas,
      }),
      prisma.item.count({ where }),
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
    console.error("GET /api/v1/items gagal:", err);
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

  const hasil = skemaItemPost.safeParse(parsedBody.data);
  if (!hasil.success) {
    return unprocessableProblem(hasil.error, pathname);
  }

  try {
    const created = await prisma.item.create({
      data: hasil.data,
    });

    revalidateTag("item", "max");

    return Response.json(
      { data: created },
      {
        status: 201,
        headers: {
          Location: `/api/v1/items/${created.id}`,
        },
      }
    );
  } catch (err) {
    if (isPrismaErrorCode(err, "P2002")) {
      return conflictProblem(
        `Item dengan judul "${hasil.data.judul}" sudah terdaftar.`,
        pathname
      );
    }
    console.error("POST /api/v1/items gagal:", err);
    return internalServerProblem(pathname);
  }
}
