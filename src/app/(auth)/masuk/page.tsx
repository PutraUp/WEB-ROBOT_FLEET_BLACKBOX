import type { Metadata } from "next";
import FormMasuk from "./form-masuk";

export const metadata: Metadata = { title: "Masuk | Robot Fleet Black Box" };

export default function HalamanMasuk() {
  return (
    <main
      id="konten"
      className="mx-auto max-w-md p-6 bg-slate-900/90 border border-slate-800 rounded-xl my-8"
    >
      <h1 className="text-2xl font-bold text-white tracking-tight">Masuk Sistem</h1>
      <p className="text-xs text-slate-400 mt-1">
        Masuk menggunakan Better Auth (Email & Kata Sandi) untuk mengelola item pribadi di Dasbor.
      </p>
      <FormMasuk />
    </main>
  );
}
