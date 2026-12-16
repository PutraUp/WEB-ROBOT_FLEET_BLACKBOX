export type JenisKejadianKeamanan =
  | "akses_ditolak"
  | "gagal_autentikasi"
  | "validasi_ditolak";

export type DetailKejadianKeamanan = {
  userId?: string;
  itemId?: number;
  rute: string;
  alasan?: string;
};

/**
 * Mencatat kejadian keamanan secara terstruktur tanpa data sensitif (tanpa cookie, token, atau kata sandi).
 */
export function catatKejadian(
  kejadian: JenisKejadianKeamanan,
  detail: DetailKejadianKeamanan
): void {
  const entri = {
    waktuUtc: new Date().toISOString(),
    kejadian,
    userId: detail.userId ?? "anonim",
    ...(typeof detail.itemId === "number" ? { itemId: detail.itemId } : {}),
    rute: detail.rute,
    ...(detail.alasan ? { alasan: detail.alasan } : {}),
  };

  console.warn("[KEAMANAN]", JSON.stringify(entri));
}
