import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(async () => ({
    id: "usr-admin-01",
    email: "admin@fleet.local",
    name: "Administrator Sistem",
    peran: "ADMIN" as const,
  })),
}));

import { prisma } from "@/lib/prisma";
import { createSignedSessionToken, verifySessionToken } from "@/lib/auth/session";
import { GET as getRobots, POST as postRobots } from "@/app/api/v1/robots/route";
import {
  DELETE as deleteRobot,
  GET as getRobotById,
  PATCH as patchRobot,
} from "@/app/api/v1/robots/[id]/route";
import { GET as getRobotLogs } from "@/app/api/v1/robots/[id]/logs/route";
import { GET as getItems, POST as postItems } from "@/app/api/v1/items/route";
import {
  DELETE as deleteItem,
  GET as getItemById,
  PATCH as patchItem,
} from "@/app/api/v1/items/[id]/route";
import { GET as getEnvironment } from "@/app/api/v1/environment/route";
import { GET as getIncidents, POST as postIncidents } from "@/app/api/v1/incidents/route";
import {
  DELETE as deleteIncident,
  GET as getIncidentById,
  PATCH as patchIncident,
} from "@/app/api/v1/incidents/[id]/route";
import { GET as getSiem } from "@/app/api/v1/security/siem/route";
import { POST as postPublicKey } from "@/app/api/v1/crypto/public-key/route";
import { POST as postLogin } from "@/app/api/v1/auth/login/route";

const TEST_ROBOT_ID = "AGV-99";
let createdItemId: number | null = null;
let createdIncidentId: string | null = null;

// Sesi token ditandatangani HMAC-SHA256 untuk tiap peran & pemilik
let tokenOperatorA = "";
let tokenOperatorB = "";
let tokenForensic = "";
let tokenAdmin = "";

function makeReq(
  url: string,
  options?: {
    method?: string;
    token?: string;
    body?: unknown;
  }
): Request {
  const headers = new Headers();
  if (options?.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }
  if (options?.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  return new Request(url, {
    method: options?.method ?? "GET",
    headers,
    ...(options?.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
}

describe("Milestone 3 (v0.3) — REST API, Integrasi Eksternal, Autentikasi, RBAC & Ownership", () => {
  beforeAll(async () => {
    process.env.SESSION_SECRET =
      process.env.SESSION_SECRET || "vitest-hmac-secret-key-min-32-chars-2026";
    process.env.SYNTHETIC_OPERATOR_PASSWORD =
      process.env.SYNTHETIC_OPERATOR_PASSWORD || "VitestOpPass!2026";
    process.env.SYNTHETIC_FORENSIC_PASSWORD =
      process.env.SYNTHETIC_FORENSIC_PASSWORD || "VitestForPass!2026";
    process.env.SYNTHETIC_ADMIN_PASSWORD =
      process.env.SYNTHETIC_ADMIN_PASSWORD || "VitestAdmPass!2026";

    tokenOperatorA = createSignedSessionToken({
      userId: "usr-operator-a",
      email: "operator-a@fleet.local",
      name: "Operator Gudang A",
      role: "OPERATOR",
    });
    tokenOperatorB = createSignedSessionToken({
      userId: "usr-operator-b",
      email: "operator-b@fleet.local",
      name: "Operator Gudang B",
      role: "OPERATOR",
    });
    tokenForensic = createSignedSessionToken({
      userId: "usr-forensic-01",
      email: "forensic@fleet.local",
      name: "Penyelidik Forensik",
      role: "FORENSIC",
    });
    tokenAdmin = createSignedSessionToken({
      userId: "usr-admin-01",
      email: "admin@fleet.local",
      name: "Administrator Sistem",
      role: "ADMIN",
    });

    // Pastikan robot AGV-01 dengan 1 BlackBoxLog tersedia pada DB uji produk_test (untuk uji 409 & logs)
    await prisma.robot.deleteMany({ where: { id: TEST_ROBOT_ID } });
    await prisma.blackBoxLog.deleteMany({ where: { robotId: "AGV-01" } });
    await prisma.robot.upsert({
      where: { id: "AGV-01" },
      update: { totalLogsCount: 1 },
      create: {
        id: "AGV-01",
        name: "Titan-Alpha",
        model: "Forklift AGV-500",
        status: "ACTIVE",
        battery: 88,
        zone: "Zone A - Storage Rack",
        speed: 1.4,
        hmacKey: "test-agv01-hmac-key-0001",
        currentTask: "Pallet Transfer",
        payloadWeight: 350,
        checkpointHead: "a".repeat(64),
        totalLogsCount: 1,
      },
    });
    await prisma.blackBoxLog.create({
      data: {
        robotId: "AGV-01",
        seq: 1,
        prevMac: "0".repeat(64),
        payload: { x: 10, y: 20, speed: 1.2, battery: 88, status: "ACTIVE", task: "Test Log" },
        mac: `mac-agv01-${Date.now()}`,
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  afterAll(async () => {
    if (createdIncidentId) {
      await prisma.incidentRecord.deleteMany({ where: { id: createdIncidentId } });
    }
    if (createdItemId !== null) {
      await prisma.item.deleteMany({ where: { id: createdItemId } });
    }
    await prisma.robot.deleteMany({ where: { id: TEST_ROBOT_ID } });
    await prisma.$disconnect();
  });

  // ─── 1. Endpoint Autentikasi (/api/v1/auth/login) ─────────────────
  describe("1. Autentikasi Sesi & Verifikasi Token", () => {
    it("POST /api/v1/auth/login berhasil (200) dengan kredensial sintetis valid", async () => {
      const res = await postLogin(
        makeReq("http://localhost:3000/api/v1/auth/login", {
          method: "POST",
          body: {
            email: "operator-a@fleet.local",
            kataSandi: process.env.SYNTHETIC_OPERATOR_PASSWORD,
          },
        })
      );
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        data: { user: { role: string }; token: string };
      };
      expect(json.data.user.role).toBe("OPERATOR");
      expect(verifySessionToken(json.data.token)?.email).toBe("operator-a@fleet.local");
    });

    it("POST /api/v1/auth/login gagal (401) saat kata sandi salah", async () => {
      const res = await postLogin(
        makeReq("http://localhost:3000/api/v1/auth/login", {
          method: "POST",
          body: {
            email: "operator-a@fleet.local",
            kataSandi: "SalahSandi123!",
          },
        })
      );
      expect(res.status).toBe(401);
      expect(res.headers.get("content-type")).toContain("application/problem+json");
    });

    it("Menolak token sesi yang dimodifikasi/tampered", () => {
      const tampered = `${tokenOperatorA.slice(0, -4)}XXXX`;
      expect(verifySessionToken(tampered)).toBeNull();
    });
  });

  // ─── 2. Integrasi Eksternal Open-Meteo (/api/v1/environment) ─────
  describe("2. Integrasi Layanan Eksternal Open-Meteo (vi.stubGlobal)", () => {
    it("GET /api/v1/environment berhasil (200) memetakan telemetri cuaca & PM2.5", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              latitude: -6.2,
              longitude: 106.8,
              current: {
                temperature_2m: 31.4,
                relative_humidity_2m: 72,
                weather_code: 2,
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              current: {
                pm2_5: 18.5,
                pm10: 29.0,
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        );
      vi.stubGlobal("fetch", fetchMock);

      const res = await getEnvironment(
        makeReq("http://localhost:3000/api/v1/environment")
      );
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        data: { temperatureC: number; pm25: number; safetyRecommendation: string };
      };
      expect(json.data.temperatureC).toBe(31.4);
      expect(json.data.pm25).toBe(18.5);
      expect(json.data.safetyRecommendation).toBe("OPERASIONAL_NORMAL");
    });

    it("GET /api/v1/environment mengembalikan 502 saat jaringan terputus (network error)", async () => {
      const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
      vi.stubGlobal("fetch", fetchMock);

      const res = await getEnvironment(
        makeReq("http://localhost:3000/api/v1/environment")
      );
      expect(res.status).toBe(502);
      expect(res.headers.get("content-type")).toContain("application/problem+json");
    });

    it("GET /api/v1/environment mengembalikan 502 Problem Details saat Open-Meteo 5xx", async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response("Upstream error", { status: 503 })
      );
      vi.stubGlobal("fetch", fetchMock);

      const res = await getEnvironment(
        makeReq("http://localhost:3000/api/v1/environment")
      );
      expect(res.status).toBe(502);
      expect(res.headers.get("content-type")).toContain("application/problem+json");
    });

    it("GET /api/v1/environment mengembalikan 504 Problem Details saat timeout", async () => {
      const timeoutErr = new DOMException("The operation timed out", "TimeoutError");
      const fetchMock = vi.fn().mockRejectedValue(timeoutErr);
      vi.stubGlobal("fetch", fetchMock);

      const res = await getEnvironment(
        makeReq("http://localhost:3000/api/v1/environment")
      );
      expect(res.status).toBe(504);
      expect(res.headers.get("content-type")).toContain("application/problem+json");
    });

    it("GET /api/v1/environment mengembalikan 502 saat format JSON eksternal berubah", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ unexpected: "shape" }), { status: 200 })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ current: { pm2_5: 10, pm10: 15 } }), {
            status: 200,
          })
        );
      vi.stubGlobal("fetch", fetchMock);

      const res = await getEnvironment(
        makeReq("http://localhost:3000/api/v1/environment")
      );
      expect(res.status).toBe(502);
    });
  });

  // ─── 3. Endpoint RESTful Armada & Katalog (>= 5 Endpoints) ───────
  describe("3. CRUD & Error Handling RESTful Endpoints (/api/v1/*)", () => {
    it("GET /api/v1/robots mengembalikan 200 & menolak query tidak valid (400)", async () => {
      const okRes = await getRobots(
        makeReq("http://localhost:3000/api/v1/robots?halaman=1&batas=5")
      );
      expect(okRes.status).toBe(200);

      const badRes = await getRobots(
        makeReq("http://localhost:3000/api/v1/robots?batas=999")
      );
      expect(badRes.status).toBe(400);
      expect(badRes.headers.get("content-type")).toContain("application/problem+json");
    });

    it("Siklus lengkap /api/v1/robots & /api/v1/robots/[id] (201, 422, 200, 404, 409, 204)", async () => {
      // Invalid payload -> 422
      const badCreate = await postRobots(
        makeReq("http://localhost:3000/api/v1/robots", {
          method: "POST",
          token: tokenOperatorA,
          body: { id: "INVALID", name: "X" },
        })
      );
      expect(badCreate.status).toBe(422);

      // Valid create -> 201
      const createRes = await postRobots(
        makeReq("http://localhost:3000/api/v1/robots", {
          method: "POST",
          token: tokenOperatorA,
          body: {
            id: TEST_ROBOT_ID,
            name: "Vitest Bot",
            model: "AGV-Test-X1",
            status: "IDLE",
            battery: 95,
            zone: "Zona Vitest",
            speed: 0.5,
            hmacKey: "vitest-hmac-key-999",
            currentTask: "Pengujian otomatis",
            payloadWeight: 12,
          },
        })
      );
      expect(createRes.status).toBe(201);

      // GET -> 200
      const getRes = await getRobotById(
        makeReq(`http://localhost:3000/api/v1/robots/${TEST_ROBOT_ID}`),
        { params: Promise.resolve({ id: TEST_ROBOT_ID }) }
      );
      expect(getRes.status).toBe(200);

      // PATCH -> 200
      const patchRes = await patchRobot(
        makeReq(`http://localhost:3000/api/v1/robots/${TEST_ROBOT_ID}`, {
          method: "PATCH",
          token: tokenOperatorA,
          body: { battery: 88, status: "ACTIVE" },
        }),
        { params: Promise.resolve({ id: TEST_ROBOT_ID }) }
      );
      expect(patchRes.status).toBe(200);

      // DELETE AGV-01 yang punya BlackBoxLog -> 409 Conflict
      const conflictRes = await deleteRobot(
        makeReq("http://localhost:3000/api/v1/robots/AGV-01", {
          method: "DELETE",
          token: tokenAdmin,
        }),
        { params: Promise.resolve({ id: "AGV-01" }) }
      );
      expect(conflictRes.status).toBe(409);

      // DELETE robot uji tanpa log -> 204
      const delRes = await deleteRobot(
        makeReq(`http://localhost:3000/api/v1/robots/${TEST_ROBOT_ID}`, {
          method: "DELETE",
          token: tokenAdmin,
        }),
        { params: Promise.resolve({ id: TEST_ROBOT_ID }) }
      );
      expect(delRes.status).toBe(204);

      // GET setelah hapus -> 404
      const missingRes = await getRobotById(
        makeReq(`http://localhost:3000/api/v1/robots/${TEST_ROBOT_ID}`),
        { params: Promise.resolve({ id: TEST_ROBOT_ID }) }
      );
      expect(missingRes.status).toBe(404);
    });

    it("GET /api/v1/robots/[id]/logs mengembalikan 200 saat terautentikasi & 400 format salah", async () => {
      const res = await getRobotLogs(
        makeReq("http://localhost:3000/api/v1/robots/AGV-01/logs", {
          token: tokenForensic,
        }),
        { params: Promise.resolve({ id: "AGV-01" }) }
      );
      expect(res.status).toBe(200);

      const badRes = await getRobotLogs(
        makeReq("http://localhost:3000/api/v1/robots/abc/logs", {
          token: tokenForensic,
        }),
        { params: Promise.resolve({ id: "abc" }) }
      );
      expect(badRes.status).toBe(400);
    });

    it("Siklus /api/v1/items & /api/v1/items/[id] (200, 201, 422, 404, 204)", async () => {
      const listRes = await getItems(
        makeReq("http://localhost:3000/api/v1/items?halaman=1&batas=5")
      );
      expect(listRes.status).toBe(200);

      const badCreate = await postItems(
        makeReq("http://localhost:3000/api/v1/items", {
          method: "POST",
          token: tokenOperatorA,
          body: { judul: "A" },
        })
      );
      expect(badCreate.status).toBe(422);

      const createRes = await postItems(
        makeReq("http://localhost:3000/api/v1/items", {
          method: "POST",
          token: tokenOperatorA,
          body: {
            judul: `Sensor Debu Vitest ${Date.now()}`,
            kategori: "lingkungan",
            deskripsi: "Modul kalibrasi PM2.5 gudang otomatis untuk uji API",
            tersedia: true,
          },
        })
      );
      expect(createRes.status).toBe(201);
      const createdJson = (await createRes.json()) as { data: { id: number } };
      createdItemId = createdJson.data.id;

      const getRes = await getItemById(
        makeReq(`http://localhost:3000/api/v1/items/${createdItemId}`),
        { params: Promise.resolve({ id: String(createdItemId) }) }
      );
      expect(getRes.status).toBe(200);

      const patchRes = await patchItem(
        makeReq(`http://localhost:3000/api/v1/items/${createdItemId}`, {
          method: "PATCH",
          token: tokenOperatorA,
          body: { tersedia: false },
        }),
        { params: Promise.resolve({ id: String(createdItemId) }) }
      );
      expect(patchRes.status).toBe(200);

      const delRes = await deleteItem(
        makeReq(`http://localhost:3000/api/v1/items/${createdItemId}`, {
          method: "DELETE",
          token: tokenAdmin,
        }),
        { params: Promise.resolve({ id: String(createdItemId) }) }
      );
      expect(delRes.status).toBe(204);
      createdItemId = null;

      const missingRes = await getItemById(
        makeReq("http://localhost:3000/api/v1/items/999999"),
        { params: Promise.resolve({ id: "999999" }) }
      );
      expect(missingRes.status).toBe(404);
    });
  });

  // ─── 4. Pengujian Keamanan: Tanpa Sesi (401), RBAC (403), & IDOR ───
  describe("4. Keamanan: 401 Tanpa Sesi, 403 Salah Peran, & Kontrol Kepemilikan (Anti-IDOR)", () => {
    it("Menolak akses tanpa autentikasi (401) pada endpoint terproteksi", async () => {
      const r1 = await postItems(
        makeReq("http://localhost:3000/api/v1/items", {
          method: "POST",
          body: {
            judul: "Tanpa Sesi",
            kategori: "energi",
            deskripsi: "Percobaan tulis tanpa sesi autentikasi",
          },
        })
      );
      expect(r1.status).toBe(401);

      const r2 = await getRobotLogs(
        makeReq("http://localhost:3000/api/v1/robots/AGV-01/logs"),
        { params: Promise.resolve({ id: "AGV-01" }) }
      );
      expect(r2.status).toBe(401);

      const r3 = await getSiem(
        makeReq("http://localhost:3000/api/v1/security/siem")
      );
      expect(r3.status).toBe(401);

      const r4 = await getIncidents(
        makeReq("http://localhost:3000/api/v1/incidents")
      );
      expect(r4.status).toBe(401);
    });

    it("Menolak akses dengan peran tidak sesuai (403 Forbidden)", async () => {
      // OPERATOR mencoba mengakses SIEM SOC
      const opSiem = await getSiem(
        makeReq("http://localhost:3000/api/v1/security/siem", {
          token: tokenOperatorA,
        })
      );
      expect(opSiem.status).toBe(403);

      // OPERATOR mencoba generate kunci Ed25519
      const opCrypto = await postPublicKey(
        makeReq("http://localhost:3000/api/v1/crypto/public-key", {
          method: "POST",
          token: tokenOperatorA,
          body: { action: "generate_key", ownerId: "AGV-01", role: "OPERATOR" },
        })
      );
      expect(opCrypto.status).toBe(403);

      // OPERATOR mencoba DELETE robot (khusus ADMIN)
      const opDeleteRobot = await deleteRobot(
        makeReq("http://localhost:3000/api/v1/robots/AGV-01", {
          method: "DELETE",
          token: tokenOperatorA,
        }),
        { params: Promise.resolve({ id: "AGV-01" }) }
      );
      expect(opDeleteRobot.status).toBe(403);

      // FORENSIC mencoba membuat item inventaris (khusus OPERATOR / ADMIN)
      const forPostItem = await postItems(
        makeReq("http://localhost:3000/api/v1/items", {
          method: "POST",
          token: tokenForensic,
          body: {
            judul: "Forensic Ditolak",
            kategori: "energi",
            deskripsi: "Peran FORENSIC tidak berhak membuat katalog item",
          },
        })
      );
      expect(forPostItem.status).toBe(403);

      // FORENSIC diizinkan mengakses SIEM SOC -> 200
      const forSiem = await getSiem(
        makeReq("http://localhost:3000/api/v1/security/siem", {
          token: tokenForensic,
        })
      );
      expect(forSiem.status).toBe(200);
    });

    it("Mencegah IDOR: pengguna lain (Operator B) ditolak (403) mengakses/mengubah/menghapus insiden Operator A", async () => {
      // Operator A membuat laporan insiden (mencoba spoof investigatorName di body tetap ditimpa sesi server)
      const createRes = await postIncidents(
        makeReq("http://localhost:3000/api/v1/incidents", {
          method: "POST",
          token: tokenOperatorA,
          body: {
            robotId: "AGV-01",
            title: "Anomali Sensor Lidar Sektor Timur",
            description: "Terjadi lonjakan latensi pembacaan rintangan saat berbelok",
            severity: "MEDIUM",
            anomalyType: "SENSOR_DRIFT",
            investigatorName: "operator-b@fleet.local",
          },
        })
      );
      expect(createRes.status).toBe(201);
      const createdJson = (await createRes.json()) as {
        data: { id: string; investigatorName: string };
      };
      createdIncidentId = createdJson.data.id;
      expect(createdJson.data.investigatorName).toBe("operator-a@fleet.local");

      // Operator A dapat membaca dan memperbarui insiden miliknya sendiri (200)
      const ownerGet = await getIncidentById(
        makeReq(`http://localhost:3000/api/v1/incidents/${createdIncidentId}`, {
          token: tokenOperatorA,
        }),
        { params: Promise.resolve({ id: createdIncidentId }) }
      );
      expect(ownerGet.status).toBe(200);

      const ownerPatch = await patchIncident(
        makeReq(`http://localhost:3000/api/v1/incidents/${createdIncidentId}`, {
          method: "PATCH",
          token: tokenOperatorA,
          body: { status: "INVESTIGATING" },
        }),
        { params: Promise.resolve({ id: createdIncidentId }) }
      );
      expect(ownerPatch.status).toBe(200);

      // Operator B membaca daftar insiden -> tidak memuat insiden milik Operator A
      const listOpB = await getIncidents(
        makeReq("http://localhost:3000/api/v1/incidents", {
          token: tokenOperatorB,
        })
      );
      expect(listOpB.status).toBe(200);
      const listOpBJson = (await listOpB.json()) as { data: Array<{ id: string }> };
      expect(listOpBJson.data.some((inc) => inc.id === createdIncidentId)).toBe(false);

      // Operator B mencoba GET, PATCH, DELETE insiden milik Operator A -> semua ditolak 403 Forbidden
      const idorGet = await getIncidentById(
        makeReq(`http://localhost:3000/api/v1/incidents/${createdIncidentId}`, {
          token: tokenOperatorB,
        }),
        { params: Promise.resolve({ id: createdIncidentId }) }
      );
      expect(idorGet.status).toBe(403);

      const idorPatch = await patchIncident(
        makeReq(`http://localhost:3000/api/v1/incidents/${createdIncidentId}`, {
          method: "PATCH",
          token: tokenOperatorB,
          body: { status: "RESOLVED" },
        }),
        { params: Promise.resolve({ id: createdIncidentId }) }
      );
      expect(idorPatch.status).toBe(403);

      const idorDelete = await deleteIncident(
        makeReq(`http://localhost:3000/api/v1/incidents/${createdIncidentId}`, {
          method: "DELETE",
          token: tokenOperatorB,
        }),
        { params: Promise.resolve({ id: createdIncidentId }) }
      );
      expect(idorDelete.status).toBe(403);

      // ADMIN diizinkan menghapus untuk pembersihan (204)
      const adminDelete = await deleteIncident(
        makeReq(`http://localhost:3000/api/v1/incidents/${createdIncidentId}`, {
          method: "DELETE",
          token: tokenAdmin,
        }),
        { params: Promise.resolve({ id: createdIncidentId }) }
      );
      expect(adminDelete.status).toBe(204);
      createdIncidentId = null;
    });
  });
});
