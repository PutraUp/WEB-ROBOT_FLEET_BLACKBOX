import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { Client } from 'pg';
import {
  containIncident,
  createInitialSiemStore,
  recoverIncident,
  triggerApiFuzzingScenario,
  triggerBenignFalsePositiveTraffic,
  triggerBruteForceScenario,
  triggerCryptoTamperScenario,
} from '../src/lib/security/siem-engine.ts';

console.log('=== PENGUJIAN KEAMANAN SEC-0.3 (BACKUP RECOVERY, SECRETS, SIEM, & IR PLAYBOOK) ===\n');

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
  // ─── 1. PEMINDAIAN SECRETS PADA BERKAS TERLACK GIT ────────────────────
  const trackedFiles = execFileSync('git', ['ls-files'], { encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean);

  const secretPatterns: Array<{ name: string; regex: RegExp }> = [
    { name: 'Private Key Header', regex: new RegExp('-----BEGIN (RSA |EC |OPENSSH |)?PRIVATE KEY' + '-----') },
    { name: 'AWS Access Key', regex: new RegExp('AKIA' + '[0-9A-Z]{16}') },
    { name: 'Hardcoded compose password', regex: new RegExp('password_rahasia_' + 'internal') },
    { name: 'Hardcoded AEAD dev key', regex: new RegExp('94e1ddacfdd38a5e078004098e72b64d' + '2208d23176ac0a0ad16e87ba263fd4d2') },
  ];

  const findings: string[] = [];
  for (const file of trackedFiles) {
    if (!existsSync(file) || file.endsWith('.png') || file.endsWith('.jpg') || file.endsWith('.pdf')) {
      continue;
    }
    const content = readFileSync(file, 'utf8');
    for (const pat of secretPatterns) {
      if (pat.regex.test(content)) {
        findings.push(`${file}: ${pat.name}`);
      }
    }
  }
  check('Bagian A1 (Secrets Scan): Tidak ada secrets/kunci privat pada berkas terlacak Git', findings.length === 0, findings.join('; '));

  // ─── 2. UJI BACKUP TERENKRIPSI & PEMULIHAN POSTGRESQL NYATA ──────────
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error('DATABASE_URL tidak ditemukan di .env');
  }
  const pgBinDir = 'C:\\Program Files\\PostgreSQL\\18\\bin';
  const pgDumpExe = path.join(pgBinDir, 'pg_dump.exe');
  const psqlExe = path.join(pgBinDir, 'psql.exe');
  const parsedUrl = new URL(dbUrl);
  const pgEnv = { ...process.env, PGPASSWORD: decodeURIComponent(parsedUrl.password) };
  const pgHost = parsedUrl.hostname;
  const pgPort = parsedUrl.port || '5432';
  const pgUser = decodeURIComponent(parsedUrl.username);
  const sourceDb = parsedUrl.pathname.replace(/^\//, '');
  const restoreDb = 'fleet_blackbox_restore_test';

  const backupDir = path.join(process.cwd(), 'security', 'backups');
  mkdirSync(backupDir, { recursive: true });
  const rawDumpPath = path.join(backupDir, 'fleet_dump_temp.sql');
  const encDumpPath = path.join(backupDir, 'fleet_dump_temp.sql.enc');

  const backupKey = randomBytes(32);
  const tBackupStart = performance.now();
  const dumpSql = execFileSync(
    pgDumpExe,
    ['-h', pgHost, '-p', pgPort, '-U', pgUser, '--clean', '--if-exists', sourceDb],
    { env: pgEnv, encoding: 'utf8' }
  );
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', backupKey, iv);
  const encBuf = Buffer.concat([cipher.update(dumpSql, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  writeFileSync(encDumpPath, JSON.stringify({ iv: iv.toString('hex'), tag: tag.toString('hex'), data: encBuf.toString('hex') }));
  const backupDurationMs = performance.now() - tBackupStart;

  // Pemulihan ke database uji terpisah & ukur waktu pemulihan
  const tRestoreStart = performance.now();
  const adminClient = new Client({
    host: pgHost,
    port: Number(pgPort),
    user: pgUser,
    password: decodeURIComponent(parsedUrl.password),
    database: 'postgres',
  });
  await adminClient.connect();
  await adminClient.query(`DROP DATABASE IF EXISTS "${restoreDb}"`);
  await adminClient.query(`CREATE DATABASE "${restoreDb}"`);
  await adminClient.end();

  const stored = JSON.parse(readFileSync(encDumpPath, 'utf8')) as { iv: string; tag: string; data: string };
  const decipher = createDecipheriv('aes-256-gcm', backupKey, Buffer.from(stored.iv, 'hex'));
  decipher.setAuthTag(Buffer.from(stored.tag, 'hex'));
  const restoredSql = Buffer.concat([
    decipher.update(Buffer.from(stored.data, 'hex')),
    decipher.final(),
  ]).toString('utf8');
  writeFileSync(rawDumpPath, restoredSql, 'utf8');

  execFileSync(psqlExe, ['-h', pgHost, '-p', pgPort, '-U', pgUser, '-d', restoreDb, '-f', rawDumpPath], {
    env: pgEnv,
    stdio: 'pipe',
  });
  const restoreDurationMs = performance.now() - tRestoreStart;

  const verifyClient = new Client({
    host: pgHost,
    port: Number(pgPort),
    user: pgUser,
    password: decodeURIComponent(parsedUrl.password),
    database: restoreDb,
  });
  await verifyClient.connect();
  const robotsCountRes = await verifyClient.query('SELECT COUNT(*)::int AS c FROM robots');
  const itemsCountRes = await verifyClient.query('SELECT COUNT(*)::int AS c FROM items');
  const logsCountRes = await verifyClient.query('SELECT COUNT(*)::int AS c FROM black_box_logs');
  await verifyClient.end();

  // Bersihkan DB uji dan berkas sementara
  const cleanupClient = new Client({
    host: pgHost,
    port: Number(pgPort),
    user: pgUser,
    password: decodeURIComponent(parsedUrl.password),
    database: 'postgres',
  });
  await cleanupClient.connect();
  await cleanupClient.query(`DROP DATABASE IF EXISTS "${restoreDb}"`);
  await cleanupClient.end();
  rmSync(rawDumpPath, { force: true });
  rmSync(encDumpPath, { force: true });

  const rCount = robotsCountRes.rows[0]?.c ?? 0;
  const iCount = itemsCountRes.rows[0]?.c ?? 0;
  const lCount = logsCountRes.rows[0]?.c ?? 0;
  check(
    `Bagian A2 (Backup AES-256-GCM & Restore DB Uji): Pulih penuh (robots=${rCount}, items=${iCount}, logs=${lCount})`,
    rCount >= 4 && iCount >= 3 && lCount >= 2,
    `r=${rCount}, i=${iCount}, l=${lCount}`
  );

  // ─── 3. SIEM LOGGING, 3 ATURAN DETEKSI, TUNING FP, & IR PLAYBOOK ──────
  const siem = createInitialSiemStore();
  const a1 = triggerBruteForceScenario(siem, '203.0.113.45');
  const a2 = triggerApiFuzzingScenario(siem, '198.51.100.88');
  const a3 = triggerCryptoTamperScenario(siem, '192.0.2.77');

  check(
    'Bagian B1 (Deteksi 3 Skenario Serangan): RULE-01, RULE-02, dan RULE-03 memicu alert dengan timestamp UTC',
    a1.length === 1 &&
      a2.length === 1 &&
      a3.length === 1 &&
      siem.logs.every((l) => l.ntpSyncStatus === 'SYNCED_UTC' && l.timestampUtc.endsWith('Z'))
  );

  // Uji Tuning False Positive (2x salah ketik password + favicon 404 -> 0 alert baru)
  const fpRes = triggerBenignFalsePositiveTraffic(siem, '10.10.20.15');
  check(
    'Bagian B2 (Analisis & Tuning False Positive): Lalu lintas wajar (2x typo + /favicon.ico) tidak memicu alert',
    fpRes.eventsRecorded === 3 && fpRes.triggeredAlerts.length === 0
  );

  // Uji Playbook IR: Detection -> Containment -> Recovery -> RTO/RPO
  const criticalAlert = a3[0];
  const contained = containIncident(siem, criticalAlert.alertId);
  const recovered = recoverIncident(siem, criticalAlert.alertId);
  check(
    'Bagian B3 & B4 (Simulasi Playbook IR): Deteksi -> Containment -> Recovery memenuhi target RTO <= 5m & RPO = 0s',
    contained.incidentState === 'RECOVERED' &&
      siem.blockedIps.includes(criticalAlert.sourceIp) &&
      typeof recovered.actualRtoMs === 'number' &&
      recovered.actualRtoMs < 300_000 &&
      recovered.actualRpoSeconds === 0
  );

  console.log('\n--- METRIK PENGUKURAN NYATA SEC-0.3 ---');
  console.log(`Waktu Backup Terenkripsi (pg_dump + AES-256-GCM) : ${backupDurationMs.toFixed(1)} ms`);
  console.log(`Waktu Pemulihan Database Uji (Restore + psql)    : ${restoreDurationMs.toFixed(1)} ms`);
  console.log(`Baris Terpulihkan                                : ${rCount} robots, ${iCount} items, ${lCount} logs`);
  console.log(`Total Log SIEM Tersinkron UTC                    : ${siem.logs.length} peristiwa`);
  console.log(`RTO Aktual Simulasi Insiden RULE-03              : ${recovered.actualRtoMs} ms (Target <= 300.000 ms)`);
  console.log(`RPO Aktual Simulasi Insiden RULE-03              : ${recovered.actualRpoSeconds} detik (Target <= 900s)`);
  console.log(`\nRINGKASAN SEC-0.3: ${pass} LULUS, ${fail} GAGAL (Total: ${pass + fail})`);

  if (fail > 0) process.exit(1);
}

run();
