"use client";

import { useActionState } from "react";
import { tambahRobot } from "@/app/katalog/actions";
import type { StatusForm } from "@/lib/status-form";

const awal: StatusForm = {};
const inputClass =
  "mt-1 block w-full rounded border px-3 py-2 bg-slate-950 border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500";

export default function FormRobot() {
  const [status, aksi, pending] = useActionState(tambahRobot, awal);
  const g = status.galat;
  const n = status.nilai;

  return (
    <form action={aksi} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="robot-id" className="text-xs font-medium text-slate-300">
            ID Unit Robot (Format AGV-XX)
          </label>
          <input
            id="robot-id"
            name="id"
            placeholder="AGV-05"
            defaultValue={n?.id}
            className={inputClass}
            aria-invalid={!!g?.id}
            aria-describedby="galat-robot-id"
          />
          {g?.id?.[0] && (
            <p id="galat-robot-id" className="text-xs text-rose-400 mt-1">
              {g.id[0]}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="robot-name" className="text-xs font-medium text-slate-300">
            Nama Unit Robot
          </label>
          <input
            id="robot-name"
            name="name"
            placeholder="Echo-Scout"
            defaultValue={n?.name}
            className={inputClass}
            aria-invalid={!!g?.name}
            aria-describedby="galat-robot-name"
          />
          {g?.name?.[0] && (
            <p id="galat-robot-name" className="text-xs text-rose-400 mt-1">
              {g.name[0]}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="robot-model" className="text-xs font-medium text-slate-300">
            Model Perangkat
          </label>
          <input
            id="robot-model"
            name="model"
            placeholder="Compact AGV-200"
            defaultValue={n?.model}
            className={inputClass}
            aria-invalid={!!g?.model}
            aria-describedby="galat-robot-model"
          />
          {g?.model?.[0] && (
            <p id="galat-robot-model" className="text-xs text-rose-400 mt-1">
              {g.model[0]}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="robot-zone" className="text-xs font-medium text-slate-300">
            Zona Operasional
          </label>
          <input
            id="robot-zone"
            name="zone"
            placeholder="Zone D - Packaging"
            defaultValue={n?.zone}
            className={inputClass}
            aria-invalid={!!g?.zone}
            aria-describedby="galat-robot-zone"
          />
          {g?.zone?.[0] && (
            <p id="galat-robot-zone" className="text-xs text-rose-400 mt-1">
              {g.zone[0]}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="robot-status" className="text-xs font-medium text-slate-300">
            Status Awal
          </label>
          <select
            id="robot-status"
            name="status"
            defaultValue={n?.status || "IDLE"}
            className={inputClass}
          >
            <option value="IDLE">IDLE</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="CHARGING">CHARGING</option>
            <option value="ALERT">ALERT</option>
            <option value="ONLINE">ONLINE</option>
            <option value="OFFLINE">OFFLINE</option>
          </select>
        </div>

        <div>
          <label htmlFor="robot-battery" className="text-xs font-medium text-slate-300">
            Daya Baterai (0–100%)
          </label>
          <input
            id="robot-battery"
            name="battery"
            type="number"
            defaultValue={n?.battery || "100"}
            className={inputClass}
            aria-invalid={!!g?.battery}
            aria-describedby="galat-robot-battery"
          />
          {g?.battery?.[0] && (
            <p id="galat-robot-battery" className="text-xs text-rose-400 mt-1">
              {g.battery[0]}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="robot-speed" className="text-xs font-medium text-slate-300">
            Kecepatan (0–10 m/s)
          </label>
          <input
            id="robot-speed"
            name="speed"
            type="number"
            step="0.1"
            defaultValue={n?.speed || "0"}
            className={inputClass}
            aria-invalid={!!g?.speed}
          />
          {g?.speed?.[0] && (
            <p className="text-xs text-rose-400 mt-1">{g.speed[0]}</p>
          )}
        </div>

        <div>
          <label htmlFor="robot-weight" className="text-xs font-medium text-slate-300">
            Muatan Beban (kg)
          </label>
          <input
            id="robot-weight"
            name="payloadWeight"
            type="number"
            step="0.5"
            defaultValue={n?.payloadWeight || "0"}
            className={inputClass}
            aria-invalid={!!g?.payloadWeight}
          />
          {g?.payloadWeight?.[0] && (
            <p className="text-xs text-rose-400 mt-1">{g.payloadWeight[0]}</p>
          )}
        </div>
      </div>

      <div>
        <label htmlFor="robot-task" className="text-xs font-medium text-slate-300">
          Misi / Tugas Saat Ini
        </label>
        <input
          id="robot-task"
          name="currentTask"
          defaultValue={n?.currentTask || "Menunggu Penugasan"}
          className={inputClass}
          aria-invalid={!!g?.currentTask}
        />
        {g?.currentTask?.[0] && (
          <p className="text-xs text-rose-400 mt-1">{g.currentTask[0]}</p>
        )}
      </div>

      <div>
        <label htmlFor="robot-hmac" className="text-xs font-medium text-slate-300">
          Kunci Simetris HMAC-SHA256 (min. 16 karakter)
        </label>
        <input
          id="robot-hmac"
          name="hmacKey"
          type="password"
          placeholder="contoh_kunci_hmac_robot_agv_2026"
          defaultValue={n?.hmacKey}
          className={inputClass}
          aria-invalid={!!g?.hmacKey}
          aria-describedby="galat-robot-hmac"
        />
        {g?.hmacKey?.[0] && (
          <p id="galat-robot-hmac" className="text-xs text-rose-400 mt-1">
            {g.hmacKey[0]}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-cyan-600 hover:bg-cyan-500 px-4 py-2 text-xs sm:text-sm text-white font-semibold disabled:opacity-60 transition"
      >
        {pending ? "Menyimpan Unit..." : "Daftarkan Unit Robot ke PostgreSQL"}
      </button>

      {status.pesan && (
        <p role="status" className="text-xs text-rose-400">
          {status.pesan}
        </p>
      )}
    </form>
  );
}
