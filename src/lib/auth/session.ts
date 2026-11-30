import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { problemResponse } from "@/lib/api/problem";

/**
 * Modul Autentikasi, Penandatanganan Cookie Sesi (HMAC-SHA256), & Otorisasi RBAC (Milestone 3 - v0.3)
 * - Mendukung minimal 3 peran: OPERATOR, FORENSIC, ADMIN
 * - Kata sandi akun sintetis di-hash memakai scrypt (per-user salt) + timingSafeEqual
 * - Tidak menyimpan kata sandi plaintext di source code
 */

export type AuthRole = "OPERATOR" | "FORENSIC" | "ADMIN";

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: AuthRole;
  kedaluwarsa: number;
}

interface DemoUserRecord {
  userId: string;
  email: string;
  name: string;
  role: AuthRole;
  saltHex: string;
  scryptHashHex: string;
}

const SESSION_DURATION_MS = 1000 * 60 * 60 * 8;

// Kunci penandatangan sesi runtime (diambil dari env atau random ephemeral bila env test belum di-set)
const gAuth = globalThis as unknown as {
  ephemeralSessionSecret?: string;
  syntheticUsers?: DemoUserRecord[];
  envFingerprint?: string;
};

function getSessionSecret(): string {
  const fromEnv = (
    process.env.SESSION_SECRET ??
    process.env.AEAD_MASTER_KEY_HEX ??
    ""
  ).trim();
  if (fromEnv.length >= 32) {
    return fromEnv;
  }
  if (!gAuth.ephemeralSessionSecret) {
    gAuth.ephemeralSessionSecret = randomBytes(32).toString("hex");
  }
  return gAuth.ephemeralSessionSecret;
}

export function hashPasswordScrypt(password: string, saltHex?: string): {
  saltHex: string;
  hashHex: string;
} {
  const salt = saltHex ?? randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 32).toString("hex");
  return { saltHex: salt, hashHex: derived };
}

export function verifyPasswordScrypt(
  password: string,
  saltHex: string,
  expectedHashHex: string
): boolean {
  const actualBuf = scryptSync(password, saltHex, 32);
  const expectedBuf = Buffer.from(expectedHashHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

function getSyntheticUsers(): DemoUserRecord[] {
  // Baca sandi akun sintetis dari environment variables (tidak menyimpan kredensial plaintext di repository)
  const opPass = process.env.SYNTHETIC_OPERATOR_PASSWORD;
  const forPass = process.env.SYNTHETIC_FORENSIC_PASSWORD;
  const admPass = process.env.SYNTHETIC_ADMIN_PASSWORD || process.env.DEMO_KATA_SANDI;
  const envFingerprint = [
    opPass ?? "",
    forPass ?? "",
    admPass ?? "",
    process.env.DEMO_EMAIL ?? "",
  ].join("|");

  if (gAuth.syntheticUsers && gAuth.envFingerprint === envFingerprint) {
    return gAuth.syntheticUsers;
  }

  const makeUser = (
    userId: string,
    email: string,
    name: string,
    role: AuthRole,
    pass: string
  ): DemoUserRecord => {
    const { saltHex, hashHex } = hashPasswordScrypt(pass);
    return { userId, email, name, role, saltHex, scryptHashHex: hashHex };
  };

  const list: DemoUserRecord[] = [];
  if (opPass) {
    list.push(
      makeUser("usr-operator-a", "operator-a@fleet.local", "Operator Gudang A", "OPERATOR", opPass),
      makeUser("usr-operator-b", "operator-b@fleet.local", "Operator Gudang B", "OPERATOR", opPass)
    );
  }
  if (forPass) {
    list.push(
      makeUser("usr-forensic-01", "forensic@fleet.local", "Penyelidik Forensik", "FORENSIC", forPass)
    );
  }
  if (admPass) {
    list.push(
      makeUser("usr-admin-01", "admin@fleet.local", "Administrator Sistem", "ADMIN", admPass)
    );
  }

  if (process.env.DEMO_EMAIL && process.env.DEMO_KATA_SANDI) {
    list.push(
      makeUser(
        "usr-demo-pengelola",
        process.env.DEMO_EMAIL,
        "Pengelola Laboratorium",
        "ADMIN",
        process.env.DEMO_KATA_SANDI
      )
    );
  }

  gAuth.syntheticUsers = list;
  gAuth.envFingerprint = envFingerprint;
  return list;
}

export function authenticateSyntheticUser(
  email: string,
  password: string
): Omit<SessionPayload, "kedaluwarsa"> | null {
  const user = getSyntheticUsers().find(
    (u) => u.email.toLowerCase() === email.trim().toLowerCase()
  );
  if (!user) return null;
  if (!verifyPasswordScrypt(password, user.saltHex, user.scryptHashHex)) {
    return null;
  }
  return {
    userId: user.userId,
    email: user.email,
    name: user.name,
    role: user.role,
  };
}

export function createSignedSessionToken(
  user: Omit<SessionPayload, "kedaluwarsa">,
  ttlMs = SESSION_DURATION_MS
): string {
  const payload: SessionPayload = {
    ...user,
    kedaluwarsa: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (
      !parsed ||
      typeof parsed.email !== "string" ||
      typeof parsed.userId !== "string" ||
      typeof parsed.role !== "string" ||
      typeof parsed.kedaluwarsa !== "number"
    ) {
      return null;
    }
    if (parsed.kedaluwarsa < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function extractSessionFromRequest(req: Request): SessionPayload | null {
  // 1. Cek Authorization Bearer token (untuk API client & pengujian Vitest)
  const authHeader = req.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    const verified = verifySessionToken(token);
    if (verified) return verified;
  }

  // 2. Cek cookie `sesi`
  const cookieHeader = req.headers.get("cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (name === "sesi") {
      const verified = verifySessionToken(val);
      if (verified) return verified;
    }
  }

  return null;
}

export function unauthorizedProblem(instance?: string): Response {
  return problemResponse({
    type: "https://robot-fleet.local/problems/unauthorized",
    title: "Autentikasi diperlukan",
    status: 401,
    detail: "Sesi tidak ditemukan atau sudah kedaluwarsa. Silakan masuk terlebih dahulu.",
    ...(instance ? { instance } : {}),
  });
}

export function forbiddenProblem(detail: string, instance?: string): Response {
  return problemResponse({
    type: "https://robot-fleet.local/problems/forbidden",
    title: "Akses ditolak",
    status: 403,
    detail,
    ...(instance ? { instance } : {}),
  });
}

export function requireApiAuth(
  req: Request,
  options?: { allowedRoles?: AuthRole[] }
): { ok: true; session: SessionPayload } | { ok: false; response: Response } {
  const { pathname } = new URL(req.url);
  const session = extractSessionFromRequest(req);
  if (!session) {
    return { ok: false, response: unauthorizedProblem(pathname) };
  }
  if (options?.allowedRoles && !options.allowedRoles.includes(session.role)) {
    return {
      ok: false,
      response: forbiddenProblem(
        `Peran "${session.role}" tidak memiliki kewenangan untuk mengakses resource ini.`,
        pathname
      ),
    };
  }
  return { ok: true, session };
}
