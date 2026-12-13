"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  APIProvider,
  Map,
  Marker,
  Polygon,
  Polyline,
  useMap,
  useMapsLibrary,
  type MapMouseEvent,
} from "@vis.gl/react-google-maps";
import {
  Check,
  Crosshair,
  Hand,
  MapPin,
  PenLine,
  RotateCcw,
  RotateCw,
  Save,
  Search,
  Square,
  Trash2,
  Undo2,
} from "lucide-react";
import { apiFetch, readJson, networkFail } from "@/lib/fetch";
import {
  pointInPolygon,
  polygonAreaM2,
  polygonCenter,
  polygonDimensions,
  rectangleAround,
  rotatePolygon,
  toMeters,
  type LatLngPoint,
} from "@/lib/geo";
import { duplicateNumbers, fmtM, newKey, nextNumber, shiftAlongEdge, type PlanSpaceDraft } from "./plan-utils";

type Mode = "select" | "center" | "boundary" | "quick" | "free";
type StallInfo = { id: string; number: string; name: string; status: string; lat: number | null; lng: number | null };
type Status = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: number } | { kind: "error"; message: string };

const TERRA = "#B75D29";
const GOLD = "#D99D48";
const INK = "#302D24";

const toPoints = (paths: google.maps.LatLng[][]): LatLngPoint[] => (paths[0] ?? []).map((ll) => ({ lat: ll.lat(), lng: ll.lng() }));

/** Grados del frente (vértice 0 → 1) medidos en el plano local. */
function frontAngle(poly: LatLngPoint[]): number {
  const a = toMeters(poly[0], poly[0]);
  const b = toMeters(poly[1], poly[0]);
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

function naturalSort(a: string, b: string) {
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });
}

export interface MarketPlanEditorProps {
  marketId: string;
  marketName: string;
  address: string | null;
}

export default function MarketPlanEditorInner(props: MarketPlanEditorProps) {
  return (
    <APIProvider apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? ""} language="es" region="MX">
      <Editor {...props} />
    </APIProvider>
  );
}

function Editor({ marketId, marketName, address }: MarketPlanEditorProps) {
  const map = useMap();
  const geocoding = useMapsLibrary("geocoding");

  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [center, setCenter] = useState<LatLngPoint | null>(null);
  const [boundary, setBoundary] = useState<LatLngPoint[] | null>(null);
  const [spaces, setSpaces] = useState<PlanSpaceDraft[]>([]);
  const [stalls, setStalls] = useState<StallInfo[]>([]);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const [mode, setMode] = useState<Mode>("select");
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<LatLngPoint[]>([]);
  const [hover, setHover] = useState<LatLngPoint | null>(null);
  const [labels, setLabels] = useState(true);
  const [zoom, setZoom] = useState(18);

  // Puesto rápido: medidas de un puesto típico del mercado.
  const [quick, setQuick] = useState({ width: 3, length: 3, rotation: 0, number: "1", zone: "" });
  const [rowCount, setRowCount] = useState(5);
  const [query, setQuery] = useState(address ?? "");
  const [notice, setNotice] = useState<string | null>(null);
  const fitted = useRef(false);

  // ── Carga del plano guardado ──
  useEffect(() => {
    let alive = true;
    apiFetch(`/api/v1/markets/${marketId}/plan`)
      .then(readJson, networkFail)
      .then((j) => {
        if (!alive) return;
        if (!j.ok) return setLoadError(j.error ?? "No se pudo cargar el plano");
        const m = j.data.market;
        setCenter(m.lat != null && m.lng != null ? { lat: m.lat, lng: m.lng } : null);
        setBoundary(m.boundary);
        const list: PlanSpaceDraft[] = j.data.spaces.map((s: { number: string; zone: string | null; polygon: LatLngPoint[] }) => ({
          key: newKey(),
          number: s.number,
          zone: s.zone ?? "",
          polygon: s.polygon,
        }));
        setSpaces(list);
        setStalls(j.data.stalls ?? []);
        setQuick((q) => ({ ...q, number: list.length ? nextNumber(list.map((s) => s.number), list.map((s) => s.number).sort(naturalSort).at(-1)!) : "1" }));
        setMode(m.lat == null ? "center" : list.length ? "select" : m.boundary ? "quick" : "boundary");
        setLabels(m.lat == null);
        setLoaded(true);
      })
      .catch(() => alive && setLoadError("No se pudo cargar el plano"));
    return () => {
      alive = false;
    };
  }, [marketId]);

  // Encuadre inicial: todo lo dibujado, o el centro del mercado.
  useEffect(() => {
    if (!map || !loaded || fitted.current) return;
    fitted.current = true;
    const pts = [...(boundary ?? []), ...spaces.flatMap((s) => s.polygon)];
    if (pts.length >= 2) {
      const b = new google.maps.LatLngBounds();
      pts.forEach((p) => b.extend(p));
      map.fitBounds(b, 40);
    } else if (center) {
      map.setCenter(center);
      map.setZoom(19);
    }
  }, [map, loaded, boundary, spaces, center]);

  // Avisar antes de salir con cambios sin guardar.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const touch = useCallback(() => {
    setDirty(true);
    setStatus((s) => (s.kind === "saved" || s.kind === "error" ? { kind: "idle" } : s));
  }, []);

  const numbers = useMemo(() => spaces.map((s) => s.number), [spaces]);
  const sel = spaces.find((s) => s.key === selected) ?? null;
  const stallByNumber = useMemo(() => new globalThis.Map(stalls.map((s) => [s.number.toUpperCase(), s])), [stalls]);
  const dups = useMemo(() => duplicateNumbers(spaces), [spaces]);

  function updateSpace(key: string, patch: Partial<PlanSpaceDraft>) {
    setSpaces((list) => list.map((s) => (s.key === key ? { ...s, ...patch } : s)));
    touch();
  }

  function addSpaces(polys: LatLngPoint[][], from: string, zone: string): string | null {
    let n = from;
    const used = new Set(numbers.map((x) => x.toUpperCase()));
    const created: PlanSpaceDraft[] = [];
    for (const polygon of polys) {
      if (used.has(n.toUpperCase())) n = nextNumber(used, n);
      used.add(n.toUpperCase());
      created.push({ key: newKey(), number: n.toUpperCase(), zone, polygon });
      n = nextNumber(used, n);
    }
    setSpaces((list) => [...list, ...created]);
    touch();
    setQuick((q) => ({ ...q, number: n }));
    return created.at(-1)?.key ?? null;
  }

  function setModeSafe(m: Mode) {
    setDraft([]);
    setNotice(null);
    if (m !== "select") setSelected(null);
    setMode(m);
  }

  // ── Clic en el mapa según la herramienta ──
  function onMapClick(e: MapMouseEvent) {
    const p = e.detail.latLng;
    if (!p) return;
    if (mode === "center") {
      setCenter(p);
      touch();
      setNotice("Listo. Ahora dibuja el contorno de la plaza (paso 2).");
      return;
    }
    if (mode === "boundary" || mode === "free") {
      setDraft((d) => [...d, p]);
      return;
    }
    if (mode === "quick") {
      addSpaces([rectangleAround(p, quick.width, quick.length, quick.rotation)], quick.number, quick.zone.trim());
      return;
    }
    setSelected(null);
  }

  function finishDraft() {
    if (draft.length < 3) {
      setNotice("Faltan esquinas: toca al menos 3 puntos.");
      return;
    }
    if (mode === "boundary") {
      setBoundary(draft);
      touch();
      setDraft([]);
      setMode("quick");
      setNotice("Contorno listo. Ahora toca el mapa para poner cada puesto (paso 3).");
    } else if (mode === "free") {
      const key = addSpaces([draft], quick.number, quick.zone.trim());
      setDraft([]);
      setMode("select");
      setSelected(key);
    }
  }

  // ── Teclado: Esc cancela, Enter termina, Supr borra el puesto elegido ──
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
      if (e.key === "Escape") {
        setDraft([]);
        setSelected(null);
      } else if (e.key === "Enter" && !typing && draft.length >= 3) {
        e.preventDefault();
        finishDraft();
      } else if ((e.key === "Delete" || e.key === "Backspace") && !typing && selected) {
        e.preventDefault();
        removeSelected();
      } else if (e.key === "z" && (e.ctrlKey || e.metaKey) && !typing && draft.length) {
        e.preventDefault();
        setDraft((d) => d.slice(0, -1));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function removeSelected() {
    if (!selected) return;
    setSpaces((list) => list.filter((s) => s.key !== selected));
    setSelected(null);
    touch();
  }

  async function search() {
    if (!query.trim() || !map) return;
    if (!geocoding) {
      setNotice("La búsqueda aún está cargando. Intenta en un segundo.");
      return;
    }
    try {
      const { results } = await new geocoding.Geocoder().geocode({ address: query, region: "MX" });
      const loc = results[0]?.geometry.location;
      if (!loc) return setNotice("No encontramos esa dirección. Toca el mapa en la entrada del mercado.");
      map.panTo(loc);
      map.setZoom(19);
      setNotice("Ajusta: toca justo en la entrada principal del mercado.");
    } catch {
      setNotice("La búsqueda de direcciones no está disponible. Mueve el mapa y toca la entrada del mercado.");
    }
  }

  function useMyLocation() {
    if (!("geolocation" in navigator)) return setNotice("Este navegador no permite usar la ubicación.");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        map?.panTo(p);
        map?.setZoom(19);
        if (mode === "center") {
          setCenter(p);
          touch();
        }
        setNotice(`Ubicación con ±${Math.round(pos.coords.accuracy)} m de precisión.`);
      },
      () => setNotice("No diste permiso de ubicación o no se pudo leer. Toca el mapa."),
      { enableHighAccuracy: true, timeout: 12_000 },
    );
  }

  async function save() {
    if (dups.length) return setStatus({ kind: "error", message: `Hay números repetidos: ${dups.join(", ")}.` });
    if (spaces.some((s) => !s.number.trim())) return setStatus({ kind: "error", message: "Hay un puesto sin número." });
    if (!center) return setStatus({ kind: "error", message: "Marca primero el centro del mercado (paso 1)." });
    setStatus({ kind: "saving" });
    const r = await apiFetch(`/api/v1/markets/${marketId}/plan`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        center,
        boundary,
        spaces: spaces.map((s) => ({ number: s.number.trim(), zone: s.zone.trim() || null, polygon: s.polygon })),
      }),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (!j?.ok) return setStatus({ kind: "error", message: j?.error ?? "No se pudo guardar. Revisa tu conexión e intenta otra vez." });
    setDirty(false);
    setStatus({ kind: "saved", at: Date.now() });
  }

  // ── Datos derivados para pintar ──
  const ghost = mode === "quick" && hover ? rectangleAround(hover, quick.width, quick.length, quick.rotation) : null;
  const totalArea = useMemo(() => spaces.reduce((s, x) => s + polygonAreaM2(x.polygon), 0), [spaces]);
  const draftArea = draft.length >= 3 ? polygonAreaM2(draft) : 0;
  const unplaced = useMemo(() => {
    const drawn = new Set(numbers.map((n) => n.toUpperCase()));
    return stalls.filter((s) => !drawn.has(s.number.toUpperCase()));
  }, [stalls, numbers]);
  const drawing = mode !== "select";

  if (loadError) return <p className="rounded-2xl bg-white p-4 text-base">{loadError}</p>;

  const tools: { m: Mode; label: string; Icon: typeof Hand }[] = [
    { m: "select", label: "Elegir y mover", Icon: Hand },
    { m: "center", label: "1 · Ubicar mercado", Icon: MapPin },
    { m: "boundary", label: "2 · Contorno de la plaza", Icon: PenLine },
    { m: "quick", label: "3 · Puesto rápido", Icon: Square },
    { m: "free", label: "Puesto a mano", Icon: PenLine },
  ];

  return (
    <div className="space-y-3">
      {/* Barra de herramientas: una sola fila sobre el mapa */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Herramienta" className="flex flex-wrap gap-1 rounded-2xl border border-[#E4D8C3] bg-white p-1">
          {tools.map(({ m, label, Icon }) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setModeSafe(m)}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-bold transition-colors ${
                mode === m ? "bg-[#302D24] text-white" : "text-[#302D24] hover:bg-[#F7F0E4]"
              }`}
            >
              <Icon size={16} aria-hidden /> {label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-3">
        <label className="inline-flex items-center gap-2 text-sm font-semibold text-[#3D392F]">
          <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} className="h-4 w-4 accent-[#B75D29]" />
          Calles y nombres
        </label>
        <button
          type="button"
          onClick={() => void save()}
          disabled={status.kind === "saving" || (!dirty && status.kind !== "error")}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#B75D29] px-4 text-sm font-extrabold text-white disabled:opacity-50"
        >
          {status.kind === "saved" && !dirty ? <Check size={16} aria-hidden /> : <Save size={16} aria-hidden />}
          {status.kind === "saving" ? "Guardando…" : status.kind === "saved" && !dirty ? "Guardado" : "Guardar plano"}
        </button>
        </div>
      </div>
      {status.kind === "error" && (
        <p role="alert" className="rounded-xl bg-[#FBEAEA] px-3 py-2 text-sm font-semibold text-[#7A1F1F]">
          {status.message}
        </p>
      )}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="relative h-[70vh] min-h-[420px] overflow-hidden rounded-2xl border border-[#E4D8C3] bg-[#EFE3C9]">
          <Map
            className="h-full w-full"
            defaultCenter={center ?? { lat: 19.4326, lng: -99.1332 }}
            defaultZoom={center ? 19 : 12}
            mapTypeId={labels ? "hybrid" : "satellite"}
            tilt={0}
            maxZoom={22}
            gestureHandling="greedy"
            disableDoubleClickZoom={drawing}
            clickableIcons={false}
            streetViewControl={false}
            mapTypeControl={false}
            rotateControl={false}
            draggableCursor={drawing ? "crosshair" : undefined}
            onClick={onMapClick}
            onMousemove={(e) => mode === "quick" && setHover(e.detail.latLng)}
            onMouseout={() => setHover(null)}
            onZoomChanged={(e) => setZoom(e.detail.zoom)}
          >
            {boundary && (
              <Polygon
                paths={boundary}
                strokeColor="#FFFFFF"
                strokeWeight={3}
                fillColor="#FFFFFF"
                fillOpacity={0.06}
                clickable={mode === "boundary" && draft.length === 0}
                editable={mode === "boundary" && draft.length === 0}
                onPathsChanged={(p) => {
                  setBoundary(toPoints(p));
                  touch();
                }}
              />
            )}

            {spaces.map((s) => {
              const isSel = s.key === selected;
              const taken = stallByNumber.has(s.number.toUpperCase());
              const dup = dups.includes(s.number.toUpperCase());
              return (
                <Polygon
                  key={s.key}
                  paths={s.polygon}
                  strokeColor={dup ? "#E5484D" : isSel ? "#FFFFFF" : taken ? TERRA : GOLD}
                  strokeWeight={isSel ? 3 : 2}
                  fillColor={taken ? TERRA : GOLD}
                  fillOpacity={isSel ? 0.55 : 0.35}
                  clickable={!drawing}
                  editable={isSel}
                  draggable={isSel}
                  zIndex={isSel ? 10 : 1}
                  onClick={() => setSelected(s.key)}
                  onPathsChanged={(p) => updateSpace(s.key, { polygon: toPoints(p) })}
                />
              );
            })}

            {zoom >= 19 &&
              spaces.map((s) => (
                <Marker
                  key={`l-${s.key}`}
                  position={polygonCenter(s.polygon)}
                  clickable={false}
                  icon={{ path: "M0 0", scale: 0 }}
                  label={{ text: s.number, color: "#FFFFFF", fontWeight: "800", fontSize: zoom >= 21 ? "14px" : "11px" }}
                />
              ))}

            {/* Pines que marcaron los vendedores sin espacio dibujado: guían el dibujo */}
            {unplaced
              .filter((s) => s.lat != null && s.lng != null)
              .map((s) => (
                <Marker
                  key={`u-${s.id}`}
                  position={{ lat: s.lat!, lng: s.lng! }}
                  clickable={false}
                  title={`Puesto ${s.number} · ${s.name} (sin espacio en el plano)`}
                  label={{ text: s.number, color: "#302D24", fontWeight: "800", fontSize: "11px" }}
                />
              ))}

            {ghost && (
              <Polygon paths={ghost} strokeColor="#FFFFFF" strokeWeight={2} fillColor="#FFFFFF" fillOpacity={0.25} clickable={false} />
            )}

            {draft.length > 0 && (
              <>
                <Polyline path={[...draft, ...(draft.length >= 3 ? [draft[0]] : [])]} strokeColor="#FFFFFF" strokeWeight={3} clickable={false} />
                {draft.map((p, i) => (
                  <Marker
                    key={`d-${i}`}
                    position={p}
                    clickable={false}
                    icon={{ path: 0 as google.maps.SymbolPath, scale: 5, fillColor: "#FFFFFF", fillOpacity: 1, strokeColor: INK, strokeWeight: 2 }}
                  />
                ))}
              </>
            )}

            {center && (
              <Marker
                position={center}
                draggable={mode === "center"}
                title={`Centro de ${marketName}`}
                onDragEnd={(e) => {
                  const ll = e.latLng;
                  if (ll) {
                    setCenter({ lat: ll.lat(), lng: ll.lng() });
                    touch();
                  }
                }}
              />
            )}
          </Map>

          {notice && (
            <div role="status" className="pointer-events-none absolute inset-x-3 top-3 mx-auto max-w-lg rounded-xl bg-[#302D24]/90 px-4 py-2 text-center text-sm font-semibold text-white shadow-lg">
              {notice}
            </div>
          )}
        </div>

        {/* Panel lateral: lo que necesita la herramienta activa */}
        <aside className="space-y-3 rounded-2xl border border-[#E4D8C3] bg-white p-4 text-sm">
          {mode === "center" && (
            <section className="space-y-3">
              <h3 className="text-base font-extrabold">1 · ¿Dónde está el mercado?</h3>
              <p className="text-[#3D392F]">Busca la dirección y luego toca el mapa justo en la entrada principal. El pin se puede arrastrar.</p>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void search();
                }}
              >
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Calle, colonia, ciudad"
                  aria-label="Dirección del mercado"
                  className="min-h-10 flex-1 rounded-xl border border-[#E4D8C3] px-3 outline-none focus:border-[#B75D29]"
                />
                <button type="submit" className="grid h-10 w-10 place-items-center rounded-xl bg-[#302D24] text-white" aria-label="Buscar dirección">
                  <Search size={16} aria-hidden />
                </button>
              </form>
              <button type="button" onClick={useMyLocation} className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#302D24] font-bold">
                <Crosshair size={16} aria-hidden /> Usar mi ubicación
              </button>
              {center && (
                <button type="button" onClick={() => setModeSafe("boundary")} className="min-h-10 w-full rounded-xl bg-[#B75D29] font-extrabold text-white">
                  Siguiente: contorno de la plaza
                </button>
              )}
            </section>
          )}

          {(mode === "boundary" || mode === "free") && (
            <section className="space-y-3">
              <h3 className="text-base font-extrabold">{mode === "boundary" ? "2 · Contorno de la plaza" : "Puesto a mano"}</h3>
              <p className="text-[#3D392F]">
                {mode === "boundary"
                  ? boundary && !draft.length
                    ? "Arrastra los puntos blancos para corregir el contorno, o toca el mapa para volver a dibujarlo."
                    : "Toca cada esquina del mercado siguiendo el techo o la barda que ves en el satélite."
                  : "Para puestos con forma irregular: toca cada esquina del puesto."}
              </p>
              {mode === "free" && (
                <div className="grid grid-cols-2 gap-2">
                  <NumField label="Número" value={quick.number} onChange={(v) => setQuick({ ...quick, number: v })} text />
                  <NumField label="Pasillo" value={quick.zone} onChange={(v) => setQuick({ ...quick, zone: v })} text />
                </div>
              )}
              <p className="font-semibold tabular-nums">
                {draft.length} {draft.length === 1 ? "esquina" : "esquinas"}
                {draftArea > 0 && ` · ${fmtM(draftArea)} m²`}
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setDraft((d) => d.slice(0, -1))} disabled={!draft.length} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-xl border border-[#E4D8C3] font-bold disabled:opacity-40">
                  <Undo2 size={16} aria-hidden /> Deshacer
                </button>
                <button type="button" onClick={finishDraft} disabled={draft.length < 3} className="min-h-10 flex-1 rounded-xl bg-[#B75D29] font-extrabold text-white disabled:opacity-40">
                  Terminar
                </button>
              </div>
              {mode === "boundary" && boundary && (
                <p className="text-[#3D392F] tabular-nums">
                  Plaza: {fmtM(polygonAreaM2(boundary))} m² ·{" "}
                  <button type="button" className="font-bold text-[#8A4219] underline" onClick={() => { setBoundary(null); touch(); }}>
                    borrar contorno
                  </button>
                </p>
              )}
            </section>
          )}

          {mode === "quick" && (
            <section className="space-y-3">
              <h3 className="text-base font-extrabold">3 · Puesto rápido</h3>
              <p className="text-[#3D392F]">Pon las medidas reales del puesto y toca el mapa donde va. El número sube solo.</p>
              <div className="grid grid-cols-2 gap-2">
                <NumField label="Frente (m)" value={String(quick.width)} onChange={(v) => setQuick({ ...quick, width: clamp(Number(v), 0.5, 50) })} />
                <NumField label="Fondo (m)" value={String(quick.length)} onChange={(v) => setQuick({ ...quick, length: clamp(Number(v), 0.5, 50) })} />
                <NumField label="Siguiente número" value={quick.number} onChange={(v) => setQuick({ ...quick, number: v })} text />
                <NumField label="Pasillo" value={quick.zone} onChange={(v) => setQuick({ ...quick, zone: v })} text />
              </div>
              <label className="block">
                <span className="flex justify-between font-semibold">
                  Giro <span className="tabular-nums">{quick.rotation}°</span>
                </span>
                <input
                  type="range"
                  min={-90}
                  max={90}
                  value={quick.rotation}
                  onChange={(e) => setQuick({ ...quick, rotation: Number(e.target.value) })}
                  className="w-full accent-[#B75D29]"
                />
              </label>
              <p className="text-[#3D392F] tabular-nums">
                Cada puesto: {fmtM(quick.width * quick.length)} m². Gira hasta que la sombra blanca quede alineada con el pasillo.
              </p>
            </section>
          )}

          {mode === "select" && sel && (
            <SelectedPanel
              key={sel.key}
              space={sel}
              stall={stallByNumber.get(sel.number.toUpperCase()) ?? null}
              rowCount={rowCount}
              setRowCount={setRowCount}
              onChange={(patch) => updateSpace(sel.key, patch)}
              onDelete={removeSelected}
              onAdd={(polys) => {
                const key = addSpaces(polys, nextNumber(numbers, sel.number), sel.zone);
                if (key) setSelected(key);
              }}
            />
          )}

          {mode === "select" && !sel && (
            <section className="space-y-2">
              <h3 className="text-base font-extrabold">Plano de {marketName}</h3>
              <p className="text-[#3D392F] tabular-nums">
                {spaces.length} {spaces.length === 1 ? "puesto dibujado" : "puestos dibujados"} · {fmtM(totalArea)} m² de puestos
                {boundary && ` · plaza de ${fmtM(polygonAreaM2(boundary))} m²`}
              </p>
              <p className="text-[#3D392F]">Toca un puesto para cambiar su número, medidas o giro, o para repetirlo en fila.</p>
              {unplaced.length > 0 && (
                <div className="rounded-xl bg-[#FFF4E0] p-3">
                  <p className="font-bold text-[#6B4A12]">Puestos registrados sin espacio en el plano</p>
                  <p className="mt-1 text-[#6B4A12]">
                    {unplaced.slice(0, 12).map((s) => `#${s.number}`).join(", ")}
                    {unplaced.length > 12 && ` y ${unplaced.length - 12} más`}. Sus pines aparecen en el mapa: dibuja su espacio encima.
                  </p>
                </div>
              )}
            </section>
          )}
        </aside>
      </div>

      {/* Lista: número, medidas y quién lo ocupa */}
      {spaces.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-[#E4D8C3] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F7F0E4] text-xs uppercase tracking-wide text-[#6B6457]">
              <tr>
                <th className="px-4 py-2">Puesto</th>
                <th className="px-4 py-2">Pasillo</th>
                <th className="px-4 py-2 text-right">Frente × fondo</th>
                <th className="px-4 py-2 text-right">Área</th>
                <th className="px-4 py-2">Ocupado por</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE3C9]">
              {[...spaces]
                .sort((a, b) => naturalSort(a.number, b.number))
                .slice(0, 300)
                .map((s) => {
                  const d = polygonDimensions(s.polygon);
                  const st = stallByNumber.get(s.number.toUpperCase());
                  return (
                    <tr
                      key={s.key}
                      onClick={() => {
                        setModeSafe("select");
                        setSelected(s.key);
                        map?.panTo(polygonCenter(s.polygon));
                        if ((map?.getZoom() ?? 0) < 20) map?.setZoom(20);
                      }}
                      className={`cursor-pointer hover:bg-[#FBF6EC] ${s.key === selected ? "bg-[#FBF6EC]" : ""}`}
                    >
                      <td className="px-4 py-2 font-bold">#{s.number}</td>
                      <td className="px-4 py-2 text-[#3D392F]">{s.zone || "—"}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{fmtM(d.width)} × {fmtM(d.length)} m</td>
                      <td className="px-4 py-2 text-right tabular-nums">{fmtM(polygonAreaM2(s.polygon))} m²</td>
                      <td className="px-4 py-2 text-[#3D392F]">{st ? `${st.name}${st.status !== "ACTIVE" ? " (por aprobar)" : ""}` : <span className="text-[#7A7466]">Libre</span>}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function clamp(v: number, min: number, max: number) {
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min;
}

function NumField({ label, value, onChange, text }: { label: string; value: string; onChange: (v: string) => void; text?: boolean }) {
  return (
    <label className="block">
      <span className="font-semibold">{label}</span>
      <input
        type={text ? "text" : "number"}
        step={text ? undefined : 0.1}
        min={text ? undefined : 0.5}
        inputMode={text ? undefined : "decimal"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 min-h-10 w-full rounded-xl border border-[#E4D8C3] px-3 tabular-nums outline-none focus:border-[#B75D29]"
      />
    </label>
  );
}

function SelectedPanel({
  space,
  stall,
  rowCount,
  setRowCount,
  onChange,
  onDelete,
  onAdd,
}: {
  space: PlanSpaceDraft;
  stall: StallInfo | null;
  rowCount: number;
  setRowCount: (n: number) => void;
  onChange: (patch: Partial<PlanSpaceDraft>) => void;
  onDelete: () => void;
  onAdd: (polys: LatLngPoint[][]) => void;
}) {
  const d = polygonDimensions(space.polygon);
  const isQuad = space.polygon.length === 4;
  const [w, setW] = useState(fmtM(d.width));
  const [l, setL] = useState(fmtM(d.length));
  const pinInside = stall?.lat != null && stall?.lng != null ? pointInPolygon({ lat: stall.lat, lng: stall.lng }, space.polygon) : null;

  function resize(width: number, length: number) {
    if (!(width >= 0.5 && length >= 0.5)) return;
    onChange({ polygon: rectangleAround(polygonCenter(space.polygon), width, length, frontAngle(space.polygon)) });
  }

  return (
    <section className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-base font-extrabold">Puesto #{space.number || "?"}</h3>
        <button type="button" onClick={onDelete} className="grid h-9 w-9 place-items-center rounded-xl text-[#7A1F1F] hover:bg-[#FBEAEA]" aria-label="Borrar este puesto">
          <Trash2 size={16} aria-hidden />
        </button>
      </div>
      <p className="text-[#3D392F]">
        {stall ? (
          <>
            Ocupado por <b>{stall.name}</b>
            {stall.status !== "ACTIVE" && " (por aprobar)"}.
            {pinInside === false && " Su pin está fuera de este espacio: al guardar se mueve al centro."}
          </>
        ) : (
          "Libre: el vendedor que se registre con este número lo ocupa."
        )}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <NumField label="Número" value={space.number} onChange={(v) => onChange({ number: v.toUpperCase() })} text />
        <NumField label="Pasillo" value={space.zone} onChange={(v) => onChange({ zone: v })} text />
        {isQuad && (
          <>
            <NumField label="Frente (m)" value={w} onChange={(v) => { setW(v); resize(Number(v), Number(l)); }} />
            <NumField label="Fondo (m)" value={l} onChange={(v) => { setL(v); resize(Number(w), Number(v)); }} />
          </>
        )}
      </div>
      <p className="font-semibold tabular-nums">
        {fmtM(d.width)} × {fmtM(d.length)} m · {fmtM(polygonAreaM2(space.polygon))} m²
      </p>
      <div className="grid grid-cols-4 gap-1">
        {[
          { deg: -15, Icon: RotateCcw, label: "−15°" },
          { deg: -1, Icon: RotateCcw, label: "−1°" },
          { deg: 1, Icon: RotateCw, label: "+1°" },
          { deg: 15, Icon: RotateCw, label: "+15°" },
        ].map(({ deg, Icon, label }) => (
          <button
            key={deg}
            type="button"
            onClick={() => onChange({ polygon: rotatePolygon(space.polygon, -deg) })}
            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-[#E4D8C3] text-xs font-bold hover:bg-[#F7F0E4]"
            aria-label={`Girar ${label}`}
          >
            <Icon size={13} aria-hidden /> {label}
          </button>
        ))}
      </div>
      {isQuad && (
        <div className="space-y-2 border-t border-[#EFE3C9] pt-3">
          <p className="font-bold">Repetir este puesto</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => onAdd([shiftAlongEdge(space.polygon, 0)])} className="min-h-10 rounded-xl border border-[#302D24] font-bold">
              Al lado →
            </button>
            <button type="button" onClick={() => onAdd([shiftAlongEdge(space.polygon, 1)])} className="min-h-10 rounded-xl border border-[#302D24] font-bold">
              Atrás ↑
            </button>
          </div>
          <div className="flex items-end gap-2">
            <label className="block w-24">
              <span className="font-semibold">Fila de</span>
              <input
                type="number"
                min={2}
                max={60}
                value={rowCount}
                onChange={(e) => setRowCount(clamp(Number(e.target.value), 2, 60))}
                className="mt-1 min-h-10 w-full rounded-xl border border-[#E4D8C3] px-3 tabular-nums"
              />
            </label>
            <button
              type="button"
              onClick={() => onAdd(Array.from({ length: rowCount - 1 }, (_, i) => shiftAlongEdge(space.polygon, 0, i + 1)))}
              className="min-h-10 flex-1 rounded-xl bg-[#302D24] font-bold text-white"
            >
              Crear fila
            </button>
          </div>
          <p className="text-xs text-[#6B6457]">Los números siguen solos: #{space.number} → #{nextNumber([space.number], space.number)}…</p>
        </div>
      )}
    </section>
  );
}
