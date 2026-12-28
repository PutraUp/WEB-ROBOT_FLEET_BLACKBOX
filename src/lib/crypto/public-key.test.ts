import { describe, expect, it } from "vitest";
import {
  canonicalizeForensicPayload,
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
} from "./public-key";

const MASTER_HEX = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("Unit Test — Ed25519 Key Vault (src/lib/crypto/public-key.ts)", () => {
  it("generate, sign, verify, listPublicRegistry tanpa membocorkan kunci privat", () => {
    const store = createEmptyVaultStore();
    const pub = generateAndStoreKeyPair(store, {
      ownerId: "forensic-01",
      role: "FORENSIC",
      masterKeyHex: MASTER_HEX,
    });

    expect(pub.status).toBe("ACTIVE");
    expect(computePublicKeyFingerprint(pub.publicKeyPem)).toBe(pub.fingerprintSha256);

    const publik = listPublicRegistry(store);
    expect(publik.length).toBe(1);
    expect("encryptedPrivateKey" in publik[0]!).toBe(false);

    const doc = signForensicDispatch(store, {
      keyId: pub.keyId,
      robotId: "AGV-01",
      seq: 7,
      checkpointHead: "a".repeat(64),
      reportSummary: "Audit log rantai valid",
      masterKeyHex: MASTER_HEX,
    });
    expect(canonicalizeForensicPayload(doc)).toContain("AGV-01");

    const verifOk = verifyForensicDispatch(store, doc);
    expect(verifOk.valid).toBe(true);
    expect(verifOk.code).toBe("VERIFIED");

    const verifTamper = verifyForensicDispatch(store, {
      ...doc,
      reportSummary: "Laporan diubah penyerang",
    });
    expect(verifTamper.valid).toBe(false);
    expect(verifTamper.code).toBe("INVALID_SIGNATURE");
  });

  it("rotasi, pencabutan, dan kompromi kunci menegakkan fail-closed", () => {
    const store = createEmptyVaultStore();
    const k1 = generateAndStoreKeyPair(store, {
      ownerId: "op-01",
      role: "OPERATOR",
      masterKeyHex: MASTER_HEX,
    });
    const doc1 = signForensicDispatch(store, {
      keyId: k1.keyId,
      robotId: "AGV-02",
      seq: 1,
      checkpointHead: "b".repeat(64),
      reportSummary: "Laporan awal",
      masterKeyHex: MASTER_HEX,
    });

    const { oldKey, newKey } = rotateSigningKey(
      store,
      k1.keyId,
      "Rotasi rutin",
      MASTER_HEX
    );
    expect(oldKey.status).toBe("ROTATED");
    expect(newKey.status).toBe("ACTIVE");
    expect(verifyForensicDispatch(store, doc1).code).toBe("ROTATED_KEY_REJECTED");
    expect(
      verifyForensicDispatch(store, doc1, { allowRotatedVerification: true }).valid
    ).toBe(true);

    const { compromisedKey, replacementKey } = handleKeyCompromise(
      store,
      newKey.keyId,
      "Kebocoran simetris",
      MASTER_HEX
    );
    expect(compromisedKey.status).toBe("COMPROMISED");
    expect(replacementKey.status).toBe("ACTIVE");

    const docNew = signForensicDispatch(store, {
      keyId: replacementKey.keyId,
      robotId: "AGV-02",
      seq: 2,
      checkpointHead: "c".repeat(64),
      reportSummary: "Setelah rotasi darurat",
      masterKeyHex: MASTER_HEX,
    });
    revokeSigningKey(store, replacementKey.keyId, "Uji pencabutan");
    expect(verifyForensicDispatch(store, docNew).code).toBe("REVOKED_KEY_REJECTED");

    expect(() =>
      decryptPrivateKeyPem(
        store.keys[0]!.encryptedPrivateKey,
        "aad-salah",
        MASTER_HEX
      )
    ).toThrow(PublicKeyVaultError);
    expect(() =>
      signForensicDispatch(store, {
        keyId: "KEY-TIDAK-ADA",
        robotId: "AGV-01",
        seq: 1,
        checkpointHead: "0",
        reportSummary: "x",
        masterKeyHex: MASTER_HEX,
      })
    ).toThrow(PublicKeyVaultError);
  });
});
