"use client";

import { useActionState } from "react";
import { Trash2 } from "lucide-react";
import { hapusItem } from "./actions";
import type { StatusForm } from "@/lib/status-form";

const awal: StatusForm = {};

export default function FormHapusItem({ id }: { id: number }) {
  const [status, aksi, pending] = useActionState(hapusItem, awal);

  return (
    <form action={aksi} className="inline-flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center gap-1 rounded-lg border border-rose-700/60 bg-rose-950/40 hover:bg-rose-900/60 px-2.5 py-1 text-xs font-medium text-rose-300 transition disabled:opacity-50"
      >
        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{pending ? "Menghapus..." : "Hapus"}</span>
      </button>
      {status.pesan ? (
        <span role="status" className="text-[11px] text-amber-300">
          {status.pesan}
        </span>
      ) : null}
    </form>
  );
}
