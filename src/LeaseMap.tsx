import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, GeoJSON, CircleMarker, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import statesTopo from "us-atlas/states-10m.json";
import type { Lease } from "./leases";
import { STATUS, statusOf } from "./status";

const CT_BOUNDS = L.latLngBounds([40.95, -73.75], [42.06, -71.78]);
const AREA_ZOOM = 14;

// Connecticut outline (FIPS 09) from the US Atlas TopoJSON.
function useConnecticut() {
  return useMemo(() => {
    const topo = statesTopo as unknown as Topology<{ states: GeometryCollection }>;
    const all = feature(topo, topo.objects.states);
    const ct = all.features.find((f) => f.id === "09") as Feature<MultiPolygon | Polygon>;
    const polys = ct.geometry.type === "MultiPolygon" ? ct.geometry.coordinates : [ct.geometry.coordinates];
    // A world-sized polygon with Connecticut cut out, to dim everything outside the state.
    const mask: Feature<Polygon> = {
      type: "Feature",
      properties: {},
      geometry: {
        type: "Polygon",
        coordinates: [
          [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]],
          ...polys.map((p) => p[0]),
        ],
      },
    };
    return { ct, mask };
  }, []);
}

/** Zooms around the hovered dot (so it stays under the cursor) and back out to the state. */
function ZoomController({ focus, keepZoom, overview }: { focus: Lease | null; keepZoom: boolean; overview: L.LatLngBounds }) {
  const map = useMap();
  const zoomedIn = useRef(false);
  useEffect(() => {
    if (focus) {
      zoomedIn.current = true;
      if (map.getZoom() < AREA_ZOOM) map.setZoomAround(L.latLng(focus.lat, focus.lng), AREA_ZOOM, { animate: true });
    } else if (!keepZoom && zoomedIn.current) {
      // Only zoom back out after a hover zoom (flyToBounds from the same view yields NaN in Leaflet).
      zoomedIn.current = false;
      map.flyToBounds(overview, { duration: 0.6 });
    }
  }, [focus, keepZoom, map, overview]);
  return null;
}

/** The state outline is coarse, so it fades out once you're zoomed to street level. */
function StateOutline({ ct, mask }: { ct: Feature; mask: Feature }) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const visible = zoom < 11;
  return (
    <>
      <GeoJSON
        data={mask}
        interactive={false}
        style={{ stroke: false, fillColor: "#f4f3ef", fillOpacity: visible ? 0.78 : 0 }}
      />
      <GeoJSON data={ct} interactive={false} style={{ color: "#52514e", weight: 1.5, fill: false, opacity: visible ? 1 : 0 }} />
    </>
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

export default function LeaseMap({ leases, hoveredId, selectedId, onHover, onLeave, onSelect, onBackgroundClick }: Props) {
  const { ct, mask } = useConnecticut();
  const focus = leases.find((l) => l.id === hoveredId) ?? null;
  // Connecticut, stretched to include any uploaded lease outside it.
  const overview = useMemo(
    () => leases.reduce((b, l) => b.extend([l.lat, l.lng]), L.latLngBounds(CT_BOUNDS.getSouthWest(), CT_BOUNDS.getNorthEast())),
    [leases],
  );

  return (
    <MapContainer bounds={overview} className="map" zoomSnap={0.25} scrollWheelZoom>
      <TileLayer
        attribution="Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors"
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}"
        maxZoom={16}
      />
      <TileLayer
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
        maxZoom={16}
      />
      <StateOutline ct={ct} mask={mask} />
      {leases.map((lease) => {
        const s = STATUS[statusOf(lease)];
        const active = lease.id === hoveredId || lease.id === selectedId;
        return (
          <CircleMarker
            key={lease.id}
            center={[lease.lat, lease.lng]}
            radius={active ? 11 : 8}
            pathOptions={{ color: "#ffffff", weight: 2, fillColor: s.color, fillOpacity: 1 }}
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
      <ZoomController focus={focus} keepZoom={selectedId !== null} overview={overview} />
      <LeaveWatcher focus={focus} onLeave={onLeave} />
      <BackgroundClick onClick={onBackgroundClick} />
      <FitOnResize overview={overview} />
    </MapContainer>
  );
}
