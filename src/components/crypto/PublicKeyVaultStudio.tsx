"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Signature,
  XCircle,
} from "lucide-react";
import type {
  KeyAuditEvent,
  PublicKeyRegistryPublicView,
  SignedForensicDispatch,
  VerifyDispatchResult,
} from "@/lib/crypto/public-key";

interface RobotSummary {
  id: string;
  name: string;
  checkpointHead: string;
  totalLogsCount: number;
}

export function PublicKeyVaultStudio() {
  const [registry, setRegistry] = useState<PublicKeyRegistryPublicView[]>([]);
  const [auditEvents, setAuditEvents] = useState<KeyAuditEvent[]>([]);
  const [robots, setRobots] = useState<RobotSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form Bagian A: Sign & Verify
  const [selectedKeyId, setSelectedKeyId] = useState("");
  const [selectedRobotId, setSelectedRobotId] = useState("AGV-01");
  const [reportSummary, setReportSummary] = useState(
    "Audit integritas rantai log Black Box terverifikasi dan siap disegel."
  );
  const [signedDoc, setSignedDoc] = useState<SignedForensicDispatch | null>(null);
  const [verifyResult, setVerifyResult] = useState<VerifyDispatchResult | null>(null);

  // Form Bagian B: Generate & Compromise
  const [newOwnerId, setNewOwnerId] = useState("FORENSIC-OPS-02");
  const [newRole, setNewRole] = useState<PublicKeyRegistryPublicView["role"]>("FORENSIC");

  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/crypto/public-key");
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.detail || "Gagal memuat registri kunci.");
        return;
      }
      setRegistry(data.registry || []);
      setAuditEvents(data.auditEvents || []);
      setRobots(data.robots || []);
      const firstActive = (data.registry as PublicKeyRegistryPublicView[]).find(
        (k) => k.status === "ACTIVE"
      );
      if (firstActive && !selectedKeyId) {
        setSelectedKeyId(firstActive.keyId);
      }
      if (data.robots?.[0] && !selectedRobotId) {
        setSelectedRobotId(data.robots[0].id);
      }
    } catch {
      setErrorMsg("Tidak dapat terhubung ke endpoint kunci publik.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSign = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setVerifyResult(null);
    const robot = robots.find((r) => r.id === selectedRobotId);
    try {
      const res = await fetch("/api/v1/crypto/public-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sign_dispatch",
          keyId: selectedKeyId,
          robotId: selectedRobotId,
          seq: Math.max(1, robot?.totalLogsCount ?? 1),
          checkpointHead: robot?.checkpointHead || "0".repeat(64),
          reportSummary,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.detail || "Penandatanganan gagal.");
        return;
      }
      setSignedDoc(data.signedDoc);
      setAuditEvents(data.auditEvents || auditEvents);
    } catch {
      setErrorMsg("Gagal menjalankan penandatanganan Ed25519.");
    }
  };

  const handleVerify = async (docOverride?: SignedForensicDispatch) => {
    const doc = docOverride ?? signedDoc;
    if (!doc) return;
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/crypto/public-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_dispatch",
          signedDoc: doc,
        }),
      });
      const data = await res.json();
      if (data.verification) {
        setVerifyResult(data.verification);
      }
      if (data.auditEvents) {
        setAuditEvents(data.auditEvents);
      }
    } catch {
      setErrorMsg("Gagal memverifikasi tanda tangan digital.");
    }
  };

  const handleTamperAndVerify = async () => {
    if (!signedDoc) return;
    const tampered: SignedForensicDispatch = {
      ...signedDoc,
      reportSummary: `${signedDoc.reportSummary} [DIMODIFIKASI]`,
    };
    setSignedDoc(tampered);
    await handleVerify(tampered);
  };

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/crypto/public-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_key",
          ownerId: newOwnerId,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.detail || "Gagal membangkitkan pasangan kunci.");
        return;
      }
      setRegistry(data.registry);
      setAuditEvents(data.auditEvents);
      if (data.key?.keyId) {
        setSelectedKeyId(data.key.keyId);
      }
    } catch {
      setErrorMsg("Gagal menghubungi endpoint pembangkitan kunci.");
    }
  };

  const runLifecycleAction = async (
    action: "rotate_key" | "revoke_key" | "report_compromise",
    keyId: string
  ) => {
    setErrorMsg(null);
    try {
      const payload =
        action === "report_compromise"
          ? { action, keyId, reason: "Simulasi deteksi kebocoran kunci privat dari workstation." }
          : { action, keyId, reason: action === "rotate_key" ? "Rotasi berkala operator" : "Pencabutan administratif" };

      const res = await fetch("/api/v1/crypto/public-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.detail || "Aksi siklus hidup kunci gagal.");
        return;
      }
      setRegistry(data.registry);
      setAuditEvents(data.auditEvents);
      if (data.newKey?.keyId) setSelectedKeyId(data.newKey.keyId);
      if (data.replacementKey?.keyId) setSelectedKeyId(data.replacementKey.keyId);
    } catch {
      setErrorMsg("Gagal mengeksekusi aksi manajemen kunci.");
    }
  };

  const statusBadge = (status: PublicKeyRegistryPublicView["status"]) => {
    const map: Record<PublicKeyRegistryPublicView["status"], string> = {
      ACTIVE: "bg-emerald-950/70 text-emerald-400 border-emerald-700/60",
      ROTATED: "bg-amber-950/70 text-amber-300 border-amber-700/60",
      REVOKED: "bg-slate-800 text-slate-300 border-slate-600",
      COMPROMISED: "bg-rose-950/80 text-rose-400 border-rose-700/70",
    };
    return map[status];
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
              <KeyRound className="w-6 h-6 text-cyan-400" />
              Kriptografi Kunci Publik &amp; Manajemen Kunci (Tugas 3 — v0.3)
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Penandatanganan Digital <strong className="text-cyan-400">Ed25519 (RFC 8032)</strong>{" "}
              untuk Non-Repudiation Laporan Forensik AGV &amp; Key Vault Terenkripsi{" "}
              <strong className="text-emerald-400">AES-256-GCM</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-2 rounded-lg border border-slate-700 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Muat Ulang Registri
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-xs text-rose-300 flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Bagian A: Alur Utama Penandatanganan & Verifikasi Ed25519 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Signature className="w-4 h-4 text-cyan-400" />
            Bagian A — Alur Utama: Tanda Tangan Digital Ed25519
          </h2>

          <form onSubmit={handleSign} className="space-y-3 text-xs">
            <div>
              <label htmlFor="sign-key" className="text-slate-300 font-medium">
                Pilih Kunci Penandatangan (Key Vault)
              </label>
              <select
                id="sign-key"
                value={selectedKeyId}
                onChange={(e) => setSelectedKeyId(e.target.value)}
                className="mt-1 block w-full rounded border px-3 py-2 bg-slate-950 border-slate-700 text-white"
              >
                {registry.map((k) => (
                  <option key={k.keyId} value={k.keyId}>
                    {k.keyId} [{k.status}] ({k.ownerId})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sign-robot" className="text-slate-300 font-medium">
                Unit Robot Target (PostgreSQL)
              </label>
              <select
                id="sign-robot"
                value={selectedRobotId}
                onChange={(e) => setSelectedRobotId(e.target.value)}
                className="mt-1 block w-full rounded border px-3 py-2 bg-slate-950 border-slate-700 text-white"
              >
                {robots.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} — {r.name} ({r.totalLogsCount} logs)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sign-summary" className="text-slate-300 font-medium">
                Ringkasan Berita Acara / Disposisi Forensik
              </label>
              <textarea
                id="sign-summary"
                rows={3}
                value={reportSummary}
                onChange={(e) => setReportSummary(e.target.value)}
                className="mt-1 block w-full rounded border px-3 py-2 bg-slate-950 border-slate-700 text-white"
              />
            </div>

            <button
              type="submit"
              className="rounded-lg bg-cyan-600 hover:bg-cyan-500 px-4 py-2 text-white font-semibold transition"
            >
              Tandatangani Dokumen (Ed25519)
            </button>
          </form>
        </div>

        {/* Panel Verifikasi & Uji Negatif Fail-Closed */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Verifikasi Tanda Tangan &amp; Uji Fail-Closed
          </h2>

          {signedDoc ? (
            <div className="space-y-3 text-xs">
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-1.5 font-mono text-[11px]">
                <p className="text-slate-400">
                  Robot: <span className="text-white">{signedDoc.robotId}</span> (Seq #{signedDoc.seq})
                </p>
                <p className="text-slate-400 truncate">
                  Key ID: <span className="text-cyan-400">{signedDoc.keyId}</span>
                </p>
                <p className="text-slate-400 truncate" title={signedDoc.fingerprintSha256}>
                  Fingerprint SHA-256: <span className="text-amber-300">{signedDoc.fingerprintSha256}</span>
                </p>
                <p className="text-slate-400 truncate" title={signedDoc.signatureBase64}>
                  Ed25519 Sig (64B Base64): <span className="text-emerald-400">{signedDoc.signatureBase64}</span>
                </p>
                <p className="text-slate-300 pt-1 font-sans">
                  Isi: {signedDoc.reportSummary}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleVerify()}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-white font-semibold"
                >
                  Verifikasi Keaslian
                </button>
                <button
                  type="button"
                  onClick={() => void handleTamperAndVerify()}
                  className="rounded-lg bg-rose-700 hover:bg-rose-600 px-3 py-1.5 text-white font-semibold"
                >
                  Uji Negatif: Tamper Isi &amp; Verifikasi
                </button>
              </div>

              {verifyResult && (
                <div
                  role="status"
                  className={`p-3 rounded-lg border flex items-start gap-2 ${
                    verifyResult.valid
                      ? "bg-emerald-950/60 border-emerald-700 text-emerald-300"
                      : "bg-rose-950/70 border-rose-700 text-rose-300"
                  }`}
                >
                  {verifyResult.valid ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-bold">
                      {verifyResult.valid ? "VERIFIED (SAH)" : `DITOLAK FAIL-CLOSED (${verifyResult.code})`}
                    </p>
                    <p className="text-[11px] mt-0.5">{verifyResult.reason}</p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400 bg-slate-950/60 p-4 rounded-lg border border-slate-800">
              Silakan tandatangani dokumen di sebelah kiri untuk menguji alur verifikasi kunci publik Ed25519.
            </p>
          )}
        </div>
      </div>

      {/* Bagian B: Registri Kunci Publik & Manajemen Siklus Hidup Kunci */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              Bagian B — Registri Kunci Publik &amp; Siklus Hidup Kunci (Generate, Rotate, Revoke, Compromise)
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Kunci privat selalu terenkripsi <code className="text-cyan-400">AES-256-GCM</code> at-rest dan tidak pernah dikirim ke peramban.
            </p>
          </div>

          <form onSubmit={handleGenerateKey} className="flex flex-wrap items-center gap-2 text-xs">
            <input
              value={newOwnerId}
              onChange={(e) => setNewOwnerId(e.target.value)}
              placeholder="ID Pemegang (mis. AGV-02)"
              className="rounded border px-2.5 py-1.5 bg-slate-950 border-slate-700 text-white"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as PublicKeyRegistryPublicView["role"])}
              className="rounded border px-2.5 py-1.5 bg-slate-950 border-slate-700 text-white"
            >
              <option value="FORENSIC">FORENSIC</option>
              <option value="OPERATOR">OPERATOR</option>
              <option value="ADMIN">ADMIN</option>
              <option value="ROBOT_UNIT">ROBOT_UNIT</option>
            </select>
            <button
              type="submit"
              className="rounded bg-cyan-600 hover:bg-cyan-500 px-3 py-1.5 text-white font-semibold"
            >
              + Generate Kunci Ed25519
            </button>
          </form>
        </div>

        <div className="space-y-3">
          {registry.map((k) => (
            <div
              key={k.keyId}
              className="bg-slate-950/60 border border-slate-800 rounded-lg p-3.5 text-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-cyan-400">{k.keyId}</span>
                  <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${statusBadge(k.status)}`}>
                    {k.status}
                  </span>
                  <span className="text-slate-400">
                    Pemegang: <strong className="text-slate-200">{k.ownerId}</strong> ({k.role}) • v{k.version}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-slate-400 truncate" title={k.fingerprintSha256}>
                  SHA-256 Fingerprint: <span className="text-amber-300">{k.fingerprintSha256}</span>
                </p>
                {k.statusReason && (
                  <p className="text-[11px] text-rose-300">Keterangan status: {k.statusReason}</p>
                )}
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                {k.status === "ACTIVE" && (
                  <>
                    <button
                      type="button"
                      onClick={() => void runLifecycleAction("rotate_key", k.keyId)}
                      className="px-2.5 py-1 rounded bg-amber-700/80 hover:bg-amber-600 text-white font-medium"
                    >
                      Rotasi (v{k.version + 1})
                    </button>
                    <button
                      type="button"
                      onClick={() => void runLifecycleAction("revoke_key", k.keyId)}
                      className="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-white font-medium inline-flex items-center gap-1"
                    >
                      <ShieldOff className="w-3 h-3" />
                      Cabut
                    </button>
                    <button
                      type="button"
                      onClick={() => void runLifecycleAction("report_compromise", k.keyId)}
                      className="px-2.5 py-1 rounded bg-rose-700 hover:bg-rose-600 text-white font-medium inline-flex items-center gap-1"
                    >
                      <ShieldAlert className="w-3 h-3" />
                      Tangani Kompromi
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Jejak Audit Siklus Hidup Kunci */}
        {auditEvents.length > 0 && (
          <div className="pt-3 border-t border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
              Log Audit Siklus Hidup Kunci
            </h3>
            <div className="max-h-48 overflow-y-auto space-y-1.5 text-[11px] font-mono">
              {auditEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="bg-slate-950/70 border border-slate-800/80 px-2.5 py-1.5 rounded flex flex-wrap justify-between gap-2"
                >
                  <span className="text-slate-300">
                    <strong className="text-cyan-400">[{ev.action}]</strong> {ev.keyId} — {ev.details}
                  </span>
                  <span className="text-slate-500">{new Date(ev.timestamp).toLocaleTimeString("id-ID")}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
