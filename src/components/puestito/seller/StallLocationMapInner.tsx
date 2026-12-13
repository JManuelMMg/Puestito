"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, MapContainer, Marker, Polygon, Polyline, TileLayer, ZoomControl, Tooltip, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import MapTypeToggle, { type MapView } from "@/components/puestito/marketplace/MapTypeToggle";

export type LatLng = { lat: number; lng: number };
export type Neighbor = { id: string; number: string; name: string; lat: number; lng: number };
/** Espacio de un puesto dibujado en el plano del mercado. */
export type PlanSpace = { number: string; polygon: LatLng[]; taken: boolean };

export interface StallLocationMapProps {
  stallNumber: string;
  market: LatLng | null;
  marketName: string;
  neighbors: Neighbor[];
  value: LatLng | null;
  onChange: (p: LatLng) => void;
  maxDistance: number;
  /** Si cambia, el mapa se centra en `value` (por ejemplo, tras usar el GPS). */
  recenterKey: number;
  /** Plano del mercado (opcional): contorno de la plaza y espacios de los puestos. */
  boundary?: LatLng[] | null;
  spaces?: PlanSpace[];
  /** Contorno del propio puesto (trazado por el vendedor o medido por la administración). */
  shape?: LatLng[] | null;
  /** Medido por la administración: se muestra pero no se edita. */
  shapeLocked?: boolean;
  /** Al arrastrar una esquina del contorno. */
  onShapeChange?: (shape: LatLng[]) => void;
  /** Trazo por esquinas en curso: mientras exista, tocar el mapa agrega una esquina. */
  draft?: LatLng[] | null;
  onDraftPoint?: (p: LatLng) => void;
}

const marketIcon = L.divIcon({
  className: "",
  html: `<div style="width:34px;height:34px;border-radius:11px;background:#302D24;border:3px solid #fff;box-shadow:0 4px 14px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;color:#D99D48;font:800 15px/1 Inter,sans-serif">P</div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

function neighborIcon(n: string) {
  return L.divIcon({
    className: "",
    html: `<div style="min-width:24px;height:24px;padding:0 6px;border-radius:12px;background:#fff;border:2px solid #302D24;color:#302D24;display:flex;align-items:center;justify-content:center;font:700 11px/1 Inter,sans-serif;opacity:.9">${n}</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

// Pin propio: gota terracota con el número, la punta marca el lugar exacto.
function ownIcon(n: string) {
  return L.divIcon({
    className: "",
    html: `<div class="pin-propio" style="position:relative;width:44px;height:54px">
      <div style="position:absolute;left:0;top:0;width:44px;height:44px;border-radius:22px 22px 22px 4px;transform:rotate(-45deg);background:#B75D29;border:3px solid #fff;box-shadow:0 8px 18px rgba(0,0,0,.35)"></div>
      <div style="position:absolute;left:0;top:0;width:44px;height:44px;display:flex;align-items:center;justify-content:center;color:#fff;font:800 15px/1 Inter,sans-serif">${n}</div>
    </div>`,
    iconSize: [44, 54],
    iconAnchor: [22, 52],
  });
}

const vertexIcon = L.divIcon({
  className: "",
  html: `<div style="width:18px;height:18px;border-radius:9px;background:#fff;border:3px solid #B75D29;box-shadow:0 2px 6px rgba(0,0,0,.4)"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});
// Con el puesto trazado, el pin grande lo taparía: queda una manija chica con el número para moverlo.
function moveIcon(n: string) {
  return L.divIcon({
    className: "",
    html: `<div style="min-width:26px;height:26px;padding:0 5px;border-radius:13px;background:#B75D29;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;color:#fff;font:800 12px/1 Inter,sans-serif;cursor:move">${n}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

/** Al aparecer un trazo nuevo, acerca el mapa para que se vea y se pueda ajustar. */
function FitShape({ shape }: { shape: LatLng[] | null | undefined }) {
  const map = useMap();
  const had = useRef(!!shape);
  useEffect(() => {
    const has = !!shape && shape.length >= 3;
    if (shape && has && !had.current) map.fitBounds(L.latLngBounds(shape.map((p) => [p.lat, p.lng])), { maxZoom: 21, padding: [60, 60] });
    had.current = has;
  }, [shape, map]);
  return null;
}
const draftIcon = L.divIcon({
  className: "",
  html: `<div style="width:14px;height:14px;border-radius:7px;background:#B75D29;border:2px solid #fff"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

function TapToPlace({ onChange }: { onChange: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onChange({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function Recenter({ value, recenterKey }: { value: LatLng | null; recenterKey: number }) {
  const map = useMap();
  useEffect(() => {
    if (recenterKey > 0 && value) map.setView([value.lat, value.lng], Math.max(map.getZoom(), 19));
    // Solo cuando se pide recentrar, no en cada arrastre.
  }, [recenterKey]);
  return null;
}

export default function StallLocationMapInner({
  stallNumber,
  market,
  marketName,
  neighbors,
  value,
  onChange,
  maxDistance,
  recenterKey,
  boundary,
  spaces = [],
  shape,
  shapeLocked,
  onShapeChange,
  draft,
  onDraftPoint,
}: StallLocationMapProps) {
  // Trazando esquinas: tocar el mapa agrega una esquina en vez de mover el pin.
  const tap: (p: LatLng) => void = draft && onDraftPoint !== undefined ? onDraftPoint : onChange;
  const drawing = tap !== onChange;
  const ownNumber = stallNumber.trim().toUpperCase();
  const [view, setView] = useState<MapView>("satellite");
  const center = useMemo<[number, number]>(() => {
    const c = value ?? market;
    return c ? [c.lat, c.lng] : [19.4326, -99.1332];
  }, []); // solo el centro inicial
  // La manija chica solo cuando el vendedor puede mover su trazo; si lo midió la administración, pin normal.
  const hasShape = !!shape && shape.length >= 3 && !shapeLocked;
  const icon = useMemo(() => (hasShape ? moveIcon(stallNumber) : ownIcon(stallNumber)), [stallNumber, hasShape]);

  return (
    <div className="relative h-full w-full">
      <MapTypeToggle value={view} onChange={setView} />
      <MapContainer center={center} zoom={value ? 19 : 18} maxZoom={21} scrollWheelZoom zoomControl={false} className="h-full w-full">
        <ZoomControl position="bottomright" />
        {view === "satellite" ? (
          <>
            <TileLayer
              key="sat"
              attribution="Imágenes &copy; Esri, Maxar, Earthstar Geographics"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              maxNativeZoom={19}
              maxZoom={21}
            />
            <TileLayer
              key="sat-labels"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
              maxNativeZoom={19}
              maxZoom={21}
            />
          </>
        ) : (
          <TileLayer
            key="map"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
            url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
            maxNativeZoom={19}
            maxZoom={21}
          />
        )}

        {boundary && boundary.length >= 3 && (
          <Polygon
            positions={boundary.map((p) => [p.lat, p.lng])}
            pathOptions={{ color: "#302D24", weight: 2, dashArray: "4 6", fillOpacity: 0.03 }}
            interactive={false}
          />
        )}
        {spaces.map((sp) => {
          const own = sp.number === ownNumber;
          if (own && shape) return null; // el contorno propio se dibuja abajo, editable
          return (
            <Polygon
              key={sp.number}
              positions={sp.polygon.map((p) => [p.lat, p.lng])}
              pathOptions={
                own
                  ? { color: "#B75D29", weight: 3, fillColor: "#B75D29", fillOpacity: 0.35 }
                  : { color: sp.taken ? "#7A7466" : "#D99D48", weight: 1.5, fillOpacity: sp.taken ? 0.18 : 0.08 }
              }
              eventHandlers={{
                click: (e) => tap({ lat: e.latlng.lat, lng: e.latlng.lng }),
              }}
            >
              {/* El pin propio ya lleva el número: el resto muestra el suyo al pasar o tocar. */}
              {!own && (
                <Tooltip direction="top">
                  Puesto {sp.number}
                  {sp.taken ? " · ocupado" : " · libre"}
                </Tooltip>
              )}
            </Polygon>
          );
        })}

        {shape && shape.length >= 3 && (
          <Polygon
            positions={shape.map((p) => [p.lat, p.lng])}
            pathOptions={{ color: "#FFFFFF", weight: 3, fillColor: "#B75D29", fillOpacity: 0.4 }}
            eventHandlers={{ click: (e) => tap({ lat: e.latlng.lat, lng: e.latlng.lng }) }}
          />
        )}
        {shape && !shapeLocked && !drawing && onShapeChange &&
          shape.map((v, i) => (
            <Marker
              key={`v${i}`}
              position={[v.lat, v.lng]}
              icon={vertexIcon}
              draggable
              zIndexOffset={900}
              eventHandlers={{
                drag: (e) => {
                  const q = (e.target as L.Marker).getLatLng();
                  onShapeChange(shape.map((x, j) => (j === i ? { lat: q.lat, lng: q.lng } : x)));
                },
              }}
            />
          ))}
        {drawing && draft && draft.length > 0 && (
          <>
            <Polyline
              positions={(draft.length >= 3 ? [...draft, draft[0]] : draft).map((p) => [p.lat, p.lng])}
              pathOptions={{ color: "#FFFFFF", weight: 3, dashArray: draft.length >= 3 ? undefined : "6 6" }}
              interactive={false}
            />
            {draft.map((v, i) => (
              <Marker key={`d${i}`} position={[v.lat, v.lng]} icon={draftIcon} interactive={false} />
            ))}
          </>
        )}

        <TapToPlace onChange={tap} />
        <FitShape shape={shape} />
        <Recenter value={value} recenterKey={recenterKey} />

        {market && (
          <>
            <Circle
              center={[market.lat, market.lng]}
              radius={maxDistance}
              pathOptions={{ color: "#D99D48", weight: 2, dashArray: "6 6", fillOpacity: 0.04 }}
              interactive={false}
            />
            <Marker position={[market.lat, market.lng]} icon={marketIcon} interactive={false}>
              <Tooltip direction="top" offset={[0, -18]}>{marketName}</Tooltip>
            </Marker>
          </>
        )}

        {neighbors.map((n) => (
          <Marker key={n.id} position={[n.lat, n.lng]} icon={neighborIcon(n.number)}>
            <Tooltip direction="top" offset={[0, -12]}>
              Puesto {n.number} · {n.name}
            </Tooltip>
          </Marker>
        ))}

        {value && !drawing && (
          <Marker
            position={[value.lat, value.lng]}
            icon={icon}
            draggable
            zIndexOffset={1000}
            eventHandlers={{
              dragend: (e) => {
                const p = (e.target as L.Marker).getLatLng();
                onChange({ lat: p.lat, lng: p.lng });
              },
            }}
          />
        )}
      </MapContainer>
    </div>
  );
}
