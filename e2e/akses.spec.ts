import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { test, expect } from "@playwright/test";

test.describe("E2E Matriks Akses & Anti-IDOR (Modul 12)", () => {
  test("GET /dasbor tanpa login dialihkan ke /masuk", async ({ page }) => {
    await page.goto("/dasbor");
    await expect(page).toHaveURL(/\/masuk/);
    await expect(
      page.getByRole("heading", { name: "Masuk Sistem" })
    ).toBeVisible();
  });

  test("POST /api/v1/items tanpa login mengembalikan 401 dan tidak menambah baris di DB", async ({
    request,
  }) => {
    const adapter = new PrismaPg({
      connectionString: process.env.DATABASE_URL,
    });
    const prisma = new PrismaClient({ adapter });

    const jumlahSebelum = await prisma.item.count();

    const res = await request.post("/api/v1/items", {
      data: {
        judul: "Item Ilegal Tanpa Login",
        kategori: "energi",
        deskripsi: "Tidak boleh tersimpan di basis data uji",
        tersedia: true,
      },
    });

    expect(res.status()).toBe(401);

    const jumlahSesudah = await prisma.item.count();
    expect(jumlahSesudah).toBe(jumlahSebelum);

    await prisma.$disconnect();
  });

  test("GET /api/v1/pengguna sebagai pengguna1 mengembalikan 403 dan tidak memuat email", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      storageState: "playwright/.auth/pengguna1.json",
    });
    const res = await context.request.get("/api/v1/pengguna");
    const teks = await res.text();

    expect(res.status()).toBe(403);
    expect(teks).not.toContain("pengguna2@uji.local");
    expect(teks).not.toContain("admin@uji.local");

    await context.close();
  });

  test("GET /api/v1/items/9002 sebagai pengguna1 mengembalikan 404 dan tidak memuat judul item pengguna2", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      storageState: "playwright/.auth/pengguna1.json",
    });
    const res = await context.request.get("/api/v1/items/9002");
    const teks = await res.text();

    expect(res.status()).toBe(404);
    expect(teks).not.toContain("Sensor Rahasia Milik Pengguna 2");

    await context.close();
  });

  test("GET /api/v1/pengguna sebagai admin mengembalikan 200 (kontrol positif)", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      storageState: "playwright/.auth/admin.json",
    });
    const res = await context.request.get("/api/v1/pengguna");
    const json = (await res.json()) as {
      data: Array<{ email: string; role: string }>;
    };

    expect(res.status()).toBe(200);
    expect(json.data.map((u) => u.email)).toEqual(
      expect.arrayContaining([
        "pengguna1@uji.local",
        "pengguna2@uji.local",
        "admin@uji.local",
      ])
    );

    await context.close();
  });
});
