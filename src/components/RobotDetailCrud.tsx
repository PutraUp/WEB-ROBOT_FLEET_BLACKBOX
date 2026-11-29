"use client";

import { useActionState, useState } from "react";
import {
  hapusLog,
  hapusRobot,
  tambahLog,
  ubahLog,
  ubahRobot,
} from "@/app/katalog/actions";
import type { AGVRobot } from "@/types/index";
import type { BlackBoxLogDbEntry } from "@/lib/data";
import type { StatusForm } from "@/lib/status-form";
import { Clock, Edit3, Plus, ShieldAlert, Trash2 } from "lucide-react";

const awal: StatusForm = {};
const inputClass =
  "mt-1 block w-full rounded border px-3 py-1.5 bg-slate-950 border-slate-700 text-white placeholder-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-500";

function LogItemRow({
  robotId,
  entry,
}: {
  robotId: string;
  entry: BlackBoxLogDbEntry;
}) {
  const [editing, setEditing] = useState(false);
  const updateAction = ubahLog.bind(null, robotId, entry.id);
  const [statusEdit, aksiEdit, pendingEdit] = useActionState(updateAction, awal);
  const deleteAction = hapusLog.bind(null, robotId, entry.id);

  return (
    <div className="bg-slate-950/60 p-3 rounded-lg border border-slate-800 text-xs space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono font-bold text-cyan-400">Seq #{entry.seq}</span>
          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-semibold">
            {entry.payload.status}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-slate-500 flex items-center gap-1 text-[11px]">
            <Clock className="w-3 h-3" />
            {new Date(entry.ts).toLocaleString("id-ID")}
          </span>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-700 bg-slate-900"
          >
            <Edit3 className="w-3 h-3" />
            {editing ? "Batal" : "Ubah"}
          </button>
          <form action={deleteAction}>
            <button
              type="submit"
              className="text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-900/60 bg-rose-950/30"
            >
              <Trash2 className="w-3 h-3" />
              Hapus
            </button>
          </form>
        </div>
      </div>

      <p className="text-slate-200 font-medium">{entry.payload.task || "-"}</p>
      <div className="text-slate-400 text-[11px] flex flex-wrap gap-3">
        <span>Koordinat: ({entry.payload.x}, {entry.payload.y})</span>
        <span>Kecepatan: {entry.payload.speed} m/s</span>
        <span>Baterai: {entry.payload.battery}%</span>
      </div>
      <div className="font-mono text-[10px] text-slate-500 truncate" title={entry.mac}>
        MAC: {entry.mac}
      </div>

      {editing && (
        <form action={aksiEdit} className="pt-2 border-t border-slate-800 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-slate-400">Status</label>
              <select
                name="status"
                defaultValue={entry.payload.status}
                className={inputClass}
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="ALERT">ALERT</option>
                <option value="IDLE">IDLE</option>
                <option value="CHARGING">CHARGING</option>
                <option value="ONLINE">ONLINE</option>
                <option value="OFFLINE">OFFLINE</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Kecepatan (m/s)</label>
              <input
                name="speed"
                type="number"
                step="0.1"
                defaultValue={entry.payload.speed}
                className={inputClass}
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Baterai (%)</label>
              <input
                name="battery"
                type="number"
                defaultValue={entry.payload.battery}
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className="text-[11px] text-slate-400">Catatan Aktivitas Log</label>
            <input
              name="task"
              defaultValue={entry.payload.task ?? ""}
              className={inputClass}
            />
            {statusEdit.galat?.task?.[0] && (
              <p className="text-[11px] text-rose-400 mt-1">{statusEdit.galat.task[0]}</p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={pendingEdit}
              className="rounded bg-cyan-600 hover:bg-cyan-500 px-3 py-1 text-white font-medium disabled:opacity-60"
            >
              {pendingEdit ? "Menyimpan..." : "Simpan Log"}
            </button>
            {statusEdit.pesan && (
              <span role="status" className="text-[11px] text-emerald-400">
                {statusEdit.pesan}
              </span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

export default function RobotDetailCrud({
  robot,
  logs,
}: {
  robot: AGVRobot;
  logs: BlackBoxLogDbEntry[];
}) {
  const boundUbahRobot = ubahRobot.bind(null, robot.id);
  const [statusUbah, aksiUbah, pendingUbah] = useActionState(boundUbahRobot, awal);

  const boundHapusRobot = hapusRobot.bind(null, robot.id);
  const [statusHapus, aksiHapus, pendingHapus] = useActionState(boundHapusRobot, awal);

  const boundTambahLog = tambahLog.bind(null, robot.id);
  const [statusLog, aksiLog, pendingLog] = useActionState(boundTambahLog, awal);

  const nextSeq = (logs[logs.length - 1]?.seq ?? 0) + 1;

  return (
    <div className="space-y-6">
      {/* Bagian 1: Update & Delete Entitas Induk (Robot) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">
            Ubah Data Unit Robot ({robot.id})
          </h3>
          <form action={aksiUbah} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-name" className="text-xs text-slate-300">
                  Nama Unit
                </label>
                <input
                  id="edit-name"
                  name="name"
                  defaultValue={robot.name}
                  className={inputClass}
                  aria-invalid={!!statusUbah.galat?.name}
                />
                {statusUbah.galat?.name?.[0] && (
                  <p className="text-xs text-rose-400 mt-1">{statusUbah.galat.name[0]}</p>
                )}
              </div>

              <div>
                <label htmlFor="edit-model" className="text-xs text-slate-300">
                  Model Unit
                </label>
                <input
                  id="edit-model"
                  name="model"
                  defaultValue={robot.model}
                  className={inputClass}
                  aria-invalid={!!statusUbah.galat?.model}
                />
                {statusUbah.galat?.model?.[0] && (
                  <p className="text-xs text-rose-400 mt-1">{statusUbah.galat.model[0]}</p>
                )}
              </div>

              <div>
                <label htmlFor="edit-status" className="text-xs text-slate-300">
                  Status Operasional
                </label>
                <select
                  id="edit-status"
                  name="status"
                  defaultValue={robot.status}
                  className={inputClass}
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="IDLE">IDLE</option>
                  <option value="CHARGING">CHARGING</option>
                  <option value="ALERT">ALERT</option>
                  <option value="ONLINE">ONLINE</option>
                  <option value="OFFLINE">OFFLINE</option>
                </select>
              </div>

              <div>
                <label htmlFor="edit-zone" className="text-xs text-slate-300">
                  Zona Gudang
                </label>
                <input
                  id="edit-zone"
                  name="zone"
                  defaultValue={robot.zone}
                  className={inputClass}
                  aria-invalid={!!statusUbah.galat?.zone}
                />
                {statusUbah.galat?.zone?.[0] && (
                  <p className="text-xs text-rose-400 mt-1">{statusUbah.galat.zone[0]}</p>
                )}
              </div>

              <div>
                <label htmlFor="edit-battery" className="text-xs text-slate-300">
                  Daya Baterai (0–100%)
                </label>
                <input
                  id="edit-battery"
                  name="battery"
                  type="number"
                  defaultValue={robot.battery}
                  className={inputClass}
                  aria-invalid={!!statusUbah.galat?.battery}
                />
                {statusUbah.galat?.battery?.[0] && (
                  <p className="text-xs text-rose-400 mt-1">{statusUbah.galat.battery[0]}</p>
                )}
              </div>

              <div>
                <label htmlFor="edit-speed" className="text-xs text-slate-300">
                  Kecepatan (m/s)
                </label>
                <input
                  id="edit-speed"
                  name="speed"
                  type="number"
                  step="0.1"
                  defaultValue={robot.speed}
                  className={inputClass}
                />
                {statusUbah.galat?.speed?.[0] && (
                  <p className="text-xs text-rose-400 mt-1">{statusUbah.galat.speed[0]}</p>
                )}
              </div>

              <div>
                <label htmlFor="edit-weight" className="text-xs text-slate-300">
                  Muatan (kg)
                </label>
                <input
                  id="edit-weight"
                  name="payloadWeight"
                  type="number"
                  step="0.5"
                  defaultValue={robot.payloadWeight}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="edit-task" className="text-xs text-slate-300">
                  Misi Saat Ini
                </label>
                <input
                  id="edit-task"
                  name="currentTask"
                  defaultValue={robot.currentTask}
                  className={inputClass}
                  aria-invalid={!!statusUbah.galat?.currentTask}
                />
                {statusUbah.galat?.currentTask?.[0] && (
                  <p className="text-xs text-rose-400 mt-1">
                    {statusUbah.galat.currentTask[0]}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={pendingUbah}
                className="rounded-lg bg-cyan-600 hover:bg-cyan-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 transition"
              >
                {pendingUbah ? "Menyimpan..." : "Simpan Perubahan Robot"}
              </button>
              {statusUbah.pesan && (
                <p
                  role="status"
                  className={`text-xs ${
                    statusUbah.galat ? "text-rose-400" : "text-emerald-400"
                  }`}
                >
                  {statusUbah.pesan}
                </p>
              )}
            </div>
          </form>
        </div>

        {/* Kartu Hapus Unit Robot (Uji Relasi onDelete: Restrict) */}
        <div className="bg-slate-900/80 border border-rose-900/40 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-rose-400 uppercase tracking-wider flex items-center gap-2">
              <ShieldAlert className="w-4 h-4" />
              Hapus Unit Robot
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Relasi <code className="text-cyan-400">BlackBoxLog</code> memakai aturan{" "}
              <code className="text-amber-300">onDelete: Restrict</code>. Unit robot yang
              masih memiliki entri log tidak dapat dihapus sebelum log-nya dihapus.
            </p>
            <p className="text-xs text-slate-300">
              Jumlah log terhubung saat ini:{" "}
              <strong className="text-white">{logs.length} entri</strong>
            </p>
          </div>

          <form action={aksiHapus} className="space-y-2">
            <button
              type="submit"
              disabled={pendingHapus}
              className="w-full rounded-lg bg-rose-700 hover:bg-rose-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 transition"
            >
              {pendingHapus ? "Memproses..." : `Hapus Unit ${robot.id}`}
            </button>
            {statusHapus.pesan && (
              <p
                role="alert"
                className="text-xs text-rose-300 bg-rose-950/60 border border-rose-800/70 rounded p-2"
              >
                {statusHapus.pesan}
              </p>
            )}
          </form>
        </div>
      </div>

      {/* Bagian 2: CRUD Entitas Anak (BlackBoxLog) */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-5">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Plus className="w-4 h-4 text-cyan-400" />
            Tambah & Kelola Entri BlackBoxLog ({logs.length} entri di PostgreSQL)
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Setiap entri log baru dirangkai dengan <code className="text-cyan-400">prevMac</code>{" "}
            sebelumnya dan ditandatangani HMAC-SHA256 secara transaksional.
          </p>
        </div>

        {/* Form Create Log */}
        <form
          action={aksiLog}
          className="bg-slate-950/50 border border-slate-800 rounded-lg p-4 space-y-3"
        >
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            <div>
              <label htmlFor="log-seq" className="text-[11px] text-slate-300">
                Seq #
              </label>
              <input
                id="log-seq"
                name="seq"
                type="number"
                defaultValue={statusLog.nilai?.seq || String(nextSeq)}
                className={inputClass}
                aria-invalid={!!statusLog.galat?.seq}
              />
              {statusLog.galat?.seq?.[0] && (
                <p className="text-[11px] text-rose-400 mt-1">{statusLog.galat.seq[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="log-x" className="text-[11px] text-slate-300">
                X (0–40m)
              </label>
              <input
                id="log-x"
                name="x"
                type="number"
                step="0.5"
                defaultValue={statusLog.nilai?.x || "14"}
                className={inputClass}
              />
              {statusLog.galat?.x?.[0] && (
                <p className="text-[11px] text-rose-400 mt-1">{statusLog.galat.x[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="log-y" className="text-[11px] text-slate-300">
                Y (0–35m)
              </label>
              <input
                id="log-y"
                name="y"
                type="number"
                step="0.5"
                defaultValue={statusLog.nilai?.y || "20"}
                className={inputClass}
              />
              {statusLog.galat?.y?.[0] && (
                <p className="text-[11px] text-rose-400 mt-1">{statusLog.galat.y[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="log-speed" className="text-[11px] text-slate-300">
                Speed (m/s)
              </label>
              <input
                id="log-speed"
                name="speed"
                type="number"
                step="0.1"
                defaultValue={statusLog.nilai?.speed || String(robot.speed)}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="log-battery" className="text-[11px] text-slate-300">
                Baterai (%)
              </label>
              <input
                id="log-battery"
                name="battery"
                type="number"
                defaultValue={statusLog.nilai?.battery || String(robot.battery)}
                className={inputClass}
              />
              {statusLog.galat?.battery?.[0] && (
                <p className="text-[11px] text-rose-400 mt-1">{statusLog.galat.battery[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="log-status" className="text-[11px] text-slate-300">
                Status
              </label>
              <select
                id="log-status"
                name="status"
                defaultValue={statusLog.nilai?.status || "ACTIVE"}
                className={inputClass}
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="ALERT">ALERT</option>
                <option value="IDLE">IDLE</option>
                <option value="CHARGING">CHARGING</option>
                <option value="ONLINE">ONLINE</option>
                <option value="OFFLINE">OFFLINE</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="log-task" className="text-[11px] text-slate-300">
              Deskripsi Aktivitas / Kejadian Log
            </label>
            <input
              id="log-task"
              name="task"
              placeholder="Contoh: Transfer pallet ke rak A-14 berjalan normal"
              defaultValue={statusLog.nilai?.task}
              className={inputClass}
              aria-invalid={!!statusLog.galat?.task}
            />
            {statusLog.galat?.task?.[0] && (
              <p className="text-[11px] text-rose-400 mt-1">{statusLog.galat.task[0]}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={pendingLog}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60 transition"
            >
              {pendingLog ? "Menyimpan Log..." : "Tambah Entri BlackBoxLog"}
            </button>
            {statusLog.pesan && (
              <p
                role="status"
                className={`text-xs ${
                  statusLog.galat ? "text-rose-400" : "text-emerald-400"
                }`}
              >
                {statusLog.pesan}
              </p>
            )}
          </div>
        </form>

        {/* Daftar Log DB dengan tombol Ubah & Hapus */}
        {logs.length > 0 ? (
          <div className="space-y-2.5">
            {logs.map((entry) => (
              <LogItemRow key={entry.id} robotId={robot.id} entry={entry} />
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400 p-4 text-center bg-slate-950/60 rounded-lg border border-slate-800">
            Belum ada entri BlackBoxLog pada unit ini. Anda dapat menambah log baru di atas atau menghapus unit robot ini.
          </p>
        )}
      </div>
    </div>
  );
}
