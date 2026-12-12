import Image from "next/image";

/**
 * Stickers de Canelito (public/stickers/canelito/*.webp, ~216 px de origen).
 * Cada uno trae su globo de texto dibujado; por eso por defecto son decorativos (alt="")
 * y el texto de la pantalla es el que comunica. Mostrarlos a 128 px o menos para que se vean nítidos.
 */
export const CANELITO_STICKERS = [
  "a-comprar", "aqui-estas", "ajustes", "avisos", "bienvenido", "buscando", "buscar", "calificaciones",
  "calificar", "cargando", "celebracion", "descansando", "descanso", "descuento", "efectivo",
  "elegir-metodo-de-pago", "en-camino", "en-camino-2", "error", "escanear-qr-codi", "espera", "gracias",
  "gracias-2", "hasta-pronto", "hola", "hola-1", "listo", "mapa", "metodos-de-pago", "mi-cartera",
  "mi-perfil", "mis-compras", "novedades", "oferta", "pagar", "pagar-con-codi", "pagar-con-tarjeta",
  "pagar-en-efectivo", "pago-aprobado", "pago-facil", "pago-recibido", "para-ti", "procesando-tarjeta",
  "regalo", "revisando", "salir", "sin-internet", "soporte", "soporte-1", "soporte-2", "todo-listo",
  "ubicacion", "ubicacion-2", "ver-menu",
] as const;
export type CanelitoStickerName = (typeof CANELITO_STICKERS)[number];

/**
 * pop: aparece con rebote (logros: pago recibido, listo).
 * float: flota suave (esperas y estados vacíos).
 * wiggle: se mueve un poco (error, sin internet).
 * nap: respira despacio (descansando).
 * Todas se apagan con prefers-reduced-motion (ver .canelito-sticker en globals.css).
 */
export type CanelitoStickerMotion = "pop" | "float" | "wiggle" | "nap" | "none";

export function CanelitoSticker({
  name,
  size = 112,
  motion = "float",
  alt = "",
  priority = false,
  className = "",
}: {
  name: CanelitoStickerName;
  size?: number;
  motion?: CanelitoStickerMotion;
  /** Solo si el sticker aporta algo que no dice el texto de al lado. */
  alt?: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <Image
      src={`/stickers/canelito/${name}.webp`}
      alt={alt}
      width={size}
      height={size}
      priority={priority}
      draggable={false}
      className={`canelito-sticker select-none object-contain ${motion !== "none" ? `canelito-sticker--${motion}` : ""} ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
