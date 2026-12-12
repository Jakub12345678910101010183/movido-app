/**
 * Movido Checks: the DVSA style daily HGV walkaround checklist.
 *
 * Based on GOV.UK "Carry out daily HGV walkaround checks" (DVSA guide to
 * maintaining roadworthiness). Item keys are stable: they are stored in
 * vehicle_checks.items and must match public.vehicle_check_keys('dvsa_hgv_v1')
 * in supabase/migrations/20261212120000_movido_checks_dvsa.sql and the native
 * MOViDO Driver app (src/core/checklist.ts). A test enforces the SQL match.
 *
 * "critical" = a fail makes the vehicle unroadworthy: the driver is told not
 * to drive and the office gets an alert. The server decides it, not the client.
 */

export const CHECKLIST_VERSION = "dvsa_hgv_v1" as const;

export type CheckGroup = "cab" | "outside" | "wheels" | "coupling" | "fluids" | "other";
export type CheckStatus = "pass" | "fail" | "na";

export interface ChecklistItem { key: string; group: CheckGroup; label: string; hint: string; critical: boolean }

export const GROUP_LABEL: Record<CheckGroup, string> = {
  cab: "Inside the cab",
  outside: "Outside: lights, body and plates",
  wheels: "Wheels, tyres and brake lines",
  coupling: "Coupling and load",
  fluids: "Fluids and leaks",
  other: "Damage and other",
};

export const DVSA_CHECKLIST: ChecklistItem[] = [
  { key: "mirrors", group: "cab", label: "Mirrors", hint: "All fitted, secure, not cracked, correctly adjusted", critical: true },
  { key: "windscreen", group: "cab", label: "Windscreen and windows", hint: "No cracks or chips in the swept area, clean, nothing blocking view", critical: false },
  { key: "wipers_washers", group: "cab", label: "Wipers and washers", hint: "Wipers work and clear the screen, washer fluid sprays", critical: true },
  { key: "front_view", group: "cab", label: "Front view", hint: "No obstructions, stickers or items in the driver's field of view", critical: false },
  { key: "warning_lamps", group: "cab", label: "Dashboard warning lamps", hint: "Gauges work, no malfunction or ABS/EBS warning lamps stay on", critical: false },
  { key: "steering", group: "cab", label: "Steering", hint: "No excessive play, power steering works, no stiffness", critical: true },
  { key: "horn", group: "cab", label: "Horn", hint: "Works and is accessible from the driving seat", critical: false },
  { key: "brakes", group: "cab", label: "Brakes and air build up", hint: "Service and parking brake work, air pressure builds, no audible leaks", critical: true },
  { key: "height_marker", group: "cab", label: "Height marker", hint: "Displayed, correct and readable from the driving seat", critical: false },
  { key: "seatbelts", group: "cab", label: "Seatbelts", hint: "Not cut or frayed, buckle locks and releases", critical: true },
  { key: "tachograph", group: "cab", label: "Tachograph", hint: "Working, card inserted, enough printer roll", critical: false },
  { key: "lights", group: "outside", label: "Lights and indicators", hint: "Head, side, tail, brake, fog, indicators and hazards all work and are the right colour", critical: true },
  { key: "reflectors", group: "outside", label: "Reflectors", hint: "Fitted, clean, not damaged, correct colour (incl. rear markings)", critical: false },
  { key: "markers", group: "outside", label: "Side and marker lights", hint: "Side marker and end outline lamps work", critical: false },
  { key: "number_plates", group: "outside", label: "Number plates", hint: "Correct, clean, secure and readable, front and rear", critical: false },
  { key: "body", group: "outside", label: "Body security and wings", hint: "Panels, doors, curtains, tail lift and wings secure, nothing loose or sharp", critical: false },
  { key: "spray_suppression", group: "outside", label: "Spray suppression", hint: "Mudflaps and spray guards fitted, secure, not damaged", critical: false },
  { key: "exhaust_smoke", group: "outside", label: "Excessive exhaust smoke", hint: "No excessive smoke from the exhaust", critical: false },
  { key: "battery", group: "outside", label: "Battery security", hint: "Secure, no leaks, cover fitted", critical: false },
  { key: "tyres", group: "wheels", label: "Tyres", hint: "Tread at least 1mm, no cuts, bulges or exposed cord, correctly inflated", critical: true },
  { key: "wheel_fixings", group: "wheels", label: "Wheels and wheel fixings", hint: "All nuts present and tight, no cracks, indicators not moved", critical: true },
  { key: "brake_lines", group: "wheels", label: "Brake lines and hoses", hint: "No leaks, chafing or damage", critical: true },
  { key: "coupling", group: "coupling", label: "Coupling security", hint: "Fifth wheel or drawbar locked, secondary lock or clip on, no gap", critical: true },
  { key: "electrical_connections", group: "coupling", label: "Electrical and air connections", hint: "Trailer leads and air lines connected, secure, not damaged", critical: true },
  { key: "landing_legs", group: "coupling", label: "Landing legs and trailer brake", hint: "Legs fully raised, handle stowed, trailer park brake released", critical: false },
  { key: "load_security", group: "coupling", label: "Security of load", hint: "Load secure, straps and chains in good order, not overloaded", critical: true },
  { key: "warning_plates", group: "coupling", label: "Warning plates and labels", hint: "Hazard (ADR) plates correct for the load, or covered when empty", critical: false },
  { key: "fuel_leaks", group: "fluids", label: "Fuel and oil leaks", hint: "No fuel or oil leaking, fuel cap fitted and sealed", critical: true },
  { key: "adblue", group: "fluids", label: "AdBlue", hint: "Enough AdBlue for the journey, no warning lamp", critical: false },
  { key: "fluid_levels", group: "fluids", label: "Fluid levels", hint: "Oil, coolant and screen wash topped up", critical: false },
  { key: "damage", group: "other", label: "New damage", hint: "Any damage not reported before", critical: false },
  { key: "other", group: "other", label: "Other", hint: "Anything else the office should know", critical: false },
];

/** Labels for checks submitted before Movido Checks (11 item list). */
export const LEGACY_LABEL: Record<string, string> = {
  tyres: "Tyres & wheels", lights: "Lights & indicators", brakes: "Brakes", mirrors: "Mirrors & glass", body: "Bodywork & doors",
  trailer: "Trailer", coupling: "Coupling", fluids: "Fluids & leaks", safety_equipment: "Safety equipment", damage: "New damage", other: "Other",
};

const BY_KEY = new Map(DVSA_CHECKLIST.map((i) => [i.key, i]));

export function checkItemLabel(key: string, version?: string | null): string {
  if (version !== CHECKLIST_VERSION && LEGACY_LABEL[key]) return LEGACY_LABEL[key];
  return BY_KEY.get(key)?.label ?? LEGACY_LABEL[key] ?? key.replace(/_/g, " ");
}

export function checkItemGroup(key: string): CheckGroup {
  return BY_KEY.get(key)?.group ?? "other";
}

/** Must match public.vehicle_check_declaration('dvsa_hgv_v1'); the server stores its own copy. */
export const DECLARATION_TEXT =
  "I confirm that I have carried out the daily walkaround check of this vehicle in line with DVSA guidance, " +
  "that the results and defects recorded above are a true record, and that I will not drive the vehicle " +
  "with a defect that makes it unroadworthy until it has been rectified.";

export interface CheckAnswer { status: CheckStatus | ""; note: string }

export type ValidationError =
  | { kind: "unanswered"; count: number }
  | { kind: "note"; key: string }
  | { kind: "declaration" }
  | { kind: "signature" };

/** Client side check before submit (the server checks the same again). */
export function validateCheck(answers: Record<string, CheckAnswer | undefined>, declaration: boolean, hasSignature: boolean): ValidationError | null {
  const unanswered = DVSA_CHECKLIST.filter((i) => !answers[i.key]?.status).length;
  if (unanswered) return { kind: "unanswered", count: unanswered };
  const noNote = DVSA_CHECKLIST.find((i) => answers[i.key]?.status === "fail" && !answers[i.key]?.note.trim());
  if (noNote) return { kind: "note", key: noNote.key };
  if (!declaration) return { kind: "declaration" };
  if (!hasSignature) return { kind: "signature" };
  return null;
}

export function buildItems(answers: Record<string, CheckAnswer | undefined>): { key: string; status: CheckStatus; note?: string }[] {
  return DVSA_CHECKLIST.map((i) => {
    const a = answers[i.key];
    const note = a?.note.trim();
    return { key: i.key, status: (a?.status || "na") as CheckStatus, ...(a?.status === "fail" && note ? { note } : {}) };
  });
}

/** Path in the private driver-uploads bucket; storage policies require <org>/<driver>/... */
export function checkPhotoPath(orgId: string, driverId: number, requestId: string, n: number): string {
  return `${orgId}/${driverId}/check/${requestId}-${n}.jpg`;
}

const CHECK_ERRORS: Record<string, string> = {
  CHECKLIST_INCOMPLETE: "Answer every item on the checklist.",
  DECLARATION_REQUIRED: "Tick the driver declaration.",
  SIGNATURE_REQUIRED: "Sign the check before submitting.",
  INVALID_SIGNATURE: "The signature could not be read. Clear it and sign again.",
  INVALID_PHOTOS: "A photo was not saved correctly. Remove it and take it again.",
  NO_VEHICLE: "No vehicle is assigned to you. Ask the office to assign one.",
  VEHICLE_NOT_FOUND: "Your vehicle was not found. Ask the office to check it.",
  INVALID_ITEM: "The checklist is out of date. Reload the page and try again.",
  DUPLICATE_ITEM: "The checklist is out of date. Reload the page and try again.",
  INVALID_ODOMETER: "The odometer reading is not valid.",
  NOT_A_DRIVER: "Only drivers can submit a vehicle check.",
};

export function checkErrorMessage(error: { message?: string } | null | undefined, fallback = "Could not submit the check"): string {
  const key = Object.keys(CHECK_ERRORS).find((k) => error?.message?.includes(k));
  return key ? CHECK_ERRORS[key] : fallback;
}

/** "[check:<uuid>]" tag the database adds to critical defect alert messages. */
export function alertCheckId(content: string): string | null {
  return /\[check:([0-9a-f-]{36})\]/i.exec(content)?.[1] ?? null;
}
