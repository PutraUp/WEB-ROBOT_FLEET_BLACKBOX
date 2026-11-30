"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { skemaMasuk } from "@/lib/skema";
import { authenticateSyntheticUser } from "@/lib/auth/session";
import { buatSesi, hapusSesi } from "@/lib/sesi";
import type { StatusForm } from "@/lib/status-form";

export async function masuk(
  _sebelumnya: StatusForm,
  formData: FormData
): Promise<StatusForm> {
  const hasil = skemaMasuk.safeParse(Object.fromEntries(formData));
  if (!hasil.success) {
    return { galat: z.flattenError(hasil.error).fieldErrors };
  }
  const { email, kataSandi } = hasil.data;
  const user = authenticateSyntheticUser(email, kataSandi);
  if (!user) {
    return { pesan: "Email atau kata sandi salah." };
  }
  await buatSesi(user);
  redirect("/katalog");
}

export async function keluar() {
  await hapusSesi();
  redirect("/");
}

