import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { skemaItemPatch } from "@/lib/skema";
import { requireApiAuth } from "@/lib/auth/session";
import {
  conflictProblem,
  internalServerProblem,
  isPrismaErrorCode,
  notFoundProblem,
  parseJsonBody,
  parsePositiveIntId,
  unprocessableProblem,
} from "@/lib/api/problem";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { pathname } = new URL(req.url);
  const { id: rawId } = await context.params;
  const cekId = parsePositiveIntId(rawId, pathname);
  if (!cekId.ok) {
    return cekId.response;
  }

  try {
    const item = await prisma.item.findUnique({
      where: { id: cekId.id },
    });

    if (!item) {
      return notFoundProblem(`Item dengan id ${cekId.id} tidak ditemukan.`, pathname);
    }

    return Response.json({ data: item });
  } catch (err) {
    console.error("GET /api/v1/items/[id] gagal:", err);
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
  const cekId = parsePositiveIntId(rawId, pathname);
  if (!cekId.ok) {
    return cekId.response;
  }

  const parsedBody = await parseJsonBody(req, pathname);
  if (!parsedBody.ok) {
    return parsedBody.response;
  }

  const hasil = skemaItemPatch.safeParse(parsedBody.data);
  if (!hasil.success) {
    return unprocessableProblem(hasil.error, pathname);
  }

  try {
    const updated = await prisma.item.update({
      where: { id: cekId.id },
      data: hasil.data,
    });

    revalidateTag("item", "max");

    return Response.json({ data: updated });
  } catch (err) {
    if (isPrismaErrorCode(err, "P2025")) {
      return notFoundProblem(`Item dengan id ${cekId.id} tidak ditemukan.`, pathname);
    }
    if (isPrismaErrorCode(err, "P2002")) {
      return conflictProblem("Judul item baru sudah digunakan oleh item lain.", pathname);
    }
    console.error("PATCH /api/v1/items/[id] gagal:", err);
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
  const cekId = parsePositiveIntId(rawId, pathname);
  if (!cekId.ok) {
    return cekId.response;
  }

  try {
    await prisma.item.delete({
      where: { id: cekId.id },
    });

    revalidateTag("item", "max");

    return new Response(null, { status: 204 });
  } catch (err) {
    if (isPrismaErrorCode(err, "P2025")) {
      return notFoundProblem(`Item dengan id ${cekId.id} tidak ditemukan.`, pathname);
    }
    if (isPrismaErrorCode(err, "P2003")) {
      return conflictProblem(
        `Item dengan id ${cekId.id} masih dirujuk oleh data lain.`,
        pathname
      );
    }
    console.error("DELETE /api/v1/items/[id] gagal:", err);
    return internalServerProblem(pathname);
  }
}
