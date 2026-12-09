import { Suspense } from "react";
import type { Metadata } from "next";
import FormMasuk from "@/components/FormMasuk";
import { bacaSesi } from "@/lib/sesi";
import { keluar } from "@/app/masuk/actions";

export const metadata: Metadata = { title: "Masuk | Robot Fleet Black Box" };

async function BannerSesiAktif() {
  const sesi = await bacaSesi();
  if (!sesi) return null;

  return (
    <div className="mt-4 rounded-lg border border-emerald-700/60 bg-emerald-950/40 p-4 space-y-3">
      <div className="text-sm text-emerald-200">
        <p className="font-semibold">Sesi Aktif: {sesi.name}</p>
        <p className="text-xs text-slate-300 mt-0.5">
          Email: <code className="font-mono">{sesi.email}</code> | Peran:{" "}
          <span className="inline-block rounded bg-emerald-800/70 px-1.5 py-0.5 font-mono text-[11px]">
            {sesi.role}
          </span>
        </p>
      </div>
      <form action={keluar}>
        <button
          type="submit"
          className="rounded bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-medium text-white transition"
        >
          Keluar Sesi
        </button>
      </form>
    </div>
  );
}

export default function HalamanMasuk() {
  return (
    <main id="konten" className="mx-auto max-w-md p-6 bg-slate-900/90 border border-slate-800 rounded-xl my-8">
      <h1 className="text-3xl font-bold text-white tracking-tight">Masuk Sistem</h1>
      <p className="text-xs text-slate-400 mt-1">
        Autentikasi sesi berbasis peran (OPERATOR, FORENSIC, ADMIN) dengan penandatanganan HMAC-SHA256.
      </p>

      <Suspense fallback={null}>
        <BannerSesiAktif />
      </Suspense>

      <FormMasuk />

      <div className="mt-6 rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-400 space-y-1">
        <p className="font-semibold text-slate-300">Akun Sintetis Lab (dikonfigurasi via env .env.local):</p>
        <ul className="list-disc pl-4 space-y-0.5">
          <li><code>operator-a@fleet.local</code> / <code>operator-b@fleet.local</code> (Peran: OPERATOR)</li>
          <li><code>forensic@fleet.local</code> (Peran: FORENSIC)</li>
          <li><code>admin@fleet.local</code> (Peran: ADMIN)</li>
        </ul>
      </div>
    </main>
  );
}
