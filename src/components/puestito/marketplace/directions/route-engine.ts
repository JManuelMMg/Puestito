/**
 * Cálculo de rutas para la pantalla "Cómo llegar" dentro de la app.
 *
 * 1. Google Routes API (REST, `routes.googleapis.com`) con la key pública
 *    NEXT_PUBLIC_GOOGLE_MAPS_API_KEY. Requiere habilitar "Routes API" en el
 *    proyecto de Google Cloud y permitirla en las restricciones de la key.
 * 2. Respaldo OSRM (routing.openstreetmap.de) si Google no está configurado o
 *    falla — solo a pie / en auto y solo con coordenadas de destino.
 */

export type TravelMode = "WALK" | "DRIVE" | "TRANSIT";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RouteStep {
  text: string;
  distanceMeters: number;
}

export interface RouteResult {
  distanceMeters: number;
  durationSec: number;
  path: LatLng[];
  steps: RouteStep[];
  /** Coordenadas finales (útil cuando el destino se dio como dirección). */
  destination: LatLng;
  provider: "google" | "osm";
}

export class RouteError extends Error {}

/** Decodifica una polilínea codificada (formato Google / OSRM, precisión 5). */
export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    for (const axis of [0, 1]) {
      let result = 0;
      let shift = 0;
      let byte: number;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta;
      else lng += delta;
    }
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

interface GoogleRoutesResponse {
  routes?: {
    distanceMeters?: number;
    duration?: string;
    polyline?: { encodedPolyline?: string };
    legs?: {
      endLocation?: { latLng?: { latitude: number; longitude: number } };
      steps?: {
        distanceMeters?: number;
        navigationInstruction?: { instructions?: string };
        transitDetails?: {
          headsign?: string;
          transitLine?: { nameShort?: string; name?: string; vehicle?: { name?: { text?: string } } };
          stopDetails?: { departureStop?: { name?: string }; arrivalStop?: { name?: string } };
        };
      }[];
    }[];
  }[];
  error?: { message?: string; status?: string };
}

async function googleRoute(
  origin: LatLng,
  dest: { coords?: LatLng; address?: string },
  mode: TravelMode,
  apiKey: string,
  signal?: AbortSignal,
): Promise<RouteResult> {
  const body: Record<string, unknown> = {
    origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
    destination: dest.coords
      ? { location: { latLng: { latitude: dest.coords.lat, longitude: dest.coords.lng } } }
      : { address: dest.address },
    travelMode: mode,
    languageCode: "es-MX",
    regionCode: "MX",
    units: "METRIC",
  };
  if (mode === "DRIVE") body.routingPreference = "TRAFFIC_AWARE";

  const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": [
        "routes.distanceMeters",
        "routes.duration",
        "routes.polyline.encodedPolyline",
        "routes.legs.endLocation",
        "routes.legs.steps.distanceMeters",
        "routes.legs.steps.navigationInstruction",
        "routes.legs.steps.transitDetails",
      ].join(","),
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as GoogleRoutesResponse;
  if (!res.ok) {
    throw new RouteError(json.error?.message ?? `Google Routes HTTP ${res.status}`);
  }
  const route = json.routes?.[0];
  if (!route?.polyline?.encodedPolyline) {
    throw new RouteError(
      mode === "TRANSIT"
        ? "No encontramos ruta en transporte público para este trayecto."
        : "No encontramos una ruta hacia este destino.",
    );
  }

  const path = decodePolyline(route.polyline.encodedPolyline);
  const lastLeg = route.legs?.[route.legs.length - 1];
  const end = lastLeg?.endLocation?.latLng;
  const steps: RouteStep[] = (route.legs ?? []).flatMap((leg) =>
    (leg.steps ?? [])
      .map((s) => {
        let text = s.navigationInstruction?.instructions ?? "";
        const t = s.transitDetails;
        if (t) {
          const line = t.transitLine?.nameShort || t.transitLine?.name || "";
          const vehicle = t.transitLine?.vehicle?.name?.text ?? "Transporte";
          text = `${vehicle} ${line}${t.headsign ? ` dirección ${t.headsign}` : ""}: sube en ${
            t.stopDetails?.departureStop?.name ?? "la parada"
          } y baja en ${t.stopDetails?.arrivalStop?.name ?? "tu parada"}`;
        }
        return { text, distanceMeters: s.distanceMeters ?? 0 };
      })
      .filter((s) => s.text),
  );

  return {
    distanceMeters: route.distanceMeters ?? 0,
    durationSec: parseInt(route.duration ?? "0", 10) || 0,
    path,
    steps,
    destination: end ? { lat: end.latitude, lng: end.longitude } : (dest.coords ?? path[path.length - 1]),
    provider: "google",
  };
}

interface OsrmResponse {
  code: string;
  message?: string;
  routes?: {
    distance: number;
    duration: number;
    geometry: string;
    legs: {
      steps: {
        distance: number;
        name: string;
        maneuver: { type: string; modifier?: string };
      }[];
    }[];
  }[];
}

const MODIFIER_ES: Record<string, string> = {
  left: "a la izquierda",
  right: "a la derecha",
  "slight left": "ligeramente a la izquierda",
  "slight right": "ligeramente a la derecha",
  "sharp left": "fuertemente a la izquierda",
  "sharp right": "fuertemente a la derecha",
  straight: "recto",
  uturn: "en U",
};

function osrmStepText(step: { name: string; maneuver: { type: string; modifier?: string } }) {
  const on = step.name ? ` por ${step.name}` : "";
  const dir = step.maneuver.modifier ? MODIFIER_ES[step.maneuver.modifier] ?? "" : "";
  switch (step.maneuver.type) {
    case "depart":
      return `Sal${on}`;
    case "arrive":
      return "Llegaste a tu destino";
    case "roundabout":
    case "rotary":
      return `En la glorieta, toma la salida${on}`;
    case "continue":
    case "new name":
      return `Continúa ${dir || "recto"}${on}`;
    default:
      return `Gira ${dir || ""}${on}`.replace(/\s+/g, " ").trim();
  }
}

async function osmRoute(
  origin: LatLng,
  dest: LatLng,
  mode: TravelMode,
  signal?: AbortSignal,
): Promise<RouteResult> {
  if (mode === "TRANSIT") {
    throw new RouteError("El transporte público solo está disponible con Google Maps configurado.");
  }
  const profile = mode === "WALK" ? "routed-foot" : "routed-car";
  const url =
    `https://routing.openstreetmap.de/${profile}/route/v1/driving/` +
    `${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=polyline&steps=true`;
  const res = await fetch(url, { signal });
  const json = (await res.json().catch(() => ({ code: "Error" }))) as OsrmResponse;
  const route = json.routes?.[0];
  if (!res.ok || json.code !== "Ok" || !route) {
    throw new RouteError(json.message ?? "No encontramos una ruta hacia este destino.");
  }
  return {
    distanceMeters: route.distance,
    durationSec: route.duration,
    path: decodePolyline(route.geometry),
    steps: route.legs.flatMap((l) =>
      l.steps.map((s) => ({ text: osrmStepText(s), distanceMeters: s.distance })),
    ),
    destination: dest,
    provider: "osm",
  };
}

export async function computeRoute(
  origin: LatLng,
  dest: { coords?: LatLng; address?: string },
  mode: TravelMode,
  signal?: AbortSignal,
): Promise<RouteResult> {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  let googleError: unknown = null;
  if (key) {
    try {
      return await googleRoute(origin, dest, mode, key, signal);
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      googleError = e;
      console.warn("[rutas] Google Routes API falló, usando OSM:", e);
    }
  }
  if (!dest.coords) {
    throw googleError instanceof Error
      ? googleError
      : new RouteError("Este destino no tiene coordenadas registradas.");
  }
  if (mode === "TRANSIT" && googleError instanceof Error) throw googleError;
  return osmRoute(origin, dest.coords, mode, signal);
}

export function formatDistance(m: number) {
  return m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km` : `${Math.round(m)} m`;
}

export function formatDuration(sec: number) {
  const min = Math.max(1, Math.round(sec / 60));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const rest = min % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}
