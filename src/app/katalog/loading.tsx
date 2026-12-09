export default function KatalogLoading() {
  return (
    <main aria-busy="true" className="space-y-6">
      <span className="sr-only">Memuat katalog…</span>

      {/* Skeleton header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 animate-pulse">
        <div className="space-y-2">
          <div className="h-7 w-72 rounded bg-slate-800" />
          <div className="h-4 w-96 max-w-full rounded bg-slate-800/70" />
        </div>
        <div className="h-9 w-32 rounded-lg bg-slate-800" />
      </div>

      {/* Skeleton kartu cuaca */}
      <div className="h-12 w-full rounded-xl bg-slate-900 border border-slate-800 animate-pulse" />

      {/* Skeleton ringkasan KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 animate-pulse">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-24 rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-2"
          >
            <div className="h-3 w-20 rounded bg-slate-800" />
            <div className="h-7 w-16 rounded bg-slate-800" />
          </div>
        ))}
      </div>

      {/* Skeleton grid kartu armada & item */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
        {[1, 2, 3, 4, 5, 6].map((idx) => (
          <div
            key={idx}
            className="h-48 rounded-xl bg-slate-900 border border-slate-800 p-5 space-y-3"
          >
            <div className="h-4 w-24 rounded bg-slate-800" />
            <div className="h-5 w-44 rounded bg-slate-800" />
            <div className="h-10 w-full rounded bg-slate-800/70" />
            <div className="h-4 w-28 rounded bg-slate-800" />
          </div>
        ))}
      </div>
    </main>
  );
}
