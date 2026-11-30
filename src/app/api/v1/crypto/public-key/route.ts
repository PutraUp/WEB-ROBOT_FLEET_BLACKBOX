import { z } from "zod";
import { requireApiAuth } from "@/lib/auth/session";
import {
  generateAndStoreKeyPair,
  handleKeyCompromise,
  listPublicRegistry,
  PublicKeyVaultError,
  revokeSigningKey,
  rotateSigningKey,
  signForensicDispatch,
  verifyForensicDispatch,
} from "@/lib/crypto/public-key";
import { loadVaultStore, saveVaultStore } from "@/lib/crypto/vault-store";
import { recordSecurityEvent } from "@/lib/security/siem-engine";
import { loadSiemStore, saveSiemStore } from "@/lib/security/siem-store";
import {
  badRequestProblem,
  internalServerProblem,
  parseJsonBody,
  unprocessableProblem,
} from "@/lib/api/problem";
import { getRobotsAsync } from "@/lib/data";

const skemaAksi = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("generate_key"),
    ownerId: z.string().trim().min(2).max(40),
    role: z.enum(["OPERATOR", "FORENSIC", "ADMIN", "ROBOT_UNIT"]),
  }),
  z.object({
    action: z.literal("sign_dispatch"),
    keyId: z.string().trim().min(3),
    robotId: z.string().trim().regex(/^AGV-\d{2,4}$/),
    seq: z.coerce.number().int().min(1),
    checkpointHead: z.string().trim().min(16).max(128),
    reportSummary: z.string().trim().min(5).max(300),
  }),
  z.object({
    action: z.literal("verify_dispatch"),
    signedDoc: z.object({
      robotId: z.string().trim().min(1),
      seq: z.coerce.number().int().min(1),
      checkpointHead: z.string().trim().min(1),
      reportSummary: z.string().trim().min(1),
      keyId: z.string().trim().min(1),
      fingerprintSha256: z.string().trim().min(1),
      signedAt: z.string().trim().min(1),
      algorithm: z.literal("Ed25519"),
      signatureBase64: z.string().trim().min(1),
    }),
    allowRotatedVerification: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("rotate_key"),
    keyId: z.string().trim().min(3),
    reason: z.string().trim().min(3).max(150).optional(),
  }),
  z.object({
    action: z.literal("revoke_key"),
    keyId: z.string().trim().min(3),
    reason: z.string().trim().min(3).max(150).optional(),
  }),
  z.object({
    action: z.literal("report_compromise"),
    keyId: z.string().trim().min(3),
    reason: z.string().trim().min(5).max(200),
  }),
]);

export async function GET(req: Request) {
  const { pathname } = new URL(req.url);
  try {
    const { store } = loadVaultStore();
    const robots = await getRobotsAsync();

    return Response.json({
      algorithm: "Ed25519 (RFC 8032 / FIPS 186-5)",
      atRestProtection: "AES-256-GCM (NIST SP 800-38D)",
      registry: listPublicRegistry(store),
      auditEvents: store.auditEvents.slice(0, 25),
      robots: robots.map((r) => ({
        id: r.id,
        name: r.name,
        checkpointHead: r.checkpointHead ?? "0".repeat(64),
        totalLogsCount: r.totalLogsCount,
      })),
    });
  } catch (err) {
    console.error("GET /api/v1/crypto/public-key gagal:", err);
    return internalServerProblem(pathname);
  }
}

export async function POST(req: Request) {
  const auth = requireApiAuth(req, { allowedRoles: ["FORENSIC", "ADMIN"] });
  if (!auth.ok) return auth.response;

  const { pathname } = new URL(req.url);
  const parsed = await parseJsonBody(req, pathname);
  if (!parsed.ok) {
    return parsed.response;
  }

  const hasil = skemaAksi.safeParse(parsed.data);
  if (!hasil.success) {
    return unprocessableProblem(hasil.error, pathname);
  }

  try {
    const { store, masterKeyHex } = loadVaultStore();
    const input = hasil.data;

    if (input.action === "generate_key") {
      const created = generateAndStoreKeyPair(store, {
        ownerId: input.ownerId,
        role: input.role,
        masterKeyHex,
      });
      saveVaultStore(store);
      return Response.json({
        success: true,
        key: created,
        registry: listPublicRegistry(store),
        auditEvents: store.auditEvents.slice(0, 25),
      });
    }

    if (input.action === "sign_dispatch") {
      const signedDoc = signForensicDispatch(store, {
        keyId: input.keyId,
        robotId: input.robotId,
        seq: input.seq,
        checkpointHead: input.checkpointHead,
        reportSummary: input.reportSummary,
        masterKeyHex,
      });
      saveVaultStore(store);
      return Response.json({
        success: true,
        signedDoc,
        auditEvents: store.auditEvents.slice(0, 25),
      });
    }

    if (input.action === "verify_dispatch") {
      const verification = verifyForensicDispatch(store, input.signedDoc, {
        allowRotatedVerification: input.allowRotatedVerification,
      });
      saveVaultStore(store);

      if (!verification.valid) {
        const siemStore = loadSiemStore();
        const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
        recordSecurityEvent(siemStore, {
          sourceIp: forwarded,
          actor: input.signedDoc.keyId,
          route: pathname,
          eventType:
            verification.code === "COMPROMISED_KEY_REJECTED" ? "KEY_COMPROMISE" : "CRYPTO_TAMPER",
          statusCode: 422,
          details: `${verification.code}: ${verification.reason}`,
        });
        saveSiemStore(siemStore);
      }

      return Response.json(
        {
          success: verification.valid,
          verification,
          auditEvents: store.auditEvents.slice(0, 25),
        },
        { status: verification.valid ? 200 : 422 }
      );
    }

    if (input.action === "rotate_key") {
      const result = rotateSigningKey(store, input.keyId, input.reason, masterKeyHex);
      saveVaultStore(store);
      return Response.json({
        success: true,
        ...result,
        registry: listPublicRegistry(store),
        auditEvents: store.auditEvents.slice(0, 25),
      });
    }

    if (input.action === "revoke_key") {
      const revoked = revokeSigningKey(store, input.keyId, input.reason);
      saveVaultStore(store);
      return Response.json({
        success: true,
        revoked,
        registry: listPublicRegistry(store),
        auditEvents: store.auditEvents.slice(0, 25),
      });
    }

    if (input.action === "report_compromise") {
      const result = handleKeyCompromise(store, input.keyId, input.reason, masterKeyHex);
      saveVaultStore(store);
      return Response.json({
        success: true,
        ...result,
        registry: listPublicRegistry(store),
        auditEvents: store.auditEvents.slice(0, 25),
      });
    }

    return badRequestProblem("Aksi tidak dikenal.", pathname);
  } catch (err) {
    if (err instanceof PublicKeyVaultError) {
      return badRequestProblem(err.message, pathname);
    }
    console.error("POST /api/v1/crypto/public-key gagal:", err);
    return internalServerProblem(pathname);
  }
}
