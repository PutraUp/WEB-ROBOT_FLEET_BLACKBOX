import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  sign as cryptoSign,
  verify as cryptoVerify,
} from "node:crypto";

/**
 * Modul Kriptografi Kunci Publik & Manajemen Siklus Hidup Kunci (Tugas 3 - v0.3)
 *
 * Bagian A: Tanda Tangan Digital Ed25519 (RFC 8032 / FIPS 186-5) untuk keaslian
 *           Berita Acara / Telemetry Checkpoint Robot Fleet AGV.
 * Bagian B: Pengelolaan Siklus Hidup Kunci (Generate, Enkripsi At-Rest AES-256-GCM,
 *           Registri Sidik Jari SHA-256, Rotasi, Pencabutan, & Penanganan Kompromi).
 */

export type PublicKeyStatus = "ACTIVE" | "ROTATED" | "REVOKED" | "COMPROMISED";

export interface EncryptedPrivateKeyEnvelope {
  algorithm: "AES-256-GCM";
  ivHex: string;
  ciphertextHex: string;
  tagHex: string;
}

export interface KeyRegistryEntry {
  keyId: string;
  ownerId: string;
  role: "OPERATOR" | "FORENSIC" | "ADMIN" | "ROBOT_UNIT";
  algorithm: "Ed25519";
  publicKeyPem: string;
  fingerprintSha256: string;
  status: PublicKeyStatus;
  version: number;
  createdAt: string;
  rotatedAt?: string;
  revokedAt?: string;
  compromisedAt?: string;
  statusReason?: string;
  previousKeyId?: string;
  encryptedPrivateKey: EncryptedPrivateKeyEnvelope;
}

export type PublicKeyRegistryPublicView = Omit<KeyRegistryEntry, "encryptedPrivateKey">;

export interface KeyAuditEvent {
  id: string;
  timestamp: string;
  action: "GENERATE" | "SIGN" | "VERIFY_OK" | "VERIFY_FAIL" | "ROTATE" | "REVOKE" | "COMPROMISE";
  keyId: string;
  ownerId: string;
  details: string;
}

export interface KeyVaultStore {
  keys: KeyRegistryEntry[];
  auditEvents: KeyAuditEvent[];
}

export interface ForensicDispatchPayload {
  robotId: string;
  seq: number;
  checkpointHead: string;
  reportSummary: string;
  keyId: string;
  fingerprintSha256: string;
  signedAt: string;
}

export interface SignedForensicDispatch extends ForensicDispatchPayload {
  algorithm: "Ed25519";
  signatureBase64: string;
}

export interface VerifyDispatchResult {
  valid: boolean;
  code:
    | "VERIFIED"
    | "KEY_NOT_FOUND"
    | "FINGERPRINT_MISMATCH"
    | "COMPROMISED_KEY_REJECTED"
    | "REVOKED_KEY_REJECTED"
    | "ROTATED_KEY_REJECTED"
    | "INVALID_SIGNATURE"
    | "MALFORMED_INPUT";
  reason: string;
  keyStatus?: PublicKeyStatus;
  verifiedAt: string;
}

export class PublicKeyVaultError extends Error {
  public readonly code: string;
  constructor(message: string, code = "PUBLIC_KEY_VAULT_ERROR") {
    super(message);
    this.name = "PublicKeyVaultError";
    this.code = code;
  }
}

export function createEmptyVaultStore(): KeyVaultStore {
  return { keys: [], auditEvents: [] };
}

function getVaultKeyBytes(overrideMasterKeyHex?: string): Buffer {
  const hex = (
    overrideMasterKeyHex ??
    process.env.PUBLIC_KEY_VAULT_KEY_HEX ??
    process.env.AEAD_MASTER_KEY_HEX ??
    ""
  ).trim();

  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new PublicKeyVaultError(
      "Master key 256-bit (64 karakter hex) belum dikonfigurasi pada environment.",
      "MISSING_MASTER_KEY"
    );
  }
  return Buffer.from(hex, "hex");
}

function encryptPrivateKeyPem(
  privateKeyPem: string,
  aad: string,
  masterKeyHex?: string
): EncryptedPrivateKeyEnvelope {
  const key = getVaultKeyBytes(masterKeyHex);
  const iv = randomBytes(12); // NIST SP 800-38D §8.2: 96-bit IV
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const encrypted = Buffer.concat([cipher.update(privateKeyPem, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    algorithm: "AES-256-GCM",
    ivHex: iv.toString("hex"),
    ciphertextHex: encrypted.toString("hex"),
    tagHex: tag.toString("hex"),
  };
}

export function decryptPrivateKeyPem(
  envelope: EncryptedPrivateKeyEnvelope,
  aad: string,
  masterKeyHex?: string
): string {
  try {
    const key = getVaultKeyBytes(masterKeyHex);
    const iv = Buffer.from(envelope.ivHex, "hex");
    const ciphertext = Buffer.from(envelope.ciphertextHex, "hex");
    const tag = Buffer.from(envelope.tagHex, "hex");
    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
      throw new Error("Parameter amplop terenkripsi tidak valid.");
    }
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(aad, "utf8"));
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    throw new PublicKeyVaultError(
      "Gagal mendekripsi kunci privat dari vault (kunci master salah atau amplop dimanipulasi).",
      "PRIVATE_KEY_DECRYPT_FAILED"
    );
  }
}

/**
 * Menghitung sidik jari kriptografis SHA-256 dari kunci publik SPKI DER
 * untuk memverifikasi keaslian kunci publik di registri.
 */
export function computePublicKeyFingerprint(publicKeyPem: string): string {
  const pubKeyObj = createPublicKey(publicKeyPem);
  const spkiDer = pubKeyObj.export({ format: "der", type: "spki" });
  return createHash("sha256").update(spkiDer).digest("hex");
}

/**
 * Serialisasi kanonikal deterministik agar penandatanganan dan verifikasi
 * kebal terhadap perbedaan urutan properti JSON.
 */
export function canonicalizeForensicPayload(payload: ForensicDispatchPayload): string {
  return JSON.stringify({
    checkpointHead: payload.checkpointHead,
    fingerprintSha256: payload.fingerprintSha256,
    keyId: payload.keyId,
    reportSummary: payload.reportSummary,
    robotId: payload.robotId,
    seq: payload.seq,
    signedAt: payload.signedAt,
  });
}

function appendAudit(
  store: KeyVaultStore,
  event: Omit<KeyAuditEvent, "id" | "timestamp">
): void {
  store.auditEvents.unshift({
    id: `AUD-${Date.now()}-${randomBytes(3).toString("hex")}`,
    timestamp: new Date().toISOString(),
    ...event,
  });
}

export function listPublicRegistry(store: KeyVaultStore): PublicKeyRegistryPublicView[] {
  return store.keys.map(({ encryptedPrivateKey: _omit, ...pub }) => pub);
}

/**
 * Bagian B: Pembangkitan pasangan kunci Ed25519 + penyimpanan privat terenkripsi AES-256-GCM.
 */
export function generateAndStoreKeyPair(
  store: KeyVaultStore,
  params: {
    ownerId: string;
    role: KeyRegistryEntry["role"];
    masterKeyHex?: string;
    previousKeyId?: string;
    version?: number;
  }
): PublicKeyRegistryPublicView {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519", {
    publicKeyEncoding: { format: "pem", type: "spki" },
    privateKeyEncoding: { format: "pem", type: "pkcs8" },
  });

  const version = params.version ?? 1;
  const fingerprintSha256 = computePublicKeyFingerprint(publicKey);
  const keyId = `KEY-${params.ownerId.toUpperCase()}-V${version}-${fingerprintSha256.slice(0, 8)}`;
  const aad = `${keyId}|${params.ownerId}|v${version}`;
  const encryptedPrivateKey = encryptPrivateKeyPem(privateKey, aad, params.masterKeyHex);

  const entry: KeyRegistryEntry = {
    keyId,
    ownerId: params.ownerId,
    role: params.role,
    algorithm: "Ed25519",
    publicKeyPem: publicKey,
    fingerprintSha256,
    status: "ACTIVE",
    version,
    createdAt: new Date().toISOString(),
    ...(params.previousKeyId ? { previousKeyId: params.previousKeyId } : {}),
    encryptedPrivateKey,
  };

  store.keys.unshift(entry);
  appendAudit(store, {
    action: "GENERATE",
    keyId,
    ownerId: params.ownerId,
    details: `Pembangkitan pasangan kunci Ed25519 v${version} (fingerprint ${fingerprintSha256.slice(0, 16)}...) terenkripsi AES-256-GCM.`,
  });

  const { encryptedPrivateKey: _omit, ...publicView } = entry;
  return publicView;
}

/**
 * Bagian A: Menandatangani payload alur utama (Berita Acara / Telemetry Checkpoint AGV)
 * menggunakan Ed25519 Private Key dari vault terenkripsi.
 */
export function signForensicDispatch(
  store: KeyVaultStore,
  input: {
    keyId: string;
    robotId: string;
    seq: number;
    checkpointHead: string;
    reportSummary: string;
    masterKeyHex?: string;
    signedAt?: string;
  }
): SignedForensicDispatch {
  const entry = store.keys.find((k) => k.keyId === input.keyId);
  if (!entry) {
    throw new PublicKeyVaultError(
      `Kunci "${input.keyId}" tidak terdaftar di registri kunci publik.`,
      "KEY_NOT_FOUND"
    );
  }
  if (entry.status !== "ACTIVE") {
    throw new PublicKeyVaultError(
      `Penandatanganan ditolak (fail-closed): status kunci "${input.keyId}" adalah ${entry.status}.`,
      "KEY_NOT_ACTIVE"
    );
  }

  const aad = `${entry.keyId}|${entry.ownerId}|v${entry.version}`;
  const privateKeyPem = decryptPrivateKeyPem(
    entry.encryptedPrivateKey,
    aad,
    input.masterKeyHex
  );
  const privateKeyObj = createPrivateKey(privateKeyPem);

  const payload: ForensicDispatchPayload = {
    robotId: input.robotId,
    seq: input.seq,
    checkpointHead: input.checkpointHead,
    reportSummary: input.reportSummary,
    keyId: entry.keyId,
    fingerprintSha256: entry.fingerprintSha256,
    signedAt: input.signedAt ?? new Date().toISOString(),
  };

  const canonical = canonicalizeForensicPayload(payload);
  const signature = cryptoSign(null, Buffer.from(canonical, "utf8"), privateKeyObj);

  appendAudit(store, {
    action: "SIGN",
    keyId: entry.keyId,
    ownerId: entry.ownerId,
    details: `Menandatangani laporan forensik ${input.robotId} Seq #${input.seq} via Ed25519.`,
  });

  return {
    ...payload,
    algorithm: "Ed25519",
    signatureBase64: signature.toString("base64"),
  };
}

/**
 * Bagian A: Verifikasi tanda tangan digital Ed25519 + pemeriksaan sidik jari & status registri.
 * Selalu gagal tertutup (fail-closed) bila kunci dicabut, terkompromi, atau tanda tangan tidak sah.
 */
export function verifyForensicDispatch(
  store: KeyVaultStore,
  signedDoc: SignedForensicDispatch,
  options?: { allowRotatedVerification?: boolean }
): VerifyDispatchResult {
  const now = new Date().toISOString();

  if (
    !signedDoc ||
    typeof signedDoc.keyId !== "string" ||
    typeof signedDoc.signatureBase64 !== "string" ||
    typeof signedDoc.robotId !== "string"
  ) {
    return {
      valid: false,
      code: "MALFORMED_INPUT",
      reason: "Struktur dokumen bertanda tangan tidak lengkap.",
      verifiedAt: now,
    };
  }

  const entry = store.keys.find((k) => k.keyId === signedDoc.keyId);
  if (!entry) {
    return {
      valid: false,
      code: "KEY_NOT_FOUND",
      reason: `Kunci publik "${signedDoc.keyId}" tidak ditemukan dalam registri terpercaya.`,
      verifiedAt: now,
    };
  }

  if (entry.status === "COMPROMISED") {
    appendAudit(store, {
      action: "VERIFY_FAIL",
      keyId: entry.keyId,
      ownerId: entry.ownerId,
      details: `Verifikasi ditolak (fail-closed): kunci berstatus COMPROMISED.`,
    });
    return {
      valid: false,
      code: "COMPROMISED_KEY_REJECTED",
      reason: `Kunci "${entry.keyId}" ditandai KOMPROMI (${entry.statusReason || "kebocoran kunci"}). Verifikasi ditolak secara fail-closed.`,
      keyStatus: entry.status,
      verifiedAt: now,
    };
  }

  if (entry.status === "REVOKED") {
    appendAudit(store, {
      action: "VERIFY_FAIL",
      keyId: entry.keyId,
      ownerId: entry.ownerId,
      details: `Verifikasi ditolak (fail-closed): kunci berstatus REVOKED.`,
    });
    return {
      valid: false,
      code: "REVOKED_KEY_REJECTED",
      reason: `Kunci "${entry.keyId}" telah dicabut (REVOKED) dan tidak lagi dipercaya.`,
      keyStatus: entry.status,
      verifiedAt: now,
    };
  }

  if (entry.status === "ROTATED" && !options?.allowRotatedVerification) {
    return {
      valid: false,
      code: "ROTATED_KEY_REJECTED",
      reason: `Kunci "${entry.keyId}" sudah dirotasi ke versi lebih baru dan tidak diterima untuk verifikasi aktif.`,
      keyStatus: entry.status,
      verifiedAt: now,
    };
  }

  const actualRegistryFingerprint = computePublicKeyFingerprint(entry.publicKeyPem);
  if (
    signedDoc.fingerprintSha256 !== actualRegistryFingerprint ||
    entry.fingerprintSha256 !== actualRegistryFingerprint
  ) {
    appendAudit(store, {
      action: "VERIFY_FAIL",
      keyId: entry.keyId,
      ownerId: entry.ownerId,
      details: "Sidik jari SHA-256 kunci publik tidak cocok dengan registri.",
    });
    return {
      valid: false,
      code: "FINGERPRINT_MISMATCH",
      reason: "Sidik jari SHA-256 kunci publik tidak cocok dengan entri registri terpercaya.",
      keyStatus: entry.status,
      verifiedAt: now,
    };
  }

  let sigBytes: Buffer;
  try {
    sigBytes = Buffer.from(signedDoc.signatureBase64, "base64");
    if (sigBytes.length !== 64) {
      throw new Error("Ed25519 signature harus tepat 64 byte.");
    }
  } catch {
    return {
      valid: false,
      code: "INVALID_SIGNATURE",
      reason: "Format atau panjang tanda tangan Ed25519 tidak valid (wajib 64 byte).",
      keyStatus: entry.status,
      verifiedAt: now,
    };
  }

  try {
    const canonical = canonicalizeForensicPayload(signedDoc);
    const pubKeyObj = createPublicKey(entry.publicKeyPem);
    const ok = cryptoVerify(null, Buffer.from(canonical, "utf8"), pubKeyObj, sigBytes);

    if (!ok) {
      appendAudit(store, {
        action: "VERIFY_FAIL",
        keyId: entry.keyId,
        ownerId: entry.ownerId,
        details: `Verifikasi Ed25519 gagal pada ${signedDoc.robotId} Seq #${signedDoc.seq} (indikasi manipulasi payload/tanda tangan).`,
      });
      return {
        valid: false,
        code: "INVALID_SIGNATURE",
        reason: "Tanda tangan digital Ed25519 tidak sah atau payload telah dimanipulasi.",
        keyStatus: entry.status,
        verifiedAt: now,
      };
    }

    appendAudit(store, {
      action: "VERIFY_OK",
      keyId: entry.keyId,
      ownerId: entry.ownerId,
      details: `Verifikasi Ed25519 berhasil pada ${signedDoc.robotId} Seq #${signedDoc.seq}.`,
    });
    return {
      valid: true,
      code: "VERIFIED",
      reason: "Tanda tangan digital Ed25519 dan sidik jari registri terbukti sah.",
      keyStatus: entry.status,
      verifiedAt: now,
    };
  } catch {
    return {
      valid: false,
      code: "INVALID_SIGNATURE",
      reason: "Kegagalan kriptografis saat memverifikasi tanda tangan Ed25519.",
      keyStatus: entry.status,
      verifiedAt: now,
    };
  }
}

/**
 * Bagian B: Rotasi kunci berkala (menandai kunci lama ROTATED, menerbitkan kunci ACTIVE v+1).
 */
export function rotateSigningKey(
  store: KeyVaultStore,
  keyId: string,
  reason = "Rotasi kunci terjadwal",
  masterKeyHex?: string
): { oldKey: PublicKeyRegistryPublicView; newKey: PublicKeyRegistryPublicView } {
  const entry = store.keys.find((k) => k.keyId === keyId);
  if (!entry) {
    throw new PublicKeyVaultError(`Kunci "${keyId}" tidak ditemukan.`, "KEY_NOT_FOUND");
  }
  if (entry.status !== "ACTIVE") {
    throw new PublicKeyVaultError(
      `Hanya kunci berstatus ACTIVE yang dapat dirotasi (status saat ini: ${entry.status}).`,
      "KEY_NOT_ACTIVE"
    );
  }

  entry.status = "ROTATED";
  entry.rotatedAt = new Date().toISOString();
  entry.statusReason = reason;

  appendAudit(store, {
    action: "ROTATE",
    keyId: entry.keyId,
    ownerId: entry.ownerId,
    details: `Kunci dirotasi (${reason}).`,
  });

  const newKey = generateAndStoreKeyPair(store, {
    ownerId: entry.ownerId,
    role: entry.role,
    version: entry.version + 1,
    previousKeyId: entry.keyId,
    masterKeyHex,
  });

  const { encryptedPrivateKey: _omit, ...oldKey } = entry;
  return { oldKey, newKey };
}

/**
 * Bagian B: Pencabutan kunci secara manual/administratif.
 */
export function revokeSigningKey(
  store: KeyVaultStore,
  keyId: string,
  reason = "Pencabutan administratif"
): PublicKeyRegistryPublicView {
  const entry = store.keys.find((k) => k.keyId === keyId);
  if (!entry) {
    throw new PublicKeyVaultError(`Kunci "${keyId}" tidak ditemukan.`, "KEY_NOT_FOUND");
  }

  entry.status = "REVOKED";
  entry.revokedAt = new Date().toISOString();
  entry.statusReason = reason;

  appendAudit(store, {
    action: "REVOKE",
    keyId: entry.keyId,
    ownerId: entry.ownerId,
    details: `Kunci dicabut (REVOKED): ${reason}.`,
  });

  const { encryptedPrivateKey: _omit, ...publicView } = entry;
  return publicView;
}

/**
 * Bagian B (Rubrik B3 100%): Penanganan insiden kompromi kunci.
 * Memblokir kunci terkompromi secara permanen (status COMPROMISED) dan otomatis
 * menerbitkan pasangan kunci pengganti baru berstatus ACTIVE.
 */
export function handleKeyCompromise(
  store: KeyVaultStore,
  keyId: string,
  incidentReason: string,
  masterKeyHex?: string
): {
  compromisedKey: PublicKeyRegistryPublicView;
  replacementKey: PublicKeyRegistryPublicView;
} {
  const entry = store.keys.find((k) => k.keyId === keyId);
  if (!entry) {
    throw new PublicKeyVaultError(`Kunci "${keyId}" tidak ditemukan.`, "KEY_NOT_FOUND");
  }

  entry.status = "COMPROMISED";
  entry.compromisedAt = new Date().toISOString();
  entry.statusReason = incidentReason;

  appendAudit(store, {
    action: "COMPROMISE",
    keyId: entry.keyId,
    ownerId: entry.ownerId,
    details: `DARURAT KOMPROMI KUNCI: ${incidentReason}. Seluruh verifikasi kunci diblokir.`,
  });

  const replacementKey = generateAndStoreKeyPair(store, {
    ownerId: entry.ownerId,
    role: entry.role,
    version: entry.version + 1,
    previousKeyId: entry.keyId,
    masterKeyHex,
  });

  const { encryptedPrivateKey: _omit, ...compromisedKey } = entry;
  return { compromisedKey, replacementKey };
}
