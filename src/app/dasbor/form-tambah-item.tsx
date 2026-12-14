"use client";

import { useActionState } from "react";
import { PlusCircle } from "lucide-react";
import { buatItem } from "./actions";
import type { StatusForm } from "@/lib/status-form";

const awal: StatusForm = {};
const inputClass =
  "mt-1 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500";

export default function FormTambahItemDasbor() {
  const [status, aksi, pending] = useActionState(buatItem, awal);
  const g = status.galat;

  return (
    <form
      action={aksi}
      className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 space-y-4"
    >
      <h2 className="text-base font-bold text-white flex items-center gap-2">
        <PlusCircle className="w-4 h-4 text-cyan-400" aria-hidden="true" />
        Tambah Item Pribadi
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="judul" className="block text-xs font-medium text-slate-300">
            Judul Item
          </label>
          <input
            id="judul"
            name="judul"
            type="text"
            required
            placeholder="Contoh: Baterai LiFePO4 Cadangan"
            className={inputClass}
          />
          {g?.judul?.[0] ? (
            <p className="text-xs text-rose-400 mt-1">{g.judul[0]}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="kategori" className="block text-xs font-medium text-slate-300">
            Kategori
          </label>
          <select id="kategori" name="kategori" defaultValue="energi" className={inputClass}>
            <option value="energi">Energi</option>
            <option value="lingkungan">Lingkungan</option>
            <option value="kampus">Kampus</option>
          </select>
          {g?.kategori?.[0] ? (
            <p className="text-xs text-rose-400 mt-1">{g.kategori[0]}</p>
          ) : null}
        </div>
      </div>

      <div>
        <label htmlFor="deskripsi" className="block text-xs font-medium text-slate-300">
          Deskripsi
        </label>
        <textarea
          id="deskripsi"
          name="deskripsi"
          rows={2}
          required
          placeholder="Minimal 10 karakter penjelasan fungsi perangkat..."
          className={inputClass}
        />
        {g?.deskripsi?.[0] ? (
          <p className="text-xs text-rose-400 mt-1">{g.deskripsi[0]}</p>
        ) : null}
      </div>

      <div className="flex items-center justify-between">
        <label className="inline-flex items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            name="tersedia"
            defaultChecked
            className="rounded border-slate-700 bg-slate-950 text-cyan-500"
          />
          Tersedia di gudang
        </label>

        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-cyan-600 hover:bg-cyan-500 px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-60"
        >
          {pending ? "Menyimpan..." : "Simpan Item"}
        </button>
      </div>

      {status.pesan ? (
        <p role="status" aria-live="polite" className="text-xs font-medium text-amber-300">
          {status.pesan}
        </p>
      ) : null}
    </form>
  );
}
