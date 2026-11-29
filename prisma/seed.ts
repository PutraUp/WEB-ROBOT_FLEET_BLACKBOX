import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL belum dikonfigurasi pada berkas .env');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Memulai proses seeding database PostgreSQL...');

  // 1. Seeding Data Item Katalog (Idempoten via upsert)
  const items = [
    {
      judul: 'Sensor Getaran Turbin',
      kategori: 'energi',
      deskripsi: 'Pemantau vibrasi real-time untuk turbin generator pembangkit listrik.',
      tersedia: true,
    },
    {
      judul: 'Pengukur Kualitas Udara Lab',
      kategori: 'lingkungan',
      deskripsi: 'Sensor partikulat PM2.5 dan PM10 untuk keselamatan ruangan praktikum.',
      tersedia: true,
    },
    {
      judul: 'Smart Metering Gedung Utama',
      kategori: 'kampus',
      deskripsi: 'Pencatat konsumsi daya listrik per lantai gedung rektorat.',
      tersedia: false,
    },
  ];

  for (const item of items) {
    await prisma.item.upsert({
      where: { judul: item.judul },
      update: {
        kategori: item.kategori,
        deskripsi: item.deskripsi,
        tersedia: item.tersedia,
      },
      create: item,
    });
  }

  // 2. Seeding Data Armada Robot AGV (Idempoten via upsert)
  const robots = [
    {
      id: 'AGV-01',
      name: 'Titan-Alpha',
      model: 'Forklift AGV-500',
      status: 'ACTIVE',
      battery: 88,
      zone: 'Zone A - Storage Rack',
      speed: 1.4,
      hmacKey: 'robot_fleet_blackbox_secret_2026_key_pertamina_01',
      currentTask: 'Pallet Transfer to Bay A-12',
      payloadWeight: 350.0,
      checkpointHead: 'a9f24c8710bde40108ecf93415e96a2001bbcf809428a2f9871374491b5c0fbc',
      totalLogsCount: 3,
    },
    {
      id: 'AGV-02',
      name: 'Apex-Courier',
      model: 'Underride Tugger 200',
      status: 'ALERT',
      battery: 42,
      zone: 'Zone B - Loading Dock',
      speed: 0.0,
      hmacKey: 'robot_fleet_blackbox_secret_2026_key_pertamina_02',
      currentTask: 'EMERGENCY STOP - Investigasi Insiden',
      payloadWeight: 120.0,
      checkpointHead: '5cb0a9dc76f988da983e5152a831c66db00327c8bf597fc7c6e00bf3d5a79147',
      totalLogsCount: 2,
    },
    {
      id: 'AGV-03',
      name: 'Hermes-Carrier',
      model: 'Heavy Pallet Mover 1000',
      status: 'CHARGING',
      battery: 95,
      zone: 'Charging Bay #1',
      speed: 0.0,
      hmacKey: 'robot_fleet_blackbox_secret_2026_key_pertamina_03',
      currentTask: 'Pengisian Daya Cepat Terjadwal',
      payloadWeight: 0.0,
      checkpointHead: '106aa07019a4c1161e376c082748774c34b0bcb5391c0cb34ed8aa4a5b9cca4f',
      totalLogsCount: 0,
    },
    {
      id: 'AGV-04',
      name: 'Vanguard-Lifter',
      model: 'High-Bay Reach AGV',
      status: 'IDLE',
      battery: 76,
      zone: 'Zone C - Sorting Area',
      speed: 0.0,
      hmacKey: 'robot_fleet_blackbox_secret_2026_key_pertamina_04',
      currentTask: 'Menunggu Penugasan Selesai Batch',
      payloadWeight: 0.0,
      checkpointHead: '766a0abb81c2c92e92722c85a2bfe8a1a81a664bc24b8b70c76c51a3d192e819',
      totalLogsCount: 0,
    },
  ];

  for (const robot of robots) {
    await prisma.robot.upsert({
      where: { id: robot.id },
      update: robot,
      create: robot,
    });
  }

  // 3. Seeding Data Rantai Log Black Box (Idempoten via upsert komposit robotId_seq)
  const logs = [
    {
      robotId: 'AGV-01',
      seq: 1,
      ts: new Date('2026-10-11T15:00:00Z'),
      prevMac: '0000000000000000000000000000000000000000000000000000000000000000',
      payload: { x: 10, y: 20, speed: 0.0, battery: 92, status: 'ONLINE', task: 'Sistem aktif' },
      mac: '1111a9f24c8710bde40108ecf93415e96a2001bbcf809428a2f9871374491b5c',
    },
    {
      robotId: 'AGV-02',
      seq: 1,
      ts: new Date('2026-10-11T15:10:00Z'),
      prevMac: '0000000000000000000000000000000000000000000000000000000000000000',
      payload: { x: 20, y: 10, speed: 0.0, battery: 48, status: 'ONLINE', task: 'Inisialisasi Sistem Black Box' },
      mac: '83f94a2b109cde87612efac34091ab54817a23c4d5e6f7a8b9c0d1e2f3a4b5c6',
    },
  ];

  for (const log of logs) {
    await prisma.blackBoxLog.upsert({
      where: {
        robotId_seq: {
          robotId: log.robotId,
          seq: log.seq,
        },
      },
      update: {
        ts: log.ts,
        prevMac: log.prevMac,
        payload: log.payload,
        mac: log.mac,
      },
      create: log,
    });
  }

  console.log(`Seeding selesai: ${items.length} item, ${robots.length} robot, ${logs.length} log.`);
}

main()
  .catch((e) => {
    console.error('Terjadi kesalahan saat seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
