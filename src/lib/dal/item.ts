import "server-only";

import type { Item } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function cariItemPublik(q: string): Promise<Item[]> {
  return prisma.item.findMany({
    where: {
      tersedia: true,
      OR: [
        { judul: { contains: q, mode: "insensitive" } },
        { deskripsi: { contains: q, mode: "insensitive" } },
      ],
    },
    orderBy: { id: "asc" },
    take: 50,
  });
}
