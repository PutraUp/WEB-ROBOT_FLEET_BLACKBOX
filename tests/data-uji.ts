import { prisma } from "@/lib/prisma";
import type { SesiPengguna } from "@/lib/dal";

export const PENGGUNA_A: SesiPengguna = {
  id: "usr-uji-a",
  email: "a@contoh.test",
  name: "Pengguna Uji A",
  peran: "PENGGUNA",
};

export const PENGGUNA_B: SesiPengguna = {
  id: "usr-uji-b",
  email: "b@contoh.test",
  name: "Pengguna Uji B",
  peran: "PENGGUNA",
};

export const ADMIN_UJI: SesiPengguna = {
  id: "usr-uji-admin",
  email: "admin@contoh.test",
  name: "Admin Uji",
  peran: "ADMIN",
};

export async function buatDataUji() {
  await prisma.item.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.user.deleteMany({
    where: {
      email: { in: [PENGGUNA_A.email, PENGGUNA_B.email, ADMIN_UJI.email] },
    },
  });

  await prisma.user.createMany({
    data: [
      {
        id: PENGGUNA_A.id,
        name: PENGGUNA_A.name,
        email: PENGGUNA_A.email,
        role: "PENGGUNA",
      },
      {
        id: PENGGUNA_B.id,
        name: PENGGUNA_B.name,
        email: PENGGUNA_B.email,
        role: "PENGGUNA",
      },
      {
        id: ADMIN_UJI.id,
        name: ADMIN_UJI.name,
        email: ADMIN_UJI.email,
        role: "ADMIN",
      },
    ],
  });

  const itemA = await prisma.item.create({
    data: {
      judul: "Unit Sensor Eksklusif Milik A",
      kategori: "lingkungan",
      deskripsi: "Perangkat uji kepemilikan objek Modul 10 milik Pengguna A",
      tersedia: true,
      pemilikId: PENGGUNA_A.id,
    },
  });

  return {
    penggunaA: PENGGUNA_A,
    penggunaB: PENGGUNA_B,
    admin: ADMIN_UJI,
    itemA,
  };
}
