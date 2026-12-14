import "server-only";

import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import type { Pengguna, Peran } from "@/lib/otorisasi";

export type SesiPengguna = Pengguna & {
  email: string;
  name: string;
};

export const ambilSesi = cache(async (): Promise<SesiPengguna | null> => {
  const sesi = await auth.api.getSession({
    headers: await headers(),
  });

  if (!sesi?.user?.id) {
    return null;
  }

  const rawRole = (sesi.user as { role?: string | null }).role;
  const peran: Peran = rawRole === "ADMIN" ? "ADMIN" : "PENGGUNA";

  return {
    id: sesi.user.id,
    email: sesi.user.email,
    name: sesi.user.name,
    peran,
  };
});

export async function sesiWajib(): Promise<SesiPengguna> {
  const sesi = await ambilSesi();
  if (!sesi) {
    redirect("/masuk");
  }
  return sesi;
}
