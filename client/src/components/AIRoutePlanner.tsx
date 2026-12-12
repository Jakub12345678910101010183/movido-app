/**
 * AI Route Planner Component
 * MIGRATED: Google Maps → TomTom, tRPC → Supabase + TomTom APIs
 *
 * Features:
 * - Postcode/address search with TomTom geocoding
 * - Interactive TomTom map with markers
 * - TSP optimization with TomTom HGV routing
 * - Truck routing with vehicle height/weight (TomTom) and Clean Air Zone notices
 * - Route drawing on map
 * - Save to Jobs (Supabase)
 * - Drag & drop waypoint reordering
 */

import { useState, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Brain, MapPin, Plus, Trash2, Play, Loader2, AlertTriangle, Save,
  Smartphone, Route, Navigation, Zap, GripVertical, X, ChevronRight,
} from "lucide-react";
import { TomTomMap, tomtomGeocode, tomtomCalculateRoute, type MapMarker, type MapRoute } from "@/components/TomTomMap";
import { escapeHtml } from "@/lib/html";
import { CLEAN_AIR_ZONES } from "@/lib/cleanAirZones";
import { useJobs } from "@/hooks/useSupabaseData";

import { useAppSettings } from "@/hooks/useAppSettings";
import { toast } from "sonner";

// ============================================
// Types
// ============================================

interface Waypoint {
  id: string;
  address: string;
  postcode?: string;
  lat: number;
  lng: number;
  type: "pickup" | "delivery" | "waypoint";
}

interface RouteAlert {
  type: "caz_zone";
  severity: "warning" | "critical";
  location: string;
  details: string;
  lat: number;
  lng: number;
}

interface OptimizedResult {
  sequence: number[];
  totalDistance: number;
  totalDuration: number;
  distanceSaved: number;
  fuelSaved: number;
  alerts: RouteAlert[];
  routePoints: Array<{ lat: number; lng: number }>;
}

interface AIRoutePlannerProps {
  open: boolean;
  onClose: () => void;
  onSaveJob?: () => void;
}

// Low bridges and weight limits are handled by TomTom truck routing, which
// receives the vehicle height and weight.

// Haversine distance in metres
function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function checkRouteAlerts(waypoints: Waypoint[]): RouteAlert[] {
  const alerts: RouteAlert[] = [];

  for (const wp of waypoints) {
    for (const caz of CLEAN_AIR_ZONES) {
      const dist = haversine(wp.lat, wp.lng, caz.lat, caz.lng);
      if (dist < caz.radius) {
        alerts.push({
          type: "caz_zone", severity: "warning", lat: caz.lat, lng: caz.lng,
          location: caz.name, details: "Stop is inside or near a charging zone. Check your vehicle's status on GOV.UK",
        });
      }
    }
  }

  // Deduplicate by location name
  const seen = new Set<string>();
  return alerts.filter((a) => { if (seen.has(a.location)) return false; seen.add(a.location); return true; });
}

// Simple nearest-neighbour TSP
function nearestNeighbourTSP(waypoints: Waypoint[]): number[] {
  if (waypoints.length <= 2) return waypoints.map((_, i) => i);
  const n = waypoints.length;
  const visited = new Set<number>();
  const sequence: number[] = [0];
  visited.add(0);

  while (sequence.length < n) {
    const last = waypoints[sequence[sequence.length - 1]];
    let nearest = -1;
    let nearestDist = Infinity;
    for (let i = 0; i < n; i++) {
      if (visited.has(i)) continue;
      const d = haversine(last.lat, last.lng, waypoints[i].lat, waypoints[i].lng);
      if (d < nearestDist) { nearestDist = d; nearest = i; }
    }
    if (nearest >= 0) { sequence.push(nearest); visited.add(nearest); }
  }
  return sequence;
}

// ============================================
// Component
// ============================================

export function AIRoutePlanner({ open, onClose, onSaveJob }: AIRoutePlannerProps) {
  const [waypoints, setWaypoints] = useState<Waypoint[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimized, setOptimized] = useState<OptimizedResult | null>(null);
  const [waypointType, setWaypointType] = useState<"pickup" | "delivery" | "waypoint">("delivery");
  const [vehicleHeight, setVehicleHeight] = useState(4.95);
  const [vehicleWeight, setVehicleWeight] = useState(44);
  const [vehicleWidth, setVehicleWidth] = useState(2.55);   // metres, UK maximum
  const [vehicleLength, setVehicleLength] = useState(16.5); // metres, UK articulated maximum
  const [customerName, setCustomerName] = useState("");

  /** Hand the optimised stop order to a navigation app (Google Maps directions). */
  const exportToNavigation = () => {
    if (!optimized || waypoints.length < 2) return;
    const ordered = optimized.sequence.map((i) => waypoints[i]).filter(Boolean);
    const coord = (w: Waypoint) => `${w.lat},${w.lng}`;
    const params = new URLSearchParams({
      api: "1",
      origin: coord(ordered[0]),
      destination: coord(ordered[ordered.length - 1]),
      travelmode: "driving",
    });
    const middle = ordered.slice(1, -1).map(coord);
    if (middle.length) params.set("waypoints", middle.join("|"));
    window.open(`https://www.google.com/maps/dir/?${params.toString()}`, "_blank", "noopener,noreferrer");
  };
  const [isSaving, setIsSaving] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const { create: createJob, generateReference } = useJobs();
  const { settings } = useAppSettings();

  // ============================================
  // Map markers & routes for TomTomMap
  // ============================================

  const mapMarkers = useMemo<MapMarker[]>(() => {
    const markers: MapMarker[] = [];
    waypoints.forEach((wp, idx) => {
      const seqNum = optimized ? optimized.sequence.indexOf(idx) + 1 : idx + 1;
      markers.push({
        id: wp.id, lat: wp.lat, lng: wp.lng, label: String(seqNum),
        type: wp.type === "pickup" ? "pickup" : wp.type === "delivery" ? "delivery" : "waypoint",
        popup: `<strong>${escapeHtml(wp.address)}</strong><br/>${wp.type} ${wp.postcode ? `• ${escapeHtml(wp.postcode)}` : ""}`,
      });
    });
    if (optimized?.alerts) {
      optimized.alerts.forEach((a, i) => {
        markers.push({
          id: `alert-${i}`, lat: a.lat, lng: a.lng,
          type: "caz",
          popup: `<strong>⚠ ${escapeHtml(a.location)}</strong><br/>${escapeHtml(a.details)}`,
        });
      });
    }
    return markers;
  }, [waypoints, optimized]);

  const mapRoutes = useMemo<MapRoute[]>(() => {
    if (!optimized?.routePoints?.length) return [];
    return [{ points: optimized.routePoints, color: "#00FFD4", width: 4 }];
  }, [optimized]);

  // ============================================
  // Search (TomTom Geocoding)
  // ============================================

  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const result = await tomtomGeocode(searchQuery);
      if (!result) { toast.error("Could not find location. Try a different address."); return; }

      setWaypoints((prev) => [...prev, {
        id: `wp-${Date.now()}`, address: result.formattedAddress,
        postcode: result.postcode, lat: result.lat, lng: result.lng, type: waypointType,
      }]);
      setSearchQuery("");
      setOptimized(null);
      toast.success(`Added: ${result.formattedAddress}`);
    } catch { toast.error("Geocoding failed"); }
    finally { setIsSearching(false); }
  }, [searchQuery, waypointType]);

  // ============================================
  // Optimize (TomTom HGV Routing)
  // ============================================

  const handleOptimize = useCallback(async () => {
    if (waypoints.length < 2) { toast.error("Add at least 2 waypoints"); return; }
    setIsOptimizing(true);
    try {
      // 1) TSP ordering
      const sequence = nearestNeighbourTSP(waypoints);
      const ordered = sequence.map((i) => waypoints[i]);

      // 2) Estimated saving: straight-line length of the stops in the order
      // they were entered versus in the optimised order. Comparing the road
      // distance with a straight line would always show no saving.
      const straightLength = (list: typeof waypoints) => {
        let d = 0;
        for (let i = 0; i < list.length - 1; i++) d += haversine(list[i].lat, list[i].lng, list[i + 1].lat, list[i + 1].lng);
        return d;
      };
      const estimatedSaving = Math.max(0, straightLength(waypoints) - straightLength(ordered));

      // 3) TomTom HGV routing with retry logic for Navigator lock timeout
      let routeResult = null;
      let retryCount = 0;
      const maxRetries = 3;

      while (retryCount < maxRetries && !routeResult) {
        try {
          // Add delay before request to avoid lock conflicts
          if (retryCount > 0) {
            await new Promise(resolve => setTimeout(resolve, 1500 * (retryCount + 1)));
            toast.info(`Retrying route optimisation (attempt ${retryCount + 1}/${maxRetries})`);
          } else {
            // Initial small delay to ensure TomTom SDK is ready
            await new Promise(resolve => setTimeout(resolve, 300));
          }

          routeResult = await tomtomCalculateRoute(
            ordered.map((w) => ({ lat: w.lat, lng: w.lng })),
            { travelMode: "truck", vehicleHeight, vehicleWeight: vehicleWeight * 1000, vehicleWidth, vehicleLength, traffic: true }
          );
          break;
        } catch (err: any) {
          if (err?.message?.includes('Navigator') || err?.message?.includes('timeout')) {
            retryCount++;
            if (retryCount >= maxRetries) {
              console.error("[AIRoutePlanner] Navigator lock timeout after retries:", err);
              // Continue with fallback
            } else {
              continue;
            }
          } else {
            throw err;
          }
        }
      }

      // 4) Check for HGV alerts
      const alerts = checkRouteAlerts(ordered);

      if (routeResult) {
        const distanceSaved = estimatedSaving;
        const fuelSaved = (distanceSaved / 1609.34) * settings.hgv_litres_per_mile * settings.diesel_price_per_litre;

        setOptimized({
          sequence, totalDistance: routeResult.distance, totalDuration: routeResult.duration,
          distanceSaved, fuelSaved, alerts, routePoints: routeResult.points,
        });

        if (alerts.filter((a) => a.severity === "critical").length > 0) {
          toast.warning("Critical alerts on route!");
        }
        toast.success(distanceSaved > 160
          ? `Route optimised: about ${(distanceSaved / 1609.34).toFixed(1)} miles shorter than the order you entered`
          : "Route optimised");
      } else {
        // Fallback: use haversine estimates if TomTom API fails
        let totalDist = 0;
        for (let i = 0; i < ordered.length - 1; i++) {
          totalDist += haversine(ordered[i].lat, ordered[i].lng, ordered[i + 1].lat, ordered[i + 1].lng);
        }
        setOptimized({
          sequence, totalDistance: totalDist, totalDuration: totalDist / 15, // ~15m/s avg
          distanceSaved: estimatedSaving, fuelSaved: 0, alerts, routePoints: [],
        });
        toast.success("Route optimised with estimated distances (TomTom routing is temporarily unavailable)");
      }
    } catch (err) {
      console.error("[AIRoutePlanner] Optimize error:", err);
      toast.error("Failed to optimise the route. Please try again in a moment.");
    } finally { setIsOptimizing(false); }
  }, [waypoints, vehicleHeight, vehicleWeight, vehicleWidth, vehicleLength]);

  // ============================================
  // Save Job (Supabase)
  // ============================================

  const handleSaveJob = useCallback(async () => {
    if (!optimized || waypoints.length < 2 || !customerName.trim()) {
      toast.error(!customerName.trim() ? "Enter a customer name" : "Optimise the route first");
      return;
    }
    setIsSaving(true);
    try {
      const ref = await generateReference();
      const ordered = optimized.sequence.map((i) => waypoints[i]);
      const pickup = ordered[0];
      const delivery = ordered[ordered.length - 1];

      await createJob({
        reference: ref, customer: customerName, status: "pending", priority: "medium",
        pickup_address: pickup.address, pickup_lat: pickup.lat, pickup_lng: pickup.lng,
        delivery_address: delivery.address, delivery_lat: delivery.lat, delivery_lng: delivery.lng,
        eta: new Date(Date.now() + optimized.totalDuration * 1000).toISOString(),
      });

      toast.success(`Job ${ref} created!`);
      onSaveJob?.();
      setWaypoints([]); setOptimized(null); setCustomerName("");
      onClose();
    } catch (err: any) { toast.error(`Failed: ${err.message}`); }
    finally { setIsSaving(false); }
  }, [optimized, waypoints, customerName, createJob, generateReference, onSaveJob, onClose]);

  // ============================================
  // Drag & Drop
  // ============================================

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === dropIndex) { setDraggedIndex(null); setDragOverIndex(null); return; }
    const next = [...waypoints];
    const [dragged] = next.splice(draggedIndex, 1);
    next.splice(dropIndex, 0, dragged);
    setWaypoints(next); setOptimized(null); setDraggedIndex(null); setDragOverIndex(null);
  };

  // ============================================
  // Helpers
  // ============================================

  const fmt = {
    dist: (m: number) => `${(m / 1609.34).toFixed(1)} mi`,
    time: (s: number) => { const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); return h > 0 ? `${h}h ${m}m` : `${m}m`; },
  };

  // ============================================
  // Render
  // ============================================

  if (!open) return null;

  return (
    <>
      {/* Full-screen overlay */}
      <div
        className="rp-shell"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 60,
          display: "flex",
          background: "#07070f",
          animation: "rp-in 0.28s cubic-bezier(0.16,1,0.3,1)",
          fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        }}
      >
        {/* ── LEFT PANEL ── */}
        <div
          className="rp-left"
          style={{
            width: "380px",
            flexShrink: 0,
            borderRight: "1px solid rgba(255,255,255,0.07)",
            background: "linear-gradient(180deg, #09090f, #0c0c18)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: "16px 20px",
              borderBottom: "1px solid rgba(255,255,255,0.07)",
              background: "linear-gradient(180deg, rgba(6,182,212,0.07), transparent)",
              display: "flex",
              alignItems: "center",
              gap: "12px",
              flexShrink: 0,
            }}
          >
            <div
              style={{
                width: "38px", height: "38px", borderRadius: "11px",
                background: "linear-gradient(135deg, #06b6d4, #6366f1)",
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: "0 0 18px rgba(6,182,212,0.4)", flexShrink: 0,
              }}
            >
              <Brain className="w-4.5 h-4.5 text-white" style={{ width: 18, height: 18 }} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: "15px", fontWeight: 700, color: "#fff" }}>Route Planner</div>
              <div style={{ fontSize: "11.5px", color: "rgba(6,182,212,0.8)", marginTop: "1px" }}>
                TomTom HGV · Stop ordering · Live map
              </div>
            </div>
            <button
              onClick={onClose}
              style={{
                padding: "6px", background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.08)", borderRadius: "8px",
                color: "rgba(255,255,255,0.5)", cursor: "pointer", display: "flex",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.1)"; e.currentTarget.style.color = "#fff"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.05)"; e.currentTarget.style.color = "rgba(255,255,255,0.5)"; }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search */}
          <div style={{ padding: "14px 16px", borderBottom: "1px solid rgba(255,255,255,0.06)", flexShrink: 0 }}>
            <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
              <input
                placeholder="Enter postcode or address..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                style={{
                  flex: 1, padding: "9px 12px", background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px",
                  color: "#fff", fontSize: "13px", outline: "none", fontFamily: "inherit",
                }}
                onFocus={(e) => (e.currentTarget.style.borderColor = "rgba(6,182,212,0.5)")}
                onBlur={(e) => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)")}
              />
              <button
                onClick={handleSearch}
                disabled={isSearching || !searchQuery.trim()}
                style={{
                  width: "36px", height: "36px", flexShrink: 0, borderRadius: "8px",
                  background: searchQuery.trim() ? "linear-gradient(135deg,#06b6d4,#6366f1)" : "rgba(255,255,255,0.06)",
                  border: "none", color: "#fff", cursor: searchQuery.trim() ? "pointer" : "default",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}
              >
                {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              </button>
            </div>
            <Select value={waypointType} onValueChange={(v) => setWaypointType(v as any)}>
              <SelectTrigger className="w-full h-8 text-xs bg-transparent border-white/10 text-white/70"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pickup">🟢 Pickup Point</SelectItem>
                <SelectItem value="delivery">🟡 Delivery Point</SelectItem>
                <SelectItem value="waypoint">🔵 Waypoint</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Waypoints list */}
          <div style={{ flex: 1, overflowY: "auto", padding: "12px 16px", scrollbarWidth: "thin", scrollbarColor: "rgba(6,182,212,0.2) transparent" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
              <span style={{ fontSize: "11px", fontWeight: 600, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "1px" }}>
                Waypoints ({waypoints.length})
              </span>
              {waypoints.length > 0 && (
                <button onClick={() => { setWaypoints([]); setOptimized(null); }}
                  style={{ fontSize: "11px", color: "rgba(255,100,100,0.7)", background: "none", border: "none", cursor: "pointer", fontFamily: "inherit" }}>
                  Clear all
                </button>
              )}
            </div>

            {waypoints.length === 0 ? (
              <div style={{ textAlign: "center", padding: "32px 0", color: "rgba(255,255,255,0.2)" }}>
                <MapPin style={{ width: 32, height: 32, margin: "0 auto 8px", opacity: 0.3 }} />
                <p style={{ fontSize: "13px" }}>No waypoints yet</p>
                <p style={{ fontSize: "11px", marginTop: "4px" }}>Search a postcode or address above</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                {waypoints.map((wp, index) => {
                  const displayIdx = optimized ? optimized.sequence.indexOf(index) + 1 : index + 1;
                  const typeColor = wp.type === "pickup" ? "#22c55e" : wp.type === "delivery" ? "#f59e0b" : "#6366f1";
                  return (
                    <div
                      key={wp.id} draggable
                      onDragStart={() => setDraggedIndex(index)}
                      onDragOver={(e) => { e.preventDefault(); if (draggedIndex !== index) setDragOverIndex(index); }}
                      onDragLeave={() => setDragOverIndex(null)}
                      onDrop={(e) => handleDrop(e, index)}
                      onDragEnd={() => { setDraggedIndex(null); setDragOverIndex(null); }}
                      style={{
                        display: "flex", alignItems: "center", gap: "8px", padding: "9px 11px",
                        background: draggedIndex === index ? "rgba(99,102,241,0.12)" : dragOverIndex === index ? "rgba(6,182,212,0.08)" : "rgba(255,255,255,0.04)",
                        border: `1px solid ${dragOverIndex === index ? "rgba(6,182,212,0.35)" : "rgba(255,255,255,0.07)"}`,
                        borderRadius: "9px", cursor: "grab", transition: "all 0.15s",
                        opacity: draggedIndex === index ? 0.5 : 1,
                      }}
                    >
                      <GripVertical style={{ width: 14, height: 14, color: "rgba(255,255,255,0.25)", flexShrink: 0 }} />
                      <div style={{
                        width: "24px", height: "24px", borderRadius: "50%", flexShrink: 0,
                        background: typeColor, display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: "11px", fontWeight: 700, color: "#000",
                      }}>{displayIdx}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: "12.5px", color: "#fff", fontWeight: 500, margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{wp.address}</p>
                        <p style={{ fontSize: "10.5px", color: "rgba(255,255,255,0.3)", margin: "1px 0 0", textTransform: "capitalize" }}>{wp.type}{wp.postcode ? ` · ${wp.postcode}` : ""}</p>
                      </div>
                      <button
                        onClick={() => { setWaypoints((p) => p.filter((w) => w.id !== wp.id)); setOptimized(null); }}
                        style={{ background: "none", border: "none", color: "rgba(255,100,100,0.5)", cursor: "pointer", padding: "2px", display: "flex" }}
                        onMouseEnter={(e) => (e.currentTarget.style.color = "rgba(255,100,100,0.9)")}
                        onMouseLeave={(e) => (e.currentTarget.style.color = "rgba(255,100,100,0.5)")}
                      >
                        <Trash2 style={{ width: 13, height: 13 }} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* HGV Constraints */}
          <div style={{ padding: "12px 16px", borderTop: "1px solid rgba(255,255,255,0.06)", flexShrink: 0 }}>
            <p style={{ fontSize: "10px", fontWeight: 600, color: "rgba(255,255,255,0.28)", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "8px" }}>HGV Constraints</p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              <div>
                <Label style={{ fontSize: "11px", color: "rgba(255,255,255,0.4)" }}>Height (m)</Label>
                <Input type="number" step="0.1" value={vehicleHeight} onChange={(e) => setVehicleHeight(parseFloat(e.target.value) || 4.95)}
                  className="h-8 mt-1 bg-white/5 border-white/10 text-white text-sm" />
              </div>
              <div>
                <Label style={{ fontSize: "11px", color: "rgba(255,255,255,0.4)" }}>Weight (t)</Label>
                <Input type="number" step="1" value={vehicleWeight} onChange={(e) => setVehicleWeight(parseFloat(e.target.value) || 44)}
                  className="h-8 mt-1 bg-white/5 border-white/10 text-white text-sm" />
              </div>
              <div>
                <Label style={{ fontSize: "11px", color: "rgba(255,255,255,0.4)" }}>Width (m)</Label>
                <Input type="number" step="0.01" value={vehicleWidth} onChange={(e) => setVehicleWidth(parseFloat(e.target.value) || 2.55)}
                  className="h-8 mt-1 bg-white/5 border-white/10 text-white text-sm" />
              </div>
              <div>
                <Label style={{ fontSize: "11px", color: "rgba(255,255,255,0.4)" }}>Length (m)</Label>
                <Input type="number" step="0.1" value={vehicleLength} onChange={(e) => setVehicleLength(parseFloat(e.target.value) || 16.5)}
                  className="h-8 mt-1 bg-white/5 border-white/10 text-white text-sm" />
              </div>
            </div>
          </div>

          {/* Results */}
          {optimized && (
            <div style={{ padding: "12px 16px", borderTop: "1px solid rgba(34,197,94,0.2)", background: "rgba(34,197,94,0.05)", flexShrink: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "10px" }}>
                <Zap style={{ width: 14, height: 14, color: "#22c55e" }} />
                <span style={{ fontSize: "12px", fontWeight: 600, color: "#22c55e" }}>Route optimised</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px", textAlign: "center", marginBottom: "10px" }}>
                {[
                  { label: "Distance", val: fmt.dist(optimized.totalDistance) },
                  { label: "Duration", val: fmt.time(optimized.totalDuration) },
                  { label: "Est. fuel saved", val: `£${optimized.fuelSaved.toFixed(0)}` },
                ].map((s) => (
                  <div key={s.label} style={{ background: "rgba(34,197,94,0.08)", borderRadius: "7px", padding: "6px 4px" }}>
                    <p style={{ fontSize: "9.5px", color: "rgba(255,255,255,0.35)", marginBottom: "2px" }}>{s.label}</p>
                    <p style={{ fontSize: "13px", fontWeight: 700, color: "#22c55e", fontFamily: "monospace" }}>{s.val}</p>
                  </div>
                ))}
              </div>
              <input
                placeholder="Customer name (e.g. Tesco Distribution)"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                style={{
                  width: "100%", padding: "8px 10px", background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.1)", borderRadius: "7px",
                  color: "#fff", fontSize: "12.5px", outline: "none", fontFamily: "inherit", boxSizing: "border-box",
                }}
              />
            </div>
          )}

          {/* Alerts */}
          {optimized?.alerts && optimized.alerts.length > 0 && (
            <div style={{ padding: "10px 16px", borderTop: "1px solid rgba(245,158,11,0.2)", background: "rgba(245,158,11,0.05)", flexShrink: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: "5px", marginBottom: "7px" }}>
                <AlertTriangle style={{ width: 13, height: 13, color: "#f59e0b" }} />
                <span style={{ fontSize: "11.5px", fontWeight: 600, color: "#f59e0b" }}>Route Alerts ({optimized.alerts.length})</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "5px", maxHeight: "100px", overflowY: "auto" }}>
                {optimized.alerts.map((a, i) => (
                  <div key={i} style={{
                    fontSize: "11px", padding: "6px 8px", borderRadius: "6px",
                    background: a.severity === "critical" ? "rgba(239,68,68,0.12)" : "rgba(245,158,11,0.12)",
                    color: a.severity === "critical" ? "#f87171" : "#fbbf24",
                    border: `1px solid ${a.severity === "critical" ? "rgba(239,68,68,0.2)" : "rgba(245,158,11,0.2)"}`,
                  }}>
                    <strong>{a.location}</strong><br />{a.details}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div style={{ padding: "12px 16px 18px", borderTop: "1px solid rgba(255,255,255,0.06)", flexShrink: 0, display: "flex", flexDirection: "column", gap: "8px" }}>
            {!optimized ? (
              <button
                onClick={handleOptimize}
                disabled={isOptimizing || waypoints.length < 2}
                style={{
                  width: "100%", padding: "11px", borderRadius: "9px", border: "none",
                  background: waypoints.length >= 2 ? "linear-gradient(135deg,#06b6d4,#6366f1)" : "rgba(255,255,255,0.07)",
                  color: waypoints.length >= 2 ? "#fff" : "rgba(255,255,255,0.25)",
                  fontSize: "13px", fontWeight: 600, cursor: waypoints.length >= 2 ? "pointer" : "default",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: "7px",
                  fontFamily: "inherit", boxShadow: waypoints.length >= 2 ? "0 4px 18px rgba(6,182,212,0.35)" : "none",
                  transition: "all 0.2s",
                }}
              >
                {isOptimizing
                  ? <><Loader2 className="w-4 h-4 animate-spin" />Optimising route...</>
                  : <><Play className="w-4 h-4" />Optimise Route</>}
              </button>
            ) : (
              <>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button onClick={() => setOptimized(null)}
                    style={{ flex: 1, padding: "9px", borderRadius: "8px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.7)", fontSize: "12.5px", cursor: "pointer", fontFamily: "inherit" }}>
                    Reset
                  </button>
                  <button onClick={exportToNavigation} title="Open the optimised sequence in Google Maps"
                    style={{ flex: 1, padding: "9px", borderRadius: "8px", background: "rgba(99,102,241,0.12)", border: "1px solid rgba(99,102,241,0.25)", color: "#a5b4fc", fontSize: "12.5px", cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: "5px" }}>
                    <Smartphone className="w-3.5 h-3.5" />Open in Maps
                  </button>
                </div>
                <button
                  onClick={handleSaveJob}
                  disabled={isSaving || !customerName.trim()}
                  style={{
                    width: "100%", padding: "11px", borderRadius: "9px", border: "none",
                    background: customerName.trim() ? "linear-gradient(135deg,#22c55e,#16a34a)" : "rgba(255,255,255,0.07)",
                    color: customerName.trim() ? "#fff" : "rgba(255,255,255,0.25)",
                    fontSize: "13px", fontWeight: 600, cursor: customerName.trim() ? "pointer" : "default",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: "7px",
                    fontFamily: "inherit", boxShadow: customerName.trim() ? "0 4px 18px rgba(34,197,94,0.3)" : "none",
                    transition: "all 0.2s",
                  }}
                >
                  {isSaving ? <><Loader2 className="w-4 h-4 animate-spin" />Saving...</> : <><Save className="w-4 h-4" />Confirm & Save Job</>}
                </button>
              </>
            )}
          </div>
        </div>

        {/* ── RIGHT PANEL — TomTom Map (full height) ── */}
        <div className="rp-map" style={{ flex: 1, position: "relative", overflow: "hidden" }}>
          <TomTomMap
            style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
            initialCenter={{ lat: 52.5, lng: -1.5 }}
            initialZoom={6}
            markers={mapMarkers}
            routes={mapRoutes}
            mapStyle="night"
          />

          {/* Breadcrumb top-left */}
          <div style={{
            position: "absolute", top: 16, left: 16,
            display: "flex", alignItems: "center", gap: "6px",
            background: "rgba(7,7,15,0.85)", backdropFilter: "blur(8px)",
            border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px",
            padding: "7px 12px", fontSize: "12px", color: "rgba(255,255,255,0.6)",
          }}>
            <span>Dispatch</span>
            <ChevronRight style={{ width: 12, height: 12, opacity: 0.4 }} />
            <span style={{ color: "#22d3ee" }}>Route Planner</span>
          </div>

          {/* Legend top-right */}
          <div style={{
            position: "absolute", top: 16, right: 16,
            background: "rgba(7,7,15,0.85)", backdropFilter: "blur(8px)",
            border: "1px solid rgba(255,255,255,0.1)", borderRadius: "10px",
            padding: "10px 14px",
          }}>
            <p style={{ fontSize: "10px", fontWeight: 600, color: "rgba(255,255,255,0.3)", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "7px" }}>Legend</p>
            {[
              { color: "#22c55e", label: "Pickup" },
              { color: "#f59e0b", label: "Delivery" },
              { color: "#6366f1", label: "Waypoint" },
            ].map((l) => (
              <div key={l.label} style={{ display: "flex", alignItems: "center", gap: "7px", marginBottom: "5px", fontSize: "12px", color: "rgba(255,255,255,0.55)" }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: l.color, flexShrink: 0 }} />
                {l.label}
              </div>
            ))}
            <div style={{ display: "flex", alignItems: "center", gap: "7px", fontSize: "12px", color: "rgba(255,255,255,0.55)" }}>
              <AlertTriangle style={{ width: 11, height: 11, color: "#f59e0b", flexShrink: 0 }} />Clean Air Zone
            </div>
          </div>

          {/* Route summary bar bottom */}
          {optimized && (
            <div className="rp-summary" style={{
              position: "absolute", bottom: 20, left: "50%", transform: "translateX(-50%)",
              background: "rgba(7,7,15,0.92)", backdropFilter: "blur(12px)",
              border: "1px solid rgba(34,197,94,0.25)", borderRadius: "12px",
              padding: "12px 24px", display: "flex", alignItems: "center", gap: "24px",
              animation: "rp-in 0.3s ease",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                <Route style={{ width: 15, height: 15, color: "#22d3ee" }} />
                <span style={{ fontFamily: "monospace", fontWeight: 700, color: "#fff", fontSize: "14px" }}>{fmt.dist(optimized.totalDistance)}</span>
              </div>
              <div style={{ width: 1, height: 20, background: "rgba(255,255,255,0.1)" }} />
              <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                <Navigation style={{ width: 15, height: 15, color: "#22d3ee" }} />
                <span style={{ fontFamily: "monospace", fontWeight: 700, color: "#fff", fontSize: "14px" }}>{fmt.time(optimized.totalDuration)}</span>
              </div>
              {optimized.distanceSaved > 100 && (
                <>
                  <div style={{ width: 1, height: 20, background: "rgba(255,255,255,0.1)" }} />
                  <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                    <Zap style={{ width: 15, height: 15, color: "#22c55e" }} />
                    <span style={{ fontFamily: "monospace", fontWeight: 700, color: "#22c55e", fontSize: "14px" }}>about {fmt.dist(optimized.distanceSaved)} saved</span>
                  </div>
                </>
              )}
              {optimized.alerts.length > 0 && (
                <>
                  <div style={{ width: 1, height: 20, background: "rgba(255,255,255,0.1)" }} />
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#f59e0b", fontSize: "13px" }}>
                    <AlertTriangle style={{ width: 14, height: 14 }} />
                    {optimized.alerts.length} alert{optimized.alerts.length > 1 ? "s" : ""}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <style>{`
        @keyframes rp-in {
          from { opacity: 0; transform: scale(0.98); }
          to   { opacity: 1; transform: scale(1); }
        }
        /* Phones: stack the planner above the map instead of a 380px side panel. */
        @media (max-width: 767px) {
          .rp-shell { flex-direction: column !important; overflow-y: auto !important; }
          .rp-left { width: 100% !important; border-right: none !important; border-bottom: 1px solid rgba(255,255,255,0.07); overflow: visible !important; }
          .rp-map { flex: none !important; height: 60vh; min-height: 320px; }
          .rp-summary { gap: 12px !important; padding: 10px 14px !important; max-width: calc(100% - 24px); flex-wrap: wrap; justify-content: center; }
        }
      `}</style>
    </>
  );
}
