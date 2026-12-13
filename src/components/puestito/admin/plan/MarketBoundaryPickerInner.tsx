"use client";

import { useEffect, useRef, useState } from "react";
import { APIProvider, Map, Marker, Polygon, Polyline, useMap, useMapsLibrary, type MapMouseEvent } from "@vis.gl/react-google-maps";
import { Check, Loader2, MapPin, PenLine, Search, Trash2, Undo2 } from "lucide-react";
import { apiFetch, readJson, networkFail } from "@/lib/fetch";
import { PLAN_LIMITS, distanceMeters, polygonAreaM2, polygonCenter, polygonDimensions, type LatLngPoint } from "@/lib/geo";
import { fmtM } from "./plan-utils";

export interface MarketPlace {
  center: LatLngPoint | null;
  boundary: LatLngPoint[] | null;
}

export interface MarketBoundaryPickerProps {
  value: MarketPlace;
  onChange: (v: MarketPlace) => void;
  /** Texto con el que empieza la búsqueda (nombre + dirección del formulario). */
  searchHint: string;
  /** Nombre del mercado: ayuda a encontrar su contorno. */
  marketName?: string;
}

interface Candidate {
  id: string;
  name: string | null;
  kind: "mercado" | "edificio";
  polygon: LatLngPoint[];
  areaM2: number;
  containsPoint: boolean;
  distanceM: number;
}

const toPoints = (paths: google.maps.LatLng[][]): LatLngPoint[] => (paths[0] ?? []).map((ll) => ({ lat: ll.lat(), lng: ll.lng() }));
const fmtArea = (m2: number) => `${Math.round(m2).toLocaleString("es-MX")} m²`;

export default function MarketBoundaryPickerInner(props: MarketBoundaryPickerProps) {
  return (
    <APIProvider apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? ""} language="es" region="MX">
      <Picker {...props} />
    </APIProvider>
  );
}

function Picker({ value, onChange, searchHint, marketName }: MarketBoundaryPickerProps) {
  const map = useMap();
  const geocoding = useMapsLibrary("geocoding");
  const [query, setQuery] = useState(searchHint);
  const [touchedQuery, setTouchedQuery] = useState(false);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [loadingOutlines, setLoadingOutlines] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [draft, setDraft] = useState<LatLngPoint[]>([]);
  const lastLookup = useRef<string>("");

  // Mientras no escriban en el buscador, sigue al nombre y dirección del formulario.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza el texto sugerido
    if (!touchedQuery) setQuery(searchHint);
  }, [searchHint, touchedQuery]);

  const { center, boundary } = value;

  async function lookupOutlines(at: LatLngPoint) {
    const key = `${at.lat.toFixed(4)},${at.lng.toFixed(4)}`;
    if (lastLookup.current === key) return;
    lastLookup.current = key;
    setLoadingOutlines(true);
    setCandidates(null);
    const params = new URLSearchParams({ lat: String(at.lat), lng: String(at.lng) });
    if (marketName?.trim()) params.set("name", marketName.trim());
    const j = await apiFetch(`/api/v1/markets/outline?${params}`).then(readJson, networkFail);
    setLoadingOutlines(false);
    if (!j.ok) {
      lastLookup.current = "";
      setCandidates([]);
      setNotice(j.error ?? "No se pudo buscar el contorno. Puedes dibujarlo a mano.");
      return;
    }
    const list: Candidate[] = j.data.candidates;
    setCandidates(list);
    // Si uno contiene el punto, se propone de una vez (sigue siendo editable).
    const best = list.find((c) => c.containsPoint);
    if (best && !boundary) choose(best, at);
  }

  function choose(c: Candidate, at = center) {
    setChosen(c.id);
    setDrawing(false);
    setDraft([]);
    onChange({ center: at ?? polygonCenter(c.polygon), boundary: c.polygon });
    if (map) {
      const b = new google.maps.LatLngBounds();
      c.polygon.forEach((p) => b.extend(p));
      map.fitBounds(b, 48);
    }
  }

  function placeCenter(at: LatLngPoint, zoom = 18) {
    setNotice(null);
    setChosen(null);
    onChange({ center: at, boundary: null });
    map?.panTo(at);
    map?.setZoom(zoom);
    void lookupOutlines(at);
  }

  async function search() {
    if (!geocoding || !query.trim()) return;
    setSearching(true);
    setNotice(null);
    try {
      const { results } = await new geocoding.Geocoder().geocode({ address: query, region: "MX" });
      const r = results[0];
      if (!r) throw new Error("sin resultados");
      placeCenter({ lat: r.geometry.location.lat(), lng: r.geometry.location.lng() }, 18);
    } catch {
      setNotice("Google Maps no encontró esa dirección. Prueba con la colonia y la ciudad, o toca el mapa donde está el mercado.");
    } finally {
      setSearching(false);
    }
  }

  function onMapClick(e: MapMouseEvent) {
    const ll = e.detail.latLng;
    if (!ll) return;
    if (drawing) {
      if (draft.length >= PLAN_LIMITS.maxVertices) return;
      setDraft((d) => [...d, ll]);
      return;
    }
    if (!center) placeCenter(ll, 19);
  }

  function startDrawing() {
    setDrawing(true);
    setDraft([]);
    setChosen(null);
    onChange({ center, boundary: null });
  }

  function finishDrawing() {
    if (draft.length < 3) return;
    setDrawing(false);
    onChange({ center: center ?? polygonCenter(draft), boundary: draft });
    setDraft([]);
  }

  const area = boundary ? polygonAreaM2(boundary) : 0;
  const dims = boundary ? polygonDimensions(boundary) : null;
  const tooFar = !!(center && boundary?.some((p) => distanceMeters(p, center) > PLAN_LIMITS.maxRadiusM));

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="relative h-[420px] overflow-hidden rounded-2xl border border-[#E4D8C3] bg-[#EFE3C9]">
        <Map
          className="h-full w-full"
          defaultCenter={center ?? { lat: 19.4326, lng: -99.1332 }}
          defaultZoom={center ? 18 : 11}
          mapTypeId="hybrid"
          tilt={0}
          maxZoom={21}
          gestureHandling="greedy"
          disableDoubleClickZoom={drawing}
          clickableIcons={false}
          streetViewControl={false}
          mapTypeControl={false}
          rotateControl={false}
          draggableCursor={drawing || !center ? "crosshair" : undefined}
          onClick={onMapClick}
        >
          {center && (
            <Marker
              position={center}
              draggable={!drawing}
              title="Entrada del mercado (arrástrala para moverla)"
              onDragEnd={(e) => {
                const ll = e.latLng;
                if (ll) onChange({ center: { lat: ll.lat(), lng: ll.lng() }, boundary });
              }}
            />
          )}
          {candidates
            ?.filter((c) => c.id !== chosen)
            .map((c) => (
              <Polygon
                key={c.id}
                paths={c.polygon}
                strokeColor="#FFD9A8"
                strokeWeight={1.5}
                strokeOpacity={0.8}
                fillColor="#FFD9A8"
                fillOpacity={0.12}
                onClick={() => choose(c)}
              />
            ))}
          {boundary && (
            <Polygon
              paths={boundary}
              strokeColor="#FFFFFF"
              strokeWeight={3}
              fillColor="#B75D29"
              fillOpacity={0.22}
              editable
              onPathsChanged={(p) => onChange({ center, boundary: toPoints(p) })}
            />
          )}
          {drawing && draft.length > 0 && (
            <Polyline path={draft.length >= 3 ? [...draft, draft[0]] : draft} strokeColor="#FFFFFF" strokeWeight={3} clickable={false} />
          )}
        </Map>
        {!center && (
          <p className="pointer-events-none absolute inset-x-3 bottom-3 rounded-xl bg-[#302D24]/85 px-3 py-2 text-sm font-semibold text-white">
            Busca el mercado o toca el mapa donde está su entrada.
          </p>
        )}
        {drawing && (
          <p className="pointer-events-none absolute inset-x-3 top-3 rounded-xl bg-[#302D24]/85 px-3 py-2 text-sm font-semibold text-white">
            Toca cada esquina del mercado, en orden. Llevas {draft.length} {draft.length === 1 ? "punto" : "puntos"}.
          </p>
        )}
      </div>

      <div className="space-y-4 text-sm">
        <div>
          <label htmlFor="market-search" className="font-bold text-[#302D24]">1. Ubica el mercado en Google Maps</label>
          <div className="mt-1 flex gap-2">
            <input
              id="market-search"
              className="min-h-11 w-full rounded-xl border-2 border-[#E4D8C3] bg-white px-3 text-base outline-none focus:border-[#B75D29]"
              value={query}
              placeholder="Mercado de Coyoacán, CDMX"
              onChange={(e) => { setQuery(e.target.value); setTouchedQuery(true); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void search(); } }}
            />
            <button
              type="button"
              onClick={() => void search()}
              disabled={searching || !query.trim() || !geocoding}
              aria-label="Buscar en Google Maps"
              className="grid min-h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#302D24] text-white disabled:opacity-40"
            >
              {searching ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />}
            </button>
          </div>
          {center && (
            <p className="mt-1 flex items-center gap-1 text-[#6B6457]">
              <MapPin size={14} aria-hidden /> Ubicado. Arrastra el pin si la entrada está en otro lado.
            </p>
          )}
        </div>

        {center && (
          <div>
            <p className="font-bold text-[#302D24]">2. Delimita su tamaño</p>
            {loadingOutlines && (
              <p className="mt-1 flex items-center gap-2 text-[#6B6457]">
                <Loader2 size={14} className="animate-spin" aria-hidden /> Buscando el contorno del mercado…
              </p>
            )}
            {candidates && candidates.length > 0 && (
              <ul className="mt-1 space-y-1.5">
                {candidates.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => choose(c)}
                      aria-pressed={chosen === c.id}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 text-left ${
                        chosen === c.id ? "border-[#B75D29] bg-[#FBF1E6]" : "border-[#E4D8C3] bg-white hover:bg-[#FBF6EC]"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-[#302D24]">{c.name ?? (c.kind === "mercado" ? "Mercado sin nombre" : "Edificio")}</span>
                        <span className="text-xs text-[#6B6457]">{c.containsPoint ? "Aquí está tu pin" : `a ${c.distanceM} m`}</span>
                      </span>
                      <span className="tnum shrink-0 font-bold text-[#302D24]">{fmtArea(c.areaM2)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {candidates && candidates.length === 0 && !loadingOutlines && !notice && (
              <p className="mt-1 text-[#6B6457]">No hay un contorno guardado para este lugar. Dibújalo tocando sus esquinas.</p>
            )}
            <div className="mt-2 flex gap-2">
              {!drawing ? (
                <button type="button" onClick={startDrawing} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-[#302D24] font-bold">
                  <PenLine size={16} aria-hidden /> {boundary ? "Dibujar otro" : "Dibujar a mano"}
                </button>
              ) : (
                <>
                  <button type="button" onClick={() => setDraft((d) => d.slice(0, -1))} disabled={!draft.length} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-xl border-2 border-[#E4D8C3] font-bold disabled:opacity-40">
                    <Undo2 size={16} aria-hidden /> Deshacer
                  </button>
                  <button type="button" onClick={finishDrawing} disabled={draft.length < 3} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-xl bg-[#B75D29] font-bold text-white disabled:opacity-40">
                    <Check size={16} aria-hidden /> Terminar
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {boundary && dims && (
          <div className="rounded-xl border border-[#E4D8C3] bg-white p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#6B6457]">Tamaño del mercado</p>
            <p className="tnum mt-0.5 text-2xl font-extrabold text-[#B75D29]">{fmtArea(area)}</p>
            <p className="tnum text-[#3D392F]">
              {fmtM(dims.width)} m de frente × {fmtM(dims.length)} m de fondo
            </p>
            <p className="mt-1 text-xs text-[#6B6457]">Arrastra los puntos blancos del contorno para ajustarlo a lo que ves en el satélite.</p>
            {tooFar && <p className="mt-1 text-xs font-semibold text-[#B42318]">El contorno queda a más de 2 km del pin: revisa que sea el mercado correcto.</p>}
            <button type="button" onClick={() => { setChosen(null); onChange({ center, boundary: null }); }} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#8A4219] underline">
              <Trash2 size={13} aria-hidden /> Quitar contorno
            </button>
          </div>
        )}

        {notice && <p role="status" className="rounded-xl bg-[#FFF4E5] px-3 py-2 text-[#7A4B00]">{notice}</p>}
        {candidates && candidates.length > 0 && (
          <p className="text-xs text-[#6B6457]">Contornos sugeridos: © colaboradores de OpenStreetMap. Mapa: Google.</p>
        )}
      </div>
    </div>
  );
}
