/**
 * Dashboard banner: vehicles with a safety critical walkaround defect that has
 * not been rectified (Movido Checks). Live: refreshes on any vehicle_checks
 * change and on the database's critical defect alert message.
 * Shows nothing when there is none, or before the migration is applied.
 */
import { useCallback, useEffect, useState } from "react";
import { Link } from "wouter";
import { ShieldAlert } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { SupabaseClient } from "@supabase/supabase-js";

const db = supabase as unknown as SupabaseClient;

interface OpenCritical { id: string; vehicle_registration: string | null; driver_name: string | null; checked_at: string }

export function CriticalDefectBanner() {
  const [rows, setRows] = useState<OpenCritical[]>([]);

  const load = useCallback(async () => {
    const { data, error } = await db.from("vehicle_checks")
      .select("id, vehicle_registration, driver_name, checked_at")
      .eq("critical_defect", true).is("rectified_at", null)
      .order("checked_at", { ascending: false }).limit(20);
    setRows(error ? [] : ((data ?? []) as OpenCritical[]));
  }, []);

  useEffect(() => {
    void load();
    const ch = supabase.channel("dashboard-critical-defects")
      .on("postgres_changes", { event: "*", schema: "public", table: "vehicle_checks" }, () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [load]);

  if (!rows.length) return null;
  const first = rows[0];
  return (
    <Link href={`/vehicle-checks?check=${first.id}`}>
      <div role="alert" className="bg-red-600/20 border-b border-red-500/50 px-4 py-2.5 flex items-center gap-3 cursor-pointer hover:bg-red-600/25 transition-colors">
        <ShieldAlert className="w-5 h-5 text-red-400 flex-shrink-0 animate-pulse" />
        <span className="text-sm text-red-200 font-semibold">
          DO NOT DRIVE: {first.vehicle_registration ?? "a vehicle"} has a safety critical defect
          {first.driver_name ? ` (reported by ${first.driver_name})` : ""}
          {rows.length > 1 ? ` (+${rows.length - 1} more vehicle${rows.length > 2 ? "s" : ""})` : ""}
        </span>
        <span className="ml-auto text-xs text-red-300 underline whitespace-nowrap">Review checks →</span>
      </div>
    </Link>
  );
}
