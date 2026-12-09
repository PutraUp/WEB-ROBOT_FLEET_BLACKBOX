import { CloudSun, AlertTriangle } from "lucide-react";
import { ambilCuaca } from "@/lib/eksternal/cuaca";

function formatWaktuWib(waktu: string): string {
  const withTz = /([+-]\d{2}:\d{2}|Z)$/.test(waktu) ? waktu : `${waktu}+07:00`;
  const parsed = new Date(withTz);
  if (Number.isNaN(parsed.getTime())) {
    return waktu.slice(11, 16) || "--:--";
  }
  return parsed.toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export default async function KartuCuaca() {
  const cuaca = await ambilCuaca();

  if (!cuaca) {
    return (
      <p
        role="status"
        className="flex items-center gap-2 rounded-xl border border-amber-500/60 bg-amber-950/30 px-4 py-3 text-xs sm:text-sm text-amber-200"
      >
        <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
        <span>Data suhu kampus belum tersedia. Katalog tetap dapat digunakan.</span>
      </p>
    );
  }

  const jamWib = formatWaktuWib(cuaca.waktu);

  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-cyan-800/60 bg-slate-900/90 px-4 py-3 text-xs sm:text-sm text-slate-200">
      <CloudSun className="h-4 w-4 text-cyan-400 shrink-0" aria-hidden="true" />
      <p>
        Suhu di sekitar kampus:{" "}
        <strong className="font-mono text-cyan-300">{cuaca.suhuC} °C</strong>{" "}
        <span className="text-slate-400">
          (data pukul {jamWib} WIB, sumber Open-Meteo)
        </span>
      </p>
    </div>
  );
}
