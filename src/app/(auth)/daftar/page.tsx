import type { Metadata } from "next";
import FormDaftar from "./form-daftar";

export const metadata: Metadata = { title: "Daftar Akun | Robot Fleet Black Box" };

export default function HalamanDaftar() {
  return (
    <main
      id="konten"
      className="mx-auto max-w-md p-6 bg-slate-900/90 border border-slate-800 rounded-xl my-8"
    >
      <h1 className="text-2xl font-bold text-white tracking-tight">Daftar Akun Baru</h1>
      <p className="text-xs text-slate-400 mt-1">
        Buat akun pengguna standar (peran otomatis PENGGUNA) untuk mengakses Dasbor item.
      </p>
      <FormDaftar />
    </main>
  );
}
