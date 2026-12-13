"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Crosshair, MapPin, RotateCcw } from "lucide-react";
import { Card, Btn, inputCls, Field } from "@/components/puestito/ui";
import { apiFetch, readJson, networkFail } from "@/lib/fetch";
import { distanceMeters, movePolygon, polygonCenter } from "@/lib/geo";
import type { LatLng, Neighbor, PlanSpace } from "./StallLocationMapInner";
import StallShapeControls from "./StallShapeControls";

const StallLocationMapInner = dynamic(() => import("./StallLocationMapInner"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#EFE3C9]" />,
});

type Data = {
  stall: { number: string; name: string; zone: string | null; lat: number | null; lng: number | null };
  market: { name: string; lat: number | null; lng: number | null };
  neighbors: Neighbor[];
  zones: string[];
  maxDistance: number;
  plan: { boundary: LatLng[] | null; spaces: PlanSpace[] };
  space: { polygon: LatLng[]; areaM2: number; width: number; length: number; drawnBy: "ADMIN" | "SELLER" } | null;
};

const sameShape = (a: LatLng[] | null, b: LatLng[] | null) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

type Status = { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "error"; message: string };

/** Tarjeta del panel del vendedor para ubicar su puesto en el mapa del mercado. */
export default function StallLocationCard({ stallId }: { stallId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [point, setPoint] = useState<LatLng | null>(null);
  const [zone, setZone] = useState("");
  const [recenterKey, setRecenterKey] = useState(0);
  const [locating, setLocating] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [shape, setShape] = useState<LatLng[] | null>(null);
  const [draft, setDraft] = useState<LatLng[] | null>(null);

  useEffect(() => {
    let alive = true;
    apiFetch(`/api/v1/stalls/${stallId}/location`)
      .then(readJson, networkFail)
      .then((j) => {
        if (!alive) return;
        if (!j.ok) return setLoadError(j.error ?? "No se pudo cargar la ubicación");
        const d = j.data as Data;
        setData(d);
        setZone(d.stall.zone ?? "");
        if (d.stall.lat != null && d.stall.lng != null) setPoint({ lat: d.stall.lat, lng: d.stall.lng });
        setShape(d.space?.polygon ?? null);
      })
      .catch(() => alive && setLoadError("No se pudo cargar la ubicación"));
    return () => {
      alive = false;
    };
  }, [stallId]);

  const market = data && data.market.lat != null && data.market.lng != null ? { lat: data.market.lat, lng: data.market.lng } : null;
  const distance = market && point ? distanceMeters(market, point) : null;
  const outsideBy = data != null && distance != null && distance > data.maxDistance ? Math.round(distance) : null;
  const outside = outsideBy != null;
  const savedPoint =
    data && data.stall.lat != null && data.stall.lng != null ? { lat: data.stall.lat, lng: data.stall.lng } : null;
  const locked = data?.space?.drawnBy === "ADMIN";
  const savedShape = data?.space?.polygon ?? null;
  const shapeDirty = !locked && !sameShape(shape, savedShape);
  const dirty =
    data != null &&
    (shapeDirty ||
      zone.trim() !== (data.stall.zone ?? "") ||
      point?.lat !== (data.stall.lat ?? undefined) ||
      point?.lng !== (data.stall.lng ?? undefined));

  function place(p: LatLng) {
    // Con el trazo hecho, mover el pin lleva el puesto completo a su nuevo lugar.
    if (shape && !locked) setShape(movePolygon(shape, p));
    setPoint(p);
    setStatus({ kind: "idle" });
  }

  function editShape(next: LatLng[] | null) {
    setShape(next);
    if (next && next.length >= 3) setPoint(polygonCenter(next));
    setStatus({ kind: "idle" });
  }

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      setStatus({ kind: "error", message: "Tu teléfono no permite usar la ubicación aquí. Toca el mapa para marcar tu puesto." });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        place({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setRecenterKey((k) => k + 1);
      },
      () => {
        setLocating(false);
        setStatus({ kind: "error", message: "No pudimos leer tu ubicación. Revisa el permiso o toca el mapa para marcar tu puesto." });
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }

  function startAtMarket() {
    if (!market) return;
    place(market);
    setRecenterKey((k) => k + 1);
  }

  async function save() {
    if (!point || outside) return;
    setStatus({ kind: "saving" });
    const r = await apiFetch(`/api/v1/stalls/${stallId}/location`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ zone: zone.trim() || null, latitude: point.lat, longitude: point.lng }),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (!j?.ok) {
      setStatus({ kind: "error", message: j?.error ?? "No se pudo guardar. Intenta de nuevo." });
      return;
    }
    let stallAfter = { zone: j.data.stall.zone, lat: j.data.stall.lat, lng: j.data.stall.lng };
    let spaceAfter = data?.space ?? null;

    if (shapeDirty) {
      const rs = await apiFetch(`/api/v1/stalls/${stallId}/space`, {
        method: shape ? "PUT" : "DELETE",
        headers: { "Content-Type": "application/json" },
        ...(shape ? { body: JSON.stringify({ polygon: shape }) } : {}),
      }).catch(() => null);
      const js = rs ? await rs.json().catch(() => null) : null;
      if (!js?.ok) {
        setData((d) => (d ? { ...d, stall: { ...d.stall, ...stallAfter } } : d));
        setStatus({ kind: "error", message: js?.error ?? "Se guardó tu ubicación, pero no el trazo. Intenta de nuevo." });
        return;
      }
      if (shape) {
        spaceAfter = js.data.space;
        stallAfter = { ...stallAfter, lat: js.data.pin.lat, lng: js.data.pin.lng };
        setPoint(js.data.pin);
      } else {
        spaceAfter = null;
      }
    }
    setData((d) => (d ? { ...d, stall: { ...d.stall, ...stallAfter }, space: spaceAfter } : d));
    setStatus({ kind: "saved" });
  }

  if (loadError) {
    return (
      <Card className="p-5">
        <h2 className="font-bold flex items-center gap-2"><MapPin size={18} className="text-[#B75D29]" /> Ubicación de tu puesto</h2>
        <p className="mt-2 text-base text-[#3D392F]">{loadError}</p>
      </Card>
    );
  }

  return (
    <Card className="p-5 space-y-4">
      <div>
        <h2 className="font-bold flex items-center gap-2">
          <MapPin size={18} className="text-[#B75D29]" /> Ubicación de tu puesto
        </h2>
        <p className="mt-1 text-base text-[#3D392F]">
          {point
            ? "Arrastra tu pin o toca el mapa hasta que quede justo en tu puesto."
            : "Toca el mapa donde está tu puesto, o usa tu ubicación si estás ahí ahora."}{" "}
          Así tus clientes te encuentran en el mapa del mercado.
        </p>
      </div>

      <div className="relative h-[340px] overflow-hidden rounded-2xl border border-[#E4D8C3] bg-[#F3E9D7] sm:h-[400px]">
        {data && (
          <StallLocationMapInner
            stallNumber={data.stall.number}
            market={market}
            marketName={data.market.name}
            neighbors={data.neighbors}
            value={point}
            onChange={place}
            maxDistance={data.maxDistance}
            recenterKey={recenterKey}
            boundary={data.plan.boundary}
            spaces={data.plan.spaces}
            shape={shape}
            shapeLocked={locked}
            onShapeChange={editShape}
            draft={draft}
            onDraftPoint={(q) => setDraft((d) => (d && d.length < 12 ? [...d, q] : d))}
          />
        )}
        {data && !market && (
          <p className="absolute inset-x-3 bottom-3 z-[1000] rounded-xl bg-white/95 px-3 py-2 text-base text-stone-600 shadow">
            Tu mercado aún no tiene ubicación registrada. Pide al administrador que la agregue para poder marcar tu puesto.
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Btn variant="ghost" onClick={useMyLocation} disabled={locating || !data}>
          <Crosshair size={16} /> {locating ? "Buscando…" : "Estoy en mi puesto"}
        </Btn>
        {market && !point && (
          <Btn variant="ghost" onClick={startAtMarket}>
            <MapPin size={16} /> Empezar en el mercado
          </Btn>
        )}
        {savedPoint && dirty && (
          <Btn
            variant="ghost"
            onClick={() => {
              setPoint(savedPoint);
              setShape(savedShape);
              setDraft(null);
              setZone(data?.stall.zone ?? "");
              setRecenterKey((k) => k + 1);
              setStatus({ kind: "idle" });
            }}
          >
            <RotateCcw size={16} /> Deshacer cambios
          </Btn>
        )}
      </div>

      {outside && (
        <p role="alert" className="rounded-xl bg-[#FCE8EC] px-3 py-2 text-base text-[#b4233c]">
          Ese punto queda a {outsideBy} m del mercado. Tu puesto debe quedar dentro del círculo punteado.
        </p>
      )}

      {data && (
        <StallShapeControls pin={point} shape={shape} onShape={editShape} draft={draft} onDraft={setDraft} locked={locked} />
      )}

      <Field label="Pasillo o sección">
        <input
          className={inputCls}
          value={zone}
          onChange={(e) => {
            setZone(e.target.value);
            setStatus({ kind: "idle" });
          }}
          maxLength={60}
          list="pasillos-mercado"
          placeholder="Ej. Pasillo A · Zona de comida"
        />
        <datalist id="pasillos-mercado">
          {data?.zones.map((z) => <option key={z} value={z} />)}
        </datalist>
      </Field>

      <div className="flex items-center gap-3">
        <Btn onClick={save} disabled={!point || outside || !dirty || !!draft || status.kind === "saving"}>
          {status.kind === "saving" ? "Guardando…" : status.kind === "saved" && !dirty ? "Guardado ✓" : shapeDirty ? "Guardar ubicación y trazo" : "Guardar ubicación"}
        </Btn>
        {status.kind === "error" && <p role="alert" className="text-base text-[#b4233c]">{status.message}</p>}
      </div>
    </Card>
  );
}
