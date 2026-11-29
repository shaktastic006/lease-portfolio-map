import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, GeoJSON, CircleMarker, Pane, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import statesTopo from "us-atlas/states-10m.json";
import type { Lease } from "./leases";
import { STATUS, statusOf, isUnsigned } from "./status";
import { nextNotice, NO_DEADLINE, rentNow, URGENCY } from "./terms";

const RANK = { active: 0, expiring: 1, draft: 2, expired: 3 } as const;
/** Lower 48 states. */
export const US_BOUNDS = L.latLngBounds([24.4, -125.0], [49.4, -66.9]);
/** States are clickable only when zoomed out this far (closer in, a click is a click on the map). */
const STATE_CLICK_MAX_ZOOM = 7;

type StateFeature = Feature<MultiPolygon | Polygon, { name: string }>;

/** All US states from the US Atlas TopoJSON, keyed by FIPS code ("09" = Connecticut). */
export const STATES: StateFeature[] = (() => {
  const topo = statesTopo as unknown as Topology<{ states: GeometryCollection<{ name: string }> }>;
  return feature(topo, topo.objects.states).features as StateFeature[];
})();
export const stateName = (id: string) => STATES.find((f) => String(f.id) === id)?.properties.name ?? id;
export const stateBounds = (id: string) => {
  const f = STATES.find((x) => String(x.id) === id);
  return f ? L.geoJSON(f).getBounds() : US_BOUNDS;
};

/** A world-sized polygon with one state cut out, to dim everything outside it. */
function maskFor(state: StateFeature): Feature<Polygon> {
  const polys = state.geometry.type === "MultiPolygon" ? state.geometry.coordinates : [state.geometry.coordinates];
  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "Polygon",
      coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]], ...polys.map((p) => p[0])],
    },
  };
}

/**
 * State shapes drawn under the dots. With no state selected the whole map shows normally; zoomed out,
 * states highlight on hover and a click selects one. A selected state is outlined and the rest is dimmed.
 */
function StatesLayer({ selected, onSelect, dark }: { selected: string | null; onSelect: (id: string) => void; dark: boolean }) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const clickable = zoom < STATE_CLICK_MAX_ZOOM;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const sel = selected ? STATES.find((f) => String(f.id) === selected) : undefined;
  const mask = useMemo(() => (sel ? maskFor(sel) : null), [sel]);
  const visible = zoom < 11; // the outlines are coarse, so they fade out at street level
  const ink = dark ? "#c3c2b7" : "#52514e";
  return (
    <Pane name="states" style={{ zIndex: 350 }}>
      {mask && (
        <GeoJSON
          key={`mask-${selected}`}
          data={mask}
          interactive={false}
          style={{ stroke: false, fillColor: dark ? "#0d0d0d" : "#f4f3ef", fillOpacity: visible ? 0.7 : 0 }}
        />
      )}
      <GeoJSON
        key={`states-${clickable}`}
        data={{ type: "FeatureCollection", features: STATES } as FeatureCollection}
        interactive={clickable}
        style={(f) => ({
          color: ink,
          weight: f && String(f.id) === selected ? 2 : 0.6,
          opacity: visible ? (f && String(f.id) === selected ? 1 : clickable ? 0.5 : 0) : 0,
          fillColor: "#2a78d6",
          fillOpacity: 0,
        })}
        eventHandlers={{
          mouseover: (e) => clickable && (e.propagatedFrom as L.Path).setStyle({ fillOpacity: 0.08 }),
          mouseout: (e) => (e.propagatedFrom as L.Path).setStyle({ fillOpacity: 0 }),
          click: (e) => {
            if (!clickable) return;
            L.DomEvent.stopPropagation(e);
            onSelectRef.current(String((e.propagatedFrom as L.Path & { feature: Feature }).feature.id));
          },
        }}
      />
    </Pane>
  );
}

interface Props {
  leases: Lease[];
  hoveredId: string | null;
  selectedId: string | null;
  onHover: (lease: Lease, x: number, y: number) => void;
  onLeave: () => void;
  onSelect: (lease: Lease) => void;
  onBackgroundClick: () => void;
  highlightIds: string[];
  visibleIds: Set<string>;
  dark: boolean;
  view: "portfolio" | "us" | "state";
  selectedState: string | null;
  onSelectState: (id: string) => void;
  colorBy: "status" | "deadline";
}

/** Re-frames the map when switching between the portfolio and the whole state. */
function Framer({ overview }: { overview: L.LatLngBounds }) {
  const map = useMap();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    map.flyToBounds(overview, { duration: 0.6 });
  }, [map, overview]);
  return null;
}

/** When a lease is opened (e.g. from the list), make sure its dot isn't hidden behind the side panel. */
function RevealSelected({ lease }: { lease: Lease | null }) {
  const map = useMap();
  useEffect(() => {
    if (!lease) return;
    const t = window.setTimeout(
      () => map.panInside([lease.lat, lease.lng], { paddingTopLeft: [40, 40], paddingBottomRight: [Math.min(480, map.getSize().x * 0.6), 40] }),
      300,
    );
    return () => window.clearTimeout(t);
  }, [lease, map]);
  return null;
}

/** Dot radius grows with the square root of annual rent, so area tracks rent. */
function radiusFor(rent: number, maxRent: number) {
  return 6 + 9 * Math.sqrt(rent / maxRent);
}

/**
 * Backup for the dot's mouseout: browsers can drop it while the map is zoom-animating,
 * so any mouse movement on the map that's away from the hovered dot also counts as leaving.
 */
function LeaveWatcher({ focus, onLeave }: { focus: Lease | null; onLeave: () => void }) {
  const map = useMapEvents({
    mousemove: (e) => {
      if (!focus) return;
      const dot = map.latLngToContainerPoint([focus.lat, focus.lng]);
      if (dot.distanceTo(e.containerPoint) > 16) onLeave();
    },
    mouseout: () => focus && onLeave(),
  });
  return null;
}

/**
 * If the map starts before its container has its final size (slow CSS, hidden tab),
 * Leaflet fits the bounds to a 0px box and shows the whole world. Re-fit to the state
 * whenever the container resizes while the map is still at an overview zoom.
 */
function FitOnResize({ overview }: { overview: L.LatLngBounds }) {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const refit = () => {
      map.invalidateSize();
      if (el.clientWidth > 0 && el.clientHeight > 0 && map.getZoom() < 7) map.fitBounds(overview, { animate: false });
    };
    const ro = new ResizeObserver(refit);
    ro.observe(el);
    refit();
    return () => ro.disconnect();
  }, [map, overview]);
  return null;
}

function BackgroundClick({ onClick }: { onClick: () => void }) {
  const map = useMap();
  useEffect(() => {
    map.on("click", onClick);
    return () => {
      map.off("click", onClick);
    };
  }, [map, onClick]);
  return null;
}

export default function LeaseMap(props: Props) {
  const { leases, hoveredId, selectedId, onHover, onLeave, onSelect, onBackgroundClick, highlightIds, visibleIds, dark, view, selectedState, onSelectState, colorBy } = props;
  const focus = leases.find((l) => l.id === hoveredId) ?? null;
  const selectedLease = leases.find((l) => l.id === selectedId) ?? null;
  const maxRent = Math.max(1, ...leases.map((l) => rentNow(l).annualRent));
  const colorOf = (lease: Lease) => {
    if (colorBy === "status") return STATUS[statusOf(lease)].color;
    const n = nextNotice(lease);
    return n ? URGENCY[n.urgency].color : NO_DEADLINE.color;
  };
  // Portfolio: tight around the leases. United States: the lower 48. State: the selected state.
  const overview = useMemo(() => {
    if (view === "state" && selectedState) return stateBounds(selectedState);
    if (view === "us" || leases.length === 0) return US_BOUNDS;
    return L.latLngBounds(leases.map((l) => [l.lat, l.lng] as [number, number])).pad(0.25);
  }, [leases, view, selectedState]);
  const base = dark ? "Dark_Gray" : "Light_Gray";

  return (
    <MapContainer bounds={overview} className="map" zoomSnap={0.25} scrollWheelZoom>
      <TileLayer
        attribution="Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors"
        key={`base-${base}`}
        url={`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_${base}_Base/MapServer/tile/{z}/{y}/{x}`}
        maxZoom={16}
      />
      <TileLayer
        key={`ref-${base}`}
        url={`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_${base}_Reference/MapServer/tile/{z}/{y}/{x}`}
        maxZoom={16}
      />
      <StatesLayer selected={selectedState} onSelect={onSelectState} dark={dark} />
      {/* Draw problems last so expired/draft dots sit on top of overlapping active ones. */}
      {[...leases].sort((a, b) => RANK[statusOf(a)] - RANK[statusOf(b)]).map((lease) => {
        const fill = colorOf(lease);
        const active = lease.id === hoveredId || lease.id === selectedId || highlightIds.includes(lease.id);
        const visible = visibleIds.has(lease.id);
        const r = radiusFor(rentNow(lease).annualRent, maxRent);
        return (
          <CircleMarker
            key={lease.id}
            center={[lease.lat, lease.lng]}
            radius={active ? r + 4 : r}
            pathOptions={{
              color: active ? (dark ? "#f0efec" : "#0b0b0b") : dark ? "#1a1a19" : "#ffffff",
              weight: active ? 3 : 2,
              fillColor: fill,
              fillOpacity: visible ? 0.92 : 0.15,
              opacity: visible ? 1 : 0.3,
              // Unsigned documents get a dashed ring.
              dashArray: isUnsigned(lease) ? "3 3" : undefined,
              ...(isUnsigned(lease) && !active ? { color: dark ? "#f0efec" : "#0b0b0b", weight: 2 } : {}),
            }}
            eventHandlers={{
              mouseover: (e) => {
                e.target.bringToFront();
                onHover(lease, e.originalEvent.clientX, e.originalEvent.clientY);
              },
              mouseout: onLeave,
              click: (e) => {
                L.DomEvent.stopPropagation(e);
                onSelect(lease);
              },
            }}
          />
        );
      })}
      <LeaveWatcher focus={focus} onLeave={onLeave} />
      <BackgroundClick onClick={onBackgroundClick} />
      <FitOnResize overview={overview} />
      <Framer overview={overview} />
      <RevealSelected lease={selectedLease} />
    </MapContainer>
  );
}

/** True if the point is inside the state's shape (ray casting; holes are ignored, which is fine for states). */
function inState(lat: number, lng: number, f: StateFeature): boolean {
  const polys = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [f.geometry.coordinates];
  return polys.some((poly) => {
    const ring = poly[0];
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  });
}

/** The state a point falls in (FIPS id), or null if it's outside every state (e.g. offshore). */
export function stateOf(lat: number, lng: number): string | null {
  const f = STATES.find((s) => inState(lat, lng, s));
  return f ? String(f.id) : null;
}

/** The 50 states and DC, alphabetical (territories left out). */
export const STATE_OPTIONS = STATES.filter((f) => Number(f.id) <= 56)
  .map((f) => ({ id: String(f.id), name: f.properties.name }))
  .sort((a, b) => a.name.localeCompare(b.name));
