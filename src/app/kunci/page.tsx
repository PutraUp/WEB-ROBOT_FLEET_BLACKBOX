import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PublicKeyVaultStudio } from "@/components/crypto/PublicKeyVaultStudio";
import { bacaSesi } from "@/lib/sesi";

export const metadata: Metadata = {
  title: "Kunci Publik & Key Vault | Robot Fleet Black Box",
};

async function KontenKunciPublik() {
  const sesi = await bacaSesi();
  if (!sesi) {
    redirect("/masuk");
  }

  if (sesi.role !== "FORENSIC" && sesi.role !== "ADMIN") {
    return (
      <main id="konten" className="mx-auto max-w-2xl p-6 my-8 rounded-xl border border-rose-800/70 bg-rose-950/30 space-y-3">
        <h1 className="text-xl font-bold text-rose-300">403 — Akses Ditolak (RBAC)</h1>
        <p className="text-sm text-slate-300">
          Halaman Key Vault & Tanda Tangan Digital Ed25519 hanya dapat diakses oleh peran{" "}
          <code className="font-mono text-cyan-300">FORENSIC</code> atau{" "}
          <code className="font-mono text-cyan-300">ADMIN</code>. Peran Anda saat ini:{" "}
          <code className="font-mono text-amber-300">{sesi.role}</code>.
        </p>
        <Link href="/katalog" className="inline-block text-xs text-cyan-400 hover:underline">
          &larr; Kembali ke Katalog Armada
        </Link>
      </main>
    );
  }

  return <PublicKeyVaultStudio />;
}

export default function KunciPublikPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-slate-400 animate-pulse">
          Memverifikasi otorisasi Key Vault…
        </div>
      }
    >
      <KontenKunciPublik />
    </Suspense>
  );
}
