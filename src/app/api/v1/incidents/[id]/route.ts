import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { skemaIncidentPatch } from "@/lib/skema";
import { forbiddenProblem, requireApiAuth } from "@/lib/auth/session";
import {
  badRequestProblem,
  internalServerProblem,
  notFoundProblem,
  parseJsonBody,
  unprocessableProblem,
} from "@/lib/api/problem";

const uuidSchema = z.string().trim().uuid("Format id insiden harus berupa UUID valid");

function canAccessIncident(ownerEmail: string, sessionEmail: string, role: string): boolean {
  return role === "ADMIN" || ownerEmail === sessionEmail;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireApiAuth(req, {
    allowedRoles: ["OPERATOR", "FORENSIC", "ADMIN"],
  });
  if (!auth.ok) return auth.response;

  const { pathname } = new URL(req.url);
  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return badRequestProblem("Format id insiden harus berupa UUID valid.", pathname);
  }

  try {
    const incident = await prisma.incidentRecord.findUnique({
      where: { id: parsedId.data },
    });

    if (!incident) {
      return notFoundProblem(`Insiden dengan id "${parsedId.data}" tidak ditemukan.`, pathname);
    }

    if (!canAccessIncident(incident.investigatorName, auth.session.email, auth.session.role)) {
      return forbiddenProblem(
        "Akses ditolak: Anda bukan pemilik laporan insiden ini.",
        pathname
      );
    }

    return Response.json({ data: incident });
  } catch (err) {
    console.error("GET /api/v1/incidents/[id] gagal:", err);
    return internalServerProblem(pathname);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireApiAuth(req, {
    allowedRoles: ["OPERATOR", "FORENSIC", "ADMIN"],
  });
  if (!auth.ok) return auth.response;

  const { pathname } = new URL(req.url);
  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return badRequestProblem("Format id insiden harus berupa UUID valid.", pathname);
  }

  const parsedBody = await parseJsonBody(req, pathname);
  if (!parsedBody.ok) return parsedBody.response;

  const hasil = skemaIncidentPatch.safeParse(parsedBody.data);
  if (!hasil.success) {
    return unprocessableProblem(hasil.error, pathname);
  }

  try {
    const existing = await prisma.incidentRecord.findUnique({
      where: { id: parsedId.data },
    });

    if (!existing) {
      return notFoundProblem(`Insiden dengan id "${parsedId.data}" tidak ditemukan.`, pathname);
    }

    if (!canAccessIncident(existing.investigatorName, auth.session.email, auth.session.role)) {
      return forbiddenProblem(
        "Akses ditolak: Anda tidak berwenang mengubah laporan insiden milik pengguna lain.",
        pathname
      );
    }

    const updated = await prisma.incidentRecord.update({
      where: { id: parsedId.data },
      data: hasil.data,
    });

    return Response.json({ data: updated });
  } catch (err) {
    console.error("PATCH /api/v1/incidents/[id] gagal:", err);
    return internalServerProblem(pathname);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireApiAuth(req, {
    allowedRoles: ["OPERATOR", "FORENSIC", "ADMIN"],
  });
  if (!auth.ok) return auth.response;

  const { pathname } = new URL(req.url);
  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return badRequestProblem("Format id insiden harus berupa UUID valid.", pathname);
  }

  try {
    const existing = await prisma.incidentRecord.findUnique({
      where: { id: parsedId.data },
    });

    if (!existing) {
      return notFoundProblem(`Insiden dengan id "${parsedId.data}" tidak ditemukan.`, pathname);
    }

    if (!canAccessIncident(existing.investigatorName, auth.session.email, auth.session.role)) {
      return forbiddenProblem(
        "Akses ditolak: Anda tidak berwenang menghapus laporan insiden milik pengguna lain.",
        pathname
      );
    }

    await prisma.incidentRecord.delete({ where: { id: parsedId.data } });
    return new Response(null, { status: 204 });
  } catch (err) {
    console.error("DELETE /api/v1/incidents/[id] gagal:", err);
    return internalServerProblem(pathname);
  }
}
