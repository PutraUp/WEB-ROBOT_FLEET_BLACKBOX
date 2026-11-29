"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertOctagon,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import type {
  CentralizedSecurityLog,
  DetectionRuleConfig,
  SecurityAlert,
} from "@/lib/security/siem-engine";

export function SecuritySocStudio() {
  const [logs, setLogs] = useState<CentralizedSecurityLog[]>([]);
  const [alerts, setAlerts] = useState<SecurityAlert[]>([]);
  const [rules, setRules] = useState<DetectionRuleConfig[]>([]);
  const [blockedIps, setBlockedIps] = useState<string[]>([]);
  const [serverTimeUtc, setServerTimeUtc] = useState("");
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSiem = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/security/siem");
      const data = await res.json();
      setLogs(data.logs || []);
      setAlerts(data.alerts || []);
      setRules(data.rules || []);
      setBlockedIps(data.blockedIps || []);
      setServerTimeUtc(data.serverTimeUtc || "");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSiem();
  }, []);

  const triggerAction = async (
    action: string,
    extra: Record<string, string> = {},
    label = ""
  ) => {
    setStatusBanner(null);
    const res = await fetch("/api/v1/security/siem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const data = await res.json();
    if (data.store) {
      setLogs(data.store.logs || []);
      setAlerts(data.store.alerts || []);
      setRules(data.store.rules || []);
      setBlockedIps(data.store.blockedIps || []);
    }
    if (label) {
      setStatusBanner(label);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
              <ShieldAlert className="w-6 h-6 text-rose-400" />
              Security Monitoring (SIEM) &amp; Incident Response (sec-0.3)
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1 flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                Log Terpusat Tersinkron NTP (UTC ISO-8601):{" "}
                <code className="text-cyan-400">{serverTimeUtc || "Memuat..."}</code>
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadSiem()}
            className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg border border-slate-700 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Segarkan Log &amp; Peringatan
          </button>
        </div>

        {/* Panel Pemicu 3 Skenario Serangan untuk Demonstrasi + 1 False Positive */}
        <div className="mt-5 pt-4 border-t border-slate-800">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3">
            Simulasi &amp; Demonstrasi Deteksi Serangan (Dapat Dipicu Ulang)
          </h2>
          <div className="flex flex-wrap gap-2.5 text-xs">
            <button
              type="button"
              onClick={() =>
                void triggerAction(
                  "trigger_bruteforce",
                  {},
                  "Skenario 1 (Brute-Force 5x login gagal) dijalankan → Memicu RULE-01."
                )
              }
              className="rounded-lg bg-rose-700 hover:bg-rose-600 px-3 py-2 text-white font-semibold"
            >
              1. Picu Brute-Force (RULE-01)
            </button>
            <button
              type="button"
              onClick={() =>
                void triggerAction(
                  "trigger_fuzzing",
                  {},
                  "Skenario 2 (4x Traversal/SQLi Probe) dijalankan → Memicu RULE-02."
                )
              }
              className="rounded-lg bg-amber-700 hover:bg-amber-600 px-3 py-2 text-white font-semibold"
            >
              2. Picu API Fuzzing / Probe (RULE-02)
            </button>
            <button
              type="button"
              onClick={() =>
                void triggerAction(
                  "trigger_crypto_tamper",
                  {},
                  "Skenario 3 (Manipulasi Ed25519) dijalankan → Memicu RULE-03 CRITICAL."
                )
              }
              className="rounded-lg bg-purple-700 hover:bg-purple-600 px-3 py-2 text-white font-semibold"
            >
              3. Picu Crypto Tamper (RULE-03)
            </button>
            <button
              type="button"
              onClick={() =>
                void triggerAction(
                  "trigger_benign_fp",
                  {},
                  "Uji False Positive (2x typo + favicon 404): 0 peringatan baru karena aturan sudah disetel."
                )
              }
              className="rounded-lg bg-emerald-700 hover:bg-emerald-600 px-3 py-2 text-white font-semibold"
            >
              Uji Benign (Cek Tuning False Positive)
            </button>
          </div>
          {statusBanner && (
            <p role="status" className="mt-3 text-xs text-cyan-300 bg-cyan-950/50 border border-cyan-800/60 px-3 py-2 rounded">
              {statusBanner}
            </p>
          )}
        </div>
      </div>

      {/* Ringkasan Aturan Deteksi & IP Diblokir */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {rules.map((r) => (
          <div key={r.ruleId} className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-cyan-400">{r.ruleId}</span>
              <span className="px-2 py-0.5 rounded bg-rose-950/70 text-rose-300 border border-rose-800 text-[10px] font-bold">
                {r.severity}
              </span>
            </div>
            <p className="font-bold text-white">{r.name}</p>
            <p className="text-slate-400">{r.description}</p>
            <p className="text-[11px] text-emerald-400 pt-1">Tuning: {r.tunedNote}</p>
          </div>
        ))}
      </div>

      {blockedIps.length > 0 && (
        <div className="bg-rose-950/40 border border-rose-800/70 rounded-xl p-4 text-xs">
          <strong className="text-rose-300">IP Terblokir (Containment Aktif):</strong>{" "}
          <span className="font-mono text-white">{blockedIps.join(", ")}</span>
        </div>
      )}

      {/* Daftar Peringatan & Playbook Incident Response */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 text-amber-400" />
          Peringatan Keamanan &amp; Eksekusi Playbook IR ({alerts.length})
        </h2>

        {alerts.length === 0 ? (
          <p className="text-xs text-slate-400 p-4 bg-slate-950/60 rounded border border-slate-800">
            Belum ada peringatan terbuka. Klik salah satu tombol simulasi serangan di atas untuk menguji deteksi.
          </p>
        ) : (
          <div className="space-y-3">
            {alerts.map((a) => (
              <div key={a.alertId} className="bg-slate-950/70 border border-slate-800 rounded-lg p-4 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-cyan-400">{a.alertId}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 font-semibold">
                      {a.ruleId}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-700/60">
                      {a.classification}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-950/70 text-blue-300 border border-blue-700/60">
                      State: {a.incidentState}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">{a.detectedAtUtc}</span>
                </div>

                <p className="text-white font-semibold">{a.summary}</p>
                <p className="text-slate-400">Analisis: {a.analysisReason}</p>

                {a.containmentAction && (
                  <p className="text-amber-300 text-[11px]">
                    [Penahanan] {a.containmentAction}
                  </p>
                )}
                {a.recoveryAction && (
                  <p className="text-emerald-300 text-[11px] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    [Pemulihan] {a.recoveryAction} (RTO Aktual: {a.actualRtoMs} ms | RPO: {a.actualRpoSeconds}s)
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {a.incidentState === "OPEN" && (
                    <button
                      type="button"
                      onClick={() =>
                        void triggerAction(
                          "contain_alert",
                          { alertId: a.alertId },
                          `Penahanan (Containment) dieksekusi untuk ${a.alertId}.`
                        )
                      }
                      className="rounded bg-amber-600 hover:bg-amber-500 px-3 py-1 text-white font-semibold"
                    >
                      Jalankan Containment (Blokir IP)
                    </button>
                  )}
                  {a.incidentState === "CONTAINED" && (
                    <button
                      type="button"
                      onClick={() =>
                        void triggerAction(
                          "recover_alert",
                          { alertId: a.alertId },
                          `Pemulihan (Recovery) selesai untuk ${a.alertId} dengan pengukuran RTO/RPO.`
                        )
                      }
                      className="rounded bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-white font-semibold inline-flex items-center gap-1"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Jalankan Recovery &amp; Hitung RTO/RPO
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Stream Log Terpusat */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
          <Terminal className="w-4 h-4 text-cyan-400" />
          Stream Log Keamanan Terpusat ({logs.length} entri)
        </h2>
        <div className="max-h-64 overflow-y-auto space-y-1.5 font-mono text-[11px]">
          {logs.map((l) => (
            <div
              key={l.eventId}
              className="bg-slate-950/70 border border-slate-800/80 px-3 py-1.5 rounded flex flex-wrap justify-between gap-2"
            >
              <span className="text-slate-300">
                <span className="text-emerald-400">[{l.timestampUtc}]</span>{" "}
                <strong className="text-cyan-400">{l.eventType}</strong> ip={l.sourceIp} route={l.route} — {l.details}
              </span>
              <span className="text-slate-500">HTTP {l.statusCode}</span>
            </div>
          ))}
          {logs.length === 0 && (
            <div className="text-slate-400 flex items-center gap-2 p-2">
              <Activity className="w-3.5 h-3.5" /> Menunggu peristiwa log masuk...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
