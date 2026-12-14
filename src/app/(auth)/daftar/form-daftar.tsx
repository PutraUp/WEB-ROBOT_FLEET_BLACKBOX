"use client";

import { useActionState } from "react";
import Link from "next/link";
import { daftar } from "@/app/(auth)/actions";
import type { StatusForm } from "@/lib/status-form";

const awal: StatusForm = {};
const inputClass =
  "mt-1 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500";

export default function FormDaftar() {
  const [status, aksi, pending] = useActionState(daftar, awal);
  const g = status.galat;

  return (
    <form action={aksi} className="mt-6 space-y-4">
      <div>
        <label htmlFor="name" className="block text-sm font-medium text-slate-200">
          Nama Lengkap
        </label>
        <input
          id="name"
          name="name"
          type="text"
          required
          autoComplete="name"
          placeholder="Contoh: Operator A"
          className={inputClass}
          aria-invalid={!!g?.name}
          aria-describedby="galat-name"
        />
        <p id="galat-name" className="text-xs text-rose-400 mt-1">
          {g?.name?.[0]}
        </p>
      </div>

      <div>
        <label htmlFor="email" className="block text-sm font-medium text-slate-200">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="a@contoh.test"
          className={inputClass}
          aria-invalid={!!g?.email}
          aria-describedby="galat-email"
        />
        <p id="galat-email" className="text-xs text-rose-400 mt-1">
          {g?.email?.[0]}
        </p>
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-medium text-slate-200">
          Kata sandi (minimal 8 karakter)
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
          className={inputClass}
          aria-invalid={!!g?.password}
          aria-describedby="galat-password"
        />
        <p id="galat-password" className="text-xs text-rose-400 mt-1">
          {g?.password?.[0]}
        </p>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-60"
      >
        {pending ? "Mendaftarkan..." : "Daftar"}
      </button>

      {status.pesan ? (
        <p role="status" aria-live="polite" className="text-sm font-medium text-amber-300">
          {status.pesan}
        </p>
      ) : null}

      <p className="text-xs text-slate-400 pt-2">
        Sudah punya akun?{" "}
        <Link href="/masuk" className="text-cyan-400 hover:underline font-medium">
          Masuk di sini
        </Link>
      </p>
    </form>
  );
}
