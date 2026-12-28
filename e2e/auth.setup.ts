import fs from "node:fs";
import path from "node:path";
import { test as setup, expect } from "@playwright/test";

const authDir = path.join(process.cwd(), "playwright", ".auth");

const AKUN_SETUP = [
  { nama: "pengguna1", email: "pengguna1@uji.local" },
  { nama: "pengguna2", email: "pengguna2@uji.local" },
  { nama: "admin", email: "admin@uji.local" },
] as const;

setup("siapkan sesi login Better Auth untuk pengguna1, pengguna2, dan admin", async ({
  browser,
}) => {
  fs.mkdirSync(authDir, { recursive: true });
  const sandi = process.env.SANDI_UJI?.trim() || "SandiUjiLab2026!";

  for (const akun of AKUN_SETUP) {
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto("/masuk");
    const main = page.locator("#konten");
    await main.getByLabel("Email").fill(akun.email);
    await main.getByLabel("Kata sandi").fill(sandi);
    await main.getByRole("button", { name: "Masuk" }).click();

    await expect(page).toHaveURL(/\/dasbor$/);

    await context.storageState({
      path: path.join(authDir, `${akun.nama}.json`),
    });
    await context.close();
  }
});
