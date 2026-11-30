import { z } from "zod";

/**
 * Integrasi Layanan Eksternal: Open-Meteo Weather & Air Quality API (Milestone 3 - v0.3)
 * Dokumentasi:
 * - https://open-meteo.com/en/docs
 * - https://open-meteo.com/en/docs/air-quality-api
 * Tidak memerlukan kunci API untuk tier gratis non-komersial.
 */

const skemaWeatherResponse = z.object({
  current: z.object({
    temperature_2m: z.number(),
    relative_humidity_2m: z.number(),
    weather_code: z.number().int(),
  }),
});

const skemaAirQualityResponse = z.object({
  current: z.object({
    pm2_5: z.number().nullable().optional(),
    pm10: z.number().nullable().optional(),
  }),
});

export interface WarehouseEnvironmentData {
  facilityNode: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  humidityPercent: number;
  weatherCode: number;
  weatherSummary: string;
  pm25: number | null;
  pm10: number | null;
  safetyRecommendation: "OPERASIONAL_NORMAL" | "WASPADA_CUACA_DUST";
  source: string;
  fetchedAt: string;
}

export type ExternalServiceResult =
  | { ok: true; data: WarehouseEnvironmentData }
  | {
      ok: false;
      errorType: "TIMEOUT" | "UPSTREAM_5XX" | "INVALID_FORMAT" | "NETWORK_ERROR";
      httpStatus: number;
      message: string;
    };

function describeWeatherCode(code: number): string {
  if (code === 0) return "Cerah";
  if (code <= 3) return "Berawan";
  if (code <= 48) return "Berkabut";
  if (code <= 67) return "Hujan Ringan–Sedang";
  if (code <= 82) return "Hujan Lebat";
  return "Badai / Ekstrem";
}

export async function fetchWarehouseEnvironment(options?: {
  simulateFailure?: "timeout" | "503" | "bad-schema";
  timeoutMs?: number;
}): Promise<ExternalServiceResult> {
  const weatherBase =
    process.env.OPEN_METEO_WEATHER_URL?.trim() || "https://api.open-meteo.com/v1/forecast";
  const airBase =
    process.env.OPEN_METEO_AIR_URL?.trim() || "https://air-quality-api.open-meteo.com/v1/air-quality";
  const lat = Number(process.env.WAREHOUSE_LAT ?? "-6.2088");
  const lon = Number(process.env.WAREHOUSE_LON ?? "106.8456");
  const facilityNode = process.env.NEXT_PUBLIC_FACILITY_NODE || "JKT-LOGISTICS-HUB-01";
  const timeoutMs = options?.timeoutMs ?? 4500;

  if (options?.simulateFailure === "timeout") {
    return {
      ok: false,
      errorType: "TIMEOUT",
      httpStatus: 504,
      message: `Layanan Open-Meteo tidak merespons dalam batas waktu ${timeoutMs} ms (Timeout).`,
    };
  }
  if (options?.simulateFailure === "503") {
    return {
      ok: false,
      errorType: "UPSTREAM_5XX",
      httpStatus: 502,
      message: "Layanan Open-Meteo mengembalikan status upstream 503 Service Unavailable.",
    };
  }
  if (options?.simulateFailure === "bad-schema") {
    const invalidSample: unknown = { unexpected: "format_berubah" };
    const cek = skemaWeatherResponse.safeParse(invalidSample);
    if (!cek.success) {
      return {
        ok: false,
        errorType: "INVALID_FORMAT",
        httpStatus: 502,
        message: "Format respons JSON dari layanan eksternal tidak sesuai skema Zod yang diharapkan.",
      };
    }
  }

  const weatherUrl = `${weatherBase}?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code`;
  const airUrl = `${airBase}?latitude=${lat}&longitude=${lon}&current=pm2_5,pm10`;

  try {
    const [weatherRes, airRes] = await Promise.all([
      fetch(weatherUrl, {
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      }),
      fetch(airUrl, {
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      }),
    ]);

    if (!weatherRes.ok || !airRes.ok) {
      const code = !weatherRes.ok ? weatherRes.status : airRes.status;
      return {
        ok: false,
        errorType: "UPSTREAM_5XX",
        httpStatus: 502,
        message: `Layanan Open-Meteo gagal dengan status HTTP ${code}.`,
      };
    }

    const weatherRaw: unknown = await weatherRes.json();
    const airRaw: unknown = await airRes.json();

    const parsedWeather = skemaWeatherResponse.safeParse(weatherRaw);
    const parsedAir = skemaAirQualityResponse.safeParse(airRaw);

    if (!parsedWeather.success || !parsedAir.success) {
      return {
        ok: false,
        errorType: "INVALID_FORMAT",
        httpStatus: 502,
        message: "Struktur JSON dari layanan eksternal Open-Meteo berubah dan gagal validasi Zod.",
      };
    }

    const w = parsedWeather.data.current;
    const a = parsedAir.data.current;
    const pm25 = a.pm2_5 ?? null;
    const pm10 = a.pm10 ?? null;
    const isRisky = w.weather_code >= 60 || (pm25 !== null && pm25 > 55);

    return {
      ok: true,
      data: {
        facilityNode,
        latitude: lat,
        longitude: lon,
        temperatureC: w.temperature_2m,
        humidityPercent: w.relative_humidity_2m,
        weatherCode: w.weather_code,
        weatherSummary: describeWeatherCode(w.weather_code),
        pm25,
        pm10,
        safetyRecommendation: isRisky ? "WASPADA_CUACA_DUST" : "OPERASIONAL_NORMAL",
        source: "Open-Meteo Weather & Air Quality API",
        fetchedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError")
    ) {
      return {
        ok: false,
        errorType: "TIMEOUT",
        httpStatus: 504,
        message: `Permintaan ke Open-Meteo melebihi batas waktu (${timeoutMs} ms).`,
      };
    }
    return {
      ok: false,
      errorType: "NETWORK_ERROR",
      httpStatus: 502,
      message: "Koneksi jaringan ke layanan eksternal Open-Meteo gagal atau terputus.",
    };
  }
}
