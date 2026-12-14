import "server-only";

import { prisma } from "@/lib/prisma";
import { cakupanItem, type Pengguna } from "@/lib/otorisasi";
import type { MasukanItem } from "@/lib/skema";

export async function daftarItemMilik(p: Pengguna) {
  return prisma.item.findMany({
    where: cakupanItem(p),
    orderBy: { id: "asc" },
  });
}

export async function cariItemMilik(p: Pengguna, id: number) {
  return prisma.item.findFirst({
    where: {
      id,
      ...cakupanItem(p),
    },
  });
}

export async function buatItemMilik(p: Pengguna, data: MasukanItem) {
  return prisma.item.create({
    data: {
      judul: data.judul,
      kategori: data.kategori,
      deskripsi: data.deskripsi,
      tersedia: data.tersedia,
      pemilikId: p.id,
    },
  });
}

export async function ubahItemMilik(
  p: Pengguna,
  id: number,
  data: Partial<MasukanItem>
): Promise<boolean> {
  const hasil = await prisma.item.updateMany({
    where: {
      id,
      ...cakupanItem(p),
    },
    data,
  });
  return hasil.count > 0;
}

export async function hapusItemMilik(
  p: Pengguna,
  id: number
): Promise<boolean> {
  const hasil = await prisma.item.deleteMany({
    where: {
      id,
      ...cakupanItem(p),
    },
  });
  return hasil.count > 0;
}
