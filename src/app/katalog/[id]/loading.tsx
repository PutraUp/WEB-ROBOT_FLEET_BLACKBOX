export default function KatalogDetailLoading() {
  return (
    <main aria-busy="true" className="space-y-6 max-w-4xl mx-auto animate-pulse">
      <span className="sr-only">Memuat detail katalog…</span>
      <div className="h-5 w-48 rounded bg-slate-800" />
      <div className="h-64 rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-4">
        <div className="h-7 w-64 rounded bg-slate-800" />
        <div className="h-24 w-full rounded bg-slate-800/70" />
      </div>
    </main>
  );
}
