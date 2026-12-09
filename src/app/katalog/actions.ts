"use server";

import { createHmac } from "node:crypto";
import { z } from "zod";
import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import {
  skemaItem,
  skemaLogCreateForm,
  skemaLogUpdateForm,
  skemaRobotPost,
  skemaRobotUpdateForm,
} from "@/lib/skema";
import { GENESIS_PREV_MAC, judulSudahAda, tambahItem } from "@/lib/data";
import { bacaSesi, wajibSesi } from "@/lib/sesi";
import { prisma } from "@/lib/prisma";
import { isPrismaErrorCode } from "@/lib/api/problem";
import type { StatusForm } from "@/lib/status-form";

function hitungMacLog(
  hmacKey: string,
  robotId: string,
  seq: number,
  tsIso: string,
  prevMac: string,
  payload: Record<string, unknown>
): string {
  const canonical = JSON.stringify({ robotId, seq, ts: tsIso, prevMac, payload });
  return createHmac("sha256", hmacKey).update(canonical).digest("hex");
}

export async function simpanItem(
  _sebelumnya: StatusForm,
  formData: FormData
): Promise<StatusForm> {
  // 1. Sesi & Otorisasi RBAC: Hanya OPERATOR atau ADMIN yang boleh menambah item
  const cekSesi = await wajibSesi(["OPERATOR", "ADMIN"]);
  if (!cekSesi.ok) {
    return { pesan: cekSesi.alasan };
  }

  const mentah = Object.fromEntries(formData);
  const nilai = {
    judul: String(mentah.judul ?? ""),
    kategori: String(mentah.kategori ?? ""),
    deskripsi: String(mentah.deskripsi ?? ""),
  };

  // 2. Validasi Bentuk Data (Zod 4 safeParse)
  const hasil = skemaItem.safeParse(mentah);
  if (!hasil.success) {
    return {
      galat: z.flattenError(hasil.error).fieldErrors,
      pesan: "Periksa kembali isian formulir.",
      nilai,
    };
  }

  // 3. Validasi Semantik: Judul belum pernah digunakan (cek PostgreSQL, fallback memori)
  let duplikat = false;
  try {
    const itemDiDb = await prisma.item.findFirst({
      where: { judul: { equals: hasil.data.judul, mode: "insensitive" } },
    });
    if (itemDiDb) duplikat = true;
  } catch {
    duplikat = judulSudahAda(hasil.data.judul);
  }

  if (duplikat) {
    return {
      galat: { judul: ["Judul sudah dipakai item lain"] },
      nilai,
    };
  }

  let id: number;
  try {
    const itemDb = await prisma.item.create({
      data: {
        judul: hasil.data.judul,
        kategori: hasil.data.kategori,
        deskripsi: hasil.data.deskripsi,
        tersedia: hasil.data.tersedia,
      },
    });
    id = itemDb.id;
  } catch (e) {
    if (isPrismaErrorCode(e, "P2002")) {
      return {
        galat: { judul: ["Judul sudah dipakai item lain"] },
        nilai,
      };
    }
    console.error("simpanItem gagal pada PostgreSQL, fallback ke memori:", e);
    id = tambahItem(hasil.data).id;
  }

  // 5. Revalidasi cache & Pengalihan rute (di luar blok try-catch)
  revalidateTag("item", "max");
  revalidatePath("/katalog");
  redirect(`/katalog/${id}`);
}

// ─── CRUD Item Lanjutan (Update & Delete) ────────────────────────────

export async function ubahItem(
  id: number,
  _sebelumnya: StatusForm,
  formData: FormData
): Promise<StatusForm> {
  const cekSesi = await wajibSesi(["OPERATOR", "ADMIN"]);
  if (!cekSesi.ok) {
    return { pesan: cekSesi.alasan };
  }

  const mentah = Object.fromEntries(formData);
  const hasil = skemaItem.safeParse(mentah);

  if (!hasil.success) {
    return {
      galat: z.flattenError(hasil.error).fieldErrors,
      pesan: "Periksa kembali isian formulir.",
    };
  }

  try {
    await prisma.item.update({
      where: { id },
      data: {
        judul: hasil.data.judul,
        kategori: hasil.data.kategori,
        deskripsi: hasil.data.deskripsi,
        tersedia: hasil.data.tersedia,
      },
    });
  } catch (e) {
    if (isPrismaErrorCode(e, "P2002")) {
      return { galat: { judul: ["Judul sudah dipakai item lain."] } };
    }
    if (isPrismaErrorCode(e, "P2025")) {
      return { pesan: "Item tidak ditemukan atau sudah dihapus." };
    }
    console.error("ubahItem gagal:", e);
    return { pesan: "Gagal memperbarui item." };
  }

  revalidateTag("item", "max");
  revalidatePath("/katalog");
  revalidatePath(`/katalog/${id}`);
  return { pesan: "Perubahan item berhasil disimpan ke PostgreSQL." };
}

export async function hapusItem(id: number): Promise<void> {
  const cekSesi = await wajibSesi(["ADMIN"]);
  if (!cekSesi.ok) {
    throw new Error(cekSesi.alasan);
  }

  try {
    await prisma.item.delete({ where: { id } });
  } catch (e) {
    if (isPrismaErrorCode(e, "P2025")) {
      revalidateTag("item", "max");
      revalidatePath("/katalog");
      redirect("/katalog");
    }
    throw e;
  }

  revalidateTag("item", "max");
  revalidatePath("/katalog");
  redirect("/katalog");
}

// ─── CRUD Entitas Induk: Robot AGV (Create, Update, Delete) ──────────

export async function tambahRobot(
  _sebelumnya: StatusForm,
  formData: FormData
): Promise<StatusForm> {
  const cekSesi = await wajibSesi(["OPERATOR", "ADMIN"]);
  if (!cekSesi.ok) {
    return { pesan: cekSesi.alasan };
  }

  const mentah = Object.fromEntries(formData);
  const nilai = {
    id: String(mentah.id ?? ""),
    name: String(mentah.name ?? ""),
    model: String(mentah.model ?? ""),
    zone: String(mentah.zone ?? ""),
    status: String(mentah.status ?? "IDLE"),
    battery: String(mentah.battery ?? "100"),
    speed: String(mentah.speed ?? "0"),
    payloadWeight: String(mentah.payloadWeight ?? "0"),
    currentTask: String(mentah.currentTask ?? ""),
    hmacKey: String(mentah.hmacKey ?? ""),
  };

  const hasil = skemaRobotPost.safeParse(mentah);
  if (!hasil.success) {
    return {
      galat: z.flattenError(hasil.error).fieldErrors,
      pesan: "Periksa kembali data registrasi robot.",
      nilai,
    };
  }

  let createdId: string;
  try {
    const robot = await prisma.robot.create({
      data: hasil.data,
    });
    createdId = robot.id;
  } catch (e) {
    if (isPrismaErrorCode(e, "P2002")) {
      return {
        galat: { id: ["ID Robot atau kunci HMAC sudah terdaftar di basis data."] },
        pesan: "Registrasi ditolak karena data unik sudah digunakan.",
        nilai,
      };
    }
    console.error("tambahRobot gagal:", e);
    return { pesan: "Gagal mendaftarkan unit robot ke PostgreSQL.", nilai };
  }

  revalidateTag("robot", "max");
  revalidatePath("/katalog");
  redirect(`/katalog/${createdId}`);
}

export async function ubahRobot(
  id: string,
  _sebelumnya: StatusForm,
  formData: FormData
): Promise<StatusForm> {
  const cekSesi = await wajibSesi(["OPERATOR", "ADMIN"]);
  if (!cekSesi.ok) {
    return { pesan: cekSesi.alasan };
  }

  const mentah = Object.fromEntries(formData);
  const hasil = skemaRobotUpdateForm.safeParse(mentah);

  if (!hasil.success) {
    return {
      galat: z.flattenError(hasil.error).fieldErrors,
      pesan: "Periksa kembali data pembaruan unit robot.",
    };
  }

  try {
    await prisma.robot.update({
      where: { id },
      data: {
        ...hasil.data,
        lastPing: new Date(),
      },
    });
  } catch (e) {
    if (isPrismaErrorCode(e, "P2025")) {
      return { pesan: "Unit robot tidak ditemukan atau sudah dihapus." };
    }
    console.error("ubahRobot gagal:", e);
    return { pesan: "Gagal memperbarui data unit robot." };
  }

  revalidateTag("robot", "max");
  revalidatePath("/katalog");
  revalidatePath(`/katalog/${id}`);
  return { pesan: "Data unit robot berhasil diperbarui di PostgreSQL." };
}

export async function hapusRobot(
  id: string,
  _sebelumnya: StatusForm,
  _formData: FormData
): Promise<StatusForm> {
  const cekSesi = await wajibSesi(["ADMIN"]);
  if (!cekSesi.ok) {
    return { pesan: cekSesi.alasan };
  }

  try {
    const robot = await prisma.robot.findUnique({
      where: { id },
      select: { _count: { select: { logs: true } } },
    });

    if (!robot) {
      return { pesan: `Unit robot "${id}" tidak ditemukan.` };
    }

    if (robot._count.logs > 0) {
      return {
        pesan: `Penghapusan ditolak (onDelete: Restrict): unit "${id}" masih memiliki ${robot._count.logs} entri BlackBoxLog. Hapus seluruh log terlebih dahulu sebelum menghapus robot.`,
      };
    }

    await prisma.robot.delete({ where: { id } });
  } catch (e) {
    if (isPrismaErrorCode(e, "P2003")) {
      return {
        pesan: `Penghapusan ditolak oleh PostgreSQL (P2003 / onDelete: Restrict) karena unit "${id}" masih memiliki relasi log.`,
      };
    }
    if (isPrismaErrorCode(e, "P2025")) {
      return { pesan: `Unit robot "${id}" sudah dihapus.` };
    }
    console.error("hapusRobot gagal:", e);
    return { pesan: "Gagal menghapus unit robot." };
  }

  revalidateTag("robot", "max");
  revalidatePath("/katalog");
  redirect("/katalog");
}

// ─── CRUD Entitas Anak: BlackBoxLog (Create, Update, Delete) ─────────

export async function tambahLog(
  robotId: string,
  _sebelumnya: StatusForm,
  formData: FormData
): Promise<StatusForm> {
  const cekSesi = await wajibSesi(["OPERATOR", "FORENSIC", "ADMIN"]);
  if (!cekSesi.ok) {
    return { pesan: cekSesi.alasan };
  }

  const mentah = Object.fromEntries(formData);
  const nilai = {
    seq: String(mentah.seq ?? ""),
    x: String(mentah.x ?? ""),
    y: String(mentah.y ?? ""),
    speed: String(mentah.speed ?? ""),
    battery: String(mentah.battery ?? ""),
    status: String(mentah.status ?? "ACTIVE"),
    task: String(mentah.task ?? ""),
  };

  const hasil = skemaLogCreateForm.safeParse(mentah);
  if (!hasil.success) {
    return {
      galat: z.flattenError(hasil.error).fieldErrors,
      pesan: "Periksa kembali isian entri log Black Box.",
      nilai,
    };
  }

  try {
    const robot = await prisma.robot.findUnique({
      where: { id: robotId },
      select: {
        id: true,
        hmacKey: true,
        logs: { orderBy: { seq: "desc" }, take: 1, select: { mac: true } },
      },
    });

    if (!robot) {
      return { pesan: `Unit robot "${robotId}" tidak ditemukan.`, nilai };
    }

    const prevMac = robot.logs[0]?.mac ?? GENESIS_PREV_MAC;
    const tsDate = new Date();
    const payload = {
      x: hasil.data.x,
      y: hasil.data.y,
      speed: hasil.data.speed,
      battery: hasil.data.battery,
      status: hasil.data.status,
      task: hasil.data.task,
    };
    const mac = hitungMacLog(
      robot.hmacKey,
      robotId,
      hasil.data.seq,
      tsDate.toISOString(),
      prevMac,
      payload
    );

    await prisma.$transaction(async (tx) => {
      await tx.blackBoxLog.create({
        data: {
          robotId,
          seq: hasil.data.seq,
          ts: tsDate,
          prevMac,
          payload,
          mac,
        },
      });
      const totalLogs = await tx.blackBoxLog.count({ where: { robotId } });
      await tx.robot.update({
        where: { id: robotId },
        data: {
          checkpointHead: mac,
          totalLogsCount: totalLogs,
          battery: hasil.data.battery,
          speed: hasil.data.speed,
          status: hasil.data.status,
          currentTask: hasil.data.task,
          lastPing: tsDate,
        },
      });
    });
  } catch (e) {
    if (isPrismaErrorCode(e, "P2002")) {
      return {
        galat: { seq: [`Nomor urut (seq) ${hasil.data.seq} sudah ada pada ${robotId}.`] },
        pesan: "Nomor sekuens log duplikat (melanggar @@unique([robotId, seq])).",
        nilai,
      };
    }
    console.error("tambahLog gagal:", e);
    return { pesan: "Gagal menyimpan log Black Box ke PostgreSQL.", nilai };
  }

  revalidateTag("robot", "max");
  revalidatePath(`/katalog/${robotId}`);
  revalidatePath("/katalog");
  return { pesan: `Entri log Seq #${hasil.data.seq} berhasil disimpan & ditandatangani HMAC-SHA256.` };
}

export async function ubahLog(
  robotId: string,
  logId: number,
  _sebelumnya: StatusForm,
  formData: FormData
): Promise<StatusForm> {
  const cekSesi = await wajibSesi(["FORENSIC", "ADMIN"]);
  if (!cekSesi.ok) {
    return { pesan: cekSesi.alasan };
  }

  const mentah = Object.fromEntries(formData);
  const hasil = skemaLogUpdateForm.safeParse(mentah);

  if (!hasil.success) {
    return {
      galat: z.flattenError(hasil.error).fieldErrors,
      pesan: "Periksa kembali perubahan entri log.",
    };
  }

  try {
    const existing = await prisma.blackBoxLog.findUnique({
      where: { id: logId },
      include: { robot: { select: { hmacKey: true } } },
    });

    if (!existing || existing.robotId !== robotId) {
      return { pesan: "Entri log tidak ditemukan pada unit robot ini." };
    }

    const oldPayload = (existing.payload ?? {}) as Record<string, unknown>;
    const updatedPayload = {
      ...oldPayload,
      speed: hasil.data.speed,
      battery: hasil.data.battery,
      status: hasil.data.status,
      task: hasil.data.task,
    };
    const newMac = hitungMacLog(
      existing.robot.hmacKey,
      robotId,
      existing.seq,
      existing.ts.toISOString(),
      existing.prevMac,
      updatedPayload
    );

    await prisma.blackBoxLog.update({
      where: { id: logId },
      data: {
        payload: updatedPayload,
        mac: newMac,
      },
    });
  } catch (e) {
    if (isPrismaErrorCode(e, "P2025")) {
      return { pesan: "Entri log sudah dihapus." };
    }
    console.error("ubahLog gagal:", e);
    return { pesan: "Gagal memperbarui entri log." };
  }

  revalidateTag("robot", "max");
  revalidatePath(`/katalog/${robotId}`);
  return { pesan: "Entri log berhasil diperbarui di PostgreSQL." };
}

export async function hapusLog(robotId: string, logId: number): Promise<void> {
  const cekSesi = await wajibSesi(["ADMIN"]);
  if (!cekSesi.ok) {
    throw new Error(cekSesi.alasan);
  }

  await prisma.$transaction(async (tx) => {
    await tx.blackBoxLog.deleteMany({ where: { id: logId, robotId } });
    const latest = await tx.blackBoxLog.findFirst({
      where: { robotId },
      orderBy: { seq: "desc" },
      select: { mac: true },
    });
    const totalLogs = await tx.blackBoxLog.count({ where: { robotId } });
    await tx.robot.update({
      where: { id: robotId },
      data: {
        checkpointHead: latest?.mac ?? null,
        totalLogsCount: totalLogs,
      },
    });
  });

  revalidateTag("robot", "max");
  revalidatePath(`/katalog/${robotId}`);
  revalidatePath("/katalog");
}
