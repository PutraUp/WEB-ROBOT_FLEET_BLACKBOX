import { describe, expect, it } from "vitest";
import { boleh, cakupanItem, IZIN, type Izin, type Peran } from "./otorisasi";

describe("Unit Test — Matriks Akses boleh() & cakupanItem()", () => {
  const kasusMatriks: Array<{ peran: Peran; izin: Izin; diharapkan: boolean }> = [
    { peran: "PENGGUNA", izin: "item:buat", diharapkan: true },
    { peran: "PENGGUNA", izin: "item:kelola-semua", diharapkan: false },
    { peran: "PENGGUNA", izin: "pengguna:lihat", diharapkan: false },
    { peran: "PENGGUNA", izin: "pengguna:ubah-peran", diharapkan: false },
    { peran: "ADMIN", izin: "item:buat", diharapkan: true },
    { peran: "ADMIN", izin: "item:kelola-semua", diharapkan: true },
    { peran: "ADMIN", izin: "pengguna:lihat", diharapkan: true },
    { peran: "ADMIN", izin: "pengguna:ubah-peran", diharapkan: true },
  ];

  it("mencakup seluruh kombinasi peran dan izin pada IZIN", () => {
    const totalIzin = Object.keys(IZIN).length;
    expect(kasusMatriks.length).toBe(totalIzin * 2);
  });

  it.each(kasusMatriks)(
    "peran $peran untuk izin $izin -> $diharapkan",
    ({ peran, izin, diharapkan }) => {
      expect(boleh({ id: "u-1", peran }, izin)).toBe(diharapkan);
    }
  );

  it("cakupanItem membatasi PENGGUNA ke pemilikId sendiri dan ADMIN ke seluruh item", () => {
    expect(cakupanItem({ id: "u-pengguna", peran: "PENGGUNA" })).toEqual({
      pemilikId: "u-pengguna",
    });
    expect(cakupanItem({ id: "u-admin", peran: "ADMIN" })).toEqual({});
  });
});
