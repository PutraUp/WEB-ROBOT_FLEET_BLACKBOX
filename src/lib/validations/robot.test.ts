import { describe, expect, it } from "vitest";
import { createRobotSchema } from "./robot";

describe("Unit Test — Validasi Robot (src/lib/validations/robot.ts)", () => {
  const schema = createRobotSchema(["AGV-01"]);

  it("menerima data robot sah dan menolak ID duplikat / kapasitas non-positif", () => {
    const sah = schema.safeParse({
      robotId: "AGV-05",
      name: "Carrier Five",
      model: "AGV-500",
      zone: "Zone A",
      payloadCapacity: "250",
      hmacKey: "kunci-hmac-16-karakter",
    });
    expect(sah.success).toBe(true);

    const duplikat = schema.safeParse({
      robotId: "agv-01",
      name: "Carrier Dup",
      model: "AGV-500",
      zone: "Zone A",
      payloadCapacity: "-5",
      hmacKey: "pendek",
    });
    expect(duplikat.success).toBe(false);
  });
});
