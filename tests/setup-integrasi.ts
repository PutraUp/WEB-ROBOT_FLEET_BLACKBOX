import { afterAll, vi } from "vitest";

vi.mock("server-only", () => ({}));

function pastikanDatabaseUji() {
  const rawUrl = process.env.DATABASE_URL?.trim();
  if (!rawUrl) {
    throw new Error(
      "DATABASE_URL belum diatur untuk uji integrasi (.env.test)."
    );
  }
  const dbName = new URL(rawUrl).pathname.replace(/^\/+/, "");
  if (!dbName.includes("_uji")) {
    throw new Error(
      `Penjaga integrasi menolak basis data "${dbName}": nama basis data harus memuat "_uji".`
    );
  }
}

pastikanDatabaseUji();

afterAll(async () => {
  const { prisma } = await import("@/lib/prisma");
  if (prisma && typeof prisma.$disconnect === "function") {
    await prisma.$disconnect();
  }
});
