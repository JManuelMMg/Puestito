import {
  distanceMeters,
  MAX_STALL_DISTANCE_M,
  pointInPolygon,
  polygonAreaM2,
  polygonCenter,
  polygonDimensions,
  type LatLngPoint,
} from "./geo.ts";

/** Límites para el trazo que hace un vendedor de su propio puesto. */
export const SELLER_SPACE_LIMITS = {
  maxVertices: 12,
  minM2: 0.5,
  /** Un puesto de mercado rara vez pasa de esto; más grande suele ser un error de trazo. */
  maxM2: 300,
} as const;

export interface SpaceCheckInput {
  polygon: LatLngPoint[];
  market: { center: LatLngPoint | null; boundary: LatLngPoint[] | null };
  /** Espacios de OTROS números en el mismo mercado. */
  others: { number: string; polygon: LatLngPoint[] }[];
}

export type SpaceCheck =
  | { ok: true; areaM2: number; center: LatLngPoint; width: number; length: number }
  | { ok: false; error: string };

/**
 * Revisa el trazo de un vendedor: tamaño razonable, dentro de su mercado y sin
 * encimarse con el puesto de otro. Mensajes en palabras simples para el vendedor.
 */
export function checkSellerSpace({ polygon, market, others }: SpaceCheckInput): SpaceCheck {
  if (polygon.length < 3) return { ok: false, error: "Marca al menos 3 esquinas de tu puesto." };
  if (polygon.length > SELLER_SPACE_LIMITS.maxVertices) return { ok: false, error: `Tu puesto puede tener hasta ${SELLER_SPACE_LIMITS.maxVertices} esquinas.` };

  const areaM2 = polygonAreaM2(polygon);
  if (areaM2 < SELLER_SPACE_LIMITS.minM2) return { ok: false, error: "Tu puesto quedó demasiado chico. Revisa las medidas." };
  if (areaM2 > SELLER_SPACE_LIMITS.maxM2) {
    return { ok: false, error: `Tu puesto mide ${Math.round(areaM2)} m²: es más grande de lo normal. Revisa las medidas o pide ayuda a la administración.` };
  }

  const center = polygonCenter(polygon);
  if (!market.center) return { ok: false, error: "Tu mercado aún no tiene ubicación. Pide a la administración que la registre." };
  const d = distanceMeters(market.center, center);
  if (d > MAX_STALL_DISTANCE_M) return { ok: false, error: `Tu puesto queda a ${Math.round(d)} m del mercado. Trázalo dentro del mercado.` };
  if (market.boundary && market.boundary.length >= 3 && !pointInPolygon(center, market.boundary)) {
    return { ok: false, error: "Tu puesto quedó fuera del contorno del mercado. Muévelo hacia adentro." };
  }

  for (const o of others) {
    if (o.polygon.length < 3) continue;
    if (pointInPolygon(center, o.polygon) || pointInPolygon(polygonCenter(o.polygon), polygon)) {
      return { ok: false, error: `Tu trazo se encima con el puesto ${o.number}. Ajústalo para que no se crucen.` };
    }
  }

  const { width, length } = polygonDimensions(polygon);
  return { ok: true, areaM2, center, width, length };
}

/** Número de puesto como se guarda en el plano. */
export const spaceNumber = (n: string) => n.trim().toUpperCase();
