import fs from "node:fs";
import path from "node:path";

const envTestPath = path.join(process.cwd(), ".env.test");
if (!fs.existsSync(envTestPath)) {
  console.error("GAGAL: berkas .env.test tidak ditemukan.");
  process.exit(1);
}

const rawUrl = process.env.DATABASE_URL?.trim();
if (!rawUrl) {
  console.error("GAGAL: variabel DATABASE_URL pada .env.test belum diatur.");
  process.exit(1);
}

let dbName = "";
try {
  const parsed = new URL(rawUrl);
  dbName = parsed.pathname.replace(/^\/+/, "");
} catch {
  console.error("GAGAL: format DATABASE_URL tidak valid.");
  process.exit(1);
}

if (!dbName.includes("_uji")) {
  console.error(
    `GAGAL: nama basis data "${dbName}" tidak memuat "_uji". Operasi reset ditolak demi keamanan.`
  );
  process.exit(1);
}

console.log(`Penjaga DB aktif: target basis data "${dbName}" terverifikasi.`);
