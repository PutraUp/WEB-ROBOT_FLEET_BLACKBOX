"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CloudSun, Loader2, RefreshCw, Wind } from "lucide-react";
import type { WarehouseEnvironmentData } from "@/lib/external/open-meteo";

export function WarehouseEnvironmentWidget() {
  const [envData, setEnvData] = useState<WarehouseEnvironmentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<{ status: number; detail: string } | null>(null);
  const [simMode, setSimMode] = useState<"" | "timeout" | "503" | "bad-schema">("");

  const fetchEnv = async (overrideSim?: "" | "timeout" | "503" | "bad-schema") => {
    const activeSim = overrideSim !== undefined ? overrideSim : simMode;
    setLoading(true);
    setErrorState(null);
    try {
      const qs = activeSim ? `?simulate=${activeSim}` : "";
      const res = await fetch(`/api/v1/environment${qs}`);
      const body = await res.json();
      if (!res.ok) {
        setEnvData(null);
        setErrorState({
          status: body.status ?? res.status,
          detail: body.detail ?? "Gagal mengambil telemetri lingkungan eksternal.",
        });
        return;
      }
      setEnvData(body.data);
    } catch {
      setEnvData(null);
      setErrorState({
        status: 502,
        detail: "Koneksi ke layanan lingkungan eksternal gagal.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchEnv("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section
      aria-label="Integrasi Telemetri Lingkungan Gudang Open-Meteo"
      className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <CloudSun className="w-4 h-4 text-cyan-400" />
            Kondisi Cuaca &amp; Kualitas Udara Gudang (Open-Meteo API)
          </h2>
          <p className="text-[11px] text-slate-400">
            Integrasi layanan eksternal real-time untuk keselamatan loading dock AGV &amp; referensi sensor PM2.5/PM10.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Mode simulasi layanan eksternal"
            value={simMode}
            onChange={(e) => {
              const v = e.target.value as "" | "timeout" | "503" | "bad-schema";
              setSimMode(v);
              void fetchEnv(v);
            }}
            className="rounded border border-slate-700 bg-slate-950 text-slate-200 px-2.5 py-1.5 text-xs"
          >
            <option value="">Live Open-Meteo API</option>
            <option value="timeout">Simulasi Timeout (504)</option>
            <option value="503">Simulasi Upstream 503 (502)</option>
            <option value="bad-schema">Simulasi Schema Drift (502)</option>
          </select>

          <button
            type="button"
            onClick={() => void fetchEnv()}
            disabled={loading}
            className="rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 border border-slate-700 inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Muat Ulang
          </button>
        </div>
      </div>

      {loading ? (
        <div role="status" className="flex items-center gap-2 text-xs text-cyan-300 bg-slate-950/60 p-3 rounded-lg border border-slate-800">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Memuat telemetri cuaca &amp; partikulat dari Open-Meteo API...</span>
        </div>
      ) : errorState ? (
        <div role="alert" className="flex items-start justify-between gap-3 text-xs text-amber-200 bg-amber-950/40 p-3 rounded-lg border border-amber-700/60">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Layanan Eksternal Terdegradasi (HTTP {errorState.status})
              </p>
              <p className="text-amber-300/90 mt-0.5">{errorState.detail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSimMode("");
              void fetchEnv("");
            }}
            className="shrink-0 rounded bg-amber-700 hover:bg-amber-600 px-2.5 py-1 text-white font-semibold"
          >
            Coba Lagi Live
          </button>
        </div>
      ) : envData ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-3">
            <span className="text-[10px] text-slate-400 uppercase block">Node &amp; Cuaca</span>
            <strong className="text-white text-sm block mt-0.5">{envData.weatherSummary}</strong>
            <span className="text-[10px] text-cyan-400 font-mono">{envData.facilityNode}</span>
          </div>
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-3">
            <span className="text-[10px] text-slate-400 uppercase block">Suhu / Kelembapan</span>
            <strong className="text-white text-sm block mt-0.5">
              {envData.temperatureC}°C / {envData.humidityPercent}%
            </strong>
            <span className="text-[10px] text-slate-500">Area Loading Dock</span>
          </div>
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-3">
            <span className="text-[10px] text-slate-400 uppercase block flex items-center gap-1">
              <Wind className="w-3 h-3 text-emerald-400" /> Kualitas Udara
            </span>
            <strong className="text-white text-sm block mt-0.5">
              PM2.5: {envData.pm25 ?? "-"} µg/m³
            </strong>
            <span className="text-[10px] text-slate-400">PM10: {envData.pm10 ?? "-"} µg/m³</span>
          </div>
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg p-3">
            <span className="text-[10px] text-slate-400 uppercase block">Status Keselamatan</span>
            <strong
              className={`text-xs font-bold block mt-1 ${
                envData.safetyRecommendation === "OPERASIONAL_NORMAL"
                  ? "text-emerald-400"
                  : "text-amber-400"
              }`}
            >
              {envData.safetyRecommendation === "OPERASIONAL_NORMAL"
                ? "AMAN (OPERASIONAL NORMAL)"
                : "WASPADA CUACA / PARTIKULAT"}
            </strong>
            <span className="text-[10px] text-slate-500">
              {new Date(envData.fetchedAt).toLocaleTimeString("id-ID")}
            </span>
          </div>
        </div>
      ) : null}
    </section>
  );
}
