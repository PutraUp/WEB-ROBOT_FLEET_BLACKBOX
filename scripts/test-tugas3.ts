import { randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import {
  computePublicKeyFingerprint,
  createEmptyVaultStore,
  decryptPrivateKeyPem,
  generateAndStoreKeyPair,
  handleKeyCompromise,
  listPublicRegistry,
  PublicKeyVaultError,
  revokeSigningKey,
  rotateSigningKey,
  signForensicDispatch,
  verifyForensicDispatch,
} from '../src/lib/crypto/public-key.ts';

console.log('=== PENGUJIAN TUGAS 3 (v0.3): KUNCI PUBLIK Ed25519 & MANAJEMEN KUNCI ===\n');

const syntheticMasterKey = randomBytes(32).toString('hex');
const wrongMasterKey = randomBytes(32).toString('hex');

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

const store = createEmptyVaultStore();

// ─── BAGIAN A: ALUR UTAMA TANDA TANGAN DIGITAL Ed25519 ────────────────

// A1: Pembangkitan pasangan kunci & konsistensi sidik jari SHA-256
const forensicKey = generateAndStoreKeyPair(store, {
  ownerId: 'FORENSIC-HUB-01',
  role: 'FORENSIC',
  masterKeyHex: syntheticMasterKey,
});
const agvKey = generateAndStoreKeyPair(store, {
  ownerId: 'AGV-01',
  role: 'ROBOT_UNIT',
  masterKeyHex: syntheticMasterKey,
});
const recomputedFp = computePublicKeyFingerprint(forensicKey.publicKeyPem);
check(
  'Bagian A1 (Positif 1): Pembangkitan kunci Ed25519 & verifikasi sidik jari SHA-256 registri',
  forensicKey.algorithm === 'Ed25519' &&
    forensicKey.fingerprintSha256 === recomputedFp &&
    recomputedFp.length === 64
);

// A2: Sign & Verify laporan forensik robot (alur utama lengkap)
const tSignStart = performance.now();
const signedDoc = signForensicDispatch(store, {
  keyId: forensicKey.keyId,
  robotId: 'AGV-01',
  seq: 8,
  checkpointHead: 'a9f24c8710bde40108ecf93415e96a2001bbcf809428a2f9871374491b5c0fbc',
  reportSummary: 'Audit log forensik AGV-01 terverifikasi aman.',
  masterKeyHex: syntheticMasterKey,
});
const signMs = performance.now() - tSignStart;

const tVerifyStart = performance.now();
const resValid = verifyForensicDispatch(store, signedDoc);
const verifyMs = performance.now() - tVerifyStart;
check(
  'Bagian A2 (Positif 2): Sign & Verify laporan forensik AGV-01 via Ed25519 berhasil',
  resValid.valid === true && resValid.code === 'VERIFIED' && Buffer.from(signedDoc.signatureBase64, 'base64').length === 64,
  JSON.stringify(resValid)
);

// A3: Isolasi multi-entitas (unit AGV-01 menandatangani dengan kuncinya sendiri)
const signedByAgv = signForensicDispatch(store, {
  keyId: agvKey.keyId,
  robotId: 'AGV-01',
  seq: 9,
  checkpointHead: '5cb0a9dc76f988da983e5152a831c66db00327c8bf597fc7c6e00bf3d5a79147',
  reportSummary: 'Konfirmasi telemetri darurat dari unit AGV-01.',
  masterKeyHex: syntheticMasterKey,
});
const resAgv = verifyForensicDispatch(store, signedByAgv);
check(
  'Bagian A3 (Positif 3): Tanda tangan unit berbeda (AGV-01) terverifikasi terpisah',
  resAgv.valid === true && resAgv.code === 'VERIFIED'
);

// A4: Pemeriksaan ukuran & publik view bebas kunci privat
const publicViews = listPublicRegistry(store);
const hasNoPrivateLeak = publicViews.every((v) => !('encryptedPrivateKey' in v));
check(
  'Bagian A4 (Positif 4): Registri publik tidak membocorkan kunci privat / amplop enkripsi',
  hasNoPrivateLeak && publicViews.length === 2
);

// A5 (Negatif 1): Payload dimanipulasi 1 kata -> ditolak fail-closed
const tamperedPayloadDoc = {
  ...signedDoc,
  reportSummary: 'Audit log forensik AGV-01 dimanipulasi.',
};
const resTamperPayload = verifyForensicDispatch(store, tamperedPayloadDoc);
check(
  'Bagian A5 (Negatif 1): Manipulasi isi laporan ditolak fail-closed (INVALID_SIGNATURE)',
  resTamperPayload.valid === false && resTamperPayload.code === 'INVALID_SIGNATURE',
  JSON.stringify(resTamperPayload)
);

// A6 (Negatif 2): Pemalsuan klaim identitas menggunakan kunci publik / keyId milik entitas lain
const wrongKeyDoc = {
  ...signedDoc,
  keyId: agvKey.keyId,
  fingerprintSha256: agvKey.fingerprintSha256,
};
const resWrongKey = verifyForensicDispatch(store, wrongKeyDoc);
check(
  'Bagian A6 (Negatif 2): Verifikasi memakai keyId/kunci publik lain ditolak fail-closed',
  resWrongKey.valid === false && resWrongKey.code === 'INVALID_SIGNATURE',
  JSON.stringify(resWrongKey)
);

// A7 (Negatif 3): Signature rusak / sidik jari palsu ditolak fail-closed
const corruptSigDoc = {
  ...signedDoc,
  signatureBase64: Buffer.from(randomBytes(64)).toString('base64'),
};
const fakeFpDoc = {
  ...signedDoc,
  fingerprintSha256: 'f'.repeat(64),
};
const resCorruptSig = verifyForensicDispatch(store, corruptSigDoc);
const resFakeFp = verifyForensicDispatch(store, fakeFpDoc);
check(
  'Bagian A7 (Negatif 3): Signature acak & sidik jari tidak cocok ditolak fail-closed',
  resCorruptSig.valid === false &&
    resCorruptSig.code === 'INVALID_SIGNATURE' &&
    resFakeFp.valid === false &&
    resFakeFp.code === 'FINGERPRINT_MISMATCH'
);

// ─── BAGIAN B: MANAJEMEN KUNCI & PENANGANAN KOMPROMI ──────────────────

// B1: Penyimpanan at-rest terenkripsi AES-256-GCM (tidak plaintext, gagal dengan master key salah)
const rawEntry = store.keys.find((k) => k.keyId === forensicKey.keyId)!;
const cipherHex = rawEntry.encryptedPrivateKey.ciphertextHex;
let wrongMasterRejected = false;
try {
  decryptPrivateKeyPem(
    rawEntry.encryptedPrivateKey,
    `${rawEntry.keyId}|${rawEntry.ownerId}|v${rawEntry.version}`,
    wrongMasterKey
  );
} catch (e) {
  if (e instanceof PublicKeyVaultError && e.code === 'PRIVATE_KEY_DECRYPT_FAILED') {
    wrongMasterRejected = true;
  }
}
check(
  'Bagian B1 (Penyimpanan At-Rest): Private key terenkripsi AES-256-GCM & menolak master key salah',
  !cipherHex.includes('PRIVATE KEY') && wrongMasterRejected
);

// B2: Rotasi Kunci (Kunci lama -> ROTATED tidak boleh sign baru; kunci baru v2 -> ACTIVE siap sign)
const { oldKey, newKey } = rotateSigningKey(
  store,
  forensicKey.keyId,
  'Rotasi rutin kuartalan',
  syntheticMasterKey
);
let oldSignBlocked = false;
try {
  signForensicDispatch(store, {
    keyId: oldKey.keyId,
    robotId: 'AGV-01',
    seq: 10,
    checkpointHead: 'a'.repeat(64),
    reportSummary: 'Mencoba tanda tangan dengan kunci yang sudah dirotasi.',
    masterKeyHex: syntheticMasterKey,
  });
} catch (e) {
  if (e instanceof PublicKeyVaultError && e.code === 'KEY_NOT_ACTIVE') {
    oldSignBlocked = true;
  }
}
const signedByNewKey = signForensicDispatch(store, {
  keyId: newKey.keyId,
  robotId: 'AGV-01',
  seq: 10,
  checkpointHead: 'a'.repeat(64),
  reportSummary: 'Laporan disegel memakai kunci aktif v2 pasca rotasi.',
  masterKeyHex: syntheticMasterKey,
});
const resNewKey = verifyForensicDispatch(store, signedByNewKey);
check(
  'Bagian B2 (Rotasi Kunci): Kunci lama ROTATED ditolak untuk sign, kunci baru v2 ACTIVE valid',
  oldKey.status === 'ROTATED' && newKey.version === 2 && oldSignBlocked && resNewKey.valid === true
);

// B3 (Uji Negatif): Pencabutan Kunci (REVOKED menolak sign maupun verifikasi)
const revoked = revokeSigningKey(store, agvKey.keyId, 'Unit AGV-01 masuk masa pemeliharaan');
const resAfterRevoke = verifyForensicDispatch(store, signedByAgv);
check(
  'Bagian B3 (Pencabutan Kunci - Negatif): Dokumen dari kunci REVOKED ditolak (REVOKED_KEY_REJECTED)',
  revoked.status === 'REVOKED' &&
    resAfterRevoke.valid === false &&
    resAfterRevoke.code === 'REVOKED_KEY_REJECTED'
);

// B4 (Penanganan Kompromi — Bukti Sebelum & Sesudah Fitur):
// Sebelum penanganan kompromi: dokumen yang dibuat dari kunci v2 yang bocor dianggap valid.
const leakedVerifyBefore = verifyForensicDispatch(store, signedByNewKey);
// Penanganan kompromi dijalankan: kunci v2 ditandai COMPROMISED & kunci v3 ACTIVE otomatis terbit.
const { compromisedKey, replacementKey } = handleKeyCompromise(
  store,
  newKey.keyId,
  'Indikasi kebocoran kunci privat pada workstation operator',
  syntheticMasterKey
);
const leakedVerifyAfter = verifyForensicDispatch(store, signedByNewKey);
const signedByReplacement = signForensicDispatch(store, {
  keyId: replacementKey.keyId,
  robotId: 'AGV-01',
  seq: 11,
  checkpointHead: 'b'.repeat(64),
  reportSummary: 'Operasi dilanjutkan aman menggunakan kunci pengganti v3.',
  masterKeyHex: syntheticMasterKey,
});
const resReplacement = verifyForensicDispatch(store, signedByReplacement);
check(
  'Bagian B4 (Penanganan Kompromi Sebelum vs Sesudah): Sebelumnya lolos, sesudah ditolak COMPROMISED_KEY_REJECTED & kunci v3 terbit',
  leakedVerifyBefore.valid === true &&
    compromisedKey.status === 'COMPROMISED' &&
    leakedVerifyAfter.valid === false &&
    leakedVerifyAfter.code === 'COMPROMISED_KEY_REJECTED' &&
    replacementKey.version === 3 &&
    resReplacement.valid === true
);

// Cetak metrik ukuran & waktu nyata untuk bukti KEPUTUSAN.md
const pubKeyBytes = Buffer.from(
  rawEntry.publicKeyPem
    .replace(/-----(BEGIN|END) PUBLIC KEY-----|\s+/g, ''),
  'base64'
).length;
const sigBytes = Buffer.from(signedDoc.signatureBase64, 'base64').length;
console.log('\n--- METRIK PENGUKURAN NYATA (UNTUK KEPUTUSAN.md) ---');
console.log(`Ukuran Kunci Publik SPKI (Ed25519) : ${pubKeyBytes} bytes (raw key 32 bytes)`);
console.log(`Ukuran Tanda Tangan Ed25519        : ${sigBytes} bytes (88 char Base64)`);
console.log(`Waktu Penandatanganan + Dekripsi   : ${signMs.toFixed(3)} ms`);
console.log(`Waktu Verifikasi + Cek Registri    : ${verifyMs.toFixed(3)} ms`);
console.log(`Total Event Audit Tercatat         : ${store.auditEvents.length} peristiwa`);
console.log(`\nRINGKASAN TUGAS 3: ${pass} LULUS, ${fail} GAGAL (Total: ${pass + fail})`);

if (fail > 0) process.exit(1);
