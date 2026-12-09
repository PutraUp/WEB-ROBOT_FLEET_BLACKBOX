import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getRobotById, ROBOTS_DATA, daftarItem } from "@/lib/data";

export type RobotKatalogPublik = {
  id: string;
  name: string;
  model: string;
  status: string;
  battery: number;
  zone: string;
  coordinates: { x: number; y: number };
  speed: number;
  lastPing: string;
  currentTask: string;
  payloadWeight: number;
  checkpointHead: string | null;
  totalLogsCount: number;
};

export type ItemKatalogPublik = {
  id: number;
  judul: string;
  kategori: string;
  deskripsi: string;
  tersedia: boolean;
};

export async function daftarKatalogPublik(): Promise<{
  robots: RobotKatalogPublik[];
  items: ItemKatalogPublik[];
  diambilPada: string;
}> {
  "use cache";
  cacheLife("hours");
  cacheTag("item", "robot");

  try {
    const [robotsDb, itemsDb] = await Promise.all([
      prisma.robot.findMany({
        orderBy: { id: "asc" },
        select: {
          id: true,
          name: true,
          model: true,
          status: true,
          battery: true,
          zone: true,
          speed: true,
          lastPing: true,
          currentTask: true,
          payloadWeight: true,
          checkpointHead: true,
          totalLogsCount: true,
        },
      }),
      prisma.item.findMany({
        orderBy: { id: "asc" },
        select: {
          id: true,
          judul: true,
          kategori: true,
          deskripsi: true,
          tersedia: true,
        },
      }),
    ]);

    return {
      robots: robotsDb.map((r) => ({
        ...r,
        coordinates: getRobotById(r.id)?.coordinates ?? { x: 10, y: 10 },
        lastPing: r.lastPing.toISOString(),
      })),
      items: itemsDb,
      diambilPada: new Date().toISOString(),
    };
  } catch (err) {
    console.warn("daftarKatalogPublik fallback memori:", err);
    return {
      robots: ROBOTS_DATA.map((r) => ({
        id: r.id,
        name: r.name,
        model: r.model,
        status: r.status,
        battery: r.battery,
        zone: r.zone,
        coordinates: r.coordinates,
        speed: r.speed,
        lastPing: r.lastPing,
        currentTask: r.currentTask,
        payloadWeight: r.payloadWeight,
        checkpointHead: r.checkpointHead ?? null,
        totalLogsCount: r.totalLogsCount,
      })),
      items: daftarItem.map((i) => ({
        id: i.id,
        judul: i.judul,
        kategori: i.kategori,
        deskripsi: i.deskripsi,
        tersedia: i.tersedia,
      })),
      diambilPada: new Date().toISOString(),
    };
  }
}
