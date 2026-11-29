"use client";

import { useActionState } from "react";
import { hapusItem, ubahItem } from "@/app/katalog/actions";
import type { Item } from "@/lib/tipe";
import type { StatusForm } from "@/lib/status-form";
import { Trash2 } from "lucide-react";

const awal: StatusForm = {};
const inputClass =
  "mt-1 block w-full rounded border px-3 py-2 bg-slate-950 border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500";

export default function ItemDetailCrud({ item }: { item: Item }) {
  const boundUbah = ubahItem.bind(null, item.id);
  const [status, aksi, pending] = useActionState(boundUbah, awal);
  const boundHapus = hapusItem.bind(null, item.id);
  const g = status.galat;

  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-white">
          Ubah atau Hapus Item Katalog (#{item.id})
        </h2>
        <form action={boundHapus}>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Hapus Item
          </button>
        </form>
      </div>

      <form action={aksi} className="space-y-4">
        <div>
          <label htmlFor="edit-item-judul" className="text-xs font-medium text-slate-300">
            Judul Item
          </label>
          <input
            id="edit-item-judul"
            name="judul"
            defaultValue={item.judul}
            className={inputClass}
            aria-invalid={!!g?.judul}
          />
          {g?.judul?.[0] && (
            <p className="text-xs text-rose-400 mt-1">{g.judul[0]}</p>
          )}
        </div>

        <div>
          <label htmlFor="edit-item-kategori" className="text-xs font-medium text-slate-300">
            Kategori
          </label>
          <select
            id="edit-item-kategori"
            name="kategori"
            defaultValue={item.kategori}
            className={inputClass}
          >
            <option value="energi">Energi</option>
            <option value="lingkungan">Lingkungan</option>
            <option value="kampus">Kampus</option>
          </select>
          {g?.kategori?.[0] && (
            <p className="text-xs text-rose-400 mt-1">{g.kategori[0]}</p>
          )}
        </div>

        <div>
          <label htmlFor="edit-item-deskripsi" className="text-xs font-medium text-slate-300">
            Deskripsi
          </label>
          <textarea
            id="edit-item-deskripsi"
            name="deskripsi"
            rows={3}
            defaultValue={item.deskripsi}
            className={inputClass}
            aria-invalid={!!g?.deskripsi}
          />
          {g?.deskripsi?.[0] && (
            <p className="text-xs text-rose-400 mt-1">{g.deskripsi[0]}</p>
          )}
        </div>

        <div>
          <label htmlFor="edit-item-tersedia" className="text-xs font-medium text-slate-300">
            Ketersediaan
          </label>
          <select
            id="edit-item-tersedia"
            name="tersedia"
            defaultValue={String(item.tersedia)}
            className={inputClass}
          >
            <option value="true">Tersedia</option>
            <option value="false">Tidak tersedia</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-cyan-600 hover:bg-cyan-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 transition"
          >
            {pending ? "Menyimpan..." : "Simpan Perubahan Item"}
          </button>
          {status.pesan && (
            <p
              role="status"
              className={`text-xs ${g ? "text-rose-400" : "text-emerald-400"}`}
            >
              {status.pesan}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
