import 'dotenv/config';
import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  skemaItem,
  skemaLogCreateForm,
  skemaLogUpdateForm,
  skemaRobotPost,
  skemaRobotUpdateForm,
} from '../src/lib/skema.ts';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL tidak ditemukan di .env');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

let pass = 0;
let fail = 0;

function check(name: string, cond: boolean, detail = '') {
  if (cond) {
    console.log(`[PASS] ${name}`);
    pass++;
  } else {
    console.error(`[FAIL] ${name} -> ${detail}`);
    fail++;
  }
}

async function run() {
  console.log('=== PENGUJIAN MILESTONE 2 (v0.2): CRUD, RELASI & VALIDASI ZOD ===\n');

  const testRobotId = 'AGV-98';
  const testItemTitle = 'Sensor Uji Milestone 02';

  // Pastikan kondisi bersih sebelum test
  await prisma.blackBoxLog.deleteMany({ where: { robotId: testRobotId } });
  await prisma.robot.deleteMany({ where: { id: testRobotId } });
  await prisma.item.deleteMany({ where: { judul: testItemTitle } });

  try {
    // 1. Validasi Server Zod - Penolakan 1: Format ID Robot tidak valid
    const v1 = skemaRobotPost.safeParse({
      id: 'ROBOT-SALAH',
      name: 'Uji',
      model: 'M',
      zone: 'Z',
      hmacKey: '12345',
    });
    const f1 = !v1.success ? z.flattenError(v1.error).fieldErrors : {};
    check(
      'Validasi Zod 1: ID Robot bukan AGV-XX & hmacKey < 16 karakter ditolak',
      !v1.success && !!f1.id?.[0] && !!f1.hmacKey?.[0],
      JSON.stringify(f1)
    );

    // 2. Validasi Server Zod - Penolakan 2: Baterai > 100 & speed negatif pada update Robot
    const v2 = skemaRobotUpdateForm.safeParse({
      name: 'A',
      model: 'Model Valid',
      status: 'ACTIVE',
      battery: 150,
      zone: 'Zone A',
      speed: -2,
      currentTask: 'Uji',
      payloadWeight: 10,
    });
    const f2 = !v2.success ? z.flattenError(v2.error).fieldErrors : {};
    check(
      'Validasi Zod 2: Battery > 100, speed negatif, nama < 2 char ditolak',
      !v2.success && !!f2.name?.[0] && !!f2.battery?.[0] && !!f2.speed?.[0],
      JSON.stringify(f2)
    );

    // 3. Validasi Server Zod - Penolakan 3: Koordinat X > 40 & deskripsi log kosong pada BlackBoxLog
    const v3 = skemaLogCreateForm.safeParse({
      seq: 0,
      x: 55,
      y: 10,
      speed: 1.0,
      battery: 80,
      status: 'ACTIVE',
      task: 'ab',
    });
    const f3 = !v3.success ? z.flattenError(v3.error).fieldErrors : {};
    check(
      'Validasi Zod 3: seq < 1, koordinat X > 40m, & task < 3 char ditolak',
      !v3.success && !!f3.seq?.[0] && !!f3.x?.[0] && !!f3.task?.[0],
      JSON.stringify(f3)
    );

    // 4. CRUD Create Robot (Entitas Induk)
    const parsedRobot = skemaRobotPost.parse({
      id: testRobotId,
      name: 'Test-Runner-M2',
      model: 'AGV-Test-X1',
      status: 'IDLE',
      battery: 90,
      zone: 'Zone Test',
      speed: 0,
      hmacKey: 'kunci_hmac_rahasia_uji_milestone_02_ok',
      currentTask: 'Siap diuji',
      payloadWeight: 25,
    });
    const createdRobot = await prisma.robot.create({ data: parsedRobot });
    check('CRUD 1 (Create Robot): Tersimpan persisten di PostgreSQL', createdRobot.id === testRobotId);

    // 5. CRUD Read Robot
    const readRobot = await prisma.robot.findUnique({ where: { id: testRobotId } });
    check('CRUD 2 (Read Robot): Data terbaca kembali', readRobot?.name === 'Test-Runner-M2');

    // 6. CRUD Update Robot
    const updatedRobot = await prisma.robot.update({
      where: { id: testRobotId },
      data: { status: 'ACTIVE', battery: 75, zone: 'Zone B' },
    });
    check(
      'CRUD 3 (Update Robot): Perubahan status/baterai tersimpan',
      updatedRobot.status === 'ACTIVE' && updatedRobot.battery === 75
    );

    // 7. Relasi 1 & CRUD Create BlackBoxLog (Entitas Anak terhubung ke Robot)
    const ts = new Date();
    const payload = { x: 12, y: 18, speed: 1.5, battery: 75, status: 'ACTIVE', task: 'Angkut uji M2' };
    const mac = createHmac('sha256', createdRobot.hmacKey)
      .update(JSON.stringify({ robotId: testRobotId, seq: 1, ts: ts.toISOString(), prevMac: '0'.repeat(64), payload }))
      .digest('hex');

    const createdLog = await prisma.blackBoxLog.create({
      data: { robotId: testRobotId, seq: 1, ts, prevMac: '0'.repeat(64), payload, mac },
    });
    check('CRUD 4 / Relasi 1 (Create Child BlackBoxLog): Terhubung via robotId FK', createdLog.robotId === testRobotId);

    // 8. CRUD Read BlackBoxLog via Relasi Robot
    const robotWithLogs = await prisma.robot.findUnique({
      where: { id: testRobotId },
      include: { logs: true },
    });
    check('CRUD 5 (Read Child BlackBoxLog): Relasi 1:N terbaca', robotWithLogs?.logs.length === 1);

    // 9. CRUD Update BlackBoxLog
    const parsedLogUpd = skemaLogUpdateForm.parse({
      status: 'ALERT',
      speed: 0,
      battery: 70,
      task: 'Update catatan uji Milestone 2',
    });
    const updatedLog = await prisma.blackBoxLog.update({
      where: { id: createdLog.id },
      data: { payload: { ...payload, ...parsedLogUpd } },
    });
    check(
      'CRUD 6 (Update Child BlackBoxLog): Payload terbarui',
      (updatedLog.payload as { task?: string }).task === 'Update catatan uji Milestone 2'
    );

    // 10. Relasi 2 (onDelete: Restrict): Hapus Robot saat masih memiliki BlackBoxLog HARUS ditolak (P2003)
    let restrictErrorCode = '';
    try {
      await prisma.robot.delete({ where: { id: testRobotId } });
    } catch (e: unknown) {
      restrictErrorCode = (e as { code?: string }).code ?? '';
    }
    check('Relasi 2 (onDelete: Restrict): Menghapus Robot berlog ditolak dengan P2003', restrictErrorCode === 'P2003', restrictErrorCode);

    // 11. CRUD Delete Child BlackBoxLog + Delete Parent Robot
    await prisma.blackBoxLog.delete({ where: { id: createdLog.id } });
    await prisma.robot.delete({ where: { id: testRobotId } });
    const afterDelete = await prisma.robot.findUnique({ where: { id: testRobotId } });
    check('CRUD 7 & 8 (Delete Log lalu Delete Robot): Terhapus bersih dari PostgreSQL', afterDelete === null);

    // 12. CRUD Item Katalog (Create, Update, Delete persisten)
    const parsedItem = skemaItem.parse({
      judul: testItemTitle,
      kategori: 'energi',
      deskripsi: 'Sensor uji ketahanan baterai AGV untuk Milestone 2.',
      tersedia: 'true',
    });
    const itemCreated = await prisma.item.create({ data: parsedItem });
    const itemUpdated = await prisma.item.update({ where: { id: itemCreated.id }, data: { tersedia: false } });
    await prisma.item.delete({ where: { id: itemCreated.id } });
    const itemAfter = await prisma.item.findUnique({ where: { id: itemCreated.id } });
    check(
      'CRUD Item Katalog (Create/Update/Delete): Berhasil dan persisten',
      itemCreated.tersedia === true && itemUpdated.tersedia === false && itemAfter === null
    );
  } finally {
    await prisma.blackBoxLog.deleteMany({ where: { robotId: testRobotId } });
    await prisma.robot.deleteMany({ where: { id: testRobotId } });
    await prisma.item.deleteMany({ where: { judul: testItemTitle } });
    await prisma.$disconnect();
  }

  console.log(`\nRINGKASAN: ${pass} LULUS, ${fail} GAGAL (Total: ${pass + fail})`);
  if (fail > 0) process.exit(1);
}

run();
