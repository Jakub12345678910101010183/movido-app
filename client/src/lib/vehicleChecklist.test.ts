import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  alertCheckId, buildItems, checkErrorMessage, checkItemLabel, checkPhotoPath, DECLARATION_TEXT, DVSA_CHECKLIST, validateCheck,
  type CheckAnswer,
} from "./vehicleChecklist";

const sql = readFileSync(path.resolve(__dirname, "../../../supabase/migrations/20261212120000_movido_checks_dvsa.sql"), "utf8");

/** The quoted keys inside the 'dvsa_hgv_v1' branch of a SQL function. */
function sqlKeys(fn: string): string[] {
  const body = sql.slice(sql.indexOf(`function public.${fn}(`));
  const start = body.indexOf("when 'dvsa_hgv_v1' then array[");
  const branch = body.slice(start, body.indexOf("]", start));
  return [...branch.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).filter((k) => k !== "dvsa_hgv_v1");
}

describe("DVSA checklist", () => {
  it("has stable, unique keys that match the database", () => {
    const keys = DVSA_CHECKLIST.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBe(32);
    expect(keys).toEqual(sqlKeys("vehicle_check_keys"));
  });

  it("marks the same items critical as the database", () => {
    expect(DVSA_CHECKLIST.filter((i) => i.critical).map((i) => i.key).sort()).toEqual(sqlKeys("vehicle_check_critical_keys").sort());
  });

  it("uses the declaration wording the database stores", () => {
    const flat = sql.replace(/'\s*\|\|\s*'/g, "").replace(/\s+/g, " ");
    expect(flat).toContain(DECLARATION_TEXT);
  });

  it("validates answers, notes, declaration and signature in order", () => {
    const all: Record<string, CheckAnswer> = Object.fromEntries(DVSA_CHECKLIST.map((i) => [i.key, { status: "pass", note: "" }]));
    expect(validateCheck({}, true, true)).toEqual({ kind: "unanswered", count: 32 });
    expect(validateCheck({ ...all, horn: { status: "fail", note: " " } }, true, true)).toEqual({ kind: "note", key: "horn" });
    expect(validateCheck(all, false, true)).toEqual({ kind: "declaration" });
    expect(validateCheck(all, true, false)).toEqual({ kind: "signature" });
    expect(validateCheck(all, true, true)).toBeNull();
  });

  it("sends every item, notes only on defects", () => {
    const items = buildItems({ horn: { status: "fail", note: " Weak " }, tyres: { status: "pass", note: "ignored" } });
    expect(items).toHaveLength(32);
    expect(items.find((i) => i.key === "horn")).toEqual({ key: "horn", status: "fail", note: "Weak" });
    expect(items.find((i) => i.key === "tyres")).toEqual({ key: "tyres", status: "pass" });
  });

  it("labels legacy and new checks", () => {
    expect(checkItemLabel("tyres", "legacy_v0")).toBe("Tyres & wheels");
    expect(checkItemLabel("tyres", "dvsa_hgv_v1")).toBe("Tyres");
    expect(checkItemLabel("safety_equipment", "dvsa_hgv_v1")).toBe("Safety equipment");
  });

  it("builds storage paths the driver-uploads policy accepts", () => {
    expect(checkPhotoPath("org-1", 7, "req", 0)).toBe("org-1/7/check/req-0.jpg");
  });

  it("maps server refusals and finds the check in an alert", () => {
    expect(checkErrorMessage({ message: "SIGNATURE_REQUIRED" })).toMatch(/Sign/);
    expect(checkErrorMessage({ message: "boom" })).toBe("Could not submit the check");
    expect(alertCheckId("VEHICLE CHECK: DO NOT DRIVE ... [check:3c77857f-f8e9-46e7-9c72-fed65fcced9a]")).toBe("3c77857f-f8e9-46e7-9c72-fed65fcced9a");
    expect(alertCheckId("hello")).toBeNull();
  });
});
