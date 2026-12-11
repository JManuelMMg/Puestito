/**
 * Enlace a la pantalla de rutas DENTRO de Puestito (/mercados/ruta).
 * Sustituye a los enlaces externos de Google Maps: el usuario ve la ruta,
 * distancia, tiempo e indicaciones sin salir de la app.
 */
export function inAppDirectionsHref(dest: {
  lat?: number | null;
  lng?: number | null;
  /** Dirección de texto si no hay coordenadas. */
  address?: string | null;
  /** Nombre a mostrar del destino (mercado o puesto). */
  name?: string | null;
}): string {
  const params = new URLSearchParams();
  if (dest.lat != null && dest.lng != null && Number.isFinite(dest.lat) && Number.isFinite(dest.lng)) {
    params.set("lat", String(dest.lat));
    params.set("lng", String(dest.lng));
  } else if (dest.address) {
    params.set("q", dest.address);
  }
  if (dest.name) params.set("nombre", dest.name);
  return `/mercados/ruta?${params.toString()}`;
}
