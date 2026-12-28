import { test, expect } from "@playwright/test";

test.use({ storageState: "playwright/.auth/pengguna1.json" });

test("pengguna1 menambah item lewat formulir /dasbor lalu item tampil di /katalog", async ({
  page,
}) => {
  const judulBaru = `Modul Baterai E2E ${Date.now()}`;

  await page.goto("/dasbor");
  await page.getByLabel("Judul Item").fill(judulBaru);
  await page.getByLabel("Kategori").selectOption("energi");
  await page
    .getByLabel("Deskripsi")
    .fill("Modul baterai pengujian end-to-end Playwright Modul 12.");
  await page.getByRole("button", { name: "Simpan Item" }).click();

  await expect(page.getByRole("status")).toHaveText("Item berhasil disimpan.");
  await expect(page.getByText(judulBaru)).toBeVisible();

  await page.goto("/katalog");
  await expect(page.getByRole("heading", { name: judulBaru })).toBeVisible();
});
