"use client";

import { LogOut } from "lucide-react";
import { keluar } from "@/app/(auth)/actions";

export default function TombolKeluar() {
  return (
    <form action={keluar}>
      <button
        type="submit"
        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-700/60 bg-rose-950/40 hover:bg-rose-900/60 px-2.5 py-1.5 text-xs font-semibold text-rose-300 transition"
      >
        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Keluar</span>
      </button>
    </form>
  );
}
