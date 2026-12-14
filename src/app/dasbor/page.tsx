import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, Layers } from "lucide-react";
import { sesiWajib } from "@/lib/dal";
import { daftarItemMilik } from "@/lib/layanan/item";
import TombolKeluar from "@/components/TombolKeluar";
import FormTambahItemDasbor from "./form-tambah-item";
import FormHapusItem from "./form-hapus-item";

export const metadata: Metadata = {
  title: "Dasbor Item Pengguna | Robot Fleet Black Box",
};

async function KontenDasbor() {
  const sesi = await sesiWajib();
  const items = await daftarItemMilik(sesi);

  return (
    <main id="konten" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/90 p-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-cyan-400" aria-hidden="true" />
            Dasbor Kepemilikan Item
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Masuk sebagai <strong className="text-white">{sesi.name}</strong> (
            <code className="font-mono text-cyan-300">{sesi.email}</code>) • Peran:{" "}
            <span className="inline-block rounded bg-cyan-950 border border-cyan-700/60 px-2 py-0.5 font-mono text-xs text-cyan-300">
              {sesi.peran}
            </span>
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {sesi.peran === "ADMIN"
              ? "Peran ADMIN melihat dan mengelola seluruh item lintas pengguna."
              : "Peran PENGGUNA hanya melihat dan menghapus item yang Anda miliki sendiri (pemilikId = ID sesi)."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/katalog"
            className="rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition"
          >
            Katalog Publik
          </Link>
          <TombolKeluar />
        </div>
      </div>

      <FormTambahItemDasbor />

      <section className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-400" aria-hidden="true" />
            Daftar Item Dalam Cakupan ({items.length})
          </h2>
        </div>

        {items.length === 0 ? (
          <p className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400">
            Belum ada item dalam kepemilikan akun Anda.
          </p>
        ) : (
          <div className="divide-y divide-slate-800 rounded-lg border border-slate-800 bg-slate-950/50">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-cyan-400 font-bold">
                      #{item.id}
                    </span>
                    <span className="text-sm font-semibold text-white">
                      {item.judul}
                    </span>
                    <span className="text-[10px] uppercase rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-slate-300">
                      {item.kategori}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{item.deskripsi}</p>
                  <p className="text-[11px] font-mono text-slate-500">
                    pemilikId: {item.pemilikId ?? "(tanpa pemilik / seed awal)"}
                  </p>
                </div>
                <FormHapusItem id={item.id} />
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default function HalamanDasbor() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-slate-400 animate-pulse">
          Memeriksa sesi dan memuat dasbor item…
        </div>
      }
    >
      <KontenDasbor />
    </Suspense>
  );
}
