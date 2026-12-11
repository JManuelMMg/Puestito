import { Bricolage_Grotesque } from "next/font/google";

/**
 * Voz de rótulo para títulos de portada y login. Se sirve desde el propio
 * dominio (next/font la descarga al compilar), sin llamadas externas.
 */
export const displayFont = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["500", "700", "800"],
  variable: "--font-display",
  display: "swap",
});
