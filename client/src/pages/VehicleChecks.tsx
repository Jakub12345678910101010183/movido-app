/**
 * Movido Checks (office): daily walkaround checks from the MOViDO Driver app
 * and the web Driver workspace. RLS limits rows to this company; result and
 * "critical" were computed by the server when the driver submitted.
 *
 *   * Open safety critical defects are shown at the top until rectified.
 *   * Office users mark defects rectified through office_rectify_vehicle_check()
 *     (name, note, time; audited). vehicle_checks has no UPDATE policy.
 *   * "Print / Save PDF" opens a DVSA style defect report record and uses the
 *     browser's print dialog (Save as PDF), no PDF library.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle, CheckCircle2, ClipboardCheck, Loader2, Printer, RefreshCw, ShieldAlert, Wrench, X,
} from "lucide-react";
import { toast } from "sonner";
import DashboardLayout from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DriverPhoto } from "@/components/DriverPhoto";
import { useAuthContext } from "@/contexts/AuthContext";
import { useDrivers, useVehicles } from "@/hooks/useSupabaseData";
import { supabase } from "@/lib/supabase";
import { CHECKLIST_VERSION, checkItemGroup, checkItemLabel, GROUP_LABEL, type CheckGroup } from "@/lib/vehicleChecklist";
import type { SupabaseClient } from "@supabase/supabase-js";

// vehicle_checks (driver app) is not in the generated table types yet.
const db = supabase as unknown as SupabaseClient;

interface CheckItem { key: string; status: "pass" | "fail" | "na"; critical: boolean; note: string | null }
interface Rectification { by_name: string; by_user: string | null; note: string | null; at: string }
interface VehicleCheck {
  id: string; driver_id: number | null; vehicle_id: number | null; result: "pass" | "fail"; items: CheckItem[];
  defects_count: number; critical_defect: boolean; odometer: number | null; notes: string | null; photos: string[]; checked_at: string;
  location_lat: number | null; location_lng: number | null;
  checklist_version: string | null; declaration_accepted: boolean | null; declaration_text: string | null; signature_url: string | null;
  driver_name: string | null; vehicle_registration: string | null;
  rectifications: Record<string, Rectification> | null; rectified_at: string | null; rectified_by_name: string | null; rectification_note: string | null;
}

const COLUMNS = "id, driver_id, vehicle_id, result, items, defects_count, critical_defect, odometer, notes, photos, checked_at, location_lat, location_lng, "
  + "checklist_version, declaration_accepted, declaration_text, signature_url, driver_name, vehicle_registration, "
  + "rectifications, rectified_at, rectified_by_name, rectification_note";
// Before the Movido Checks migration is applied the new columns do not exist yet.
const LEGACY_COLUMNS = "id, driver_id, vehicle_id, result, items, defects_count, critical_defect, odometer, notes, photos, checked_at";

const RECTIFY_ERRORS: Record<string, string> = {
  NOT_ALLOWED: "Only admins and dispatchers can rectify defects.",
  NAME_REQUIRED: "Enter the name of the person who rectified the defect.",
  CHECK_NOT_FOUND: "This check no longer exists.",
  NO_DEFECTS: "This check has no defects.",
  INVALID_ITEM: "That item is not a defect on this check.",
};

const fmt = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" });
const failsOf = (c: VehicleCheck) => (c.items ?? []).filter((i) => i.status === "fail");
const openDefects = (c: VehicleCheck) => failsOf(c).filter((i) => !c.rectifications?.[i.key]);
const isOpenCritical = (c: VehicleCheck) => c.critical_defect && !c.rectified_at;

export default function VehicleChecks() {
  const { profile } = useAuthContext();
  const { drivers } = useDrivers();
  const { vehicles } = useVehicles();
  const [checks, setChecks] = useState<VehicleCheck[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "fail" | "open">("all");
  const [printing, setPrinting] = useState<VehicleCheck | null>(null);
  const [rectifying, setRectifying] = useState<string | null>(null);
  const [focusId] = useState<string | null>(() => new URLSearchParams(window.location.search).get("check"));

  const load = useCallback(async () => {
    setLoading(true);
    let res: { data: unknown[] | null; error: unknown } = await db.from("vehicle_checks").select(COLUMNS).order("checked_at", { ascending: false }).limit(200);
    if (res.error) res = await db.from("vehicle_checks").select(LEGACY_COLUMNS).order("checked_at", { ascending: false }).limit(200);
    setLoading(false);
    if (res.error) { setError("Could not load vehicle checks."); return; }
    setError(null);
    setChecks((res.data ?? []) as unknown as VehicleCheck[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  // Live: a new check or a rectification by a colleague.
  useEffect(() => {
    const ch = supabase.channel("vehicle-checks-page")
      .on("postgres_changes", { event: "*", schema: "public", table: "vehicle_checks" }, () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [load]);

  useEffect(() => {
    if (!focusId || loading) return;
    document.getElementById(`check-${focusId}`)?.scrollIntoView({ block: "center" });
  }, [focusId, loading]);

  const name = useMemo(() => new Map(drivers.map((d) => [d.id, d.name])), [drivers]);
  const veh = useMemo(() => new Map(vehicles.map((v) => [v.id, { label: v.vehicle_id, reg: v.registration }])), [vehicles]);
  const driverOf = (c: VehicleCheck) => (c.driver_id ? name.get(c.driver_id) : undefined) ?? c.driver_name ?? (c.driver_id ? `Driver #${c.driver_id}` : "Driver removed");
  const vehicleOf = (c: VehicleCheck) => {
    const v = c.vehicle_id ? veh.get(c.vehicle_id) : undefined;
    const reg = v?.reg ?? c.vehicle_registration;
    return v ? `${v.label}${reg ? ` · ${reg}` : ""}` : reg ?? (c.vehicle_id ? `Vehicle #${c.vehicle_id}` : "Vehicle removed");
  };

  const shown = checks.filter((c) => filter === "all" || (filter === "fail" ? c.result === "fail" : openDefects(c).length > 0));
  const today = checks.filter((c) => new Date(c.checked_at).toDateString() === new Date().toDateString());
  const openCritical = checks.filter(isOpenCritical);
  const openCount = checks.filter((c) => openDefects(c).length > 0).length;

  return (
    <DashboardLayout>
      <div className="p-4 md:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><ClipboardCheck className="w-6 h-6 text-primary" />Movido Checks</h1>
            <p className="text-sm text-muted-foreground mt-1">DVSA daily walkaround checks from the driver app and web driver workspace</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant={filter === "all" ? "default" : "outline"} size="sm" onClick={() => setFilter("all")}>All</Button>
            <Button variant={filter === "fail" ? "default" : "outline"} size="sm" onClick={() => setFilter("fail")}>With defects</Button>
            <Button variant={filter === "open" ? "default" : "outline"} size="sm" onClick={() => setFilter("open")}>Open defects ({openCount})</Button>
            <Button variant="outline" size="sm" onClick={() => void load()} aria-label="Refresh"><RefreshCw className="w-4 h-4" /></Button>
          </div>
        </div>

        {openCritical.length > 0 && (
          <div role="alert" className="rounded-xl border border-red-500/60 bg-red-500/10 p-4 space-y-2">
            <p className="font-semibold text-red-400 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5" />{openCritical.length} vehicle{openCritical.length === 1 ? "" : "s"} must not be driven: safety critical defect not rectified
            </p>
            <ul className="text-sm space-y-1">
              {openCritical.slice(0, 5).map((c) => (
                <li key={c.id}>
                  <a href={`#check-${c.id}`} className="hover:underline">
                    <span className="font-mono font-medium">{vehicleOf(c)}</span>
                    <span className="text-muted-foreground"> · {driverOf(c)} · {fmt(c.checked_at)} · {openDefects(c).filter((i) => i.critical).map((i) => checkItemLabel(i.key, c.checklist_version)).join(", ")}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="card-terminal p-4"><p className="text-xs text-muted-foreground">Checks today</p><p className="stat-value">{today.length}</p></div>
          <div className="card-terminal p-4"><p className="text-xs text-muted-foreground">With defects today</p><p className="stat-value text-amber-400">{today.filter((c) => c.result === "fail").length}</p></div>
          <div className="card-terminal p-4"><p className="text-xs text-muted-foreground">Open critical (do not drive)</p><p className="stat-value text-red-400">{openCritical.length}</p></div>
          <div className="card-terminal p-4"><p className="text-xs text-muted-foreground">Open defects</p><p className="stat-value">{openCount}</p></div>
        </div>

        {loading && !checks.length ? (
          <div className="flex items-center justify-center py-16 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin mr-2" />Loading checks…</div>
        ) : error ? (
          <div className="card-terminal p-6 text-sm text-red-400">{error}</div>
        ) : !shown.length ? (
          <div className="card-terminal p-12 text-center">
            <ClipboardCheck className="w-10 h-10 mx-auto mb-3 text-muted-foreground" />
            <p className="font-semibold">{filter === "all" ? "No vehicle checks yet" : "No defects to show"}</p>
            <p className="text-sm text-muted-foreground mt-1">Drivers submit checks from the MOViDO Driver app or the web Driver workspace (Truck check).</p>
          </div>
        ) : (
          <div className="space-y-3">
            {shown.map((c) => {
              const fails = failsOf(c);
              const open = openDefects(c);
              const critical = isOpenCritical(c);
              return (
                <div key={c.id} id={`check-${c.id}`}
                  className={`card-terminal p-4 space-y-3 scroll-mt-24 ${critical ? "border-red-500/60" : open.length ? "border-amber-500/40" : ""} ${focusId === c.id ? "ring-2 ring-primary" : ""}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {critical ? <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" /> : open.length ? <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" /> : <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />}
                      <span className="font-semibold truncate">{vehicleOf(c)}</span>
                      <span className="text-sm text-muted-foreground truncate">· {driverOf(c)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`rounded-full border px-2 py-0.5 ${critical ? "border-red-500/40 text-red-400" : open.length ? "border-amber-500/40 text-amber-400" : "border-emerald-500/40 text-emerald-400"}`}>
                        {critical ? "Do not drive: critical defect" : open.length ? `${open.length} open defect${open.length === 1 ? "" : "s"}` : fails.length ? "Defects rectified" : "Pass"}
                      </span>
                      {c.checklist_version === CHECKLIST_VERSION && <span className="rounded-full border border-primary/40 text-primary px-2 py-0.5">DVSA</span>}
                      <span className="font-mono text-muted-foreground">{fmt(c.checked_at)}</span>
                    </div>
                  </div>

                  {fails.length ? (
                    <ul className="space-y-1.5 text-sm">
                      {fails.map((i) => {
                        const r = c.rectifications?.[i.key];
                        return (
                          <li key={i.key} className="flex flex-wrap gap-x-2">
                            <span className={r ? "text-muted-foreground line-through" : i.critical ? "text-red-400 font-medium" : "text-amber-400 font-medium"}>
                              {checkItemLabel(i.key, c.checklist_version)}{i.critical ? " (critical)" : ""}:
                            </span>
                            <span className="text-muted-foreground">{i.note ?? "No description"}</span>
                            {r && <span className="text-emerald-400 text-xs flex items-center gap-1"><Wrench className="w-3 h-3" />Rectified by {r.by_name}, {fmt(r.at)}{r.note ? `: ${r.note}` : ""}</span>}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}

                  <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                    {c.odometer != null ? <span className="font-mono">{c.odometer.toLocaleString()} mi</span> : null}
                    <span>{(c.items ?? []).filter((i) => i.status === "pass").length} pass · {(c.items ?? []).filter((i) => i.status === "na").length} n/a · {(c.items ?? []).length} items</span>
                    {c.signature_url ? <span>Signed by driver</span> : null}
                  </div>
                  {c.notes ? <p className="text-sm">{c.notes}</p> : null}
                  {c.photos?.length ? (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                      {c.photos.map((p, i) => <DriverPhoto key={p} path={p} alt={`Defect photo ${i + 1}`} className="w-full h-28 rounded-lg border border-border object-cover" />)}
                    </div>
                  ) : null}

                  {rectifying === c.id ? (
                    <RectifyForm check={c} defaultName={profile?.name ?? ""} onCancel={() => setRectifying(null)}
                      onDone={() => { setRectifying(null); void load(); }} />
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {open.length > 0 && (
                        <Button size="sm" variant={critical ? "destructive" : "default"} onClick={() => setRectifying(c.id)}>
                          <Wrench className="w-4 h-4 mr-1.5" />Mark rectified
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setPrinting(c)}><Printer className="w-4 h-4 mr-1.5" />Print / Save PDF</Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {printing && (
        <PrintRecord check={printing} vehicle={vehicleOf(printing)} driver={driverOf(printing)} onClose={() => setPrinting(null)} />
      )}
    </DashboardLayout>
  );
}

function RectifyForm({ check, defaultName, onCancel, onDone }: {
  check: VehicleCheck; defaultName: string; onCancel: () => void; onDone: () => void;
}) {
  const open = openDefects(check);
  const [selected, setSelected] = useState<string[]>(open.map((i) => i.key));
  const [byName, setByName] = useState(defaultName);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!byName.trim()) { toast.error("Enter who rectified the defect"); return; }
    if (!selected.length) { toast.error("Select at least one defect"); return; }
    setSaving(true);
    const { error } = await db.rpc("office_rectify_vehicle_check", {
      p_check_id: check.id, p_rectified_by_name: byName.trim(), p_note: note.trim() || null, p_item_keys: selected,
    });
    setSaving(false);
    if (error) {
      const key = Object.keys(RECTIFY_ERRORS).find((k) => error.message?.includes(k));
      toast.error(key ? RECTIFY_ERRORS[key] : "Could not save the rectification");
      return;
    }
    toast.success(selected.length === open.length ? "Defects rectified" : "Rectification saved");
    onDone();
  };

  return (
    <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-3">
      <p className="text-sm font-medium">Record rectification</p>
      <div className="space-y-1.5">
        {open.map((i) => (
          <label key={i.key} className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" className="h-4 w-4" checked={selected.includes(i.key)}
              onChange={(e) => setSelected((s) => e.target.checked ? [...s, i.key] : s.filter((k) => k !== i.key))} />
            <span className={i.critical ? "text-red-400" : ""}>{checkItemLabel(i.key, check.checklist_version)}</span>
            <span className="text-muted-foreground truncate">{i.note ?? ""}</span>
          </label>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`rect-name-${check.id}`}>Rectified by</Label>
          <Input id={`rect-name-${check.id}`} value={byName} onChange={(e) => setByName(e.target.value)} maxLength={120} placeholder="Fitter or manager name" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`rect-note-${check.id}`}>Work done</Label>
          <Textarea id={`rect-note-${check.id}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="e.g. Nearside indicator bulb replaced, tested OK" />
        </div>
      </div>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => void save()} disabled={saving}>{saving && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}Save</Button>
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={saving}>Cancel</Button>
      </div>
    </div>
  );
}

/**
 * DVSA style defect report record. Rendered in a portal next to #root so the
 * print stylesheet can hide the whole app and print only this sheet.
 */
function PrintRecord({ check, vehicle, driver, onClose }: { check: VehicleCheck; vehicle: string; driver: string; onClose: () => void }) {
  const items = check.items ?? [];
  const fails = items.filter((i) => i.status === "fail");
  const groups = useMemo(() => {
    const order = Object.keys(GROUP_LABEL) as CheckGroup[];
    const legacy = check.checklist_version !== CHECKLIST_VERSION;
    return order.map((g) => ({ g, items: items.filter((i) => (legacy ? "other" : checkItemGroup(i.key)) === g) })).filter((x) => x.items.length);
  }, [check, items]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div id="mv-check-print" className="fixed inset-0 z-[100] overflow-y-auto bg-black/70 p-4 print:p-0" role="dialog" aria-modal="true" aria-label="Vehicle check record">
      <style>{`
        #mv-check-print .sheet { font-family: "Atkinson Hyperlegible", "Lexend", Arial, sans-serif; line-height: 1.5; letter-spacing: 0.01em; }
        @media print {
          @page { size: A4; margin: 12mm; }
          body > *:not(#mv-check-print) { display: none !important; }
          html, body { background: #fff !important; height: auto !important; overflow: visible !important; }
          #mv-check-print { position: static !important; overflow: visible !important; background: #fff !important; padding: 0 !important; }
          #mv-check-print .no-print { display: none !important; }
          #mv-check-print .sheet { box-shadow: none !important; margin: 0 !important; max-width: none !important; padding: 0 !important; }
          #mv-check-print table, #mv-check-print tr, #mv-check-print .avoid-break { break-inside: avoid; page-break-inside: avoid; }
          #mv-check-print * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          #mv-check-print .sheet { font-size: 11px; line-height: 1.35; }
          #mv-check-print .ck-row { padding-top: 0; padding-bottom: 0; }
          #mv-check-print section { margin-top: 10px; }
        }
      `}</style>
      <div className="no-print mx-auto mb-3 flex max-w-[210mm] justify-end gap-2">
        <Button onClick={() => window.print()}><Printer className="w-4 h-4 mr-1.5" />Print / Save as PDF</Button>
        <Button variant="secondary" onClick={onClose} aria-label="Close"><X className="w-4 h-4" /></Button>
      </div>
      <article className="sheet mx-auto max-w-[210mm] rounded-md bg-white p-5 md:p-8 text-[13px] text-neutral-900 shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b-2 border-neutral-900 pb-3">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-neutral-600">MOVIDO CHECKS</p>
            <h2 className="text-xl font-bold">Daily walkaround check and defect report</h2>
            <p className="text-neutral-600">{check.checklist_version === CHECKLIST_VERSION ? "DVSA HGV walkaround checklist (dvsa_hgv_v1)" : "Pre start check (earlier 11 item list)"}</p>
          </div>
          <div className={`rounded border-2 px-3 py-1.5 text-center font-bold ${check.critical_defect ? "border-red-700 text-red-700" : check.result === "fail" ? "border-amber-700 text-amber-700" : "border-green-700 text-green-700"}`}>
            {check.critical_defect ? "DO NOT DRIVE" : check.result === "fail" ? "DEFECTS REPORTED" : "NIL DEFECTS"}
            {check.rectified_at && <p className="text-[11px] font-semibold text-green-700">Rectified {fmt(check.rectified_at)}</p>}
          </div>
        </header>

        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 md:grid-cols-3">
          {[
            ["Vehicle / registration", vehicle],
            ["Driver", driver],
            ["Date and time of check", fmt(check.checked_at)],
            ["Odometer", check.odometer != null ? `${check.odometer.toLocaleString()} miles` : "Not recorded"],
            ["Location", check.location_lat != null && check.location_lng != null ? `${check.location_lat.toFixed(5)}, ${check.location_lng.toFixed(5)}` : "Not recorded"],
            ["Check reference", check.id.slice(0, 8).toUpperCase()],
          ].map(([k, v]) => (
            <div key={k}><dt className="text-[11px] font-semibold text-neutral-600">{k}</dt><dd className="font-medium">{v}</dd></div>
          ))}
        </dl>

        <section className="mt-5">
          <h3 className="mb-1.5 text-sm font-bold">Defects reported ({fails.length})</h3>
          {fails.length ? (
            <table className="w-full border-collapse text-left">
              <thead><tr className="border-b border-neutral-400 text-[11px] text-neutral-600">
                <th className="py-1 pr-2">Item</th><th className="py-1 pr-2">Defect</th><th className="py-1 pr-2">Severity</th><th className="py-1">Rectification</th>
              </tr></thead>
              <tbody>
                {fails.map((i) => {
                  const r = check.rectifications?.[i.key];
                  return (
                    <tr key={i.key} className="border-b border-neutral-200 align-top">
                      <td className="py-1.5 pr-2 font-medium">{checkItemLabel(i.key, check.checklist_version)}</td>
                      <td className="py-1.5 pr-2">{i.note ?? "No description"}</td>
                      <td className={`py-1.5 pr-2 font-semibold ${i.critical ? "text-red-700" : "text-amber-700"}`}>{i.critical ? "Safety critical" : "Minor"}</td>
                      <td className="py-1.5">{r ? `${r.by_name}, ${fmt(r.at)}${r.note ? `: ${r.note}` : ""}` : "OPEN"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <p>No defects reported.</p>}
          {check.rectified_at && (
            <p className="mt-2 avoid-break">All defects rectified {fmt(check.rectified_at)} by <strong>{check.rectified_by_name ?? "office"}</strong>{check.rectification_note ? `: ${check.rectification_note}` : ""}.</p>
          )}
        </section>

        <section className="mt-5">
          <h3 className="mb-1.5 text-sm font-bold">Checklist ({items.length} items)</h3>
          <div className="grid grid-cols-1 gap-x-6 md:grid-cols-2 print:grid-cols-2">
            {groups.map(({ g, items: gi }) => (
              <div key={g} className="avoid-break mb-2">
                <p className="border-b border-neutral-300 text-[11px] font-semibold text-neutral-600">{check.checklist_version === CHECKLIST_VERSION ? GROUP_LABEL[g] : "Items"}</p>
                {gi.map((i) => (
                  <div key={i.key} className="ck-row flex justify-between gap-2 py-0.5">
                    <span>{checkItemLabel(i.key, check.checklist_version)}</span>
                    <span className={`font-semibold ${i.status === "fail" ? (i.critical ? "text-red-700" : "text-amber-700") : i.status === "pass" ? "text-green-700" : "text-neutral-500"}`}>
                      {i.status === "pass" ? "PASS" : i.status === "fail" ? "DEFECT" : "N/A"}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>

        {check.notes && <section className="mt-4 avoid-break"><h3 className="text-sm font-bold">Driver notes</h3><p>{check.notes}</p></section>}

        {check.photos?.length ? (
          <section className="mt-4 avoid-break">
            <h3 className="mb-1.5 text-sm font-bold">Photos</h3>
            <div className="grid grid-cols-4 gap-2">
              {check.photos.map((p, i) => <DriverPhoto key={p} path={p} alt={`Defect photo ${i + 1}`} className="h-32 w-full rounded border border-neutral-300 object-cover" />)}
            </div>
          </section>
        ) : null}

        <section className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 print:grid-cols-2 avoid-break">
          <div>
            <h3 className="text-sm font-bold">Driver declaration</h3>
            <p className="text-[12px]">{check.declaration_text ?? (check.declaration_accepted ? "Declaration accepted." : "No declaration recorded (check made before Movido Checks).")}</p>
            <div className="mt-2 flex h-24 items-center justify-center rounded border border-neutral-300">
              {check.signature_url ? <img src={check.signature_url} alt="Driver signature" className="max-h-20" /> : <span className="text-neutral-500">No signature recorded</span>}
            </div>
            <p className="mt-1 text-[11px] text-neutral-600">{driver} · {fmt(check.checked_at)}</p>
          </div>
          <div>
            <h3 className="text-sm font-bold">Defects rectified / vehicle safe to use</h3>
            <p className="text-[12px]">{check.rectified_at ? `Recorded by ${check.rectified_by_name ?? "office"} on ${fmt(check.rectified_at)}.` : fails.length ? "Not yet rectified." : "Not applicable: nil defects."}</p>
            <div className="mt-2 h-24 rounded border border-dashed border-neutral-300 p-1 text-[11px] text-neutral-500">Signature of person rectifying (wet signature if required)</div>
          </div>
        </section>

        <footer className="mt-6 border-t border-neutral-300 pt-2 text-[10px] text-neutral-500">
          Generated by Movido Logistics on {fmt(new Date().toISOString())}. Keep this record for at least 15 months (DVSA guide to maintaining roadworthiness).
        </footer>
      </article>
    </div>,
    document.body,
  );
}
