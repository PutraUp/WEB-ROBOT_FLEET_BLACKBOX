import { z } from "zod";
import { skemaIdInt, skemaRobotId } from "@/lib/skema";

export type ProblemDetails = {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  errors?: Record<string, string[] | undefined>;
};

const PROBLEM_CONTENT_TYPE = "application/problem+json; charset=utf-8";
const PROBLEM_BASE_URL = "https://robot-fleet.local/problems";

export function problemResponse(
  problem: ProblemDetails,
  extraHeaders?: HeadersInit
): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", PROBLEM_CONTENT_TYPE);
  return Response.json(problem, {
    status: problem.status,
    headers,
  });
}

export function badRequestProblem(detail: string, instance?: string): Response {
  return problemResponse({
    type: `${PROBLEM_BASE_URL}/bad-request`,
    title: "Permintaan tidak valid",
    status: 400,
    detail,
    ...(instance ? { instance } : {}),
  });
}

export function notFoundProblem(detail: string, instance?: string): Response {
  return problemResponse({
    type: `${PROBLEM_BASE_URL}/not-found`,
    title: "Resource tidak ditemukan",
    status: 404,
    detail,
    ...(instance ? { instance } : {}),
  });
}

export function conflictProblem(detail: string, instance?: string): Response {
  return problemResponse({
    type: `${PROBLEM_BASE_URL}/conflict`,
    title: "Konflik integritas data",
    status: 409,
    detail,
    ...(instance ? { instance } : {}),
  });
}

export function unprocessableProblem(
  error: z.ZodError,
  instance?: string,
  detail = "Muatan permintaan gagal melewati validasi skema."
): Response {
  const flat = z.flattenError(error);
  const errors: Record<string, string[] | undefined> = { ...flat.fieldErrors };
  if (flat.formErrors.length > 0) {
    errors._form = flat.formErrors;
  }

  return problemResponse({
    type: `${PROBLEM_BASE_URL}/validation-error`,
    title: "Validasi data gagal",
    status: 422,
    detail,
    ...(instance ? { instance } : {}),
    errors,
  });
}

export function internalServerProblem(instance?: string): Response {
  return problemResponse({
    type: `${PROBLEM_BASE_URL}/internal-error`,
    title: "Kesalahan server internal",
    status: 500,
    detail: "Terjadi kesalahan saat memproses permintaan ke basis data.",
    ...(instance ? { instance } : {}),
  });
}

export async function parseJsonBody(
  req: Request,
  instance?: string
): Promise<{ ok: true; data: unknown } | { ok: false; response: Response }> {
  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return {
      ok: false,
      response: badRequestProblem("Gagal membaca tubuh permintaan HTTP.", instance),
    };
  }

  if (!raw.trim()) {
    return {
      ok: false,
      response: badRequestProblem("Body permintaan wajib berupa objek JSON yang tidak kosong.", instance),
    };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {
        ok: false,
        response: badRequestProblem("Body permintaan wajib berupa objek JSON ({...}).", instance),
      };
    }
    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      response: badRequestProblem("Body bukan JSON yang valid (sintaks JSON rusak).", instance),
    };
  }
}

export function parsePositiveIntId(
  rawId: string,
  instance?: string
): { ok: true; id: number } | { ok: false; response: Response } {
  const hasil = skemaIdInt.safeParse(rawId);
  if (!hasil.success) {
    return {
      ok: false,
      response: badRequestProblem(
        hasil.error.issues[0]?.message ?? "Parameter id harus berupa bilangan bulat positif.",
        instance
      ),
    };
  }
  return { ok: true, id: hasil.data };
}

export function parseRobotId(
  rawId: string,
  instance?: string
): { ok: true; id: string } | { ok: false; response: Response } {
  const hasil = skemaRobotId.safeParse(rawId);
  if (!hasil.success) {
    return {
      ok: false,
      response: badRequestProblem(
        hasil.error.issues[0]?.message ?? "Format id robot tidak valid.",
        instance
      ),
    };
  }
  return { ok: true, id: hasil.data };
}

export function isPrismaErrorCode(err: unknown, code: string): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === code
  );
}
