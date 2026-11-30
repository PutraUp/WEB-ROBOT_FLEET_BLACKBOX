import { fetchWarehouseEnvironment } from "@/lib/external/open-meteo";
import { problemResponse } from "@/lib/api/problem";

export async function GET(req: Request) {
  const { searchParams, pathname } = new URL(req.url);
  const sim = searchParams.get("simulate");
  const simulateFailure =
    sim === "timeout" || sim === "503" || sim === "bad-schema" ? sim : undefined;

  const result = await fetchWarehouseEnvironment({ simulateFailure });

  if (!result.ok) {
    return problemResponse({
      type: `https://robot-fleet.local/problems/external-${result.errorType.toLowerCase()}`,
      title: "Layanan eksternal tidak tersedia",
      status: result.httpStatus,
      detail: result.message,
      instance: pathname,
    });
  }

  return Response.json({ data: result.data });
}
