"use client";

import { useActionState } from "react";
import Link from "next/link";
import { masuk } from "@/app/(auth)/actions";
import type { StatusForm } from "@/lib/status-form";

const awal: StatusForm = {};
const inputClass =
  "mt-1 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500";

export default function FormMasuk() {
  const [status, aksi, pending] = useActionState(masuk, awal);

  return (
    <form action={aksi} className="mt-6 space-y-4">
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
          placeholder="nama@contoh.test"
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-medium text-slate-200">
          Kata sandi
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className={inputClass}
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-cyan-600 hover:bg-cyan-500 px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-60"
      >
        {pending ? "Memproses..." : "Masuk"}
      </button>

      {status.pesan ? (
        <p role="status" aria-live="polite" className="text-sm font-medium text-amber-300">
          {status.pesan}
        </p>
      ) : null}

      <p className="text-xs text-slate-400 pt-2">
        Belum punya akun?{" "}
        <Link href="/daftar" className="text-cyan-400 hover:underline font-medium">
          Daftar akun baru
        </Link>
      </p>
    </form>
  );
}
