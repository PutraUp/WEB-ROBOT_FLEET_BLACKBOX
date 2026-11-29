import "server-only";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInitialSiemStore, type SiemStore } from "./siem-engine";

const SIEM_FILE_PATH = path.join(process.cwd(), ".runtime-siem-logs.local.json");

export function loadSiemStore(): SiemStore {
  if (existsSync(SIEM_FILE_PATH)) {
    try {
      const raw = readFileSync(SIEM_FILE_PATH, "utf8");
      const parsed = JSON.parse(raw) as SiemStore;
      if (Array.isArray(parsed.logs) && Array.isArray(parsed.alerts) && Array.isArray(parsed.rules)) {
        return parsed;
      }
    } catch {
      // fallback ke store baru jika rusak
    }
  }
  const initial = createInitialSiemStore();
  saveSiemStore(initial);
  return initial;
}

export function saveSiemStore(store: SiemStore): void {
  writeFileSync(SIEM_FILE_PATH, JSON.stringify(store, null, 2), "utf8");
}
