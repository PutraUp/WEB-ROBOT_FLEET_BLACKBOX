import { revalidateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { skemaItemPatch } from "@/lib/skema";
import { ambilSesi } from "@/lib/dal";
import { unauthorizedProblem } from "@/lib/auth/session";
import { hapusItemMilik, cariItemMilik } from "@/lib/layanan/item";
import { catatKejadian } from "@/lib/security/kejadian";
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
  const p = await ambilSesi();
  if (!p) {
    return unauthorizedProblem(pathname);
  }

  const { id: rawId } = await context.params;
  const cekId = parsePositiveIntId(rawId, pathname);
  if (!cekId.ok) {
    return cekId.response;
  }

  try {
    const item = await cariItemMilik(p, cekId.id);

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
  const { pathname } = new URL(req.url);
  const p = await ambilSesi();
  if (!p) {
    return unauthorizedProblem(pathname);
  }

  const { id: rawId } = await context.params;
  const id = z.coerce.number().int().positive().safeParse(rawId);
  if (!id.success) {
    return unprocessableProblem(
      id.error,
      pathname,
      "Parameter id harus berupa bilangan bulat positif."
    );
  }

  const parsedBody = await parseJsonBody(req, pathname);
  if (!parsedBody.ok) {
    return parsedBody.response;
  }

  const data = skemaItemPatch.safeParse(parsedBody.data);
  if (!data.success) {
    return unprocessableProblem(data.error, pathname);
  }

  try {
    const cakupan = p.peran === "ADMIN" ? {} : { pemilikId: p.id };
    const hasilUpdate = await prisma.item.updateMany({
      where: {
        id: id.data,
        ...cakupan,
      },
      data: data.data,
    });

    if (hasilUpdate.count === 0) {
      catatKejadian("akses_ditolak", {
        userId: p.id,
        itemId: id.data,
        rute: "PATCH /api/v1/items/[id]",
      });
      return notFoundProblem(`Item dengan id ${id.data} tidak ditemukan.`, pathname);
    }

    const updated =
      typeof prisma.item.findUnique === "function"
        ? await prisma.item.findUnique({ where: { id: id.data } })
        : null;

    revalidateTag("item", "max");

    return Response.json({
      data: updated ?? { id: id.data, ...data.data },
    });
  } catch (err) {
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
  const { pathname } = new URL(req.url);
  const p = await ambilSesi();
  if (!p) {
    return unauthorizedProblem(pathname);
  }

  const { id: rawId } = await context.params;
  const cekId = parsePositiveIntId(rawId, pathname);
  if (!cekId.ok) {
    return cekId.response;
  }

  try {
    const terhapus = await hapusItemMilik(p, cekId.id);
    if (!terhapus) {
      return notFoundProblem(`Item dengan id ${cekId.id} tidak ditemukan.`, pathname);
    }

    revalidateTag("item", "max");

    return new Response(null, { status: 204 });
  } catch (err) {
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
