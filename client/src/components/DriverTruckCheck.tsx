/**
 * Movido Checks for the web Driver workspace: the DVSA daily walkaround check
 * in the browser, no app install needed. Same backend as the native app:
 * photos go to driver-uploads/<org>/<driver>/check/..., then
 * driver_submit_vehicle_check() validates the list, the declaration and the
 * signature and decides pass / fail / "do not drive" itself.
 * The request id is fixed for this form, so a retry after a lost response
 * never creates a second check.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, CheckCircle2, ClipboardCheck, Loader2, ShieldAlert, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SignaturePad, type SignaturePadHandle } from "@/components/SignaturePad";
import { supabase } from "@/lib/supabase";
import type { RpcClient } from "@/lib/driverJobActions";
import {
  buildItems, CHECKLIST_VERSION, checkErrorMessage, checkItemLabel, checkPhotoPath, DECLARATION_TEXT, DVSA_CHECKLIST,
  GROUP_LABEL, validateCheck, type CheckAnswer, type CheckGroup, type CheckStatus,
} from "@/lib/vehicleChecklist";

const MAX_PHOTOS = 4;
const GROUPS = Object.keys(GROUP_LABEL) as CheckGroup[];

function newRequestId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16));
}

/** Phone photos are often 5 to 10 MB: resize to 1600 px JPEG before upload. */
async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    return blob && blob.size > 0 ? blob : file;
  } catch {
    return file;
  }
}

async function retry<T extends { error: { message: string } | null }>(run: () => PromiseLike<T>, final: (e: { message: string }) => boolean, attempts = 4): Promise<T> {
  let r = await run();
  for (let i = 1; i < attempts && r.error && !final(r.error); i++) {
    await new Promise((resolve) => setTimeout(resolve, 1000 * i));
    r = await run();
  }
  return r;
}

type Done = { critical: boolean; fails: number };

export function DriverTruckCheck({ orgId, driverId, vehicleId: assignedVehicleId, onClose }: {
  orgId: string; driverId: number; vehicleId: number | null; onClose: () => void;
}) {
  // Drivers often take a different truck each day: with no vehicle on the
  // driver record, let them pick the one they are checking (the RPC verifies
  // it belongs to their company).
  const [pickedVehicleId, setPickedVehicleId] = useState<number | null>(null);
  const [fleet, setFleet] = useState<{ id: number; vehicle_id: string; registration: string | null }[] | null>(null);
  const vehicleId = assignedVehicleId ?? pickedVehicleId;
  const requestId = useRef(newRequestId());
  const padRef = useRef<SignaturePadHandle>(null);
  const [vehicle, setVehicle] = useState<{ vehicle_id: string; registration: string | null } | null>(null);
  const [answers, setAnswers] = useState<Record<string, CheckAnswer>>({});
  const [odometer, setOdometer] = useState("");
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [declaration, setDeclaration] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<Done | null>(null);

  useEffect(() => {
    if (assignedVehicleId) return;
    void (supabase as unknown as { rpc: (f: string) => PromiseLike<{ data: unknown }> }).rpc("driver_list_vehicles")
      .then(({ data }) => setFleet((data ?? []) as { id: number; vehicle_id: string; registration: string | null }[]));
  }, [assignedVehicleId]);

  useEffect(() => {
    if (!vehicleId) return;
    void supabase.from("vehicles").select("vehicle_id, registration").eq("id", vehicleId).maybeSingle()
      .then(({ data }) => { if (data) setVehicle(data as { vehicle_id: string; registration: string | null }); });
  }, [vehicleId]);

  const answered = DVSA_CHECKLIST.filter((i) => answers[i.key]?.status).length;
  const fails = DVSA_CHECKLIST.filter((i) => answers[i.key]?.status === "fail");
  const critical = fails.some((i) => i.critical);
  const previews = useMemo(() => photos.map((f) => URL.createObjectURL(f)), [photos]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const setStatus = (key: string, status: CheckStatus) =>
    setAnswers((prev) => ({ ...prev, [key]: { status, note: prev[key]?.note ?? "" } }));
  const setNote = (key: string, note: string) =>
    setAnswers((prev) => ({ ...prev, [key]: { status: prev[key]?.status ?? "fail", note } }));
  const allRemainingPass = () =>
    setAnswers((prev) => Object.fromEntries(DVSA_CHECKLIST.map((i) => [i.key, prev[i.key]?.status ? prev[i.key] : { status: "pass", note: "" }])));

  if (!vehicleId) {
    return (
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 space-y-3">
        <p className="font-semibold">Which vehicle are you checking?</p>
        {fleet === null ? (
          <p className="text-sm text-muted-foreground">Loading vehicles...</p>
        ) : fleet.length === 0 ? (
          <p className="text-sm text-muted-foreground">No vehicles found. Ask the office to add your vehicle, then do the check.</p>
        ) : (
          <div className="grid gap-2">
            {fleet.map((v) => (
              <Button key={v.id} variant="outline" className="justify-between h-auto py-3" onClick={() => setPickedVehicleId(v.id)}>
                <span className="font-mono font-semibold">{v.registration || v.vehicle_id}</span>
                <span className="text-xs text-muted-foreground">{v.vehicle_id}</span>
              </Button>
            ))}
          </div>
        )}
        <Button variant="ghost" onClick={onClose}>Back</Button>
      </div>
    );
  }

  if (done) {
    return (
      <div className={`rounded-xl border p-6 text-center space-y-3 ${done.critical ? "border-red-500/50 bg-red-500/5" : done.fails ? "border-amber-500/40" : "border-green-500/40"}`}>
        {done.critical ? <ShieldAlert className="w-14 h-14 mx-auto text-red-500" /> : <ClipboardCheck className={`w-14 h-14 mx-auto ${done.fails ? "text-amber-500" : "text-green-500"}`} />}
        <p className="text-xl font-bold">{done.critical ? "Do not drive" : done.fails ? "Check submitted with defects" : "Vehicle check passed"}</p>
        <p className="text-sm text-muted-foreground">
          {done.critical ? "A safety critical defect was reported. The office has been alerted. Do not drive this vehicle until it is rectified." : "The office can see this check."}
        </p>
        <Button className="w-full" onClick={onClose}>Done</Button>
      </div>
    );
  }

  const submit = async () => {
    const invalid = validateCheck(answers, declaration, hasSignature);
    if (invalid) {
      toast.error(invalid.kind === "unanswered" ? `Answer every item (${invalid.count} left)`
        : invalid.kind === "note" ? `Describe the defect on "${checkItemLabel(invalid.key, CHECKLIST_VERSION)}"`
        : invalid.kind === "declaration" ? "Tick the driver declaration" : "Sign the check");
      return;
    }
    const odo = odometer.trim() ? Number(odometer.replace(/[^0-9]/g, "")) : null;
    setSaving(true);
    try {
      const paths: string[] = [];
      for (let n = 0; n < photos.length; n++) {
        const file = photos[n];
        const path = checkPhotoPath(orgId, driverId, requestId.current, n);
        const body = await shrinkPhoto(file);
        const { error } = await retry(() => supabase.storage.from("driver-uploads").upload(path, body, { contentType: "image/jpeg" }),
          (e) => /already exists|duplicate/i.test(e.message));
        // A retry after a lost response finds the object already stored.
        if (error && !/already exists|duplicate/i.test(error.message)) throw new Error(`Photo upload failed: ${error.message}`);
        paths.push(path);
      }
      const pos = await new Promise<GeolocationPosition | null>((resolve) => {
        if (!("geolocation" in navigator)) { resolve(null); return; }
        navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
      });
      const client = supabase as unknown as RpcClient;
      const { data, error } = await retry(() => client.rpc("driver_submit_vehicle_check", {
        p_request_id: requestId.current,
        p_items: buildItems(answers),
        p_vehicle_id: vehicleId,
        p_odometer: odo,
        p_notes: notes.trim() || null,
        p_photos: paths,
        p_lat: pos?.coords.latitude ?? null,
        p_lng: pos?.coords.longitude ?? null,
        p_checked_at: new Date().toISOString(),
        p_checklist_version: CHECKLIST_VERSION,
        p_declaration: declaration,
        p_signature: padRef.current?.toDataURL() ?? null,
      }) as PromiseLike<{ data: unknown; error: { message: string } | null }>, (e) => /^[A-Z_]+$/.test(e.message) || /MV4/.test(e.message));
      if (error) throw new Error(checkErrorMessage(error));
      const result = (data ?? {}) as { critical_defect?: boolean };
      setDone({ critical: Boolean(result.critical_defect), fails: fails.length });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not submit the check");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Movido Checks · DVSA daily walkaround</p>
            <p className="text-lg font-semibold font-mono">{vehicle ? `${vehicle.registration ?? vehicle.vehicle_id}` : `Vehicle #${vehicleId}`}</p>
          </div>
          <span className="text-xs rounded-full border border-border px-2 py-0.5 font-mono">{answered}/{DVSA_CHECKLIST.length}</span>
        </div>
        <div className="h-1.5 rounded-full bg-muted overflow-hidden" aria-hidden>
          <div className={`h-full ${critical ? "bg-red-500" : fails.length ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${(answered / DVSA_CHECKLIST.length) * 100}%` }} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="check-odo">Odometer (miles)</Label>
          <Input id="check-odo" inputMode="numeric" value={odometer} onChange={(e) => setOdometer(e.target.value)} placeholder="e.g. 250100" />
        </div>
        <Button variant="outline" className="w-full" onClick={allRemainingPass}>Mark all unanswered as pass</Button>
      </div>

      {critical && (
        <div role="alert" className="rounded-xl border border-red-500/50 bg-red-500/10 p-4 flex gap-3">
          <ShieldAlert className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-red-500">Safety critical defect</p>
            <p className="text-sm">Do not drive until the office confirms the defect is rectified.</p>
          </div>
        </div>
      )}

      {GROUPS.map((group) => (
        <section key={group} className="rounded-xl border border-border bg-card divide-y divide-border">
          <h3 className="px-4 py-3 text-sm font-semibold">{GROUP_LABEL[group]}</h3>
          {DVSA_CHECKLIST.filter((i) => i.group === group).map((item) => {
            const a = answers[item.key];
            return (
              <div key={item.key} className={`p-4 space-y-2 ${a?.status === "fail" ? (item.critical ? "bg-red-500/5" : "bg-amber-500/5") : ""}`}>
                <div>
                  <p className="text-sm font-medium">
                    {item.label}{item.critical && <span className="ml-1.5 text-[10px] uppercase tracking-wide text-red-500">critical</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">{item.hint}</p>
                </div>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={item.label}>
                  {(["pass", "fail", "na"] as CheckStatus[]).map((s) => (
                    <button key={s} type="button" role="radio" aria-checked={a?.status === s} onClick={() => setStatus(item.key, s)}
                      className={`h-11 rounded-lg border text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        a?.status === s
                          ? s === "pass" ? "border-green-500 bg-green-500/15 text-green-500" : s === "fail" ? "border-red-500 bg-red-500/15 text-red-500" : "border-foreground/40 bg-muted"
                          : "border-border hover:border-primary/50"}`}>
                      {s === "pass" ? "Pass" : s === "fail" ? "Defect" : "N/A"}
                    </button>
                  ))}
                </div>
                {a?.status === "fail" && (
                  <Textarea aria-label={`What is wrong with ${item.label}`} rows={2} maxLength={500} value={a.note}
                    onChange={(e) => setNote(item.key, e.target.value)} placeholder="Describe the defect" />
                )}
              </div>
            );
          })}
        </section>
      ))}

      <div className="rounded-xl border border-border bg-card p-4 space-y-4">
        <div className="space-y-2">
          <Label className="flex items-center gap-2"><Camera className="w-4 h-4" />Defect photos ({photos.length}/{MAX_PHOTOS})</Label>
          {photos.length > 0 && (
            <div className="grid grid-cols-4 gap-2">
              {previews.map((u, i) => (
                <div key={u} className="relative">
                  <img src={u} alt={`Defect photo ${i + 1}`} className="h-20 w-full rounded-lg border border-border object-cover" />
                  <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}
                    className="absolute top-1 right-1 rounded-full bg-background/90 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          )}
          {photos.length < MAX_PHOTOS && (
            <label className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-primary/50 text-sm font-medium text-primary hover:bg-primary/5 focus-within:ring-2 focus-within:ring-primary">
              <Camera className="w-4 h-4" />Take or add a photo
              <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Add defect photo"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) setPhotos((p) => [...p, f].slice(0, MAX_PHOTOS)); e.target.value = ""; }} />
            </label>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="check-notes">Other notes (optional)</Label>
          <Textarea id="check-notes" rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>

      <div className="rounded-xl border border-primary/40 bg-card p-4 space-y-4">
        <h3 className="font-semibold">Driver declaration</h3>
        <label className="flex items-start gap-3 text-sm leading-relaxed cursor-pointer">
          <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[var(--primary)]" checked={declaration} onChange={(e) => setDeclaration(e.target.checked)} />
          <span>{DECLARATION_TEXT}</span>
        </label>
        <SignaturePad ref={padRef} label="Driver signature" ariaLabel="Driver signature pad" onChange={setHasSignature} />
      </div>

      {fails.length > 0 && !critical && (
        <p className="flex items-center gap-2 text-sm text-amber-500"><TriangleAlert className="w-4 h-4" />{fails.length} defect{fails.length === 1 ? "" : "s"} will be reported to the office.</p>
      )}
      <div className="grid grid-cols-2 gap-2 pb-6">
        <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
        <Button onClick={() => void submit()} disabled={saving} variant={critical ? "destructive" : "default"}>
          {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}Submit check
        </Button>
      </div>
    </div>
  );
}
