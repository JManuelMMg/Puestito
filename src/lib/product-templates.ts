/**
 * Plantillas de productos comunes en mercados y tienditas, para dar de alta el catálogo
 * con un toque. Cada plantilla trae el contenido exacto de cada pieza y cuántas piezas
 * vienen en el paquete o caja. Los precios son solo sugeridos: el vendedor pone los suyos.
 */

export type TemplateUnit = "PIECE" | "PACKAGE" | "BOX" | "KILOGRAM" | "LITER" | "DOZEN";

export interface ProductTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
  /** Contenido de cada pieza, tal como en la etiqueta. */
  content: string;
  /** Piezas por paquete o caja; null si se vende suelto (por pieza o a granel). */
  packSize: number | null;
  /** Cómo se suele vender. */
  unit: TemplateUnit;
  /** Precio sugerido por unidad de venta (por paquete si unit es PACKAGE/BOX). */
  suggestedPrice: number;
}

export const TEMPLATE_CATEGORIES = [
  "Bebidas",
  "Botanas y dulces",
  "Abarrotes",
  "Lácteos",
  "Limpieza",
  "Frutas y verduras",
] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export const PRODUCT_TEMPLATES: ProductTemplate[] = [
  // Bebidas
  { id: "refresco-cola-600", name: "Refresco de cola 600 ml", category: "Bebidas", content: "600 ml", packSize: 12, unit: "PACKAGE", suggestedPrice: 204 },
  { id: "refresco-cola-2l", name: "Refresco de cola 2 L", category: "Bebidas", content: "2 L", packSize: 8, unit: "PACKAGE", suggestedPrice: 296 },
  { id: "refresco-lata-355", name: "Refresco en lata 355 ml", category: "Bebidas", content: "355 ml", packSize: 12, unit: "PACKAGE", suggestedPrice: 168 },
  { id: "agua-1l", name: "Agua natural 1 L", category: "Bebidas", content: "1 L", packSize: 12, unit: "PACKAGE", suggestedPrice: 144 },
  { id: "agua-600", name: "Agua natural 600 ml", category: "Bebidas", content: "600 ml", packSize: 24, unit: "PACKAGE", suggestedPrice: 192 },
  { id: "garrafon-20l", name: "Garrafón de agua 20 L", category: "Bebidas", content: "20 L", packSize: null, unit: "PIECE", suggestedPrice: 45 },
  { id: "jugo-1l", name: "Jugo de naranja 1 L", category: "Bebidas", content: "1 L", packSize: 12, unit: "PACKAGE", suggestedPrice: 360 },
  { id: "bebida-isotonica-600", name: "Bebida hidratante 600 ml", category: "Bebidas", content: "600 ml", packSize: 12, unit: "PACKAGE", suggestedPrice: 264 },
  { id: "cafe-soluble-120", name: "Café soluble 120 g", category: "Bebidas", content: "120 g", packSize: null, unit: "PIECE", suggestedPrice: 89 },
  // Botanas y dulces
  { id: "papas-45", name: "Papas fritas 45 g", category: "Botanas y dulces", content: "45 g", packSize: 20, unit: "BOX", suggestedPrice: 380 },
  { id: "galletas-marias-170", name: "Galletas marías 170 g", category: "Botanas y dulces", content: "170 g", packSize: 12, unit: "PACKAGE", suggestedPrice: 216 },
  { id: "galletas-rellenas-90", name: "Galletas rellenas 90 g", category: "Botanas y dulces", content: "90 g", packSize: 12, unit: "PACKAGE", suggestedPrice: 228 },
  { id: "chicles-caja", name: "Chicles (caja)", category: "Botanas y dulces", content: "2 piezas por sobre", packSize: 50, unit: "BOX", suggestedPrice: 75 },
  { id: "paleta-caramelo", name: "Paleta de caramelo", category: "Botanas y dulces", content: "1 pieza", packSize: 40, unit: "BOX", suggestedPrice: 120 },
  { id: "chocolate-barra-40", name: "Chocolate en barra 40 g", category: "Botanas y dulces", content: "40 g", packSize: 24, unit: "BOX", suggestedPrice: 432 },
  { id: "cacahuates-100", name: "Cacahuates japoneses 100 g", category: "Botanas y dulces", content: "100 g", packSize: 12, unit: "PACKAGE", suggestedPrice: 216 },
  // Abarrotes
  { id: "arroz-1kg", name: "Arroz 1 kg", category: "Abarrotes", content: "1 kg", packSize: 10, unit: "PACKAGE", suggestedPrice: 280 },
  { id: "frijol-1kg", name: "Frijol negro 1 kg", category: "Abarrotes", content: "1 kg", packSize: 10, unit: "PACKAGE", suggestedPrice: 320 },
  { id: "azucar-1kg", name: "Azúcar estándar 1 kg", category: "Abarrotes", content: "1 kg", packSize: 10, unit: "PACKAGE", suggestedPrice: 260 },
  { id: "aceite-1l", name: "Aceite vegetal 1 L", category: "Abarrotes", content: "1 L", packSize: 12, unit: "BOX", suggestedPrice: 456 },
  { id: "sal-1kg", name: "Sal de mesa 1 kg", category: "Abarrotes", content: "1 kg", packSize: 12, unit: "PACKAGE", suggestedPrice: 168 },
  { id: "pasta-200", name: "Pasta para sopa 200 g", category: "Abarrotes", content: "200 g", packSize: 20, unit: "PACKAGE", suggestedPrice: 200 },
  { id: "atun-140", name: "Atún en lata 140 g", category: "Abarrotes", content: "140 g", packSize: 12, unit: "PACKAGE", suggestedPrice: 264 },
  { id: "chiles-lata-220", name: "Chiles en vinagre 220 g", category: "Abarrotes", content: "220 g", packSize: 12, unit: "PACKAGE", suggestedPrice: 216 },
  { id: "harina-maiz-1kg", name: "Harina de maíz 1 kg", category: "Abarrotes", content: "1 kg", packSize: 10, unit: "PACKAGE", suggestedPrice: 230 },
  { id: "huevo-30", name: "Huevo blanco (tapa de 30)", category: "Abarrotes", content: "30 piezas", packSize: 30, unit: "PACKAGE", suggestedPrice: 95 },
  { id: "tortilla-kg", name: "Tortilla de maíz", category: "Abarrotes", content: "1 kg", packSize: null, unit: "KILOGRAM", suggestedPrice: 24 },
  // Lácteos
  { id: "leche-1l", name: "Leche entera 1 L", category: "Lácteos", content: "1 L", packSize: 12, unit: "PACKAGE", suggestedPrice: 324 },
  { id: "yogur-1kg", name: "Yogur bebible 1 kg", category: "Lácteos", content: "1 kg", packSize: 6, unit: "PACKAGE", suggestedPrice: 252 },
  { id: "queso-fresco-400", name: "Queso fresco 400 g", category: "Lácteos", content: "400 g", packSize: null, unit: "PIECE", suggestedPrice: 65 },
  { id: "crema-450", name: "Crema ácida 450 ml", category: "Lácteos", content: "450 ml", packSize: null, unit: "PIECE", suggestedPrice: 42 },
  // Limpieza
  { id: "jabon-polvo-1kg", name: "Detergente en polvo 1 kg", category: "Limpieza", content: "1 kg", packSize: 10, unit: "PACKAGE", suggestedPrice: 420 },
  { id: "cloro-1l", name: "Cloro 1 L", category: "Limpieza", content: "1 L", packSize: 12, unit: "BOX", suggestedPrice: 228 },
  { id: "papel-higienico-4", name: "Papel higiénico (4 rollos)", category: "Limpieza", content: "4 rollos", packSize: 12, unit: "PACKAGE", suggestedPrice: 540 },
  { id: "jabon-barra-150", name: "Jabón de tocador 150 g", category: "Limpieza", content: "150 g", packSize: 12, unit: "PACKAGE", suggestedPrice: 228 },
  // Frutas y verduras
  { id: "jitomate-kg", name: "Jitomate", category: "Frutas y verduras", content: "1 kg", packSize: null, unit: "KILOGRAM", suggestedPrice: 28 },
  { id: "aguacate-kg", name: "Aguacate", category: "Frutas y verduras", content: "1 kg", packSize: null, unit: "KILOGRAM", suggestedPrice: 70 },
  { id: "limon-kg", name: "Limón", category: "Frutas y verduras", content: "1 kg", packSize: null, unit: "KILOGRAM", suggestedPrice: 30 },
  { id: "platano-kg", name: "Plátano", category: "Frutas y verduras", content: "1 kg", packSize: null, unit: "KILOGRAM", suggestedPrice: 22 },
];

/** Texto corto de presentación: "600 ml · paquete de 12 pzas". */
export function presentationLabel(p: { content?: string | null; packSize?: number | null; unit?: string | null }): string {
  const parts: string[] = [];
  if (p.content) parts.push(p.content);
  // Si se vende por pieza, las piezas del paquete no le importan al comprador.
  const soldAsPack = !p.unit || p.unit === "PACKAGE" || p.unit === "BOX" || p.unit === "DOZEN";
  if (p.packSize && p.packSize > 1 && soldAsPack) {
    const kind = p.unit === "BOX" ? "caja" : p.unit === "DOZEN" ? "docena" : "paquete";
    parts.push(`${kind} de ${p.packSize} pzas`);
  }
  return parts.join(" · ");
}
