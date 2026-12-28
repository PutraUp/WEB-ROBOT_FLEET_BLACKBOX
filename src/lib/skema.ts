import { z } from "zod";

export const skemaItem = z.strictObject({
  judul: z
    .string()
    .trim()
    .min(3, "Judul minimal 3 karakter")
    .max(80, "Judul maksimal 80 karakter"),
  kategori: z.enum(["energi", "lingkungan", "kampus"], {
    error: "Pilih salah satu kategori",
  }),
  deskripsi: z
    .string()
    .trim()
    .min(10, "Deskripsi minimal 10 karakter")
    .max(300, "Deskripsi maksimal 300 karakter"),
  tersedia: z.stringbool().default(false),
});

export type MasukanItem = z.infer<typeof skemaItem>;

export const skemaMasuk = z.object({
  email: z.email("Format email tidak valid"),
  kataSandi: z.string().min(8, "Kata sandi minimal 8 karakter"),
});

// ─── Skema RESTful API v1 (Modul 8) ──────────────────────────────────

export const skemaIdInt = z
  .string()
  .trim()
  .regex(/^\d+$/, "Parameter id harus berupa bilangan bulat positif")
  .transform((v) => Number(v))
  .refine(
    (n) => Number.isSafeInteger(n) && n >= 1 && n <= 2147483647,
    "Parameter id harus berada pada rentang integer 32-bit positif (1..2147483647)"
  );

export const skemaRobotId = z
  .string()
  .trim()
  .regex(/^AGV-\d{2,4}$/, "Format id robot harus berupa AGV-XX (misal AGV-01)");

export const KATEGORI_ITEM = ["energi", "lingkungan", "kampus"] as const;
export const STATUS_ROBOT = [
  "ONLINE",
  "ACTIVE",
  "IDLE",
  "CHARGING",
  "ALERT",
  "OFFLINE",
] as const;

const itemFields = {
  judul: z
    .string({ error: "Judul wajib diisi berupa teks" })
    .trim()
    .min(3, "Judul minimal 3 karakter")
    .max(80, "Judul maksimal 80 karakter"),
  kategori: z.enum(KATEGORI_ITEM, {
    error: "Kategori harus salah satu dari: energi, lingkungan, kampus",
  }),
  deskripsi: z
    .string({ error: "Deskripsi wajib diisi berupa teks" })
    .trim()
    .min(10, "Deskripsi minimal 10 karakter")
    .max(300, "Deskripsi maksimal 300 karakter"),
  tersedia: z.boolean({ error: "tersedia harus bernilai boolean" }),
};

export const skemaItemPost = z.object({
  ...itemFields,
  tersedia: itemFields.tersedia.optional().default(false),
});

export const skemaItemPatch = z
  .strictObject({
    judul: itemFields.judul.optional(),
    kategori: itemFields.kategori.optional(),
    deskripsi: itemFields.deskripsi.optional(),
    tersedia: itemFields.tersedia.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Body PATCH tidak boleh kosong; sertakan minimal satu field yang valid",
  });

export const skemaQueryItem = z.object({
  q: z
    .string({ error: "Parameter q harus berupa teks" })
    .trim()
    .max(50, "Parameter pencarian q maksimal 50 karakter")
    .optional(),
  halaman: z.coerce
    .number({ error: "Parameter halaman harus berupa angka" })
    .int("Parameter halaman harus bilangan bulat")
    .min(1, "Parameter halaman minimal 1")
    .default(1),
  batas: z.coerce
    .number({ error: "Parameter batas harus berupa angka" })
    .int("Parameter batas harus bilangan bulat")
    .min(1, "Parameter batas minimal 1")
    .max(50, "Parameter batas maksimal 50")
    .default(10),
  kategori: z
    .enum(KATEGORI_ITEM, {
      error: "Filter kategori harus salah satu dari: energi, lingkungan, kampus",
    })
    .optional(),
  tersedia: z
    .enum(["true", "false"], {
      error: "Filter tersedia harus bernilai true atau false",
    })
    .transform((v) => v === "true")
    .optional(),
});

const robotMutableFields = {
  name: z
    .string({ error: "Nama robot wajib diisi" })
    .trim()
    .min(2, "Nama robot minimal 2 karakter")
    .max(60, "Nama robot maksimal 60 karakter"),
  model: z
    .string({ error: "Model robot wajib diisi" })
    .trim()
    .min(2, "Model robot minimal 2 karakter")
    .max(80, "Model robot maksimal 80 karakter"),
  status: z.enum(STATUS_ROBOT, {
    error: "Status robot harus salah satu dari: ONLINE, ACTIVE, IDLE, CHARGING, ALERT, OFFLINE",
  }),
  battery: z.coerce
    .number({ error: "Battery harus berupa angka" })
    .int("Battery harus bilangan bulat")
    .min(0, "Battery minimal 0")
    .max(100, "Battery maksimal 100"),
  zone: z
    .string({ error: "Zona operasional wajib diisi" })
    .trim()
    .min(2, "Zona minimal 2 karakter")
    .max(80, "Zona maksimal 80 karakter"),
  speed: z.coerce
    .number({ error: "Speed harus berupa angka" })
    .min(0, "Speed minimal 0")
    .max(10, "Speed maksimal 10 m/s"),
  hmacKey: z
    .string({ error: "Kunci HMAC wajib diisi" })
    .trim()
    .min(16, "Kunci HMAC minimal 16 karakter")
    .max(128, "Kunci HMAC maksimal 128 karakter"),
  currentTask: z
    .string()
    .trim()
    .min(2, "Tugas saat ini minimal 2 karakter")
    .max(120, "Tugas maksimal 120 karakter"),
  payloadWeight: z.coerce
    .number({ error: "Payload weight harus berupa angka" })
    .min(0, "Payload weight tidak boleh negatif")
    .max(5000, "Payload weight maksimal 5000 kg"),
};

export const skemaRobotPost = z.object({
  id: skemaRobotId,
  ...robotMutableFields,
  status: robotMutableFields.status.optional().default("IDLE"),
  battery: robotMutableFields.battery.optional().default(100),
  speed: robotMutableFields.speed.optional().default(0),
  currentTask: robotMutableFields.currentTask.optional().default("Menunggu Penugasan"),
  payloadWeight: robotMutableFields.payloadWeight.optional().default(0),
});

export const skemaRobotPatch = z
  .object(robotMutableFields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Body PATCH tidak boleh kosong; sertakan minimal satu field yang valid",
  });

export const skemaQueryRobot = z.object({
  halaman: z.coerce
    .number({ error: "Parameter halaman harus berupa angka" })
    .int("Parameter halaman harus bilangan bulat")
    .min(1, "Parameter halaman minimal 1")
    .default(1),
  batas: z.coerce
    .number({ error: "Parameter batas harus berupa angka" })
    .int("Parameter batas harus bilangan bulat")
    .min(1, "Parameter batas minimal 1")
    .max(50, "Parameter batas maksimal 50")
    .default(10),
  status: z
    .enum(STATUS_ROBOT, {
      error: "Filter status harus salah satu dari: ONLINE, ACTIVE, IDLE, CHARGING, ALERT, OFFLINE",
    })
    .optional(),
  zone: z.string().trim().min(1, "Filter zone tidak boleh kosong").optional(),
});

// ─── Skema FormData CRUD Server Actions (Milestone 2 / v0.2) ─────────

export const skemaRobotUpdateForm = z.object({
  name: robotMutableFields.name,
  model: robotMutableFields.model,
  status: robotMutableFields.status,
  battery: robotMutableFields.battery,
  zone: robotMutableFields.zone,
  speed: robotMutableFields.speed,
  currentTask: robotMutableFields.currentTask,
  payloadWeight: robotMutableFields.payloadWeight,
});

export const skemaLogCreateForm = z.object({
  seq: z.coerce
    .number({ error: "Nomor urut (seq) harus berupa angka" })
    .int("Nomor urut (seq) harus bilangan bulat")
    .min(1, "Nomor urut (seq) minimal 1"),
  x: z.coerce
    .number({ error: "Koordinat X harus berupa angka" })
    .min(0, "Koordinat X minimal 0 m")
    .max(40, "Koordinat X maksimal 40 m"),
  y: z.coerce
    .number({ error: "Koordinat Y harus berupa angka" })
    .min(0, "Koordinat Y minimal 0 m")
    .max(35, "Koordinat Y maksimal 35 m"),
  speed: robotMutableFields.speed,
  battery: robotMutableFields.battery,
  status: robotMutableFields.status,
  task: z
    .string({ error: "Deskripsi aktivitas log wajib diisi" })
    .trim()
    .min(3, "Deskripsi aktivitas minimal 3 karakter")
    .max(120, "Deskripsi aktivitas maksimal 120 karakter"),
});

export const skemaLogUpdateForm = z.object({
  status: robotMutableFields.status,
  speed: robotMutableFields.speed,
  battery: robotMutableFields.battery,
  task: z
    .string({ error: "Deskripsi aktivitas log wajib diisi" })
    .trim()
    .min(3, "Deskripsi aktivitas minimal 3 karakter")
    .max(120, "Deskripsi aktivitas maksimal 120 karakter"),
});

// ─── Skema Autentikasi API & Insiden Forensik (Milestone 3 / v0.3) ───

export const INCIDENT_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const INCIDENT_STATUSES = [
  "OPEN",
  "INVESTIGATING",
  "RESOLVED",
  "TAMPER_DETECTED",
] as const;

export const skemaLoginApi = z.object({
  email: z.string().trim().email("Format email tidak valid"),
  kataSandi: z.string().min(8, "Kata sandi minimal 8 karakter"),
});

const incidentFields = {
  robotId: skemaRobotId,
  title: z
    .string({ error: "Judul insiden wajib diisi" })
    .trim()
    .min(4, "Judul insiden minimal 4 karakter")
    .max(120, "Judul insiden maksimal 120 karakter"),
  description: z
    .string({ error: "Deskripsi insiden wajib diisi" })
    .trim()
    .min(10, "Deskripsi insiden minimal 10 karakter")
    .max(1000, "Deskripsi insiden maksimal 1000 karakter"),
  severity: z.enum(INCIDENT_SEVERITIES, {
    error: "Severity harus LOW, MEDIUM, HIGH, atau CRITICAL",
  }),
  anomalyType: z
    .string({ error: "Jenis anomali wajib diisi" })
    .trim()
    .min(3, "Jenis anomali minimal 3 karakter")
    .max(60, "Jenis anomali maksimal 60 karakter"),
  status: z.enum(INCIDENT_STATUSES, {
    error: "Status insiden harus OPEN, INVESTIGATING, RESOLVED, atau TAMPER_DETECTED",
  }),
  notes: z.string().trim().max(1000, "Catatan maksimal 1000 karakter").optional(),
};

export const skemaIncidentPost = z.object({
  ...incidentFields,
  status: incidentFields.status.optional().default("OPEN"),
});

export const skemaIncidentPatch = z
  .object({
    title: incidentFields.title,
    description: incidentFields.description,
    severity: incidentFields.severity,
    anomalyType: incidentFields.anomalyType,
    status: incidentFields.status,
    notes: incidentFields.notes,
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Body PATCH tidak boleh kosong; sertakan minimal satu field insiden yang valid",
  });

