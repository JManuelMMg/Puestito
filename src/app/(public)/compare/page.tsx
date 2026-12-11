import { redirect } from "next/navigation";

// La comparación de productos no tiene equivalente en la API propia;
// se conserva el catálogo como destino.
export default function CompareRedirect() {
  redirect("/productos");
}
