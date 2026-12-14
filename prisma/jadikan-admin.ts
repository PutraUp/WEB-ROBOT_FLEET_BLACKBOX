import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const email = process.argv[2]?.trim();

if (!email) {
  console.error("Penggunaan: node --experimental-strip-types prisma/jadikan-admin.ts <email>");
  process.exit(1);
}

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

try {
  const updated = await prisma.user.update({
    where: { email },
    data: { role: "ADMIN" },
    select: { id: true, email: true, name: true, role: true },
  });
  console.log("Berhasil mempromosikan akun ke ADMIN:", updated);
} catch (err) {
  console.error(`Gagal mempromosikan "${email}" ke ADMIN:`, err);
  process.exit(1);
} finally {
  await prisma.$disconnect();
}
