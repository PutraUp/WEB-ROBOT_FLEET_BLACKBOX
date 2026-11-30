import { z } from "zod";
import { requireApiAuth } from "@/lib/auth/session";
import {
  containIncident,
  recoverIncident,
  triggerApiFuzzingScenario,
  triggerBenignFalsePositiveTraffic,
  triggerBruteForceScenario,
  triggerCryptoTamperScenario,
} from "@/lib/security/siem-engine";
import { loadSiemStore, saveSiemStore } from "@/lib/security/siem-store";
import {
  badRequestProblem,
  internalServerProblem,
  parseJsonBody,
  unprocessableProblem,
} from "@/lib/api/problem";

const skemaSiemAksi = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("trigger_bruteforce"),
    sourceIp: z.string().trim().optional(),
  }),
  z.object({
    action: z.literal("trigger_fuzzing"),
    sourceIp: z.string().trim().optional(),
  }),
  z.object({
    action: z.literal("trigger_crypto_tamper"),
    sourceIp: z.string().trim().optional(),
  }),
  z.object({
    action: z.literal("trigger_benign_fp"),
    sourceIp: z.string().trim().optional(),
  }),
  z.object({
    action: z.literal("contain_alert"),
    alertId: z.string().trim().min(3),
  }),
  z.object({
    action: z.literal("recover_alert"),
    alertId: z.string().trim().min(3),
  }),
  z.object({
    action: z.literal("classify_alert"),
    alertId: z.string().trim().min(3),
    classification: z.enum(["TRUE_POSITIVE", "FALSE_POSITIVE"]),
    analysisReason: z.string().trim().min(5).max(200),
  }),
]);

export async function GET(req: Request) {
  const auth = requireApiAuth(req, { allowedRoles: ["FORENSIC", "ADMIN"] });
  if (!auth.ok) return auth.response;

  const { pathname } = new URL(req.url);
  try {
    const store = loadSiemStore();
    return Response.json({
      ntpClock: "SYNCED_UTC",
      serverTimeUtc: new Date().toISOString(),
      rules: store.rules,
      blockedIps: store.blockedIps,
      alerts: store.alerts.slice(0, 30),
      logs: store.logs.slice(0, 50),
    });
  } catch (err) {
    console.error("GET /api/v1/security/siem gagal:", err);
    return internalServerProblem(pathname);
  }
}

export async function POST(req: Request) {
  const auth = requireApiAuth(req, { allowedRoles: ["FORENSIC", "ADMIN"] });
  if (!auth.ok) return auth.response;

  const { pathname } = new URL(req.url);
  const parsed = await parseJsonBody(req, pathname);
  if (!parsed.ok) return parsed.response;

  const hasil = skemaSiemAksi.safeParse(parsed.data);
  if (!hasil.success) {
    return unprocessableProblem(hasil.error, pathname);
  }

  try {
    const store = loadSiemStore();
    const input = hasil.data;

    if (input.action === "trigger_bruteforce") {
      const triggeredAlerts = triggerBruteForceScenario(store, input.sourceIp);
      saveSiemStore(store);
      return Response.json({ success: true, triggeredAlerts, store });
    }

    if (input.action === "trigger_fuzzing") {
      const triggeredAlerts = triggerApiFuzzingScenario(store, input.sourceIp);
      saveSiemStore(store);
      return Response.json({ success: true, triggeredAlerts, store });
    }

    if (input.action === "trigger_crypto_tamper") {
      const triggeredAlerts = triggerCryptoTamperScenario(store, input.sourceIp);
      saveSiemStore(store);
      return Response.json({ success: true, triggeredAlerts, store });
    }

    if (input.action === "trigger_benign_fp") {
      const res = triggerBenignFalsePositiveTraffic(store, input.sourceIp);
      saveSiemStore(store);
      return Response.json({ success: true, ...res, store });
    }

    if (input.action === "contain_alert") {
      const alert = containIncident(store, input.alertId);
      saveSiemStore(store);
      return Response.json({ success: true, alert, store });
    }

    if (input.action === "recover_alert") {
      const alert = recoverIncident(store, input.alertId);
      saveSiemStore(store);
      return Response.json({ success: true, alert, store });
    }

    if (input.action === "classify_alert") {
      const alert = store.alerts.find((a) => a.alertId === input.alertId);
      if (!alert) return badRequestProblem(`Alert "${input.alertId}" tidak ditemukan.`, pathname);
      alert.classification = input.classification;
      alert.analysisReason = input.analysisReason;
      saveSiemStore(store);
      return Response.json({ success: true, alert, store });
    }

    return badRequestProblem("Aksi tidak valid.", pathname);
  } catch (err) {
    console.error("POST /api/v1/security/siem gagal:", err);
    return internalServerProblem(pathname);
  }
}
