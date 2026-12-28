import { describe, expect, it } from "vitest";
import {
  containIncident,
  createInitialSiemStore,
  recoverIncident,
  triggerApiFuzzingScenario,
  triggerBenignFalsePositiveTraffic,
  triggerBruteForceScenario,
  triggerCryptoTamperScenario,
} from "./siem-engine";

describe("Unit Test — Mesin SIEM & Incident Response (src/lib/security/siem-engine.ts)", () => {
  it("memicu RULE-01 brute-force, RULE-02 fuzzing, RULE-03 crypto tamper, serta mengecualikan lalu lintas wajar", () => {
    const store = createInitialSiemStore();
    expect(store.rules.length).toBe(3);

    const benign = triggerBenignFalsePositiveTraffic(store);
    expect(benign.eventsRecorded).toBe(3);
    expect(benign.triggeredAlerts).toEqual([]);

    const a1 = triggerBruteForceScenario(store, "203.0.113.10");
    expect(a1.length).toBe(1);
    expect(a1[0]?.ruleId).toBe("RULE-01");

    const a2 = triggerApiFuzzingScenario(store, "198.51.100.20");
    expect(a2.length).toBe(1);
    expect(a2[0]?.ruleId).toBe("RULE-02");

    const a3 = triggerCryptoTamperScenario(store, "192.0.2.30");
    expect(a3.length).toBe(1);
    expect(a3[0]?.ruleId).toBe("RULE-03");
    expect(a3[0]?.severity).toBe("CRITICAL");

    const contained = containIncident(store, a1[0]!.alertId);
    expect(contained.incidentState).toBe("CONTAINED");
    expect(store.blockedIps).toContain("203.0.113.10");

    const recovered = recoverIncident(store, a1[0]!.alertId);
    expect(recovered.incidentState).toBe("RECOVERED");
    expect(recovered.actualRpoSeconds).toBe(0);

    expect(() => containIncident(store, "ALT-TIDAK-ADA")).toThrow();
    expect(() => recoverIncident(store, "ALT-TIDAK-ADA")).toThrow();
  });
});
