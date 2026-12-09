import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ambilCuaca } from "@/lib/eksternal/cuaca";

function stubFetch(
  impl: (...args: Parameters<typeof fetch>) => ReturnType<typeof fetch>
) {
  const mockFn = vi.fn(impl);
  vi.stubGlobal("fetch", mockFn);
  return mockFn;
}

describe("Layanan Eksternal — ambilCuaca (Open-Meteo)", () => {
  it("(a) mengembalikan { suhuC, waktu } saat respons valid dan URL memuat current=temperature_2m", async () => {
    const fetchMock = stubFetch(async () =>
      new Response(
        JSON.stringify({
          current: {
            time: "2026-10-16T15:30",
            temperature_2m: 31.2,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const hasil = await ambilCuaca();
    expect(hasil).toEqual({
      suhuC: 31.2,
      waktu: "2026-10-16T15:30",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const dipanggilUrl = String(fetchMock.mock.calls[0]?.[0] ?? "");
    expect(dipanggilUrl).toContain("current=temperature_2m");
  });

  it("(b) mengembalikan null saat layanan eksternal membalas status 503", async () => {
    stubFetch(async () => new Response("Service Unavailable", { status: 503 }));

    const hasil = await ambilCuaca();
    expect(hasil).toBeNull();
  });

  it("(c) mengembalikan null saat format respons berubah dari kontrak Zod", async () => {
    stubFetch(async () =>
      new Response(
        JSON.stringify({ current: { temp: "panas" } }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const hasil = await ambilCuaca();
    expect(hasil).toBeNull();
  });

  it("(d) mengembalikan null saat fetch ditolak dengan TimeoutError", async () => {
    stubFetch(async () => {
      throw new DOMException("habis", "TimeoutError");
    });

    const hasil = await ambilCuaca();
    expect(hasil).toBeNull();
  });
});
