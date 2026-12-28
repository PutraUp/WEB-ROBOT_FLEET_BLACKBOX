"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { ambilSesi } from "@/lib/dal";
import { boleh } from "@/lib/otorisasi";
import { buatItemMilik, hapusItemMilik } from "@/lib/layanan/item";
import { skemaItem } from "@/lib/skema";
import { isPrismaErrorCode } from "@/lib/api/problem";
import type { StatusForm } from "@/lib/status-form";

const skemaIdPositif = z.coerce
  .number()
  .int("ID item harus bilangan bulat")
  .positive("ID item harus lebih dari 0");

export async function buatItem(
  _sebelumnya: StatusForm,
  formData: FormData
): Promise<StatusForm> {
  const p = await ambilSesi();
  if (!p) {
    return { pesan: "Silakan masuk terlebih dahulu." };
  }

  if (!boleh(p, "item:buat")) {
    return { pesan: "Akses ditolak." };
  }

  const mentah = {
    judul: formData.get("judul"),
    kategori: formData.get("kategori"),
    deskripsi: formData.get("deskripsi"),
    ...(formData.has("tersedia") ? { tersedia: formData.get("tersedia") } : {}),
  };
  const hasil = skemaItem.safeParse(mentah);
  if (!hasil.success) {
    return {
      galat: z.flattenError(hasil.error).fieldErrors,
      pesan: "Periksa kembali isian item.",
    };
  }

  try {
    await buatItemMilik(p, hasil.data);
  } catch (err) {
    if (isPrismaErrorCode(err, "P2002")) {
      return {
        galat: { judul: ["Judul item sudah digunakan."] },
        pesan: "Judul item sudah terdaftar.",
      };
    }
    console.error("buatItem dasbor gagal:", err);
    return { pesan: "Gagal menyimpan item baru." };
  }

  revalidateTag("item", "max");
  revalidatePath("/dasbor");
  revalidatePath("/katalog");
  return { pesan: "Item berhasil disimpan." };
}

export async function hapusItem(
  _sebelumnya: StatusForm,
  formData: FormData
): Promise<StatusForm> {
  const p = await ambilSesi();
  if (!p) {
    return { pesan: "Silakan masuk terlebih dahulu." };
  }

  const parsedId = skemaIdPositif.safeParse(formData.get("id"));
  if (!parsedId.success) {
    return { pesan: "ID item tidak valid." };
  }

  const terhapus = await hapusItemMilik(p, parsedId.data);
  if (!terhapus) {
    // Pesan seragam agar eksistensi ID milik pengguna lain tidak bocor
    return { pesan: "Item tidak ditemukan." };
  }

  revalidateTag("item", "max");
  revalidatePath("/dasbor");
  revalidatePath("/katalog");
  return { pesan: "Item berhasil dihapus." };
}
