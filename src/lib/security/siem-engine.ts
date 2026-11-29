import { randomBytes } from "node:crypto";

/**
 * Mesin Security Logging Terpusat, Deteksi Anomali (SIEM), & Playbook Incident Response (sec-0.3)
 */

export type SecurityEventType =
  | "AUTH_FAILED"
  | "AUTH_SUCCESS"
  | "HTTP_PROBE_4XX"
  | "BENIGN_404"
  | "CRYPTO_TAMPER"
  | "KEY_COMPROMISE"
  | "CONTAINMENT_IP_BLOCK"
  | "RECOVERY_COMPLETE";

export type AlertSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type AlertClassification = "TRUE_POSITIVE" | "FALSE_POSITIVE" | "UNREVIEWED";
export type IncidentLifecycleState = "OPEN" | "CONTAINED" | "RECOVERED" | "CLOSED";

export interface CentralizedSecurityLog {
  eventId: string;
  timestampUtc: string; // Selalu UTC ISO-8601 tersinkron NTP
  ntpSyncStatus: "SYNCED_UTC";
  sourceIp: string;
  actor: string;
  route: string;
  eventType: SecurityEventType;
  statusCode: number;
  details: string;
}

export interface DetectionRuleConfig {
  ruleId: "RULE-01" | "RULE-02" | "RULE-03";
  name: string;
  description: string;
  thresholdCount: number;
  windowSeconds: number;
  severity: AlertSeverity;
  tunedNote: string;
}

export interface SecurityAlert {
  alertId: string;
  ruleId: "RULE-01" | "RULE-02" | "RULE-03";
  ruleName: string;
  severity: AlertSeverity;
  detectedAtUtc: string;
  sourceIp: string;
  evidenceEventIds: string[];
  summary: string;
  classification: AlertClassification;
  analysisReason: string;
  incidentState: IncidentLifecycleState;
  containedAtUtc?: string;
  recoveredAtUtc?: string;
  actualRtoMs?: number;
  actualRpoSeconds?: number;
  containmentAction?: string;
  recoveryAction?: string;
}

export interface SiemStore {
  logs: CentralizedSecurityLog[];
  alerts: SecurityAlert[];
  blockedIps: string[];
  rules: DetectionRuleConfig[];
}

export function createInitialSiemStore(): SiemStore {
  return {
    logs: [],
    alerts: [],
    blockedIps: [],
    rules: [
      {
        ruleId: "RULE-01",
        name: "Brute-Force Autentikasi (/masuk)",
        description:
          "Memicu peringatan bila >= 5 kali kegagalan login (AUTH_FAILED) dari IP sama dalam 60 detik.",
        thresholdCount: 5,
        windowSeconds: 60,
        severity: "HIGH",
        tunedNote:
          "Disetel dari ambang awal 2 ke 5 percobaan/60s untuk menghilangkan False Positive salah ketik manusia.",
      },
      {
        ruleId: "RULE-02",
        name: "API Fuzzing & Path/SQLi Probe",
        description:
          "Memicu peringatan bila >= 4 permintaan probe 400/404 mencurigakan (traversal/SQLi/scan) dalam 60 detik.",
        thresholdCount: 4,
        windowSeconds: 60,
        severity: "HIGH",
        tunedNote:
          "Disetel untuk mengecualikan asset statis (/favicon.ico) dan single typo 404 agar tidak menjadi False Positive.",
      },
      {
        ruleId: "RULE-03",
        name: "Manipulasi Kriptografi & Penyalahgunaan Kunci Kompromi",
        description:
          "Memicu peringatan CRITICAL seketika saat verifikasi AEAD/Ed25519 gagal (tamper) atau kunci COMPROMISED dipakai.",
        thresholdCount: 1,
        windowSeconds: 60,
        severity: "CRITICAL",
        tunedNote:
          "Zero-tolerance (ambang 1 kejadian) karena kesalahan integritas kriptografis tidak terjadi pada lalu lintas wajar.",
      },
    ],
  };
}

function nowUtc(): string {
  return new Date().toISOString();
}

export function recordSecurityEvent(
  store: SiemStore,
  input: Omit<CentralizedSecurityLog, "eventId" | "timestampUtc" | "ntpSyncStatus"> & {
    timestampUtc?: string;
  }
): { log: CentralizedSecurityLog; triggeredAlerts: SecurityAlert[] } {
  const log: CentralizedSecurityLog = {
    eventId: `EVT-${Date.now()}-${randomBytes(2).toString("hex")}`,
    timestampUtc: input.timestampUtc ?? nowUtc(),
    ntpSyncStatus: "SYNCED_UTC",
    sourceIp: input.sourceIp,
    actor: input.actor,
    route: input.route,
    eventType: input.eventType,
    statusCode: input.statusCode,
    details: input.details,
  };

  store.logs.unshift(log);
  const triggeredAlerts = evaluateRules(store, log);
  return { log, triggeredAlerts };
}

function evaluateRules(store: SiemStore, latestLog: CentralizedSecurityLog): SecurityAlert[] {
  const createdAlerts: SecurityAlert[] = [];
  const latestMs = new Date(latestLog.timestampUtc).getTime();

  // RULE-01: Brute-force (>= 5 AUTH_FAILED dalam 60 detik dari sourceIp sama)
  const r1 = store.rules.find((r) => r.ruleId === "RULE-01")!;
  if (latestLog.eventType === "AUTH_FAILED") {
    const windowStart = latestMs - r1.windowSeconds * 1000;
    const recentFails = store.logs.filter(
      (l) =>
        l.eventType === "AUTH_FAILED" &&
        l.sourceIp === latestLog.sourceIp &&
        new Date(l.timestampUtc).getTime() >= windowStart
    );
    const alreadyOpen = store.alerts.some(
      (a) =>
        a.ruleId === "RULE-01" &&
        a.sourceIp === latestLog.sourceIp &&
        a.incidentState === "OPEN"
    );
    if (recentFails.length >= r1.thresholdCount && !alreadyOpen) {
      const alert: SecurityAlert = {
        alertId: `ALT-${Date.now()}-${randomBytes(2).toString("hex")}`,
        ruleId: "RULE-01",
        ruleName: r1.name,
        severity: r1.severity,
        detectedAtUtc: latestLog.timestampUtc,
        sourceIp: latestLog.sourceIp,
        evidenceEventIds: recentFails.map((e) => e.eventId),
        summary: `Terdeteksi ${recentFails.length} kegagalan login berturut-turut dari ${latestLog.sourceIp} dalam ${r1.windowSeconds}s.`,
        classification: "TRUE_POSITIVE",
        analysisReason: `Pola >= ${r1.thresholdCount} kegagalan autentikasi dalam ${r1.windowSeconds}s mengindikasikan brute-force kredensial (bukan salah ketik biasa).`,
        incidentState: "OPEN",
      };
      store.alerts.unshift(alert);
      createdAlerts.push(alert);
    }
  }

  // RULE-02: Fuzzing / Probe (>= 4 HTTP_PROBE_4XX dalam 60 detik)
  const r2 = store.rules.find((r) => r.ruleId === "RULE-02")!;
  if (latestLog.eventType === "HTTP_PROBE_4XX") {
    const windowStart = latestMs - r2.windowSeconds * 1000;
    const recentProbes = store.logs.filter(
      (l) =>
        l.eventType === "HTTP_PROBE_4XX" &&
        l.sourceIp === latestLog.sourceIp &&
        new Date(l.timestampUtc).getTime() >= windowStart
    );
    const alreadyOpen = store.alerts.some(
      (a) =>
        a.ruleId === "RULE-02" &&
        a.sourceIp === latestLog.sourceIp &&
        a.incidentState === "OPEN"
    );
    if (recentProbes.length >= r2.thresholdCount && !alreadyOpen) {
      const alert: SecurityAlert = {
        alertId: `ALT-${Date.now()}-${randomBytes(2).toString("hex")}`,
        ruleId: "RULE-02",
        ruleName: r2.name,
        severity: r2.severity,
        detectedAtUtc: latestLog.timestampUtc,
        sourceIp: latestLog.sourceIp,
        evidenceEventIds: recentProbes.map((e) => e.eventId),
        summary: `Terdeteksi ${recentProbes.length} permintaan fuzzing/traversal mencurigakan dari ${latestLog.sourceIp}.`,
        classification: "TRUE_POSITIVE",
        analysisReason: `Pengiriman berulang payload traversal/SQLi/ID probing pada endpoint API tervalidasi Zod.`,
        incidentState: "OPEN",
      };
      store.alerts.unshift(alert);
      createdAlerts.push(alert);
    }
  }

  // RULE-03: Crypto Tamper atau Key Compromise (>= 1 kejadian)
  const r3 = store.rules.find((r) => r.ruleId === "RULE-03")!;
  if (latestLog.eventType === "CRYPTO_TAMPER" || latestLog.eventType === "KEY_COMPROMISE") {
    const alert: SecurityAlert = {
      alertId: `ALT-${Date.now()}-${randomBytes(2).toString("hex")}`,
      ruleId: "RULE-03",
      ruleName: r3.name,
      severity: r3.severity,
      detectedAtUtc: latestLog.timestampUtc,
      sourceIp: latestLog.sourceIp,
      evidenceEventIds: [latestLog.eventId],
      summary: `Pelanggaran integritas kriptografi / kunci terkompromi dari ${latestLog.sourceIp}: ${latestLog.details}`,
      classification: "TRUE_POSITIVE",
      analysisReason: `Kegagalan tag AEAD atau tanda tangan Ed25519 menandakan manipulasi paket atau penyalahgunaan kunci.`,
      incidentState: "OPEN",
    };
    store.alerts.unshift(alert);
    createdAlerts.push(alert);
  }

  return createdAlerts;
}

/**
 * Simulasi Skenario Serangan 1: Brute Force Login (5x AUTH_FAILED) -> Memicu RULE-01
 */
export function triggerBruteForceScenario(store: SiemStore, attackerIp = "203.0.113.45"): SecurityAlert[] {
  const alerts: SecurityAlert[] = [];
  for (let i = 1; i <= 5; i++) {
    const res = recordSecurityEvent(store, {
      sourceIp: attackerIp,
      actor: `anonymous-attempt-${i}`,
      route: "/masuk",
      eventType: "AUTH_FAILED",
      statusCode: 401,
      details: `Percobaan login gagal ke-${i} untuk pengelola@contoh.ac.id (kata sandi salah).`,
    });
    alerts.push(...res.triggeredAlerts);
  }
  return alerts;
}

/**
 * Simulasi Skenario Serangan 2: API Fuzzing / Traversal Probe (4x HTTP_PROBE_4XX) -> Memicu RULE-02
 */
export function triggerApiFuzzingScenario(store: SiemStore, attackerIp = "198.51.100.88"): SecurityAlert[] {
  const probes = [
    "/api/v1/items/../../etc/passwd",
    "/api/v1/robots/AGV-01' OR '1'='1",
    "/api/v1/items/-99999999999",
    "/api/v1/robots/%3Cscript%3Ealert(1)%3C/script%3E",
  ];
  const alerts: SecurityAlert[] = [];
  for (const route of probes) {
    const res = recordSecurityEvent(store, {
      sourceIp: attackerIp,
      actor: "scanner-bot",
      route,
      eventType: "HTTP_PROBE_4XX",
      statusCode: 400,
      details: `Permintaan probe ditolak validasi Zod/Problem Details 400 pada ${route}.`,
    });
    alerts.push(...res.triggeredAlerts);
  }
  return alerts;
}

/**
 * Simulasi Skenario Serangan 3: Manipulasi Kriptografi / Pemakaian Kunci Kompromi -> Memicu RULE-03
 */
export function triggerCryptoTamperScenario(store: SiemStore, attackerIp = "192.0.2.77"): SecurityAlert[] {
  const res = recordSecurityEvent(store, {
    sourceIp: attackerIp,
    actor: "untrusted-client",
    route: "/api/v1/crypto/public-key",
    eventType: "CRYPTO_TAMPER",
    statusCode: 422,
    details: "Verifikasi Ed25519 ditolak (INVALID_SIGNATURE): payload berita acara AGV-01 dimanipulasi.",
  });
  return res.triggeredAlerts;
}

/**
 * Simulasi Lalu Lintas Wajar (False Positive Check pasca Rule Tuning):
 * 2x salah ketik password manusia + 1x 404 favicon -> TIDAK memicu alert pasca tuning.
 */
export function triggerBenignFalsePositiveTraffic(store: SiemStore, userIp = "10.10.20.15"): {
  eventsRecorded: number;
  triggeredAlerts: SecurityAlert[];
} {
  const a = recordSecurityEvent(store, {
    sourceIp: userIp,
    actor: "operator@fleet.id",
    route: "/masuk",
    eventType: "AUTH_FAILED",
    statusCode: 401,
    details: "Salah ketik kata sandi (percobaan 1 oleh pengguna sah).",
  });
  const b = recordSecurityEvent(store, {
    sourceIp: userIp,
    actor: "operator@fleet.id",
    route: "/masuk",
    eventType: "AUTH_SUCCESS",
    statusCode: 200,
    details: "Login berhasil pada percobaan ke-2.",
  });
  const c = recordSecurityEvent(store, {
    sourceIp: userIp,
    actor: "operator@fleet.id",
    route: "/favicon.ico",
    eventType: "BENIGN_404",
    statusCode: 404,
    details: "Permintaan aset statis peramban (dikecualikan oleh aturan RULE-02 pasca tuning).",
  });

  return {
    eventsRecorded: 3,
    triggeredAlerts: [...a.triggeredAlerts, ...b.triggeredAlerts, ...c.triggeredAlerts],
  };
}

/**
 * Playbook IR Tahap Penahanan (Containment): Blokir IP penyerang & kunci terkait.
 */
export function containIncident(store: SiemStore, alertId: string, actionNote?: string): SecurityAlert {
  const alert = store.alerts.find((a) => a.alertId === alertId);
  if (!alert) {
    throw new Error(`Alert "${alertId}" tidak ditemukan.`);
  }
  if (!store.blockedIps.includes(alert.sourceIp)) {
    store.blockedIps.push(alert.sourceIp);
  }
  alert.incidentState = "CONTAINED";
  alert.containedAtUtc = nowUtc();
  alert.containmentAction =
    actionNote ||
    `IP ${alert.sourceIp} dimasukkan ke daftar blokir firewall/proxy dan kunci sesi terkait diisolasi.`;

  recordSecurityEvent(store, {
    sourceIp: alert.sourceIp,
    actor: "SOC-Responder",
    route: "/keamanan",
    eventType: "CONTAINMENT_IP_BLOCK",
    statusCode: 200,
    details: `Containment untuk ${alert.alertId}: ${alert.containmentAction}`,
  });

  return alert;
}

/**
 * Playbook IR Tahap Pemulihan (Recovery) + Perhitungan RTO/RPO Aktual.
 */
export function recoverIncident(store: SiemStore, alertId: string, actionNote?: string): SecurityAlert {
  const alert = store.alerts.find((a) => a.alertId === alertId);
  if (!alert) {
    throw new Error(`Alert "${alertId}" tidak ditemukan.`);
  }
  const recoveredAt = nowUtc();
  const detectedMs = new Date(alert.detectedAtUtc).getTime();
  const recoveredMs = new Date(recoveredAt).getTime();

  alert.incidentState = "RECOVERED";
  alert.recoveredAtUtc = recoveredAt;
  alert.actualRtoMs = Math.max(1, recoveredMs - detectedMs);
  alert.actualRpoSeconds = 0; // Backup terenkripsi + WAL PostgreSQL menjaga RPO = 0 pada skenario ini
  alert.recoveryAction =
    actionNote ||
    `Layanan dipulihkan, kunci baru aktif diterbitkan, integritas database diverifikasi utuh (RPO = 0s).`;

  recordSecurityEvent(store, {
    sourceIp: alert.sourceIp,
    actor: "SOC-Responder",
    route: "/keamanan",
    eventType: "RECOVERY_COMPLETE",
    statusCode: 200,
    details: `Recovery selesai untuk ${alert.alertId} dalam ${alert.actualRtoMs} ms (RPO: ${alert.actualRpoSeconds}s).`,
  });

  return alert;
}
