import "server-only";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  createEmptyVaultStore,
  generateAndStoreKeyPair,
  type KeyVaultStore,
} from "./public-key";

const VAULT_FILE_PATH = path.join(process.cwd(), ".runtime-keystore.local.json");

function getServerMasterKeyHex(): string {
  const envKey = (
    process.env.PUBLIC_KEY_VAULT_KEY_HEX ??
    process.env.AEAD_MASTER_KEY_HEX ??
    ""
  ).trim();
  if (/^[0-9a-fA-F]{64}$/.test(envKey)) {
    return envKey;
  }
  throw new Error(
    "AEAD_MASTER_KEY_HEX (64 karakter hex) wajib dikonfigurasi pada .env.local untuk melindungi keystore."
  );
}

export function loadVaultStore(): { store: KeyVaultStore; masterKeyHex: string } {
  const masterKeyHex = getServerMasterKeyHex();

  if (existsSync(VAULT_FILE_PATH)) {
    try {
      const raw = readFileSync(VAULT_FILE_PATH, "utf8");
      const parsed = JSON.parse(raw) as KeyVaultStore;
      if (Array.isArray(parsed.keys) && Array.isArray(parsed.auditEvents)) {
        return { store: parsed, masterKeyHex };
      }
    } catch {
      // Inisialisasi ulang bila berkas lokal rusak
    }
  }

  const store = createEmptyVaultStore();
  generateAndStoreKeyPair(store, {
    ownerId: "FORENSIC-HUB-01",
    role: "FORENSIC",
    masterKeyHex,
  });
  generateAndStoreKeyPair(store, {
    ownerId: "AGV-01",
    role: "ROBOT_UNIT",
    masterKeyHex,
  });
  saveVaultStore(store);

  return { store, masterKeyHex };
}

export function saveVaultStore(store: KeyVaultStore): void {
  writeFileSync(VAULT_FILE_PATH, JSON.stringify(store, null, 2), "utf8");
}
