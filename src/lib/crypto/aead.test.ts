import { describe, expect, it } from "vitest";
import {
  AeadIntegrityError,
  bytesToHex,
  decryptAEAD,
  encryptAEAD,
  generateCSPRNGKeyHex,
  generateUniqueIV96,
  hexToBytes,
  runAeadTestSuite,
  validateKeyHex,
} from "./aead";

describe("Unit Test — AEAD AES-256-GCM (src/lib/crypto/aead.ts)", () => {
  it("runAeadTestSuite menjalankan seluruh 5 skenario AEAD dan semuanya lulus", async () => {
    const hasil = await runAeadTestSuite();
    expect(hasil.length).toBe(5);
    expect(hasil.every((h) => h.passed)).toBe(true);
  });

  it("enkripsi dan dekripsi berhasil dengan kunci CSPRNG dan IV 96-bit", async () => {
    const keyHex = generateCSPRNGKeyHex();
    const iv = generateUniqueIV96();
    expect(keyHex.length).toBe(64);
    expect(iv.length).toBe(12);

    const paket = await encryptAEAD("Data rahasia AGV-01", "AGV-01|seq:1", keyHex, iv);
    expect(paket.algorithm).toBe("AES-256-GCM");
    expect(paket.ivHex).toBe(bytesToHex(iv));

    const hasil = await decryptAEAD(paket, keyHex);
    expect(hasil).toBe("Data rahasia AGV-01");
  });

  it("menolak masukan tidak sah secara fail-closed", async () => {
    expect(() => validateKeyHex("")).toThrow(AeadIntegrityError);
    expect(() => validateKeyHex("abc")).toThrow(AeadIntegrityError);
    expect(() => validateKeyHex("z".repeat(64))).toThrow(AeadIntegrityError);
    expect(() => hexToBytes("abc")).toThrow(AeadIntegrityError);
    expect(() => hexToBytes("zz")).toThrow(AeadIntegrityError);

    const keyHex = generateCSPRNGKeyHex();
    await expect(encryptAEAD("", "aad", keyHex)).rejects.toThrow(AeadIntegrityError);
    await expect(
      encryptAEAD("teks", "aad", keyHex, new Uint8Array(8))
    ).rejects.toThrow(AeadIntegrityError);

    const paket = await encryptAEAD("teks rahasia", "aad-asli", keyHex);
    await expect(decryptAEAD(paket, keyHex, "aad-palsu")).rejects.toThrow(
      AeadIntegrityError
    );
    await expect(
      decryptAEAD({ ...paket, ivHex: "00".repeat(8) }, keyHex)
    ).rejects.toThrow(AeadIntegrityError);
    await expect(
      decryptAEAD({ ...paket, tagHex: "00".repeat(8) }, keyHex)
    ).rejects.toThrow(AeadIntegrityError);
    await expect(
      decryptAEAD({ ...paket, ciphertextHex: "" }, keyHex)
    ).rejects.toThrow(AeadIntegrityError);
  });
});
