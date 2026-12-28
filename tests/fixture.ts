import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { Peran } from "@/lib/otorisasi";
import type { SesiPengguna } from "@/lib/dal";

function pastikanDatabaseUji() {
  const rawUrl = process.env.DATABASE_URL?.trim();
  if (!rawUrl) {
    throw new Error("DATABASE_URL belum diatur di lingkungan uji.");
  }
  const dbName = new URL(rawUrl).pathname.replace(/^\/+/, "");
  if (!dbName.includes("_uji")) {
    throw new Error(
      `Fixture menolak dijalankan pada "${dbName}" karena tidak memuat "_uji".`
    );
  }
}

export async function bersihkanDb() {
  pastikanDatabaseUji();
  await prisma.item.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.user.deleteMany();
}

export async function buatAkunUji(opsi: {
  name: string;
  email: string;
  peran?: Peran;
}): Promise<SesiPengguna> {
  pastikanDatabaseUji();
  const sandi = process.env.SANDI_UJI?.trim() || "SandiUjiFallback2026!";
  const peran: Peran = opsi.peran ?? "PENGGUNA";

  const hasil = await auth.api.signUpEmail({
    body: {
      name: opsi.name,
      email: opsi.email,
      password: sandi,
    },
  });

  if (!hasil?.user?.id) {
    throw new Error(`Gagal membuat akun uji ${opsi.email}`);
  }

  if (peran === "ADMIN") {
    await prisma.user.update({
      where: { id: hasil.user.id },
      data: { role: "ADMIN" },
    });
  }

  return {
    id: hasil.user.id,
    name: opsi.name,
    email: opsi.email,
    peran,
  };
}

export async function buatItemUji(
  pemilikId: string,
  opsi?: {
    id?: number;
    judul?: string;
    kategori?: "energi" | "lingkungan" | "kampus";
    deskripsi?: string;
    tersedia?: boolean;
  }
) {
  pastikanDatabaseUji();
  const unik = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return prisma.item.create({
    data: {
      ...(typeof opsi?.id === "number" ? { id: opsi.id } : {}),
      judul: opsi?.judul ?? `Item Uji ${unik}`,
      kategori: opsi?.kategori ?? "energi",
      deskripsi:
        opsi?.deskripsi ??
        "Deskripsi perangkat sintetis untuk uji integrasi DAL Modul 12.",
      tersedia: opsi?.tersedia ?? true,
      pemilikId,
    },
  });
}
