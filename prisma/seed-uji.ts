import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";

const rawUrl = process.env.DATABASE_URL?.trim();
if (!rawUrl) {
  console.error("GAGAL seed-uji: DATABASE_URL tidak ditemukan.");
  process.exit(1);
}

const dbName = new URL(rawUrl).pathname.replace(/^\/+/, "");
if (!dbName.includes("_uji")) {
  console.error(
    `GAGAL seed-uji: basis data "${dbName}" tidak memuat "_uji". Seed ditolak.`
  );
  process.exit(1);
}

const adapter = new PrismaPg({ connectionString: rawUrl });
const prisma = new PrismaClient({ adapter });

const authSeed = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  user: {
    additionalFields: {
      role: {
        type: ["PENGGUNA", "ADMIN"],
        defaultValue: "PENGGUNA",
        required: false,
        input: false,
      },
    },
  },
});

async function main() {
  const sandiUji = process.env.SANDI_UJI?.trim() || "SandiUjiLab2026!";

  await prisma.item.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.user.deleteMany();
  await prisma.blackBoxLog.deleteMany();
  await prisma.robot.deleteMany();

  const res1 = await authSeed.api.signUpEmail({
    body: {
      name: "Pengguna Satu",
      email: "pengguna1@uji.local",
      password: sandiUji,
    },
  });
  const res2 = await authSeed.api.signUpEmail({
    body: {
      name: "Pengguna Dua",
      email: "pengguna2@uji.local",
      password: sandiUji,
    },
  });
  const resAdmin = await authSeed.api.signUpEmail({
    body: {
      name: "Admin Uji",
      email: "admin@uji.local",
      password: sandiUji,
    },
  });

  await prisma.user.update({
    where: { id: resAdmin.user.id },
    data: { role: "ADMIN" },
  });

  await prisma.item.create({
    data: {
      id: 9001,
      judul: "Sensor Uji Milik Pengguna 1",
      kategori: "energi",
      deskripsi: "Perangkat uji kepemilikan milik Pengguna Satu pada produk_uji.",
      tersedia: true,
      pemilikId: res1.user.id,
    },
  });

  await prisma.item.create({
    data: {
      id: 9002,
      judul: "Sensor Rahasia Milik Pengguna 2",
      kategori: "lingkungan",
      deskripsi: "Perangkat uji kepemilikan milik Pengguna Dua pada produk_uji.",
      tersedia: true,
      pemilikId: res2.user.id,
    },
  });

  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('items', 'id'), GREATEST((SELECT COALESCE(MAX(id), 1) FROM items), 9002))`
  );

  await prisma.robot.create({
    data: {
      id: "AGV-01",
      name: "Titan-Alpha",
      model: "Forklift AGV-500",
      status: "ACTIVE",
      battery: 90,
      zone: "Zone A - Uji E2E",
      speed: 1.2,
      hmacKey: "uji-agv01-hmac-key-0001",
      currentTask: "Simulasi E2E Modul 12",
      payloadWeight: 200,
      totalLogsCount: 0,
    },
  });

  console.log("Seed basis data uji selesai: pengguna1, pengguna2, admin, item 9001 & 9002.");
}

main()
  .catch((err) => {
    console.error("Seed uji gagal:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
